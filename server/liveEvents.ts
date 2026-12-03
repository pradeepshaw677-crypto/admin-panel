import type { Request, Response } from "express";
import { client } from "../src/db";

/**
 * Cross-app realtime bus.
 *
 * The customer website and the admin panel are two separate deployments but
 * share ONE Turso/SQLite database. Every mutation is appended to the
 * `live_events` table. Each process tails that table (2s poll) and pushes
 * Server-Sent Events to its connected browsers, so an admin edit appears on
 * the website (and a website order appears in the admin panel) without a page
 * refresh — even though the two apps run on different servers.
 */

export interface LiveEvent {
  action: string;
  at: number;
  payload?: unknown;
}

const MAX_CLIENTS = 400;
const POLL_MS = 2000;
const KEEP_MS = 10 * 60_000;

const clients = new Set<Response>();
const localEcho = new Map<string, number>();
let lastId = 0;
let polling = false;
let started = false;
let timer: NodeJS.Timeout | null = null;

function writeFrame(res: Response, event: LiveEvent): void {
  const frame = `data: ${JSON.stringify({ type: "change", action: event.action, at: event.at, payload: event.payload })}\n\n`;
  try {
    res.write(frame);
  } catch {
    clients.delete(res);
  }
}

function broadcast(event: LiveEvent): void {
  for (const res of clients) writeFrame(res, event);
}

function echoKey(action: string, at: number): string {
  return `${action}:${at}`;
}

function rememberEcho(action: string, at: number): void {
  localEcho.set(echoKey(action, at), at);
  if (localEcho.size > 500) {
    const cutoff = Date.now() - KEEP_MS;
    for (const [key, stamp] of localEcho) if (stamp < cutoff) localEcho.delete(key);
  }
}

/**
 * Append a change and notify local browsers immediately. Other deployments
 * pick it up on their next poll (<=2s).
 */
export async function publishLiveEvent(action: string, payload?: unknown): Promise<void> {
  const at = Date.now();
  const safeAction = String(action || "change").slice(0, 120);
  let payloadJson: string | null = null;
  if (payload !== undefined) {
    try {
      payloadJson = JSON.stringify(payload).slice(0, 4000);
    } catch {
      payloadJson = null;
    }
  }

  try {
    await client.execute({
      sql: "INSERT INTO live_events (scope, action, payload_json, created_at) VALUES ('site', ?, ?, ?)",
      args: [safeAction, payloadJson, at],
    });
  } catch {
    /* realtime is best-effort and must never break a business mutation */
  }

  rememberEcho(safeAction, at);
  let parsed: unknown;
  if (payloadJson) {
    try {
      parsed = JSON.parse(payloadJson);
    } catch {
      parsed = undefined;
    }
  }
  broadcast({ action: safeAction, at, payload: parsed });
}

async function poll(): Promise<void> {
  if (polling) return;
  polling = true;
  try {
    const result = await client.execute({
      sql: "SELECT id, action, payload_json, created_at FROM live_events WHERE id > ? ORDER BY id ASC LIMIT 100",
      args: [lastId],
    });
    for (const row of result.rows) {
      lastId = Number(row.id) || lastId;
      const action = String(row.action || "change");
      const at = Number(row.created_at) || Date.now();
      const key = echoKey(action, at);
      if (localEcho.has(key)) {
        localEcho.delete(key);
        continue;
      }
      let payload: unknown;
      if (row.payload_json) {
        try {
          payload = JSON.parse(String(row.payload_json));
        } catch {
          payload = undefined;
        }
      }
      broadcast({ action, at, payload });
    }
    if (Math.random() < 0.05) {
      await client.execute({
        sql: "DELETE FROM live_events WHERE created_at < ?",
        args: [Date.now() - KEEP_MS],
      });
    }
  } catch {
    /* transient DB/poll error — retry on next tick */
  } finally {
    polling = false;
  }
}

export async function startLiveEvents(): Promise<void> {
  if (started) return;
  started = true;
  try {
    const result = await client.execute("SELECT COALESCE(MAX(id), 0) AS maxId FROM live_events");
    lastId = Number(result.rows[0]?.maxId || 0);
  } catch {
    lastId = 0;
  }
  timer = setInterval(() => {
    void poll();
  }, POLL_MS);
  if (typeof timer.unref === "function") timer.unref();
}

/** Attaches a Server-Sent Events client to the live stream. */
export function attachLiveClient(req: Request, res: Response): void {
  if (clients.size >= MAX_CLIENTS) {
    res.status(503).json({ error: "Live updates are busy right now. Please retry." });
    return;
  }
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write("retry: 3000\n\n");
  res.write(`event: ready\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);
  clients.add(res);

  let heartbeat: NodeJS.Timeout | null = null;
  const cleanup = () => {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    clients.delete(res);
    try {
      res.end();
    } catch {
      /* socket already gone */
    }
  };

  heartbeat = setInterval(() => {
    try {
      res.write(": keep-alive\n\n");
    } catch {
      cleanup();
    }
  }, 25_000);
  if (typeof heartbeat.unref === "function") heartbeat.unref();

  req.on("close", cleanup);
  req.on("error", cleanup);
}

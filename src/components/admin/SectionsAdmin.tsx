import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  LayoutGrid,
  Pencil,
  Plus,
  RefreshCw,
  Rows3,
  Trash2,
  X,
} from 'lucide-react';
import { adminApi, type ContentItem } from './adminApi';
import {
  Btn,
  ConfirmDialog,
  EmptyState,
  Field,
  ImageUploader,
  Modal,
  StatusPill,
  Toggle,
  inputClass,
  useLiveRefresh,
  useToast,
  ToastView,
} from './AdminUI';

interface SectionItem {
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  link: string;
  price: number;
  discountPercent: number;
}

interface SectionDraft {
  id: string;
  title: string;
  subtitle: string;
  placement: 'above_banner' | 'below_banner';
  layout: 'grid' | 'row';
  columns: number;
  bgColor: string;
  bgGradient: string;
  cardBorderColor: string;
  cardBorderWidth: number;
  cardBgColor: string;
  cardRadius: number;
  items: SectionItem[];
}

const GRADIENT_PRESETS: Array<{ label: string; value: string }> = [
  { label: 'None (use solid colour)', value: '' },
  { label: 'Warm sunset', value: 'from-[#fff1f2] via-[#fef3c7] to-[#ffedd5]' },
  { label: 'Cool sky', value: 'from-[#eff6ff] via-[#e0f2fe] to-[#ecfeff]' },
  { label: 'Emerald fresh', value: 'from-[#ecfdf5] via-[#d1fae5] to-[#f0fdf4]' },
  { label: 'Rose festive', value: 'from-[#fdf2f8] via-[#fce7f3] to-[#fef2f2]' },
  { label: 'Royal night', value: 'from-[#0f172a] via-[#1e293b] to-[#334155]' },
  { label: 'Saffron gold', value: 'from-[#fffbeb] via-[#fef3c7] to-[#fde68a]' },
];

export const gradientToCss = (value: string, fallback = '#ffffff'): string => {
  const hexes = String(value || '').match(/#[0-9a-fA-F]{3,8}/g);
  if (hexes && hexes.length >= 2) return `linear-gradient(135deg, ${hexes.join(', ')})`;
  return fallback;
};

const cleanId = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

const emptyItem = (): SectionItem => ({
  title: '',
  subtitle: '',
  badge: '',
  image: '',
  link: '',
  price: 0,
  discountPercent: 0,
});

const emptyDraft = (): SectionDraft => ({
  id: '',
  title: '',
  subtitle: '',
  placement: 'below_banner',
  layout: 'grid',
  columns: 4,
  bgColor: '#ffffff',
  bgGradient: '',
  cardBorderColor: '#e2e8f0',
  cardBorderWidth: 1,
  cardBgColor: '#ffffff',
  cardRadius: 18,
  items: [],
});

const toDraft = (item: ContentItem): SectionDraft => ({
  id: String(item.id || ''),
  title: String(item.title || ''),
  subtitle: String(item.subtitle || ''),
  placement: item.placement === 'above_banner' ? 'above_banner' : 'below_banner',
  layout: item.layout === 'row' ? 'row' : 'grid',
  columns: Math.min(6, Math.max(1, Number(item.columns) || 4)),
  bgColor: String(item.bgColor || '#ffffff'),
  bgGradient: String(item.bgGradient || ''),
  cardBorderColor: String(item.cardBorderColor || '#e2e8f0'),
  cardBorderWidth: Math.max(0, Number(item.cardBorderWidth) || 1),
  cardBgColor: String(item.cardBgColor || '#ffffff'),
  cardRadius: Math.max(0, Number(item.cardRadius) || 18),
  items: Array.isArray(item.items)
    ? (item.items as Array<Record<string, unknown>>).map((entry) => ({
        title: String(entry.title || ''),
        subtitle: String(entry.subtitle || ''),
        badge: String(entry.badge || ''),
        image: String(entry.image || ''),
        link: String(entry.link || ''),
        price: Number(entry.price) || 0,
        discountPercent: Number(entry.discountPercent) || 0,
      }))
    : [],
});

const SECTION_PRESETS: Array<{ label: string; draft: Partial<SectionDraft> }> = [
  { label: '🔥 Top Deals for Men', draft: { title: 'Top Deals for Men', subtitle: 'Min. 60% off on men\'s fashion', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#fff7ed' } },
  { label: '💃 Top Deals for Women', draft: { title: 'Top Deals for Women', subtitle: 'Min. 60% off on women\'s fashion', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#fdf2f8' } },
  { label: '🧥 Winter Fashion Essentials', draft: { title: 'Winter Fashion Essentials', subtitle: 'Stay warm, stay stylish', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#eff6ff' } },
  { label: '✨ Elegant Styles for Her', draft: { title: 'Elegant Styles for Her', subtitle: 'Ethnic & party wear picks', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#fdf2f8' } },
  { label: '🪔 Festive Deals for Him', draft: { title: 'Festive Deals for Him', subtitle: 'Kurta, shirts & more', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#fffbeb' } },
  { label: '👟 Cool Kicks (Footwear)', draft: { title: 'Cool Kicks', subtitle: 'Sneakers, sandals & slippers', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#ecfeff' } },
  { label: "🧒 Fit for the Lil' Ones", draft: { title: "Fit for the Lil' Ones", subtitle: 'Kids fashion & essentials', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#fefce8' } },
  { label: '🏬 Explore Stores', draft: { title: 'Explore Stores', subtitle: 'Shop by store & collection', placement: 'below_banner', layout: 'grid', columns: 3, bgColor: '#f8fafc' } },
  { label: '💸 Price Drops Under ₹299', draft: { title: 'Price Drops Under ₹299', subtitle: 'Steal deals under ₹299', placement: 'below_banner', layout: 'row', columns: 4, bgColor: '#fff1f2' } },
  { label: '💸 Price Drops Under ₹399', draft: { title: 'Price Drops Under ₹399', subtitle: 'Steal deals under ₹399', placement: 'below_banner', layout: 'row', columns: 4, bgColor: '#fff1f2' } },
  { label: '💸 Price Drops Under ₹499', draft: { title: 'Price Drops Under ₹499', subtitle: 'Steal deals under ₹499', placement: 'below_banner', layout: 'row', columns: 4, bgColor: '#fff1f2' } },
  { label: '💸 Price Drops Under ₹599', draft: { title: 'Price Drops Under ₹599', subtitle: 'Steal deals under ₹599', placement: 'below_banner', layout: 'row', columns: 4, bgColor: '#fff1f2' } },
  { label: '🎨 Shop with Vibe', draft: { title: 'Shop with Vibe', subtitle: 'Pick your mood', placement: 'below_banner', layout: 'row', columns: 4, bgColor: '#f5f3ff' } },
  { label: '🏷️ Iconic Brands', draft: { title: 'Iconic Brands', subtitle: 'Top brands, top offers', placement: 'below_banner', layout: 'grid', columns: 4, bgColor: '#ffffff' } },
];

export const SectionsAdmin: React.FC = () => {
  const { toast, notify } = useToast();
  const [sections, setSections] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SectionDraft>(emptyDraft());
  const [draftActive, setDraftActive] = useState(true);
  const [draftOrder, setDraftOrder] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<ContentItem | null>(null);
  const [presetLabel, setPresetLabel] = useState('');

  const ordered = useMemo(
    () => [...sections].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.id).localeCompare(String(b.id))),
    [sections],
  );

  const maxOrder = () => ordered.reduce((max, item) => Math.max(max, Number(item.sortOrder) || 0), -1);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await adminApi.content();
      setSections(data.content.sections || []);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('401')) {
        notify(error instanceof Error ? error.message : 'Could not load sections.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLiveRefresh(() => load(true));

  const applyPreset = (label: string) => {
    const preset = SECTION_PRESETS.find((entry) => entry.label === label);
    if (!preset) return;
    setEditingId(null);
    setDraft({ ...emptyDraft(), ...preset.draft });
    setDraftActive(true);
    setDraftOrder(String(maxOrder() + 1));
    setPresetLabel('');
    setEditorOpen(true);
  };

  const openCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setDraftActive(true);
    setDraftOrder(String(maxOrder() + 1));
    setEditorOpen(true);
  };

  const openEdit = (item: ContentItem) => {
    setEditingId(String(item.id));
    setDraft(toDraft(item));
    setDraftActive(item.isActive !== false);
    setDraftOrder(String(item.sortOrder ?? 0));
    setEditorOpen(true);
  };

  const setField = <K extends keyof SectionDraft>(key: K, value: SectionDraft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const updateItem = (index: number, patch: Partial<SectionItem>) =>
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((entry, position) => (position === index ? { ...entry, ...patch } : entry)),
    }));

  const saveItem = async () => {
    const title = draft.title.trim();
    if (!title) return notify('Section title is required.', 'error');
    const id = editingId || cleanId(draft.id || title);
    if (!id) return notify('Section ID is required.', 'error');
    const items = draft.items
      .filter((entry) => entry.title.trim() || entry.image)
      .slice(0, 30)
      .map((entry) => ({
        title: entry.title.trim(),
        subtitle: entry.subtitle.trim(),
        badge: entry.badge.trim(),
        image: entry.image,
        link: entry.link.trim(),
        price: Math.max(0, Number(entry.price) || 0),
        discountPercent: Math.min(100, Math.max(0, Number(entry.discountPercent) || 0)),
      }));
    const payload = {
      id,
      title,
      subtitle: draft.subtitle.trim(),
      placement: draft.placement,
      layout: draft.layout,
      columns: Math.min(6, Math.max(1, Number(draft.columns) || 4)),
      bgColor: draft.bgColor,
      bgGradient: draft.bgGradient,
      cardBorderColor: draft.cardBorderColor,
      cardBorderWidth: Math.max(0, Number(draft.cardBorderWidth) || 0),
      cardBgColor: draft.cardBgColor,
      cardRadius: Math.max(0, Number(draft.cardRadius) || 0),
      items,
    };
    setBusy(true);
    try {
      const body = { data: payload, isActive: draftActive, sortOrder: Number(draftOrder) || 0 };
      if (editingId) {
        await adminApi.updateContent('sections', editingId, body);
        notify('Section updated.');
      } else {
        await adminApi.createContent('sections', body);
        notify('Section added.');
      }
      setEditorOpen(false);
      await load(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save section.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (item: ContentItem) => {
    setSections((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, isActive: !entry.isActive } : entry)),
    );
    try {
      await adminApi.updateContent('sections', String(item.id), {
        data: { ...toDraft(item) },
        isActive: item.isActive === false,
        sortOrder: Number(item.sortOrder) || 0,
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update visibility.', 'error');
      await load(true);
    }
  };

  const move = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= ordered.length) return;
    const current = ordered[index];
    const swap = ordered[targetIndex];
    const currentOrder = Number(current.sortOrder) || 0;
    const swapOrder = Number(swap.sortOrder) || 0;
    setSections(
      ordered.map((entry, position) => {
        if (position === index) return { ...entry, sortOrder: swapOrder };
        if (position === targetIndex) return { ...entry, sortOrder: currentOrder };
        return entry;
      }),
    );
    try {
      await Promise.all([
        adminApi.updateContent('sections', String(current.id), {
          data: { ...toDraft(current) },
          isActive: current.isActive !== false,
          sortOrder: swapOrder,
        }),
        adminApi.updateContent('sections', String(swap.id), {
          data: { ...toDraft(swap) },
          isActive: swap.isActive !== false,
          sortOrder: currentOrder,
        }),
      ]);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not reorder.', 'error');
      await load(true);
    }
  };

  const removeItem = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setSections((prev) => prev.filter((item) => item.id !== target.id));
    try {
      await adminApi.deleteContent('sections', String(target.id));
      notify('Section deleted.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not delete section.', 'error');
      await load(true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-slate-900">Dynamic page sections</h2>
          <p className="text-xs text-slate-500">
            Build full-width rows above or below the hero banner. Backgrounds, card borders and radius per section.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="outline" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Btn>
          <select
            value={presetLabel}
            onChange={(event) => applyPreset(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
            title="Quick-create a ready section"
          >
            <option value="">Quick add preset…</option>
            {SECTION_PRESETS.map((preset) => (
              <option key={preset.label} value={preset.label}>
                {preset.label}
              </option>
            ))}
          </select>
          <Btn size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> Add section
          </Btn>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-20 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : ordered.length === 0 ? (
        <EmptyState
          title="No dynamic sections yet"
          hint="Add a section, then add items (cards) inside it. Deleting items collapses the grid cleanly — no empty gaps."
          action={
            <Btn size="sm" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Add section
            </Btn>
          }
        />
      ) : (
        <div className="space-y-2">
          {ordered.map((item, index) => {
            const items = Array.isArray(item.items) ? item.items.length : 0;
            const background = item.bgGradient ? gradientToCss(String(item.bgGradient), String(item.bgColor || '#ffffff')) : String(item.bgColor || '#ffffff');
            return (
              <div key={String(item.id)} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center gap-3 p-3">
                  <span
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500"
                    style={{ background }}
                  >
                    {item.layout === 'row' ? <Rows3 className="h-5 w-5" /> : <LayoutGrid className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-slate-900">{String(item.title || 'Untitled section')}</p>
                    <p className="truncate text-[11px] font-semibold text-slate-500">
                      {String(item.subtitle || 'No subtitle')} · {items} item{items === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill
                      label={item.placement === 'above_banner' ? 'Above banner' : 'Below banner'}
                      tone={item.placement === 'above_banner' ? 'amber' : 'blue'}
                    />
                    <StatusPill label={item.layout === 'row' ? 'Row' : `Grid · ${Number(item.columns) || 4}`} tone="slate" />
                    {item.isActive === false && <StatusPill label="Hidden" tone="rose" />}
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === ordered.length - 1}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(item)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                      title={item.isActive === false ? 'Show section' : 'Hide section'}
                    >
                      {item.isActive === false ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      title="Edit section"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete section"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Edit section' : 'Add section'}
        wide
        footer={
          <>
            <Btn variant="outline" size="sm" onClick={() => setEditorOpen(false)} disabled={busy}>
              Cancel
            </Btn>
            <Btn size="sm" onClick={saveItem} loading={busy}>
              {editingId ? 'Save changes' : 'Add section'}
            </Btn>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Section title">
            <input value={draft.title} onChange={(e) => setField('title', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Section ID" hint="Leave blank to auto-generate.">
            <input
              value={draft.id}
              onChange={(e) => setField('id', e.target.value)}
              className={inputClass}
              disabled={Boolean(editingId)}
            />
          </Field>
          <Field label="Subtitle / offer line" className="sm:col-span-2">
            <input value={draft.subtitle} onChange={(e) => setField('subtitle', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Placement">
            <select
              value={draft.placement}
              onChange={(e) => setField('placement', e.target.value as SectionDraft['placement'])}
              className={inputClass}
            >
              <option value="above_banner">Above hero banner</option>
              <option value="below_banner">Below hero banner</option>
            </select>
          </Field>
          <Field label="Layout">
            <select
              value={draft.layout}
              onChange={(e) => setField('layout', e.target.value as SectionDraft['layout'])}
              className={inputClass}
            >
              <option value="grid">Responsive grid</option>
              <option value="row">Single row scroll</option>
            </select>
          </Field>
          <Field label="Columns (desktop)" hint="Mobile always adapts automatically.">
            <input
              type="number"
              min={1}
              max={6}
              value={draft.columns}
              onChange={(e) => setField('columns', Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Card radius (px)">
            <input
              type="number"
              min={0}
              max={40}
              value={draft.cardRadius}
              onChange={(e) => setField('cardRadius', Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Background gradient" hint="Optional — overrides solid colour.">
            <select value={draft.bgGradient} onChange={(e) => setField('bgGradient', e.target.value)} className={inputClass}>
              {GRADIENT_PRESETS.map((preset) => (
                <option key={preset.value || 'none'} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Background solid colour">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.bgColor || '#ffffff'}
                onChange={(e) => setField('bgColor', e.target.value)}
                className="h-9 w-14 rounded-lg border border-slate-300"
              />
              <input value={draft.bgColor} onChange={(e) => setField('bgColor', e.target.value)} className={inputClass} />
            </div>
          </Field>
          <Field label="Card border colour">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.cardBorderColor || '#e2e8f0'}
                onChange={(e) => setField('cardBorderColor', e.target.value)}
                className="h-9 w-14 rounded-lg border border-slate-300"
              />
              <input
                value={draft.cardBorderColor}
                onChange={(e) => setField('cardBorderColor', e.target.value)}
                className={inputClass}
              />
            </div>
          </Field>
          <Field label="Card border width (px)">
            <input
              type="number"
              min={0}
              max={12}
              value={draft.cardBorderWidth}
              onChange={(e) => setField('cardBorderWidth', Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Card background colour">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={draft.cardBgColor || '#ffffff'}
                onChange={(e) => setField('cardBgColor', e.target.value)}
                className="h-9 w-14 rounded-lg border border-slate-300"
              />
              <input
                value={draft.cardBgColor}
                onChange={(e) => setField('cardBgColor', e.target.value)}
                className={inputClass}
              />
            </div>
          </Field>
          <div className="flex items-end">
            <Toggle checked={draftActive} onChange={setDraftActive} label="Visible on storefront" />
          </div>
          <Field label="Sort order">
            <input type="number" value={draftOrder} onChange={(e) => setDraftOrder(e.target.value)} className={inputClass} />
          </Field>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200 p-3" style={{ background: draft.bgGradient ? gradientToCss(draft.bgGradient, draft.bgColor) : draft.bgColor }}>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">Live preview</h3>
            <span className="text-[10px] font-bold text-slate-500">{draft.items.length} items</span>
          </div>
          <div
            className="mt-2 grid gap-2"
            style={{ gridTemplateColumns: `repeat(${Math.min(6, Math.max(1, draft.layout === 'row' ? draft.items.length || 1 : draft.columns))}, minmax(0, 1fr))` }}
          >
            {(draft.items.length > 0 ? draft.items : [emptyItem()]).map((entry, index) => (
              <div
                key={index}
                className="overflow-hidden border"
                style={{
                  borderColor: draft.cardBorderColor,
                  borderWidth: draft.cardBorderWidth,
                  background: draft.cardBgColor,
                  borderRadius: draft.cardRadius,
                }}
              >
                <div className="flex aspect-square items-center justify-center bg-slate-100 text-slate-300">
                  {entry.image ? (
                    <img src={entry.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ImagePlus className="h-5 w-5" />
                  )}
                </div>
                <div className="space-y-0.5 p-2">
                  <p className="truncate text-[11px] font-bold text-slate-900">{entry.title || 'Card title'}</p>
                  <p className="truncate text-[10px] text-slate-500">
                    {entry.price > 0 ? `₹${entry.price}` : entry.subtitle || 'Subtitle'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">Cards in this section</h3>
              <p className="text-[11px] text-slate-500">
                Add row = new card. Delete a card and the grid collapses cleanly — no empty gaps.
              </p>
            </div>
            <Btn variant="outline" size="sm" onClick={() => setField('items', [...draft.items, emptyItem()])}>
              <Plus className="w-3.5 h-3.5" /> Add row
            </Btn>
          </div>
          {draft.items.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-xs font-semibold text-slate-400">
              No cards yet. Click “Add row”.
            </p>
          ) : (
            <div className="space-y-2">
              {draft.items.map((entry, index) => (
                <div key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">Card {index + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setField(
                          'items',
                          draft.items.filter((_, position) => position !== index),
                        )
                      }
                      className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove card"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Title">
                      <input value={entry.title} onChange={(e) => updateItem(index, { title: e.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Subtitle">
                      <input
                        value={entry.subtitle}
                        onChange={(e) => updateItem(index, { subtitle: e.target.value })}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Badge">
                      <input value={entry.badge} onChange={(e) => updateItem(index, { badge: e.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Link (product id or URL)">
                      <input value={entry.link} onChange={(e) => updateItem(index, { link: e.target.value })} className={inputClass} />
                    </Field>
                    <Field label="Price (₹)">
                      <input
                        type="number"
                        value={entry.price}
                        onChange={(e) => updateItem(index, { price: Number(e.target.value) })}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Discount %">
                      <input
                        type="number"
                        value={entry.discountPercent}
                        onChange={(e) => updateItem(index, { discountPercent: Number(e.target.value) })}
                        className={inputClass}
                      />
                    </Field>
                  </div>
                  <div className="mt-2">
                    <ImageUploader
                      value={entry.image}
                      onChange={(url) => updateItem(index, { image: url })}
                      folder="sections"
                      label="Card image"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete section?"
        message={`${String(deleteTarget?.title || 'This section')} aur uske saare cards storefront se hat jayenge.`}
        confirmText="Delete section"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={removeItem}
      />

      <ToastView toast={toast} />
    </div>
  );
};

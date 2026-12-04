import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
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

interface LinkedProduct {
  title: string;
  price: number;
  discountPercent: number;
  image: string;
  link: string;
}

interface LookDraft {
  id: string;
  name: string;
  subtitle: string;
  image: string;
  targetProductId: string;
  categoryId: string;
  sequence: string;
  linkedProducts: LinkedProduct[];
}

const cleanId = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

const emptyLinked = (): LinkedProduct => ({ title: '', price: 0, discountPercent: 0, image: '', link: '' });

const emptyDraft = (sequence: string): LookDraft => ({
  id: '',
  name: '',
  subtitle: '',
  image: '',
  targetProductId: '',
  categoryId: '',
  sequence,
  linkedProducts: [],
});

const toDraft = (item: ContentItem): LookDraft => ({
  id: String(item.id || ''),
  name: String(item.name || ''),
  subtitle: String(item.subtitle || ''),
  image: String(item.image || ''),
  targetProductId: String(item.targetProductId || ''),
  categoryId: String(item.categoryId || ''),
  sequence: String(item.sequence || ''),
  linkedProducts: Array.isArray(item.linkedProducts)
    ? (item.linkedProducts as Array<Record<string, unknown>>).map((entry) => ({
        title: String(entry.title || ''),
        price: Number(entry.price) || 0,
        discountPercent: Number(entry.discountPercent) || 0,
        image: String(entry.image || ''),
        link: String(entry.link || ''),
      }))
    : [],
});

export const LooksAdmin: React.FC = () => {
  const { toast, notify } = useToast();
  const [looks, setLooks] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<LookDraft>(emptyDraft(''));
  const [draftActive, setDraftActive] = useState(true);
  const [draftOrder, setDraftOrder] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<ContentItem | null>(null);
  const [preview, setPreview] = useState<ContentItem | null>(null);

  const ordered = useMemo(
    () => [...looks].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.id).localeCompare(String(b.id))),
    [looks],
  );

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await adminApi.content();
      setLooks(data.content.looks || []);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('401')) {
        notify(error instanceof Error ? error.message : 'Could not load looks.', 'error');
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

  const nextSequence = () => {
    const used = new Set(ordered.map((item) => String(item.sequence || '')));
    for (let index = 1; index <= 20; index += 1) {
      const candidate = String(index).padStart(2, '0');
      if (!used.has(candidate)) return candidate;
    }
    return String(ordered.length + 1).padStart(2, '0');
  };

  const openCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft(nextSequence()));
    setDraftActive(true);
    setDraftOrder(String(ordersMax() + 1));
    setEditorOpen(true);
  };

  const ordersMax = () => ordered.reduce((max, item) => Math.max(max, Number(item.sortOrder) || 0), -1);

  const openEdit = (item: ContentItem) => {
    setEditingId(String(item.id));
    setDraft(toDraft(item));
    setDraftActive(item.isActive !== false);
    setDraftOrder(String(item.sortOrder ?? 0));
    setEditorOpen(true);
  };

  const setField = <K extends keyof LookDraft>(key: K, value: LookDraft[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  const updateLinked = (index: number, patch: Partial<LinkedProduct>) =>
    setDraft((prev) => ({
      ...prev,
      linkedProducts: prev.linkedProducts.map((entry, position) =>
        position === index ? { ...entry, ...patch } : entry,
      ),
    }));

  const saveItem = async () => {
    const name = draft.name.trim();
    if (!name) return notify('Look name is required.', 'error');
    const id = editingId || cleanId(draft.id || name);
    if (!id) return notify('Look ID is required.', 'error');
    const linkedProducts = draft.linkedProducts
      .filter((entry) => entry.title.trim() || entry.image)
      .slice(0, 20)
      .map((entry) => ({
        title: entry.title.trim(),
        price: Math.max(0, Number(entry.price) || 0),
        discountPercent: Math.min(100, Math.max(0, Number(entry.discountPercent) || 0)),
        image: entry.image,
        link: entry.link.trim(),
      }));
    const payload = {
      id,
      name,
      subtitle: draft.subtitle.trim(),
      image: draft.image,
      targetProductId: draft.targetProductId.trim(),
      categoryId: draft.categoryId.trim(),
      sequence: draft.sequence.trim(),
      linkedProducts,
    };
    setBusy(true);
    try {
      const body = { data: payload, isActive: draftActive, sortOrder: Number(draftOrder) || 0 };
      if (editingId) {
        await adminApi.updateContent('looks', editingId, body);
        notify('Look updated.');
      } else {
        await adminApi.createContent('looks', body);
        notify('Look added.');
      }
      setEditorOpen(false);
      await load(true);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save look.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (item: ContentItem) => {
    setLooks((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, isActive: !entry.isActive } : entry)),
    );
    try {
      await adminApi.updateContent('looks', String(item.id), {
        data: {
          id: item.id,
          name: item.name,
          subtitle: item.subtitle,
          image: item.image,
          targetProductId: item.targetProductId,
          categoryId: item.categoryId,
          sequence: item.sequence,
          linkedProducts: item.linkedProducts,
        },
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
    const next = ordered.map((entry, position) => {
      if (position === index) return { ...entry, sortOrder: swapOrder };
      if (position === targetIndex) return { ...entry, sortOrder: currentOrder };
      return entry;
    });
    setLooks(next);
    try {
      await Promise.all([
        adminApi.updateContent('looks', String(current.id), {
          data: { ...toDraft(current) },
          isActive: current.isActive !== false,
          sortOrder: swapOrder,
        }),
        adminApi.updateContent('looks', String(swap.id), {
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
    setLooks((prev) => prev.filter((item) => item.id !== target.id));
    try {
      await adminApi.deleteContent('looks', String(target.id));
      notify('Look deleted.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not delete look.', 'error');
      await load(true);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-slate-900">Hero Lookbook · Looks 01–20</h2>
          <p className="text-xs text-slate-500">
            Model looks with shoppable products. PNG cutouts auto-fit to the same card height — no layout breaks.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="outline" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Btn>
          <Btn size="sm" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" /> Add look
          </Btn>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="h-64 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : ordered.length === 0 ? (
        <EmptyState
          title="No looks yet"
          hint="Add your first look — upload a PNG, add the caption and pin linked products."
          action={
            <Btn size="sm" onClick={openCreate}>
              <Plus className="w-3.5 h-3.5" /> Add look
            </Btn>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {ordered.map((item, index) => {
            const linked = Array.isArray(item.linkedProducts) ? item.linkedProducts.length : 0;
            return (
              <div
                key={String(item.id)}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => setPreview(item)}
                  className="relative block w-full cursor-zoom-in bg-gradient-to-br from-slate-100 to-slate-200"
                  style={{ aspectRatio: '3 / 4' }}
                  title="Open preview"
                >
                  {item.image ? (
                    <img
                      src={String(item.image)}
                      alt={String(item.name || 'Look')}
                      className="absolute inset-0 h-full w-full object-contain p-2"
                    />
                  ) : (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs font-bold text-slate-400">
                      <ImagePlus className="h-6 w-6" />
                      No image
                    </span>
                  )}
                  <span className="absolute left-2 top-2 rounded-full bg-slate-950/80 px-2 py-0.5 text-[10px] font-black tracking-widest text-white">
                    LOOK {String(item.sequence || String(index + 1).padStart(2, '0'))}
                  </span>
                  {item.isActive === false && (
                    <span className="absolute right-2 top-2 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">
                      HIDDEN
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/70 to-transparent px-3 pb-2 pt-8 text-left">
                    <span className="block truncate text-sm font-black text-white">{String(item.name || 'Untitled')}</span>
                    {item.subtitle ? (
                      <span className="block truncate text-[11px] font-semibold text-white/75">{String(item.subtitle)}</span>
                    ) : null}
                  </span>
                </button>
                <div className="flex items-center justify-between gap-1 border-t border-slate-100 px-2 py-1.5">
                  <StatusPill label={linked > 0 ? `${linked} product${linked > 1 ? 's' : ''}` : 'No products'} tone={linked > 0 ? 'blue' : 'slate'} />
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={index === ordered.length - 1}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(item)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                      title={item.isActive === false ? 'Show look' : 'Hide look'}
                    >
                      {item.isActive === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      title="Edit look"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete look"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
        title={editingId ? 'Edit look' : 'Add look'}
        wide
        footer={
          <>
            <Btn variant="outline" size="sm" onClick={() => setEditorOpen(false)} disabled={busy}>
              Cancel
            </Btn>
            <Btn size="sm" onClick={saveItem} loading={busy}>
              {editingId ? 'Save changes' : 'Add look'}
            </Btn>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <ImageUploader
              value={draft.image}
              onChange={(url) => setField('image', url)}
              folder="looks"
              label="Look image (PNG cutout recommended)"
              hint="Transparent PNG best results deta hai. Card me object-contain se auto-fit hota hai."
            />
          </div>
          <Field label="Look name" hint="e.g. BLUE, PINK, FESTIVE">
            <input value={draft.name} onChange={(e) => setField('name', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Look ID" hint="Used in the storefront. Leave blank to auto-generate.">
            <input
              value={draft.id}
              onChange={(e) => setField('id', e.target.value)}
              className={inputClass}
              disabled={Boolean(editingId)}
            />
          </Field>
          <Field label="Caption / subtitle">
            <input value={draft.subtitle} onChange={(e) => setField('subtitle', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Sequence" hint='Badge text, e.g. "01" to "20"'>
            <input value={draft.sequence} onChange={(e) => setField('sequence', e.target.value)} className={inputClass} />
          </Field>
          <Field label="Open product ID (tap on look)">
            <input
              value={draft.targetProductId}
              onChange={(e) => setField('targetProductId', e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Fallback category ID">
            <input
              value={draft.categoryId}
              onChange={(e) => setField('categoryId', e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Toggle checked={draftActive} onChange={setDraftActive} label="Visible on storefront" />
          </div>
          <Field label="Sort order" className="sm:col-span-2" hint="Lower numbers appear first.">
            <input
              type="number"
              value={draftOrder}
              onChange={(e) => setDraftOrder(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="mt-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-black text-slate-900">Linked products</h3>
              <p className="text-[11px] text-slate-500">Shoppable chips shown on this look: title, price, discount, image, link.</p>
            </div>
            <Btn
              variant="outline"
              size="sm"
              onClick={() => setField('linkedProducts', [...draft.linkedProducts, emptyLinked()])}
            >
              <Plus className="w-3.5 h-3.5" /> Add product
            </Btn>
          </div>
          {draft.linkedProducts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-white px-3 py-4 text-center text-xs font-semibold text-slate-400">
              No linked products yet.
            </p>
          ) : (
            <div className="space-y-3">
              {draft.linkedProducts.map((entry, index) => (
                <div key={index} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Product {index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setField(
                          'linkedProducts',
                          draft.linkedProducts.filter((_, position) => position !== index),
                        )
                      }
                      className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Remove product"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Title">
                      <input
                        value={entry.title}
                        onChange={(e) => updateLinked(index, { title: e.target.value })}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Link (product id or URL)">
                      <input
                        value={entry.link}
                        onChange={(e) => updateLinked(index, { link: e.target.value })}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Price (₹)">
                      <input
                        type="number"
                        value={entry.price}
                        onChange={(e) => updateLinked(index, { price: Number(e.target.value) })}
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Discount %">
                      <input
                        type="number"
                        value={entry.discountPercent}
                        onChange={(e) => updateLinked(index, { discountPercent: Number(e.target.value) })}
                        className={inputClass}
                      />
                    </Field>
                  </div>
                  <div className="mt-2">
                    <ImageUploader
                      value={entry.image}
                      onChange={(url) => updateLinked(index, { image: url })}
                      folder="looks/products"
                      label="Product image"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview ? `Look ${preview.sequence || ''} · ${String(preview.name || '')}` : 'Look preview'}
        wide
      >
        {preview && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200" style={{ aspectRatio: '3 / 4' }}>
              {preview.image ? (
                <img src={String(preview.image)} alt="Look" className="absolute inset-0 h-full w-full object-contain p-3" />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-400">
                  No image
                </span>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-sm font-black text-slate-900">{String(preview.name || 'Untitled')}</p>
              <p className="text-xs text-slate-500">{String(preview.subtitle || '—')}</p>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-[11px] font-semibold text-slate-600">
                Sequence: <b>{String(preview.sequence || '—')}</b> · Sort: <b>{String(preview.sortOrder ?? 0)}</b>
              </div>
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Linked products</p>
              {Array.isArray(preview.linkedProducts) && preview.linkedProducts.length > 0 ? (
                <ul className="space-y-1.5">
                  {(preview.linkedProducts as Array<Record<string, unknown>>).map((entry, index) => (
                    <li key={index} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
                      {entry.image ? (
                        <img src={String(entry.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-slate-900">{String(entry.title || 'Product')}</p>
                        <p className="text-[11px] text-slate-500">
                          ₹{Number(entry.price) || 0}
                          {Number(entry.discountPercent) > 0 ? ` · ${Number(entry.discountPercent)}% off` : ''}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">No linked products.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete look?"
        message={`${String(deleteTarget?.name || 'This look')} storefront se hat jayega. Ye action undo nahi hoga.`}
        confirmText="Delete look"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={removeItem}
      />

      <ToastView toast={toast} />
    </div>
  );
};

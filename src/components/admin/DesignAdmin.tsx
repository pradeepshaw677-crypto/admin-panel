import React, { useEffect, useState } from 'react';
import { Paintbrush, RefreshCw, Save, Sparkles } from 'lucide-react';
import { adminApi, type SiteSettings } from './adminApi';
import { Btn, Field, Toggle, inputClass, useLiveRefresh, useToast, ToastView } from './AdminUI';

type DesignForm = Pick<
  SiteSettings,
  | 'cardBorderColor'
  | 'cardBorderWidth'
  | 'cardRadius'
  | 'cardBorderStyle'
  | 'cardGlowColor'
  | 'cardGlowStrength'
  | 'cardHoverLift'
  | 'cardBgColor'
  | 'cardTextColor'
  | 'popupEnabled'
  | 'popupCode'
  | 'popupHeadline'
  | 'popupSubtext'
  | 'popupMinOrder'
  | 'popupBgColor'
  | 'popupAccentColor'
  | 'popupTextColor'
  | 'announcement'
>;

const DEFAULTS: DesignForm = {
  cardBorderColor: '#e2e8f0',
  cardBorderWidth: 1,
  cardRadius: 22,
  cardBorderStyle: 'solid',
  cardGlowColor: '#f59e0b',
  cardGlowStrength: 0,
  cardHoverLift: 4,
  cardBgColor: '#ffffff',
  cardTextColor: '#0f172a',
  popupEnabled: true,
  popupCode: 'FASHION20',
  popupHeadline: 'Festive Fashion Sale',
  popupSubtext: 'Extra 20% OFF on fashion & footwear',
  popupMinOrder: 499,
  popupBgColor: '#0f172a',
  popupAccentColor: '#fbbf24',
  popupTextColor: '#ffffff',
  announcement: '',
};

const BORDER_STYLES: Array<{ value: string; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'dashed', label: 'Dashed' },
  { value: 'dotted', label: 'Dotted' },
  { value: 'gradient', label: 'Gradient border' },
  { value: 'glow', label: 'Glow' },
];

const pickDesign = (settings: SiteSettings): DesignForm => ({
  cardBorderColor: settings.cardBorderColor ?? DEFAULTS.cardBorderColor,
  cardBorderWidth: Number(settings.cardBorderWidth ?? DEFAULTS.cardBorderWidth),
  cardRadius: Number(settings.cardRadius ?? DEFAULTS.cardRadius),
  cardBorderStyle: settings.cardBorderStyle ?? DEFAULTS.cardBorderStyle,
  cardGlowColor: settings.cardGlowColor ?? DEFAULTS.cardGlowColor,
  cardGlowStrength: Number(settings.cardGlowStrength ?? DEFAULTS.cardGlowStrength),
  cardHoverLift: Number(settings.cardHoverLift ?? DEFAULTS.cardHoverLift),
  cardBgColor: settings.cardBgColor ?? DEFAULTS.cardBgColor,
  cardTextColor: settings.cardTextColor ?? DEFAULTS.cardTextColor,
  popupEnabled: settings.popupEnabled ?? DEFAULTS.popupEnabled,
  popupCode: settings.popupCode ?? DEFAULTS.popupCode,
  popupHeadline: settings.popupHeadline ?? DEFAULTS.popupHeadline,
  popupSubtext: settings.popupSubtext ?? DEFAULTS.popupSubtext,
  popupMinOrder: Number(settings.popupMinOrder ?? DEFAULTS.popupMinOrder),
  popupBgColor: settings.popupBgColor ?? DEFAULTS.popupBgColor,
  popupAccentColor: settings.popupAccentColor ?? DEFAULTS.popupAccentColor,
  popupTextColor: settings.popupTextColor ?? DEFAULTS.popupTextColor,
  announcement: settings.announcement ?? '',
});

const ColorField: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({
  label,
  value,
  onChange,
}) => (
  <Field label={label}>
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={value || '#000000'}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-14 cursor-pointer rounded-lg border border-slate-300"
      />
      <input value={value} onChange={(e) => onChange(e.target.value)} className={inputClass} />
    </div>
  </Field>
);

export const DesignAdmin: React.FC = () => {
  const { toast, notify } = useToast();
  const [form, setForm] = useState<DesignForm>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await adminApi.settings();
      setForm(pickDesign(data.settings));
      setDirty(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load design settings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live-sync if another admin tab changes design (never clobber unsaved edits).
  useLiveRefresh(() => load(true), !dirty);

  const set = <K extends keyof DesignForm>(key: K, value: DesignForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        ...form,
        cardBorderWidth: Math.max(0, Math.min(12, Number(form.cardBorderWidth) || 0)),
        cardRadius: Math.max(0, Math.min(48, Number(form.cardRadius) || 0)),
        cardGlowStrength: Math.max(0, Math.min(60, Number(form.cardGlowStrength) || 0)),
        cardHoverLift: Math.max(0, Math.min(24, Number(form.cardHoverLift) || 0)),
        popupMinOrder: Math.max(0, Math.min(1_000_000, Number(form.popupMinOrder) || 0)),
        popupCode: form.popupCode.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
      };
      await adminApi.updateSettings(payload as Partial<SiteSettings>);
      notify('Design saved. Storefront live update ho gaya.');
      setDirty(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save design.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const borderStyleValue = form.cardBorderStyle === 'gradient' || form.cardBorderStyle === 'glow' ? 'solid' : form.cardBorderStyle;
  const previewCardStyle: React.CSSProperties = {
    borderStyle: borderStyleValue,
    borderWidth: `${Math.max(0, Math.min(12, Number(form.cardBorderWidth) || 0))}px`,
    borderColor: form.cardBorderStyle === 'gradient' ? 'transparent' : form.cardBorderColor,
    borderRadius: `${Math.max(0, Math.min(48, Number(form.cardRadius) || 0))}px`,
    background:
      form.cardBorderStyle === 'gradient'
        ? `linear-gradient(${form.cardBgColor}, ${form.cardBgColor}) padding-box, linear-gradient(135deg, ${form.cardBorderColor}, ${form.cardGlowColor}) border-box`
        : form.cardBgColor,
    color: form.cardTextColor,
    boxShadow:
      form.cardBorderStyle === 'glow' && Number(form.cardGlowStrength) > 0
        ? `0 0 ${Number(form.cardGlowStrength)}px ${form.cardGlowColor}`
        : `0 2px 6px rgba(15, 23, 42, 0.04)`,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-slate-900">Design studio</h2>
          <p className="text-xs text-slate-500">
            Global card borders, promo popup and announcement bar. Per-section overrides are in the Dynamic sections tab.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Btn variant="outline" size="sm" onClick={() => load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" /> Reload
          </Btn>
          <Btn size="sm" onClick={save} loading={busy} disabled={!dirty}>
            <Save className="w-3.5 h-3.5" /> Save changes
          </Btn>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <Paintbrush className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-black text-slate-900">Card &amp; border styler (global)</h3>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="mx-auto max-w-[240px] p-3" style={previewCardStyle}>
              <div className="mb-2 h-24 rounded-xl bg-slate-100" />
              <p className="text-xs font-black">Sample product card</p>
              <p className="text-[11px] font-semibold opacity-70">₹1,299 · 40% off</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: form.cardGlowColor }}>
                Live preview
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Border style">
              <select
                value={form.cardBorderStyle}
                onChange={(e) => set('cardBorderStyle', e.target.value)}
                className={inputClass}
              >
                {BORDER_STYLES.map((entry) => (
                  <option key={entry.value} value={entry.value}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Border width (px)">
              <input
                type="number"
                min={0}
                max={12}
                value={form.cardBorderWidth}
                onChange={(e) => set('cardBorderWidth', Number(e.target.value))}
                className={inputClass}
              />
            </Field>
            <Field label="Corner radius (px)">
              <input
                type="number"
                min={0}
                max={48}
                value={form.cardRadius}
                onChange={(e) => set('cardRadius', Number(e.target.value))}
                className={inputClass}
              />
            </Field>
            <Field label="Hover lift (px)">
              <input
                type="number"
                min={0}
                max={24}
                value={form.cardHoverLift}
                onChange={(e) => set('cardHoverLift', Number(e.target.value))}
                className={inputClass}
              />
            </Field>
            <ColorField label="Border colour" value={form.cardBorderColor} onChange={(v) => set('cardBorderColor', v)} />
            <ColorField label="Glow / accent colour" value={form.cardGlowColor} onChange={(v) => set('cardGlowColor', v)} />
            <Field label="Glow strength (px)" hint="0 = off. Used with the Glow border style.">
              <input
                type="number"
                min={0}
                max={60}
                value={form.cardGlowStrength}
                onChange={(e) => set('cardGlowStrength', Number(e.target.value))}
                className={inputClass}
              />
            </Field>
            <ColorField label="Card background" value={form.cardBgColor} onChange={(v) => set('cardBgColor', v)} />
            <ColorField label="Card text colour" value={form.cardTextColor} onChange={(v) => set('cardTextColor', v)} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-violet-500" />
                <h3 className="text-sm font-black text-slate-900">Floating promo popup</h3>
              </div>
              <Toggle checked={form.popupEnabled} onChange={(v) => set('popupEnabled', v)} label="Enabled" />
            </div>

            <div className="rounded-2xl p-3" style={{ background: form.popupBgColor, color: form.popupTextColor }}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest" style={{ color: form.popupAccentColor }}>
                    Limited offer
                  </p>
                  <p className="mt-0.5 text-sm font-black">{form.popupHeadline || 'Your headline'}</p>
                  <p className="text-[11px] font-semibold opacity-80">{form.popupSubtext || 'Discount text'}</p>
                </div>
                <span
                  className="rounded-xl px-2.5 py-1 text-xs font-black tracking-wider"
                  style={{ background: form.popupAccentColor, color: form.popupBgColor }}
                >
                  {form.popupCode || 'CODE'}
                </span>
              </div>
              <p className="mt-2 text-[10px] font-bold opacity-70">
                Min order ₹{Number(form.popupMinOrder) || 0}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Coupon code">
                <input value={form.popupCode} onChange={(e) => set('popupCode', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Minimum order (₹)">
                <input
                  type="number"
                  min={0}
                  value={form.popupMinOrder}
                  onChange={(e) => set('popupMinOrder', Number(e.target.value))}
                  className={inputClass}
                />
              </Field>
              <Field label="Headline" className="sm:col-span-2">
                <input
                  value={form.popupHeadline}
                  onChange={(e) => set('popupHeadline', e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Discount text" className="sm:col-span-2">
                <input value={form.popupSubtext} onChange={(e) => set('popupSubtext', e.target.value)} className={inputClass} />
              </Field>
              <ColorField label="Popup background" value={form.popupBgColor} onChange={(v) => set('popupBgColor', v)} />
              <ColorField label="Accent colour" value={form.popupAccentColor} onChange={(v) => set('popupAccentColor', v)} />
              <ColorField label="Text colour" value={form.popupTextColor} onChange={(v) => set('popupTextColor', v)} />
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-sm font-black text-slate-900">Top announcement bar</h3>
            <p className="text-[11px] text-slate-500">
              Shown as a marquee at the very top of the storefront. Leave blank to hide.
            </p>
            <textarea
              rows={2}
              value={form.announcement}
              onChange={(e) => set('announcement', e.target.value)}
              placeholder="Free delivery above ₹499 · Use code FASHION20 for extra 20% off"
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {dirty && (
        <div className="sticky bottom-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2 shadow-lg">
          <p className="text-xs font-bold text-amber-900">Unsaved design changes — visitors ko live dikhane ke liye save karo.</p>
          <Btn size="sm" onClick={save} loading={busy}>
            <Save className="w-3.5 h-3.5" /> Save changes
          </Btn>
        </div>
      )}

      <ToastView toast={toast} />
    </div>
  );
};

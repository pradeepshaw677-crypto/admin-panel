import React, { useEffect, useState } from 'react';
import { Palette, Save, Store, Power } from 'lucide-react';
import type { Product } from '../../types';
import { adminApi, type SiteSettings } from './adminApi';
import { Btn, Field, ImageUploader, ToastView, inputClass, useToast } from './AdminUI';

const DEFAULT_FORM: SiteSettings = {
  logoUrl: '',
  adminLogoUrl: '',
  storeName: 'Apna Bazar',
  storePhone: '',
  storeEmail: '',
  storeAddress: '',
  gstNumber: '',
  freeDeliveryThreshold: 499,
  returnWindowDays: 5,
  coinValueRupees: 2,
  heroProductId: '',
  featuredProductIds: [],
  announcement: '',
  maintenanceMode: false,
  themePrimaryColor: '#0f172a',
  themeAccentColor: '#f59e0b',
  themeSurfaceColor: '#ffffff',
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
  lookbookEnabled: true,
  lookbookTitle: 'Shop the Lookbook',
  lookbookSubtitle: 'Model looks with shoppable products — swipe to explore',
};

export const SettingsAdmin: React.FC = () => {
  const { toast, notify } = useToast();
  const [form, setForm] = useState<SiteSettings>(DEFAULT_FORM);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [settings, productData] = await Promise.all([adminApi.settings(), adminApi.products()]);
      setForm({ ...DEFAULT_FORM, ...settings.settings });
      setProducts(productData.products || []);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load settings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      const data = await adminApi.updateSettings(form);
      setForm({ ...DEFAULT_FORM, ...data.settings });
      notify('Store settings saved.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const setCheckout = async (open: boolean) => {
    setStatusSaving(true);
    try {
      const data = await adminApi.updateSettings({ ...form, maintenanceMode: !open });
      setForm({ ...DEFAULT_FORM, ...data.settings });
      notify(open ? 'Checkout open — customers ab order kar sakte hain.' : 'Checkout closed — naye orders pause ho gaye.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not change checkout status.', 'error');
    } finally {
      setStatusSaving(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm font-bold text-slate-400">Loading settings…</div>;
  }

  return (
    <div className="space-y-4">
      <div
        className={`rounded-2xl border p-4 ${
          form.maintenanceMode ? 'border-rose-200 bg-rose-50' : 'border-emerald-200 bg-emerald-50'
        }`}
      >
        <p
          className={`flex items-center gap-1.5 text-sm font-black ${
            form.maintenanceMode ? 'text-rose-900' : 'text-emerald-900'
          }`}
        >
          <Power className="h-4 w-4" /> Checkout is {form.maintenanceMode ? 'CLOSED' : 'OPEN'}
        </p>
        <p className={`mt-1 text-[11px] ${form.maintenanceMode ? 'text-rose-800' : 'text-emerald-800'}`}>
          Open = customers can place orders. Closed = naye orders band ho jayenge, website dekh sakte hain,
          admin panel chalta rahega.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="success" onClick={() => setCheckout(true)} disabled={!form.maintenanceMode} loading={statusSaving && form.maintenanceMode}>
            <Power className="h-4 w-4" /> Open checkout
          </Btn>
          <Btn variant="danger" onClick={() => setCheckout(false)} disabled={form.maintenanceMode} loading={statusSaving && !form.maintenanceMode}>
            <Power className="h-4 w-4" /> Closed checkout
          </Btn>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="flex items-center gap-1.5 text-sm font-black text-slate-900">
          <Store className="h-4 w-4 text-amber-500" /> Branding &amp; logos
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          Upload the admin panel logo and the product image shown right below it.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <ImageUploader
            value={form.adminLogoUrl}
            onChange={(url) => set('adminLogoUrl', url)}
            folder="settings"
            label="Admin logo (PNG/SVG)"
            hint="Shown at the top of this admin panel."
          />
          <ImageUploader
            value={form.logoUrl}
            onChange={(url) => set('logoUrl', url)}
            folder="settings"
            label="Storefront logo"
            hint="Shown in the website header."
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Hero product (shown under logo)">
            <select
              value={form.heroProductId}
              onChange={(event) => set('heroProductId', event.target.value)}
              className={inputClass}
            >
              <option value="">None</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} · ₹{product.price}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Announcement bar text">
            <input value={form.announcement} onChange={(event) => set('announcement', event.target.value)} className={inputClass} />
          </Field>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-sm font-black text-slate-900">Store details</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Store name">
            <input value={form.storeName} onChange={(event) => set('storeName', event.target.value)} className={inputClass} />
          </Field>
          <Field label="Support phone">
            <input value={form.storePhone} onChange={(event) => set('storePhone', event.target.value)} className={inputClass} />
          </Field>
          <Field label="Support email">
            <input value={form.storeEmail} onChange={(event) => set('storeEmail', event.target.value)} className={inputClass} />
          </Field>
          <Field label="GST number (invoice par print hoga)">
            <input
              value={form.gstNumber}
              onChange={(event) => set('gstNumber', event.target.value.toUpperCase())}
              placeholder="e.g. 20AAYFT4502E1ZC"
              className={inputClass}
            />
          </Field>
          <Field label="Free delivery above (₹)">
            <input
              type="number"
              value={form.freeDeliveryThreshold}
              onChange={(event) => set('freeDeliveryThreshold', Number(event.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Return window (days)">
            <input
              type="number"
              value={form.returnWindowDays}
              onChange={(event) => set('returnWindowDays', Number(event.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="AB Coins per ₹1">
            <input
              type="number"
              value={form.coinValueRupees}
              onChange={(event) => set('coinValueRupees', Number(event.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Store address" className="sm:col-span-2">
            <textarea
              rows={2}
              value={form.storeAddress}
              onChange={(event) => set('storeAddress', event.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <p className="flex items-center gap-1.5 text-sm font-black text-slate-900">
          <Palette className="h-4 w-4 text-rose-500" /> Store theme colours
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          Ye colours storefront theme API me jaate hain. Badalne par website turant naye colour use karti hai.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(
            [
              ['themePrimaryColor', 'Primary (header/buttons)'],
              ['themeAccentColor', 'Accent (offers/highlights)'],
              ['themeSurfaceColor', 'Page background'],
            ] as const
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form[key] || '#ffffff'}
                  onChange={(event) => set(key, event.target.value)}
                  className="h-9 w-14 rounded-lg border border-slate-300"
                />
                <input
                  value={form[key] || ''}
                  onChange={(event) => set(key, event.target.value)}
                  className={inputClass}
                />
              </div>
            </Field>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Btn onClick={save} loading={saving}>
          <Save className="w-4 h-4" /> Save settings
        </Btn>
      </div>

      <ToastView toast={toast} />
    </div>
  );
};

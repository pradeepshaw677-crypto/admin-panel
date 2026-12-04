import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Search,
  PackageCheck,
  RotateCcw,
  IndianRupee,
  Boxes,
  MapPin,
  Phone,
  Mail,
  ExternalLink,
  Wallet,
  XCircle,
} from 'lucide-react';
import { adminApi, type AdminOrder, type AdminReturn, type InventoryItem } from './adminApi';
import {
  Btn,
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  StatusPill,
  inputClass,
  useLiveRefresh,
  useToast,
} from './AdminUI';

const ORDER_STATUSES: Array<{ value: string; label: string; tone: 'slate' | 'amber' | 'blue' | 'green' | 'rose' }> = [
  { value: 'placed', label: 'Placed', tone: 'slate' },
  { value: 'confirmed', label: 'Confirmed', tone: 'blue' },
  { value: 'packing', label: 'Packing', tone: 'amber' },
  { value: 'shipped', label: 'Shipped', tone: 'blue' },
  { value: 'out_for_delivery', label: 'Out for delivery', tone: 'amber' },
  { value: 'delivered', label: 'Delivered', tone: 'green' },
  { value: 'return_requested', label: 'Return requested', tone: 'rose' },
  { value: 'return_pickup_scheduled', label: 'Return pickup', tone: 'rose' },
  { value: 'returned', label: 'Returned', tone: 'rose' },
  { value: 'cancelled', label: 'Cancelled', tone: 'slate' },
];

const OTP_VERIFIABLE_STATUSES = ['placed', 'confirmed', 'packing', 'shipped', 'out_for_delivery'];

const emptyOtp = (): string[] => ['', '', '', '', '', ''];

const OtpBoxes: React.FC<{
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => (
  <div className="flex items-center gap-1.5">
    {Array.from({ length: 6 }).map((_, index) => (
      <input
        key={index}
        value={value[index] || ''}
        onChange={(event) => {
          const char = event.target.value.replace(/\D/g, '').slice(-1);
          const next = [...value];
          next[index] = char;
          onChange(next);
          if (char) {
            const sibling = event.target.nextElementSibling as HTMLInputElement | null;
            sibling?.focus();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Backspace' && !value[index] && index > 0) {
            const previous = (event.target as HTMLInputElement)
              .previousElementSibling as HTMLInputElement | null;
            previous?.focus();
          }
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
          if (!text) return;
          event.preventDefault();
          onChange([...text.split(''), ...Array(6).fill('')].slice(0, 6));
        }}
        onFocus={(event) => event.target.select()}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={1}
        disabled={disabled}
        aria-label={`OTP digit ${index + 1}`}
        className="h-10 w-9 rounded-lg border border-slate-300 bg-white text-center font-mono text-lg font-black text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100"
      />
    ))}
  </div>
);

const TotalRow: React.FC<{ label: string; value: number; strong?: boolean; negative?: boolean }> = ({
  label,
  value,
  strong,
  negative,
}) => (
  <div className="flex items-center justify-between gap-2">
    <span>{label}</span>
    <span className={strong ? 'text-sm font-black text-slate-900' : 'font-bold text-slate-700'}>
      {negative && value ? '−' : ''}₹{Math.abs(value).toLocaleString('en-IN')}
    </span>
  </div>
);

const fullAddressText = (address: AdminOrder['address']): string =>
  [
    address.streetAddress,
    address.landmark,
    address.area,
    address.city,
    address.state,
    address.pincode,
  ]
    .filter(Boolean)
    .join(', ');

const statusTone = (status: string) =>
  ORDER_STATUSES.find((entry) => entry.value === status)?.tone || 'slate';

const statusLabel = (status: string) =>
  ORDER_STATUSES.find((entry) => entry.value === status)?.label || status;

export const OrdersAdmin: React.FC = () => {
  const { notify } = useToast();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<AdminOrder | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [restock, setRestock] = useState(true);
  const [otpInputs, setOtpInputs] = useState<Record<string, string[]>>({});

  const load = async (options: { search?: string; status?: string; silent?: boolean } = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const data = await adminApi.orders({
        search: options.search ?? search,
        status: options.status ?? statusFilter,
      });
      setOrders(data.orders || []);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load orders.', 'error');
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLiveRefresh(() => load({ silent: true }));

  const changeStatus = async (order: AdminOrder, status: string) => {
    setBusyId(order.id);
    try {
      const data = await adminApi.updateOrderStatus(order.id, status);
      setOrders((prev) => prev.map((item) => (item.id === order.id ? { ...item, ...data.order } : item)));
      notify(`Order ${order.id} marked ${statusLabel(status)}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update order.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const verifyOtp = async (order: AdminOrder) => {
    const otp = (otpInputs[order.id] || []).join('').replace(/\D/g, '');
    if (otp.length !== 6) {
      notify('Enter the full 6-digit delivery OTP.', 'error');
      return;
    }
    setBusyId(order.id);
    try {
      const data = await adminApi.verifyOrderOtp(order.id, otp);
      setOrders((prev) => prev.map((item) => (item.id === order.id ? { ...item, ...data.order } : item)));
      setOtpInputs((prev) => ({ ...prev, [order.id]: emptyOtp() }));
      notify('Delivery OTP verified — order moved to history and 5-day return countdown started.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'OTP verification failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openRefund = (order: AdminOrder) => {
    setRefundTarget(order);
    setRefundAmount(String(order.totalAmount));
    setRestock(true);
  };

  const submitRefund = async () => {
    if (!refundTarget) return;
    setBusyId(refundTarget.id);
    try {
      const data = await adminApi.refundOrder(refundTarget.id, {
        amount: Number(refundAmount) || undefined,
        restock,
      });
      setOrders((prev) =>
        prev.map((item) => (item.id === refundTarget.id ? { ...item, ...data.order } : item)),
      );
      notify(`₹${data.refunded} refunded.`);
      setRefundTarget(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Refund failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && load()}
            placeholder="Search order ID, name, phone, email, address, pincode or product"
            className={`${inputClass} pl-9`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            load({ status: event.target.value });
          }}
          className={`${inputClass} max-w-[190px]`}
        >
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((status) => (
            <option key={status.value} value={status.value}>{status.label}</option>
          ))}
        </select>
        <Btn variant="outline" size="sm" onClick={() => load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Btn>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm font-bold text-slate-400">Loading orders…</div>
      ) : orders.length === 0 ? (
        <EmptyState title="No orders found" hint="New customer orders appear here instantly." />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const phone = order.customer?.phone || order.address.phoneNumber;
            const email = order.customer?.email;
            const fullAddress = fullAddressText(order.address);
            const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              fullAddress || order.address.city || order.id,
            )}`;
            const refunded = Boolean(order.refundedAt || order.refundedAmount);
            const canVerifyOtp =
              OTP_VERIFIABLE_STATUSES.includes(order.orderStatus) && Boolean(order.deliveryOtp);

            return (
              <div key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-black text-slate-900">{order.id}</p>
                      <StatusPill label={statusLabel(order.orderStatus)} tone={statusTone(order.orderStatus)} />
                      <StatusPill label={String(order.paymentMethod || 'cod').toUpperCase()} tone="slate" />
                      <StatusPill
                        label={`Payment ${order.paymentStatus || 'pending'}`}
                        tone={order.paymentStatus === 'completed' ? 'green' : 'amber'}
                      />
                    </div>
                    <p className="mt-1 text-[11px] font-bold text-slate-400">
                      Placed {new Date(order.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-black text-slate-900">
                      ₹{order.totalAmount.toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {order.items.length} item(s)
                    </p>
                  </div>
                </div>

                {/* Customer + address */}
                <div className="grid gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Customer</p>
                    <p className="text-sm font-black text-slate-900">
                      {order.customer?.name || order.address.fullName}
                    </p>
                    {phone && (
                      <a
                        href={`tel:${phone}`}
                        className="flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" /> {phone}
                      </a>
                    )}
                    {email && (
                      <p className="flex items-center gap-1.5 break-all text-xs text-slate-600">
                        <Mail className="w-3.5 h-3.5 shrink-0" /> {email}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Address type:{' '}
                      <span className="font-bold capitalize text-slate-700">
                        {order.address.addressType || 'home'}
                      </span>
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Delivery address
                    </p>
                    <p className="text-xs font-semibold leading-relaxed text-slate-700">
                      {order.address.streetAddress}
                      {order.address.landmark ? `, ${order.address.landmark}` : ''}
                      <br />
                      {order.address.area}, {order.address.city}
                      {order.address.state ? `, ${order.address.state}` : ''}
                    </p>
                    <p className="text-xs font-black text-slate-900">
                      Pincode: <span className="font-mono">{order.address.pincode || '—'}</span>
                    </p>
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-black text-sky-700 hover:underline"
                    >
                      <MapPin className="w-3.5 h-3.5" /> Open full location in Maps
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {/* Items with images */}
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  {order.items.map((item, index) => {
                    const product = item.product;
                    const unit = item.unitPrice ?? product?.price ?? 0;
                    return (
                      <div
                        key={`${order.id}-${index}`}
                        className="flex items-center gap-3 border-b border-slate-100 p-2.5 last:border-b-0"
                      >
                        {product?.image ? (
                          <a
                            href={product.image}
                            target="_blank"
                            rel="noreferrer"
                            title="Open full image preview"
                            className="shrink-0"
                          >
                            <img
                              src={product.image}
                              alt={product.name}
                              className="h-14 w-14 rounded-lg border border-slate-200 bg-white object-cover"
                            />
                          </a>
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-400">
                            No IMG
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-black text-slate-900">
                            {product?.name || 'Product'}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.selectedSize ? `Size ${item.selectedSize} · ` : ''}
                            {item.selectedColor ? `${item.selectedColor} · ` : ''}
                            Qty {item.quantity} × ₹{unit.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <p className="text-xs font-black text-slate-900">
                          ₹{(unit * item.quantity).toLocaleString('en-IN')}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Totals + refund */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-[11px] font-semibold text-slate-600">
                    <TotalRow label="Item total" value={order.itemTotal} />
                    <TotalRow label="Delivery fee" value={order.deliveryFee} />
                    <TotalRow label="Packaging" value={order.packagingFee} />
                    {!!order.discount && <TotalRow label="Discount" value={order.discount} negative />}
                    {!!order.coinsDiscount && (
                      <TotalRow label="AB Coins used" value={order.coinsDiscount} negative />
                    )}
                    {!!order.tipAmount && <TotalRow label="Tip" value={order.tipAmount} />}
                    <div className="border-t border-slate-200 pt-1">
                      <TotalRow label="Total paid" value={order.totalAmount} strong />
                    </div>
                  </div>

                  {refunded ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                      <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                        <Wallet className="w-3.5 h-3.5" /> Refund issued
                      </p>
                      <p className="mt-1 text-lg font-black text-emerald-800">
                        ₹{(order.refundedAmount || 0).toLocaleString('en-IN')}
                      </p>
                      {!!order.refundedCoins && (
                        <p className="text-[11px] font-bold text-emerald-700">
                          +{order.refundedCoins} AB Coins credited
                        </p>
                      )}
                      {order.refundedAt && (
                        <p className="text-[10px] font-semibold text-emerald-700">
                          Refunded on {new Date(order.refundedAt).toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Refund</p>
                      <p className="mt-1 text-xs font-semibold text-slate-500">No refund issued yet.</p>
                      <p className="text-[11px] text-slate-400">
                        Refundable now: ₹{order.totalAmount.toLocaleString('en-IN')}
                      </p>
                    </div>
                  )}
                </div>

                {order.orderStatus === 'cancelled' && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700">
                    <XCircle className="h-4 w-4 shrink-0" />
                    This order was cancelled{order.refundedAt ? ' — refund already issued' : ' — issue a refund below if payment was captured'}.
                  </div>
                )}

                {/* Delivery OTP verification */}
                {canVerifyOtp && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                          Delivery OTP (6 digits)
                        </p>
                        <p className="font-mono text-xl font-black tracking-[0.35em] text-slate-900">
                          {order.deliveryOtp || '—'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <OtpBoxes
                          value={otpInputs[order.id] || emptyOtp()}
                          onChange={(next) => setOtpInputs((prev) => ({ ...prev, [order.id]: next }))}
                          disabled={busyId === order.id}
                        />
                        <Btn
                          size="sm"
                          variant="success"
                          loading={busyId === order.id}
                          onClick={() => verifyOtp(order)}
                        >
                          <PackageCheck className="w-3.5 h-3.5" /> Verify &amp; deliver
                        </Btn>
                      </div>
                    </div>
                    <p className="mt-1.5 text-[10px] font-semibold text-amber-700">
                      Enter the delivered order&apos;s 6-digit OTP to mark it delivered — this starts the exact 5-day (120h) return window.
                    </p>
                  </div>
                )}
                {order.orderStatus === 'delivered' && order.deliveredAt && (
                  <p className="text-[11px] font-bold text-emerald-700">
                    OTP verified · Delivered {new Date(order.deliveredAt).toLocaleString('en-IN')} ·
                    Return window till{' '}
                    {new Date(order.deliveredAt + 5 * 24 * 60 * 60 * 1000).toLocaleString('en-IN')}
                  </p>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <select
                    value={order.orderStatus}
                    onChange={(event) => changeStatus(order, event.target.value)}
                    disabled={busyId === order.id}
                    className={`${inputClass} max-w-[190px] py-1.5 text-xs`}
                  >
                    {ORDER_STATUSES.map((status) => (
                      <option key={status.value} value={status.value}>{status.label}</option>
                    ))}
                  </select>
                  <Btn
                    variant="success"
                    size="sm"
                    loading={busyId === order.id}
                    onClick={() => changeStatus(order, 'confirmed')}
                  >
                    <PackageCheck className="w-3.5 h-3.5" /> Confirm
                  </Btn>
                  <Btn variant="outline" size="sm" onClick={() => openRefund(order)}>
                    <IndianRupee className="w-3.5 h-3.5" /> Refund
                  </Btn>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(refundTarget)}
        title="Refund order"
        subtitle={refundTarget ? `Order ${refundTarget.id} · paid ₹${refundTarget.totalAmount}` : ''}
        onClose={() => setRefundTarget(null)}
        footer={
          <>
            <Btn variant="outline" onClick={() => setRefundTarget(null)} disabled={Boolean(busyId)}>Cancel</Btn>
            <Btn variant="danger" onClick={submitRefund} loading={Boolean(busyId)}>Refund now</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Refund amount (₹)">
            <input
              type="number"
              value={refundAmount}
              onChange={(event) => setRefundAmount(event.target.value)}
              className={inputClass}
            />
          </Field>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <input type="checkbox" checked={restock} onChange={(event) => setRestock(event.target.checked)} />
            Return items to stock
          </label>
        </div>
      </Modal>
    </div>
  );
};

const RETURN_STATUSES = ['requested', 'approved', 'pickup_scheduled', 'rejected', 'completed'];

export const ReturnsAdmin: React.FC = () => {
  const { notify } = useToast();
  const [returns, setReturns] = useState<AdminReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<{ record: AdminReturn; status: string } | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundCoins, setRefundCoins] = useState('');
  const [returnOtpInputs, setReturnOtpInputs] = useState<Record<string, string>>({});

  const load = async (options: { silent?: boolean } = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const data = await adminApi.returns();
      setReturns(data.returns || []);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load returns.', 'error');
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLiveRefresh(() => load({ silent: true }));

  const verifyReturnOtp = async (record: AdminReturn) => {
    const otp = String(returnOtpInputs[record.id] || '').replace(/\D/g, '');
    if (otp.length !== 6) {
      notify('Enter the full 6-digit return OTP.', 'error');
      return;
    }
    setBusyId(record.id);
    try {
      await adminApi.verifyReturnOtp(record.id, otp);
      setReturnOtpInputs((prev) => ({ ...prev, [record.id]: '' }));
      notify('Return OTP verified — pickup completed, stock restored and refund recorded.');
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Return OTP verification failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const openAction = (record: AdminReturn, status: string) => {
    setActionTarget({ record, status });
    setAdminNote('');
    setRefundAmount(String(record.order?.totalAmount || 0));
    setRefundCoins(String(record.order?.abCoinsUsed || 0));
  };

  const submitAction = async () => {
    if (!actionTarget) return;
    setBusyId(actionTarget.record.id);
    try {
      await adminApi.updateReturn(actionTarget.record.id, {
        status: actionTarget.status,
        adminNote,
        refundAmount: Number(refundAmount) || 0,
        refundCoins: Number(refundCoins) || 0,
      });
      notify(`Return marked ${actionTarget.status}.`);
      setActionTarget(null);
      await load();
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update return.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-slate-600">{returns.length} return requests</p>
        <Btn variant="outline" size="sm" onClick={() => load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Btn>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm font-bold text-slate-400">Loading returns…</div>
      ) : returns.length === 0 ? (
        <EmptyState title="No return requests" hint="Customer return requests will appear here." />
      ) : (
        <div className="space-y-3">
          {returns.map((record) => {
            const order = record.order;
            const phone = record.customer?.phone || order?.address?.phoneNumber;
            const email = record.customer?.email;
            const fullAddress = order?.address ? fullAddressText(order.address) : '';
            const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              fullAddress || order?.address?.city || record.orderId,
            )}`;
            const refundIssued =
              record.status === 'completed' || Number(record.refundAmount || 0) > 0;

            return (
              <div key={record.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-black text-slate-900">{record.id}</p>
                      <StatusPill
                        label={record.status.replace('_', ' ')}
                        tone={
                          record.status === 'completed'
                            ? 'green'
                            : record.status === 'rejected'
                            ? 'rose'
                            : record.status === 'requested'
                            ? 'amber'
                            : 'blue'
                        }
                      />
                      <span className="text-[11px] font-bold text-slate-400">Order {record.orderId}</span>
                    </div>
                    <p className="mt-1 text-[11px] font-bold text-slate-400">
                      Requested {new Date(record.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-slate-900">
                      ₹{(order?.totalAmount ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Order value</p>
                  </div>
                </div>

                {/* Customer + address */}
                <div className="grid gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Customer</p>
                    <p className="text-sm font-black text-slate-900">
                      {record.customer?.name || order?.address?.fullName || 'Customer'}
                    </p>
                    {phone && (
                      <a
                        href={`tel:${phone}`}
                        className="flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5" /> {phone}
                      </a>
                    )}
                    {email && (
                      <p className="flex items-center gap-1.5 break-all text-xs text-slate-600">
                        <Mail className="w-3.5 h-3.5 shrink-0" /> {email}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Pickup address</p>
                    {order?.address ? (
                      <>
                        <p className="text-xs font-semibold leading-relaxed text-slate-700">
                          {order.address.streetAddress}
                          {order.address.landmark ? `, ${order.address.landmark}` : ''}
                          <br />
                          {order.address.area}, {order.address.city}
                          {order.address.state ? `, ${order.address.state}` : ''}
                        </p>
                        <p className="text-xs font-black text-slate-900">
                          Pincode: <span className="font-mono">{order.address.pincode || '—'}</span>
                        </p>
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-black text-sky-700 hover:underline"
                        >
                          <MapPin className="w-3.5 h-3.5" /> Open full location in Maps
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </>
                    ) : (
                      <p className="text-xs text-slate-400">Order address unavailable.</p>
                    )}
                  </div>
                </div>

                {/* Returned items */}
                {order?.items?.length ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    {order.items.map((item, index) => {
                      const product = item.product;
                      const unit = item.unitPrice ?? product?.price ?? 0;
                      return (
                        <div
                          key={`${record.id}-${index}`}
                          className="flex items-center gap-3 border-b border-slate-100 p-2.5 last:border-b-0"
                        >
                          {product?.image ? (
                            <a
                              href={product.image}
                              target="_blank"
                              rel="noreferrer"
                              title="Open full image preview"
                              className="shrink-0"
                            >
                              <img
                                src={product.image}
                                alt={product.name}
                                className="h-12 w-12 rounded-lg border border-slate-200 bg-white object-cover"
                              />
                            </a>
                          ) : (
                            <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-400">
                              No IMG
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-black text-slate-900">{product?.name || 'Product'}</p>
                            <p className="text-[11px] text-slate-500">
                              {item.selectedSize ? `Size ${item.selectedSize} · ` : ''}
                              Qty {item.quantity} × ₹{unit.toLocaleString('en-IN')}
                            </p>
                          </div>
                          <p className="text-xs font-black text-slate-900">
                            ₹{(unit * item.quantity).toLocaleString('en-IN')}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : null}

                <p className="text-xs text-slate-600">
                  <strong>Reason:</strong> {record.reason}
                  {record.comments ? ` — ${record.comments}` : ''}
                </p>
                {record.adminNote && (
                  <p className="text-[11px] text-slate-500">Admin note: {record.adminNote}</p>
                )}

                {refundIssued && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                    <div>
                      <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                        <Wallet className="w-3.5 h-3.5" /> Refund recorded
                      </p>
                      <p className="mt-0.5 text-lg font-black text-emerald-800">
                        ₹{(record.refundAmount || 0).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="text-right text-[11px] font-bold text-emerald-700">
                      {!!record.refundCoins && <p>+{record.refundCoins} AB Coins credited</p>}
                      {record.decidedAt && (
                        <p className="text-[10px] font-semibold">
                          on {new Date(record.decidedAt).toLocaleString('en-IN')}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 rounded-xl bg-purple-50 border border-purple-200 px-2.5 py-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-purple-800">Return OTP</span>
                  <span className="font-mono text-sm font-black tracking-widest text-slate-900">{record.otp || '—'}</span>
                  {record.status !== 'completed' && record.status !== 'rejected' && (
                    <>
                      <input
                        value={returnOtpInputs[record.id] || ''}
                        onChange={(event) =>
                          setReturnOtpInputs((prev) => ({
                            ...prev,
                            [record.id]: event.target.value.replace(/\D/g, '').slice(0, 6),
                          }))
                        }
                        inputMode="numeric"
                        placeholder="6-digit"
                        className={`${inputClass} w-24 py-1.5 text-xs font-mono tracking-widest`}
                      />
                      <Btn size="sm" variant="success" loading={busyId === record.id} onClick={() => verifyReturnOtp(record)}>
                        <RotateCcw className="w-3.5 h-3.5" /> Verify pickup
                      </Btn>
                    </>
                  )}
                  {record.verifiedAt && (
                    <span className="text-[10px] font-bold text-emerald-700">
                      Verified {new Date(record.verifiedAt).toLocaleString('en-IN')}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  <Btn variant="outline" size="sm" onClick={() => openAction(record, 'approved')}>
                    Approve
                  </Btn>
                  <Btn variant="outline" size="sm" onClick={() => openAction(record, 'pickup_scheduled')}>
                    Pickup scheduled
                  </Btn>
                  <Btn variant="success" size="sm" onClick={() => openAction(record, 'completed')}>
                    <RotateCcw className="w-3.5 h-3.5" /> Complete &amp; refund
                  </Btn>
                  <Btn variant="danger" size="sm" onClick={() => openAction(record, 'rejected')}>
                    Reject
                  </Btn>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(actionTarget)}
        title={actionTarget ? `Mark return ${actionTarget.status.replace('_', ' ')}` : ''}
        subtitle={actionTarget ? `Order ${actionTarget.record.orderId}` : ''}
        onClose={() => setActionTarget(null)}
        footer={
          <>
            <Btn variant="outline" onClick={() => setActionTarget(null)} disabled={Boolean(busyId)}>Cancel</Btn>
            <Btn onClick={submitAction} loading={Boolean(busyId)}>Save</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Admin note">
            <textarea rows={2} value={adminNote} onChange={(event) => setAdminNote(event.target.value)} className={inputClass} />
          </Field>
          {actionTarget?.status === 'completed' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Refund amount (₹)">
                <input
                  type="number"
                  value={refundAmount}
                  onChange={(event) => setRefundAmount(event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Refund AB Coins">
                <input
                  type="number"
                  value={refundCoins}
                  onChange={(event) => setRefundCoins(event.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            Completing a return restores stock, marks the order returned and credits the refunded coins to the member wallet.
          </p>
        </div>
      </Modal>
    </div>
  );
};

export const InventoryAdmin: React.FC = () => {
  const { notify } = useToast();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = async (options: { silent?: boolean } = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const data = await adminApi.inventory();
      setItems(data.inventory || []);
      setTotals(data.totals || {});
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not load inventory.', 'error');
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLiveRefresh(() => load({ silent: true }));

  const setStock = async (item: InventoryItem, nextStock: number) => {
    const stock = Math.max(0, Math.round(nextStock));
    setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, stock } : entry)));
    setSavingId(item.id);
    try {
      await adminApi.updateProduct(item.id, { stock });
      notify(`Stock for ${item.name} set to ${stock}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update stock.', 'error');
      await load();
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Products', value: totals.products ?? 0, icon: Boxes },
          { label: 'Units in stock', value: totals.units ?? 0, icon: PackageCheck },
          { label: 'Stock value', value: `₹${totals.stockValue ?? 0}`, icon: IndianRupee },
          { label: 'Low / out', value: `${totals.lowStock ?? 0} / ${totals.outOfStock ?? 0}`, icon: RotateCcw },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-3">
            <stat.icon className="h-4 w-4 text-amber-500" />
            <p className="mt-1 text-lg font-black text-slate-900">{stat.value}</p>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <Btn variant="outline" size="sm" onClick={() => load()} loading={loading}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Btn>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm font-bold text-slate-400">Loading inventory…</div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-b-0"
            >
              <img src={item.image} alt={item.name} className="h-10 w-10 rounded-lg border border-slate-200 object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{item.name}</p>
                <p className="text-[11px] text-slate-500">{item.id} · ₹{item.price} · value ₹{item.stockValue}</p>
              </div>
              <StatusPill
                label={item.status.replace('_', ' ')}
                tone={item.status === 'out_of_stock' ? 'rose' : item.status === 'low_stock' ? 'amber' : 'green'}
              />
              <div className="flex items-center gap-1">
                <Btn variant="outline" size="sm" disabled={savingId === item.id} onClick={() => setStock(item, item.stock - 1)}>
                  −
                </Btn>
                <input
                  type="number"
                  value={item.stock}
                  onChange={(event) => setStock(item, Number(event.target.value))}
                  className={`${inputClass} w-20 py-1 text-center text-xs`}
                  disabled={savingId === item.id}
                />
                <Btn variant="outline" size="sm" disabled={savingId === item.id} onClick={() => setStock(item, item.stock + 1)}>
                  +
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

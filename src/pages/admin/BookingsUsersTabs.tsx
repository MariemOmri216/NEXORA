import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, ReceiptText, Search, ShieldCheck, UserRound, XCircle } from 'lucide-react';
import type { BookingDto } from '@shared/types';
import { formatDateTime, formatMoney } from '@shared/format';
import { api, errorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/Feedback';
import { AdminBookingRow, AdminHeader, AdminNotice, AdminTransactionRow, AdminUserRow, LoadingRows, Pill, TableWrap, Td, Th } from './shared';

// ── Bookings ──────────────────────────────────────────────────────
export function BookingsTab() {
  const [rows, setRows] = useState<AdminBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [detail, setDetail] = useState<BookingDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setRows((await api<{ bookings: AdminBookingRow[] }>('/admin/bookings')).bookings); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => (!status || r.status === status) && (!q || `${r.reference} ${r.userName} ${r.userEmail} ${r.eventTitle}`.toLowerCase().includes(q)));
  }, [rows, query, status]);

  const openDetail = async (row: AdminBookingRow) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await api<{ booking: BookingDto }>(`/admin/bookings/${row.id}`);
      setDetail(res.booking);
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally { setDetailLoading(false); }
  };

  const cancel = async (row: { id: number; reference: string }) => {
    if (!window.confirm(`Cancel booking ${row.reference}? Its seats will be released immediately${row ? ' and any payment marked as refunded' : ''}.`)) return;
    setBusyId(row.id); setNotice(null);
    try {
      await api(`/admin/bookings/${row.id}`, { method: 'PATCH', body: { status: 'cancelled' } });
      setNotice({ tone: 'success', text: `Booking ${row.reference} was cancelled and its seats are back on sale.` });
      setDetail(null);
      await load();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally { setBusyId(null); }
  };

  return (
    <div>
      <AdminHeader eyebrow="Reservations" title="Bookings." subtitle="Monitor every reservation, inspect its seats and tickets, and release seats when a booking must be cancelled." />
      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ash" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Reference, fan or event…" className="input !rounded-full !py-2.5 !pl-10 !text-xs" aria-label="Search bookings" />
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {[['', 'All'], ['confirmed', 'Confirmed'], ['pending', 'Pending'], ['cancelled', 'Cancelled'], ['expired', 'Expired']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setStatus(v)} className={`chip flex-none ${status === v ? 'chip-active' : ''}`}>{label}</button>
          ))}
        </div>
        <span className="font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ash sm:ml-auto">{filtered.length} of {rows.length}</span>
      </div>

      {loading ? <LoadingRows label="Loading bookings" /> : filtered.length === 0 ? (
        <EmptyState icon={<ReceiptText size={24} />} title="No bookings match" body={rows.length === 0 ? 'Bookings will appear here as soon as fans reserve seats.' : 'Try another search term or status filter.'} />
      ) : (
        <TableWrap>
          <thead className="bg-white/[0.025]"><tr><Th>Reference</Th><Th>Fan</Th><Th>Event</Th><Th>Seats</Th><Th>Total</Th><Th>Status</Th><Th>Payment</Th><Th>Created</Th><Th className="text-right">Actions</Th></tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                <Td><span className="font-mono text-[0.68rem] font-semibold text-lime">{r.reference}</span></Td>
                <Td><span className="text-xs font-bold text-mist">{r.userName}</span><p className="text-[0.62rem] text-ash">{r.userEmail}</p></Td>
                <Td><span className="text-xs">{r.eventTitle}</span><p className="text-[0.62rem] text-ash">{formatDateTime(r.kickoffAt)}</p></Td>
                <Td className="text-xs">{Number(r.seatCount)}</Td>
                <Td className="whitespace-nowrap text-xs font-semibold text-mist">{formatMoney(r.totalCents)}</Td>
                <Td><Pill value={r.status} /></Td>
                <Td>
                  {r.paymentStatus ? <><Pill value={r.paymentStatus} label={`${r.paymentProvider === 'demo' ? 'Demo' : 'Stripe'} · ${r.paymentStatus.replace('_', ' ')}`} /></> : <span className="text-xs text-ash">—</span>}
                </Td>
                <Td className="whitespace-nowrap text-[0.68rem] text-ash">{formatDateTime(r.createdAt)}</Td>
                <Td className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => void openDetail(r)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime"><Eye size={12} /> View</button>
                    {(r.status === 'pending' || r.status === 'confirmed') && (
                      <button type="button" onClick={() => void cancel(r)} disabled={busyId === r.id} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-ash transition-colors hover:border-danger/40 hover:text-danger disabled:opacity-40"><XCircle size={12} /> {busyId === r.id ? '…' : 'Cancel'}</button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal open={detailLoading || Boolean(detail)} onClose={() => { if (!detailLoading) setDetail(null); }} title={detail ? `Booking ${detail.reference}` : 'Loading booking…'} subtitle={detail?.event ? `${detail.event.title} · ${detail.event.stadium.name}` : undefined} size="lg"
        footer={detail && (detail.status === 'pending' || detail.status === 'confirmed') ? (
          <><button type="button" onClick={() => setDetail(null)} className="btn btn-secondary btn-sm">Close</button><button type="button" onClick={() => void cancel({ id: detail.id, reference: detail.reference })} disabled={busyId === detail.id} className="btn btn-danger btn-sm"><XCircle size={14} /> {busyId === detail.id ? 'Cancelling…' : 'Cancel booking & release seats'}</button></>
        ) : <button type="button" onClick={() => setDetail(null)} className="btn btn-secondary btn-sm">Close</button>}
      >
        {detailLoading && <LoadingRows label="Loading booking details" />}
        {detail && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Pill value={detail.status} />
              {detail.payment && <Pill value={detail.payment.status} label={`${detail.payment.provider === 'demo' ? 'Demo payment' : 'Stripe'} · ${detail.payment.status.replace('_', ' ')}`} />}
              <span className="ml-auto font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ash">Booked {formatDateTime(detail.createdAt)}</span>
            </div>
            {detail.payment?.provider === 'demo' && <AdminNotice tone="info">This booking was paid in demo mode. Cancelling marks it refunded for bookkeeping, but no real money moves.</AdminNotice>}
            <div>
              <p className="label">Seats ({detail.seats.length})</p>
              <div className="flex flex-wrap gap-1.5">
                {detail.seats.map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[0.7rem] font-semibold text-mist">
                    {s.sectionCode} · Row {s.row} · Seat {s.number} <span className="text-ash">· {formatMoney(s.priceCents)}</span>
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-end justify-between rounded-2xl border border-line bg-white/[0.02] p-4">
              <div><p className="font-mono text-[0.56rem] uppercase tracking-[0.14em] text-ash">Total</p><p className="mt-1 font-display text-2xl font-bold text-mist">{formatMoney(detail.totalCents)}</p></div>
              <p className="text-xs text-ash">Held until {formatDateTime(detail.expiresAt)}</p>
            </div>
            {detail.tickets && detail.tickets.length > 0 && (
              <div>
                <p className="label">Digital tickets</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {detail.tickets.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 rounded-2xl border border-line bg-black/20 p-2.5">
                      {t.qrDataUrl ? <img src={t.qrDataUrl} alt={`QR ${t.ticketCode}`} className="h-12 w-12 flex-none rounded-lg bg-white p-0.5" /> : <span className="flex h-12 w-12 flex-none items-center justify-center rounded-lg bg-white/10 text-ash"><ReceiptText size={17} /></span>}
                      <div className="min-w-0"><p className="truncate font-mono text-[0.6rem] text-mist">{t.ticketCode}</p><p className="mt-0.5 text-[0.66rem] text-ash">{t.sectionCode} · Row {t.row} · Seat {t.number}</p></div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ── Users ─────────────────────────────────────────────────────────
export function UsersTab() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setUsers((await api<{ users: AdminUserRow[] }>('/admin/users')).users); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q));
  }, [users, query]);

  const changeRole = async (u: AdminUserRow, role: 'user' | 'admin') => {
    if (role === u.role) return;
    if (role === 'admin' && !window.confirm(`Give ${u.name} full administrator access? They will be able to manage events, seating, bookings and users.`)) return;
    setBusyId(u.id); setNotice(null);
    try {
      await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { role } });
      setNotice({ tone: 'success', text: `${u.name} is now ${role === 'admin' ? 'an administrator' : 'a regular fan'}.` });
      await load();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally { setBusyId(null); }
  };

  return (
    <div>
      <AdminHeader eyebrow="Community" title="Registered users." subtitle="Every NEXORA account, its role and its booking activity. Promote trusted staff to administrators here." />
      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ash" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name or email…" className="input !rounded-full !py-2.5 !pl-10 !text-xs" aria-label="Search users" />
        </div>
        <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">{filtered.length} of {users.length} accounts</p>
      </div>
      {loading ? <LoadingRows label="Loading users" /> : (
        <TableWrap>
          <thead className="bg-white/[0.025]"><tr><Th>Fan</Th><Th>Role</Th><Th>Phone</Th><Th>Joined</Th><Th>Bookings</Th><Th>Confirmed spend</Th><Th className="text-right">Access</Th></tr></thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                <Td>
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full border border-white/10 bg-white/[0.04] font-display text-xs font-bold text-lime">{u.name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')}</span>
                    <div><span className="text-xs font-bold text-mist">{u.name} {u.id === me?.id && <span className="font-mono text-[0.55rem] font-normal text-ash">(you)</span>}</span><p className="text-[0.62rem] text-ash">{u.email}</p></div>
                  </div>
                </Td>
                <Td><Pill value={u.role} /></Td>
                <Td className="text-xs">{u.phone || '—'}</Td>
                <Td className="whitespace-nowrap text-[0.68rem] text-ash">{formatDateTime(u.createdAt)}</Td>
                <Td className="text-xs">{u.bookingCount}<p className="text-[0.62rem] text-ash">{u.confirmedCount} confirmed</p></Td>
                <Td className="whitespace-nowrap text-xs font-semibold text-mist">{formatMoney(u.spendCents)}</Td>
                <Td className="text-right">
                  <button
                    type="button"
                    disabled={u.id === me?.id || busyId === u.id}
                    onClick={() => void changeRole(u, u.role === 'admin' ? 'user' : 'admin')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime disabled:cursor-not-allowed disabled:opacity-35"
                    title={u.id === me?.id ? 'You cannot change your own role.' : undefined}
                  >
                    {u.role === 'admin' ? <><UserRound size={12} /> Make fan</> : <><ShieldCheck size={12} /> Make admin</>}
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}

// ── Transactions ──────────────────────────────────────────────────
export function TransactionsTab() {
  const [rows, setRows] = useState<AdminTransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [provider, setProvider] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    api<{ transactions: AdminTransactionRow[] }>('/admin/transactions')
      .then((r) => setRows(r.transactions))
      .catch((err) => setNotice(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => (!provider || r.provider === provider) && (!q || `${r.reference} ${r.userName} ${r.userEmail} ${r.eventTitle} ${r.status}`.toLowerCase().includes(q)));
  }, [rows, provider, query]);

  const collected = rows.filter((r) => r.status === 'paid' || r.status === 'demo_paid');
  const totals = {
    gross: collected.reduce((sum, r) => sum + r.amountCents, 0),
    demo: collected.filter((r) => r.provider === 'demo').length,
    stripe: collected.filter((r) => r.provider === 'stripe').length,
    refunded: rows.filter((r) => r.status === 'refunded').length,
  };

  return (
    <div>
      <AdminHeader eyebrow="Finance" title="Transactions." subtitle="Every payment attempt in the system, with its provider and settlement status." />
      {notice && <AdminNotice tone="error" onClose={() => setNotice('')}>{notice}</AdminNotice>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Collected (paid + demo)', value: formatMoney(totals.gross) },
          { label: 'Demo settlements', value: totals.demo.toLocaleString() },
          { label: 'Stripe settlements', value: totals.stripe.toLocaleString() },
          { label: 'Refunded / released', value: totals.refunded.toLocaleString() },
        ].map((c) => (
          <div key={c.label} className="card p-4"><p className="font-mono text-[0.54rem] uppercase tracking-[0.14em] text-ash">{c.label}</p><p className="mt-2 font-display text-2xl font-bold text-mist">{c.value}</p></div>
        ))}
      </div>
      <AdminNotice tone="info">
        <strong>Demo payments are not real money.</strong> Rows labelled <em>Demo · demo paid</em> come from the built-in demo checkout and represent no card charge or bank settlement. Real test/live settlements appear as <em>Stripe · paid</em> only when a Stripe key is configured.
      </AdminNotice>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ash" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Reference, fan or event…" className="input !rounded-full !py-2.5 !pl-10 !text-xs" aria-label="Search transactions" />
        </div>
        <div className="flex gap-1.5">
          {[['', 'All providers'], ['demo', 'Demo'], ['stripe', 'Stripe']].map(([v, label]) => (
            <button key={v} type="button" onClick={() => setProvider(v)} className={`chip ${provider === v ? 'chip-active' : ''}`}>{label}</button>
          ))}
        </div>
        <span className="font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ash sm:ml-auto">{filtered.length} of {rows.length} payments</span>
      </div>

      {loading ? <LoadingRows label="Loading transactions" /> : filtered.length === 0 ? (
        <EmptyState icon={<ReceiptText size={24} />} title="No transactions found" body="Payments are recorded when a fan starts checkout and update as soon as settlement completes." />
      ) : (
        <TableWrap>
          <thead className="bg-white/[0.025]"><tr><Th>Payment</Th><Th>Booking / event</Th><Th>Fan</Th><Th>Provider</Th><Th>Status</Th><Th>Amount</Th><Th>Date</Th></tr></thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                <Td><span className="font-mono text-[0.66rem] text-mist">#{r.id}</span><p className="truncate font-mono text-[0.55rem] text-ash">{r.providerRef || 'no provider ref'}</p></Td>
                <Td><span className="font-mono text-[0.66rem] text-lime">{r.reference}</span><p className="max-w-[220px] truncate text-[0.66rem] text-ash">{r.eventTitle}</p></Td>
                <Td><span className="text-xs font-bold text-mist">{r.userName}</span><p className="text-[0.62rem] text-ash">{r.userEmail}</p></Td>
                <Td><span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-mist">{r.provider}</span></Td>
                <Td><Pill value={r.status} /></Td>
                <Td className="whitespace-nowrap text-xs font-semibold text-mist">{formatMoney(r.amountCents, r.currency)}</Td>
                <Td className="whitespace-nowrap text-[0.68rem] text-ash">{formatDateTime(r.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, CalendarPlus, CreditCard, Ticket, TrendingUp, Users } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDateTime, formatMoney } from '@shared/format';
import { AdminHeader, AdminNotice, LoadingRows, Pill } from './shared';

interface StatsData {
  stats: {
    revenueCents: number; bookings: number; confirmedBookings: number; pendingBookings: number; cancelledBookings: number;
    ticketsSold: number; tickets: number; users: number; events: number; upcomingEvents: number; occupancy: number;
    demoPayments: number; stripePayments: number;
  };
  salesByEvent: { id: number; title: string; kickoffAt: string; capacity: number; sold: number; revenueCents: number }[];
  recentBookings: { id: number; reference: string; status: string; totalCents: number; createdAt: string; userName: string; userEmail: string; eventTitle: string }[];
}

export function OverviewTab({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await api<StatsData>('/admin/stats'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading && !data) return <LoadingRows label="Crunching live booking data" />;
  if (error && !data) return <AdminNotice tone="error">{error}</AdminNotice>;
  if (!data) return null;

  const s = data.stats;
  const maxRevenue = Math.max(1, ...data.salesByEvent.map((e) => e.revenueCents));

  const cards = [
    { label: 'Total revenue', value: formatMoney(s.revenueCents), sub: `${s.demoPayments} demo · ${s.stripePayments} Stripe payments`, icon: TrendingUp, accent: 'text-lime' },
    { label: 'Tickets sold', value: s.ticketsSold.toLocaleString(), sub: `${s.tickets.toLocaleString()} ticket records in total`, icon: Ticket, accent: 'text-lime' },
    { label: 'Occupancy', value: `${s.occupancy}%`, sub: `Across ${s.upcomingEvents} upcoming events`, icon: Users, accent: 'text-info' },
    { label: 'Bookings', value: s.bookings.toLocaleString(), sub: `${s.confirmedBookings} confirmed · ${s.pendingBookings} pending`, icon: CalendarPlus, accent: 'text-gold' },
  ];

  return (
    <div>
      <AdminHeader
        eyebrow="Control room"
        title="Matchday overview."
        subtitle="Live commercial and operational pulse of the NEXORA network."
        actions={
          <>
            <button type="button" onClick={() => onNavigate('events')} className="btn btn-primary btn-sm"><CalendarPlus size={15} /> Manage events</button>
            <button type="button" onClick={() => onNavigate('bookings')} className="btn btn-secondary btn-sm">View bookings</button>
          </>
        }
      />

      {error && <AdminNotice tone="error" onClose={() => setError('')}>{error}</AdminNotice>}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card relative overflow-hidden p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash">{c.label}</p>
              <c.icon size={17} className={c.accent} />
            </div>
            <p className="mt-4 font-display text-[2rem] font-bold leading-none tracking-tight text-mist">{c.value}</p>
            <p className="mt-2 text-[0.68rem] text-ash">{c.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        {/* Sales by event */}
        <section className="card p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="eyebrow">Sales by event</span>
              <h2 className="mt-2 font-display text-xl font-bold tracking-tight text-mist">Revenue & seats sold</h2>
            </div>
            <span className={`rounded-full border px-3 py-1 font-mono text-[0.56rem] uppercase tracking-[0.12em] ${s.stripePayments > 0 ? 'border-lime/30 bg-lime/[0.07] text-lime' : 'border-info/25 bg-info/[0.06] text-info'}`}>
              {s.stripePayments > 0 ? 'Stripe + demo records' : 'Demo payments active'}
            </span>
          </div>
          <div className="mt-6 space-y-5">
            {data.salesByEvent.length === 0 && <p className="rounded-2xl border border-dashed border-line p-6 text-center text-xs text-ash">No upcoming events yet.</p>}
            {data.salesByEvent.map((e) => {
              const pct = e.capacity > 0 ? Math.round((e.sold / e.capacity) * 100) : 0;
              return (
                <div key={e.id}>
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="truncate text-sm font-bold text-mist">{e.title}</p>
                    <p className="flex-none font-mono text-[0.62rem] text-ash"><span className="text-mist">{e.sold.toLocaleString()}</span> / {e.capacity.toLocaleString()} · {formatMoney(e.revenueCents)}</p>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#78b31a] to-lime" style={{ width: `${Math.max(2, Math.min(100, (e.revenueCents / maxRevenue) * 100))}%` }} />
                  </div>
                  <p className="mt-1 font-mono text-[0.55rem] uppercase tracking-[0.1em] text-ash/70">{pct}% of seats sold · {formatDateTime(e.kickoffAt)}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent bookings */}
        <section className="card p-5 md:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="eyebrow">Live activity</span>
              <h2 className="mt-2 font-display text-xl font-bold tracking-tight text-mist">Latest bookings</h2>
            </div>
            <button type="button" onClick={() => onNavigate('bookings')} className="inline-flex items-center gap-1 text-xs font-bold text-lime hover:text-mist">All <ArrowUpRight size={13} /></button>
          </div>
          <div className="mt-5 space-y-2.5">
            {data.recentBookings.length === 0 && <p className="rounded-2xl border border-dashed border-line p-5 text-center text-xs text-ash">No bookings yet.</p>}
            {data.recentBookings.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.02] px-3.5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-mist">{b.userName} <span className="font-normal text-ash">· {b.eventTitle}</span></p>
                  <p className="mt-0.5 font-mono text-[0.56rem] text-ash">{b.reference} · {formatDateTime(b.createdAt)}</p>
                </div>
                <div className="flex flex-none flex-col items-end gap-1">
                  <span className="font-display text-sm font-bold text-mist">{formatMoney(b.totalCents)}</span>
                  <Pill value={b.status} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.07] pt-5">
            <button type="button" onClick={() => onNavigate('seating')} className="rounded-2xl border border-line bg-white/[0.02] p-3.5 text-left transition-colors hover:border-lime/35">
              <p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Inventory</p>
              <p className="mt-1.5 text-sm font-bold text-mist">Manage seating <ArrowUpRight size={13} className="inline text-lime" /></p>
            </button>
            <button type="button" onClick={() => onNavigate('transactions')} className="rounded-2xl border border-line bg-white/[0.02] p-3.5 text-left transition-colors hover:border-lime/35">
              <p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Finance</p>
              <p className="mt-1.5 text-sm font-bold text-mist">Transactions <CreditCard size={13} className="inline text-lime" /></p>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

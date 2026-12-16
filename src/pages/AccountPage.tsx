import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, CalendarDays, CheckCircle2, Clock, CreditCard, LayoutGrid, LockKeyhole, Mail, MapPin, Phone, QrCode,
  ReceiptText, Settings, ShieldCheck, Ticket, UserRound, XCircle,
} from 'lucide-react';
import type { BookingDto, TicketDto, UserDto } from '@shared/types';
import { formatEventDate, formatMoney } from '@shared/format';
import { api, errorFields, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Modal } from '../components/ui/Modal';
import { EmptyState, Notice, PageLoader } from '../components/ui/Feedback';
import { TeamCrest } from '../components/brand/TeamCrest';

interface Overview {
  bookings: BookingDto[];
  tickets: TicketDto[];
  stats: { bookings: number; tickets: number; upcoming: number; spendCents: number };
}

type TabKey = 'overview' | 'tickets' | 'bookings' | 'settings';

const TABS: { key: TabKey; label: string; icon: typeof Ticket }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'tickets', label: 'My tickets', icon: Ticket },
  { key: 'bookings', label: 'Bookings', icon: ReceiptText },
  { key: 'settings', label: 'Settings', icon: Settings },
];

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

function categoryColor(cat: string): string {
  return cat === 'vip' ? '#ffc857' : cat === 'premium' ? '#c8ff3d' : '#8fa8c8';
}

function BookingStatusBadge({ booking }: { booking: BookingDto }) {
  const config: Record<string, { label: string; className: string }> = {
    pending: { label: 'Awaiting payment', className: 'border-gold/40 bg-gold/10 text-gold' },
    confirmed: { label: 'Confirmed', className: 'border-lime/40 bg-lime/10 text-lime' },
    cancelled: { label: 'Cancelled', className: 'border-white/15 bg-white/[0.04] text-ash' },
    expired: { label: 'Expired', className: 'border-danger/35 bg-danger/10 text-[#ffb4b4]' },
  };
  const c = config[booking.status] ?? config.pending;
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[0.56rem] font-semibold uppercase tracking-[0.12em] ${c.className}`}>{c.label}</span>;
}

function SeatSummary({ booking }: { booking: BookingDto }) {
  const groups = new Map<string, string[]>();
  for (const s of booking.seats) {
    const key = s.sectionCode;
    const g = groups.get(key) ?? [];
    g.push(`${s.row}${s.number}`);
    groups.set(key, g);
  }
  return <span>{[...groups.entries()].map(([code, seats]) => `${code}: ${seats.join(', ')}`).join(' · ') || '—'}</span>;
}

export function AccountPage() {
  const { user, setUser, logout } = useAuth();
  const [sp, setSp] = useSearchParams();
  const tabParam = sp.get('tab');
  const tab: TabKey = tabParam === 'tickets' || tabParam === 'bookings' || tabParam === 'settings' ? tabParam : 'overview';

  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [activeTicket, setActiveTicket] = useState<TicketDto | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  // Profile form
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [profileFields, setProfileFields] = useState<Record<string, string>>({});
  const [savingProfile, setSavingProfile] = useState(false);
  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwFields, setPwFields] = useState<Record<string, string>>({});
  const [savingPw, setSavingPw] = useState(false);

  const load = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const res = await api<Overview>('/me/overview');
      setData(res);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'My NEXORA — Account';
    void load(true);
  }, [load]);

  useEffect(() => {
    setName(user?.name ?? '');
    setPhone(user?.phone ?? '');
  }, [user?.name, user?.phone]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const setTab = (key: TabKey) => {
    const next = new URLSearchParams(sp);
    if (key === 'overview') next.delete('tab');
    else next.set('tab', key);
    setSp(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tickets = useMemo(() => {
    const list = data?.tickets ?? [];
    return [...list].sort((a, b) => new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime());
  }, [data]);
  const now = Date.now();
  const upcomingTickets = tickets.filter((t) => new Date(t.kickoffAt).getTime() > now);
  const pastTickets = tickets.filter((t) => new Date(t.kickoffAt).getTime() <= now);
  const nextTicket = upcomingTickets[0] ?? null;

  const cancelBooking = async (booking: BookingDto) => {
    if (!window.confirm(`Release the seats for booking ${booking.reference}?`)) return;
    setCancellingId(booking.id);
    setNotice(null);
    try {
      await api(`/bookings/${booking.id}/cancel`, { method: 'POST' });
      setNotice({ tone: 'success', text: `Booking ${booking.reference} was cancelled and its seats were released.` });
      await load(false);
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setCancellingId(null);
    }
  };

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFields({});
    setNotice(null);
    try {
      const res = await api<{ user: UserDto }>('/auth/me', { method: 'PATCH', body: { name, phone } });
      setUser(res.user);
      setNotice({ tone: 'success', text: 'Your profile details were updated.' });
    } catch (err) {
      setProfileFields(errorFields(err));
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwFields({});
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setPwFields({ confirmPassword: 'New passwords do not match.' });
      return;
    }
    setSavingPw(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setNotice({ tone: 'success', text: 'Password changed. Your other sessions were signed out.' });
    } catch (err) {
      setPwFields(errorFields(err));
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setSavingPw(false);
    }
  };

  const ticketCard = (t: TicketDto, showQr = true) => {
    const d = formatEventDate(t.kickoffAt);
    const past = new Date(t.kickoffAt).getTime() <= now;
    return (
      <article key={t.id} className={`card overflow-hidden transition-colors hover:border-lime/25 ${past ? 'opacity-70' : ''}`}>
        <div className="flex items-stretch">
          <div className="flex w-[74px] flex-none flex-col items-center justify-center gap-0.5 border-r border-dashed border-white/12 bg-white/[0.025] px-2 py-4 text-center">
            <span className="font-mono text-[0.58rem] uppercase tracking-[0.14em] text-lime">{d.month}</span>
            <span className="font-display text-[2rem] font-bold leading-none text-mist">{d.day}</span>
            <span className="mt-1 font-mono text-[0.58rem] text-ash">{d.time}</span>
          </div>
          <div className="min-w-0 flex-1 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[0.55rem] uppercase tracking-[0.16em] text-ash">{t.competitionName}</p>
                <h3 className="mt-1 truncate font-display text-[1.1rem] font-bold leading-tight text-mist">{t.eventTitle}</h3>
              </div>
              <div className="flex flex-none -space-x-2">
                <TeamCrest shortName={t.homeTeam.shortName} primaryColor={t.homeTeam.primaryColor} secondaryColor={t.homeTeam.secondaryColor} name={t.homeTeam.name} className="h-8 w-8" />
                <TeamCrest shortName={t.awayTeam.shortName} primaryColor={t.awayTeam.primaryColor} secondaryColor={t.awayTeam.secondaryColor} name={t.awayTeam.name} className="h-8 w-8" />
              </div>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-ash">
              <span className="inline-flex items-center gap-1"><CalendarDays size={12} /> {d.weekday} {d.day} {d.month} · {d.time}</span>
              <span className="inline-flex items-center gap-1"><MapPin size={12} /> {t.stadiumName}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-lg border border-white/10 bg-black/25 px-2 py-1 font-display font-bold text-mist">Sec {t.sectionCode}</span>
                <span className="rounded-lg border border-white/10 bg-black/25 px-2 py-1 font-display font-bold text-mist">Row {t.row}</span>
                <span className="rounded-lg border border-white/10 bg-black/25 px-2 py-1 font-display font-bold text-mist">Seat {t.number}</span>
                <span className="hidden font-mono text-[0.55rem] uppercase tracking-[0.1em] sm:inline" style={{ color: categoryColor(t.sectionCategory) }}>{t.sectionCategory}</span>
              </div>
              <button type="button" onClick={() => setActiveTicket(t)} className="btn btn-secondary btn-sm !px-3 !py-1.5 text-[0.7rem]">
                <QrCode size={13} /> Open ticket
              </button>
            </div>
          </div>
          {showQr && t.qrDataUrl && (
            <div className="hidden w-[104px] flex-none items-center justify-center border-l border-dashed border-white/12 p-3 sm:flex">
              <img src={t.qrDataUrl} alt={`QR code for ${t.eventTitle}, seat ${t.sectionCode} ${t.row}${t.number}`} className="h-[78px] w-[78px] rounded-lg bg-white p-1" />
            </div>
          )}
        </div>
      </article>
    );
  };

  const tabContent: Record<TabKey, ReactNode> = {
    overview: (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Upcoming matches', value: data?.stats.upcoming ?? 0, icon: CalendarDays, accent: 'text-lime' },
            { label: 'Digital tickets', value: data?.stats.tickets ?? 0, icon: QrCode, accent: 'text-lime' },
            { label: 'Total bookings', value: data?.stats.bookings ?? 0, icon: ReceiptText, accent: 'text-info' },
            { label: 'Total spend', value: formatMoney(data?.stats.spendCents ?? 0), icon: CreditCard, accent: 'text-gold' },
          ].map((s) => (
            <div key={s.label} className="card p-4 md:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[0.56rem] uppercase tracking-[0.14em] text-ash">{s.label}</p>
                <s.icon size={16} className={s.accent} />
              </div>
              <p className="mt-3 font-display text-2xl font-bold leading-none text-mist md:text-3xl">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Next match */}
          <section className="card relative overflow-hidden p-5 md:p-7">
            <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-lime/10 blur-[80px]" />
            <div className="relative flex items-center justify-between gap-3">
              <span className="eyebrow">Your next match</span>
              {nextTicket && <span className="rounded-full border border-lime/30 bg-lime/[0.08] px-2.5 py-1 font-mono text-[0.56rem] uppercase tracking-[0.12em] text-lime">{upcomingTickets.length} upcoming ticket{upcomingTickets.length === 1 ? '' : 's'}</span>}
            </div>
            {nextTicket ? (
              <>
                <div className="relative mt-6 flex flex-wrap items-center gap-4 md:gap-6">
                  <TeamCrest shortName={nextTicket.homeTeam.shortName} primaryColor={nextTicket.homeTeam.primaryColor} secondaryColor={nextTicket.homeTeam.secondaryColor} name={nextTicket.homeTeam.name} className="h-14 w-14 md:h-16 md:w-16" />
                  <span className="font-display text-lg font-bold text-mist">{nextTicket.homeTeam.shortName}</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-lime/25 bg-lime/[0.08] font-display text-[0.6rem] font-bold tracking-[0.12em] text-lime">VS</span>
                  <span className="font-display text-lg font-bold text-mist">{nextTicket.awayTeam.shortName}</span>
                  <TeamCrest shortName={nextTicket.awayTeam.shortName} primaryColor={nextTicket.awayTeam.primaryColor} secondaryColor={nextTicket.awayTeam.secondaryColor} name={nextTicket.awayTeam.name} className="h-14 w-14 md:h-16 md:w-16" />
                </div>
                <h2 className="relative mt-5 font-display text-[1.8rem] font-bold leading-tight tracking-tight text-mist md:text-[2.2rem]">{nextTicket.eventTitle}</h2>
                <div className="relative mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ash">
                  <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} className="text-lime" /> {formatEventDate(nextTicket.kickoffAt).date} · {formatEventDate(nextTicket.kickoffAt).time}</span>
                  <span className="inline-flex items-center gap-1.5"><MapPin size={14} className="text-lime" /> {nextTicket.stadiumName}, {nextTicket.stadiumCity}</span>
                </div>
                <div className="relative mt-5 flex flex-wrap items-center gap-2">
                  <span className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-bold text-mist">Section {nextTicket.sectionCode}</span>
                  <span className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-bold text-mist">Row {nextTicket.row}</span>
                  <span className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-xs font-bold text-mist">Seat {nextTicket.number}</span>
                </div>
                <div className="relative mt-6 flex flex-wrap gap-3">
                  <button type="button" onClick={() => setActiveTicket(nextTicket)} className="btn btn-primary"><QrCode size={16} /> Show QR ticket</button>
                  <Link to={`/events/${nextTicket.eventSlug}`} className="btn btn-secondary">Match details</Link>
                </div>
              </>
            ) : (
              <div className="relative mt-6">
                <p className="text-sm leading-relaxed text-ash">No upcoming match in your account yet. Explore the 3D stadium, choose a seat with the view you want, and your ticket will appear here instantly after checkout.</p>
                <Link to="/events" className="btn btn-primary mt-5">Find a match <ArrowRight size={15} /></Link>
              </div>
            )}
          </section>

          {/* Recent bookings */}
          <section className="card p-5 md:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold tracking-tight text-mist">Recent bookings</h2>
              <button type="button" onClick={() => setTab('bookings')} className="text-xs font-bold text-lime hover:text-mist">View all</button>
            </div>
            <div className="mt-4 space-y-2.5">
              {(data?.bookings ?? []).slice(0, 4).map((b) => (
                <button key={b.id} type="button" onClick={() => setTab('bookings')} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.02] px-3.5 py-3 text-left transition-colors hover:border-lime/30">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-mist">{b.event?.title ?? `Event #${b.eventId}`}</p>
                    <p className="mt-0.5 font-mono text-[0.58rem] text-ash">{b.reference} · {b.seats.length} seat{b.seats.length === 1 ? '' : 's'}</p>
                  </div>
                  <span className="flex-none text-right">
                    <span className="block font-display text-sm font-bold text-mist">{formatMoney(b.totalCents)}</span>
                    <span className="mt-0.5 block text-[0.58rem] uppercase tracking-wide text-ash">{b.status}</span>
                  </span>
                </button>
              ))}
              {(data?.bookings.length ?? 0) === 0 && (
                <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-xs text-ash">No bookings yet. Your first matchday is waiting.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    ),

    tickets: (
      <div className="space-y-8">
        <div>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <span className="eyebrow">Upcoming</span>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-mist">Tickets for matchday</h2>
            </div>
            <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">{upcomingTickets.length} ticket{upcomingTickets.length === 1 ? '' : 's'}</span>
          </div>
          {upcomingTickets.length === 0 ? (
            <EmptyState icon={<Ticket size={24} />} title="No upcoming tickets yet" body="When you confirm a booking, each seat becomes a digital QR ticket that lives right here." action={<Link to="/events" className="btn btn-primary btn-sm">Find a match <ArrowRight size={14} /></Link>} />
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">{upcomingTickets.map((t) => ticketCard(t))}</div>
          )}
        </div>
        {pastTickets.length > 0 && (
          <div>
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <span className="eyebrow text-ash before:bg-ash before:shadow-none">Match archive</span>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-mist">Past tickets</h2>
              </div>
              <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">{pastTickets.length} ticket{pastTickets.length === 1 ? '' : 's'}</span>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">{pastTickets.map((t) => ticketCard(t))}</div>
          </div>
        )}
      </div>
    ),

    bookings: (
      <div>
        <div className="mb-5 flex items-end justify-between gap-3">
          <div>
            <span className="eyebrow">Booking history</span>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-mist">Every reservation, one place</h2>
          </div>
          <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">{data?.bookings.length ?? 0} total</span>
        </div>
        {(data?.bookings.length ?? 0) === 0 ? (
          <EmptyState icon={<ReceiptText size={24} />} title="No bookings yet" body="Your reservations, payment status and receipts will be listed here." action={<Link to="/events" className="btn btn-primary btn-sm">Browse matches <ArrowRight size={14} /></Link>} />
        ) : (
          <div className="space-y-3">
            {(data?.bookings ?? []).map((b) => {
              const d = b.event ? formatEventDate(b.event.kickoffAt) : null;
              const demo = b.payment?.provider === 'demo';
              return (
                <article key={b.id} className="card p-4 md:p-5">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-4">
                      <div className="flex h-[62px] w-[58px] flex-none flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/25">
                        <span className="font-mono text-[0.54rem] uppercase tracking-[0.12em] text-lime">{d?.month ?? '—'}</span>
                        <span className="font-display text-2xl font-bold leading-none text-mist">{d?.day ?? '—'}</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-lime">{b.reference}</span>
                          <BookingStatusBadge booking={b} />
                        </div>
                        <h3 className="mt-1.5 font-display text-lg font-bold leading-tight text-mist">{b.event?.title ?? `Event #${b.eventId}`}</h3>
                        <p className="mt-1 text-xs text-ash">{d ? `${d.weekday} ${d.day} ${d.month} ${d.year} · ${d.time}` : ''}{b.event ? ` · ${b.event.stadium.name}` : ''}</p>
                        <p className="mt-2 text-xs text-ash"><SeatSummary booking={b} /></p>
                        <p className="mt-1.5 text-[0.68rem] text-ash/75">{b.seats.length} seat{b.seats.length === 1 ? '' : 's'} · {formatMoney(b.totalCents)} · {b.payment ? (demo ? 'Demo payment' : 'Stripe Checkout') : 'No payment'} ({b.payment?.status.replace('_', ' ') ?? '—'})</p>
                      </div>
                    </div>
                    <div className="flex flex-none flex-wrap items-center gap-2 lg:justify-end">
                      {b.status === 'pending' && (
                        <>
                          <Link to={`/checkout/${b.id}`} className="btn btn-primary btn-sm">Complete payment <ArrowRight size={14} /></Link>
                          <button type="button" onClick={() => void cancelBooking(b)} disabled={cancellingId === b.id} className="btn btn-danger btn-sm">{cancellingId === b.id ? 'Cancelling…' : 'Cancel'}</button>
                        </>
                      )}
                      {b.status === 'confirmed' && <Link to={`/checkout/${b.id}`} className="btn btn-secondary btn-sm">View tickets & receipt</Link>}
                      {(b.status === 'cancelled' || b.status === 'expired') && b.event && (
                        <Link to={`/stadium/${b.event.stadium.slug}?event=${b.event.slug}`} className="btn btn-secondary btn-sm">Choose seats again</Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    ),

    settings: (
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <form onSubmit={saveProfile} className="card p-5 md:p-7">
          <span className="eyebrow">Profile</span>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-mist">Personal details</h2>
          <p className="mt-2 text-sm leading-relaxed text-ash">Used for booking confirmations and your digital tickets.</p>
          <div className="mt-6 space-y-5">
            <div>
              <label htmlFor="acc-name" className="label">Full name</label>
              <div className="relative">
                <UserRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
                <input id="acc-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} className="input !py-3 !pl-11" aria-invalid={Boolean(profileFields.name)} />
              </div>
              {profileFields.name && <p className="mt-1.5 text-xs text-[#ff9a9a]">{profileFields.name}</p>}
            </div>
            <div>
              <label htmlFor="acc-email" className="label">Email address</label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash/60" />
                <input id="acc-email" type="email" value={user?.email ?? ''} disabled className="input !cursor-not-allowed !py-3 !pl-11 opacity-60" />
              </div>
              <p className="mt-1.5 text-[0.66rem] text-ash/70">The sign-in email cannot be changed here. Contact support if you need to move your account.</p>
            </div>
            <div>
              <label htmlFor="acc-phone" className="label">Phone number <span className="normal-case tracking-normal text-ash/60">(optional)</span></label>
              <div className="relative">
                <Phone size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
                <input id="acc-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="+44 7700 900123" className="input !py-3 !pl-11" aria-invalid={Boolean(profileFields.phone)} />
              </div>
              {profileFields.phone && <p className="mt-1.5 text-xs text-[#ff9a9a]">{profileFields.phone}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[0.68rem] text-ash">
                <ShieldCheck size={13} className="text-lime" /> Role: <strong className="capitalize text-mist">{user?.role}</strong>
              </span>
              <button type="submit" disabled={savingProfile} className="btn btn-primary btn-sm">{savingProfile ? 'Saving…' : 'Save profile'}</button>
            </div>
          </div>
        </form>

        <div className="space-y-6">
          <form onSubmit={savePassword} className="card p-5 md:p-7">
            <span className="eyebrow">Security</span>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-mist">Change password</h2>
            <p className="mt-2 text-sm leading-relaxed text-ash">Use at least 8 characters with letters and numbers. Other devices will be signed out.</p>
            <div className="mt-6 space-y-4">
              <div>
                <label htmlFor="acc-current-pw" className="label">Current password</label>
                <input id="acc-current-pw" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required className="input !py-3" aria-invalid={Boolean(pwFields.currentPassword)} />
                {pwFields.currentPassword && <p className="mt-1.5 text-xs text-[#ff9a9a]">{pwFields.currentPassword}</p>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="acc-new-pw" className="label">New password</label>
                  <input id="acc-new-pw" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required className="input !py-3" aria-invalid={Boolean(pwFields.newPassword)} />
                  {pwFields.newPassword && <p className="mt-1.5 text-xs text-[#ff9a9a]">{pwFields.newPassword}</p>}
                </div>
                <div>
                  <label htmlFor="acc-confirm-pw" className="label">Confirm new password</label>
                  <input id="acc-confirm-pw" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required className="input !py-3" aria-invalid={Boolean(pwFields.confirmPassword)} />
                  {pwFields.confirmPassword && <p className="mt-1.5 text-xs text-[#ff9a9a]">{pwFields.confirmPassword}</p>}
                </div>
              </div>
              <button type="submit" disabled={savingPw} className="btn btn-primary btn-sm">{savingPw ? 'Updating…' : 'Update password'}</button>
            </div>
          </form>

          <div className="card flex items-start gap-3 p-5">
            <LockKeyhole size={18} className="mt-0.5 flex-none text-lime" />
            <div>
              <p className="text-sm font-bold text-mist">Session security</p>
              <p className="mt-1 text-xs leading-relaxed text-ash">You are signed in with an HTTP-only session cookie that expires after 7 days. Signing out on a shared device ends the session immediately.</p>
              <button type="button" onClick={() => void logout()} className="mt-4 btn btn-secondary btn-sm">Sign out of this device</button>
            </div>
          </div>
        </div>
      </div>
    ),
  };

  return (
    <div className="min-h-screen bg-void pb-24 pt-28 md:pt-32">
      <div className="nx-container">
        {/* Profile header */}
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 flex-none items-center justify-center rounded-[1.3rem] bg-lime font-display text-xl font-bold text-void shadow-[0_0_40px_rgba(200,255,61,0.25)] md:h-20 md:w-20 md:text-2xl">
              {initials(user?.name ?? 'NX')}
            </span>
            <div>
              <span className="eyebrow">Your NEXORA</span>
              <h1 className="mt-2 font-display text-[clamp(2rem,4.4vw,3.4rem)] font-bold leading-[0.95] tracking-tight text-mist">
                Welcome back, {user?.name.split(' ')[0]}.
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ash">
                <span>{user?.email}</span>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 font-mono text-[0.55rem] uppercase tracking-[0.1em] text-mist/80"><ShieldCheck size={11} className="text-lime" /> {user?.role}</span>
              </p>
            </div>
          </div>
          <Link to="/events" className="btn btn-primary btn-sm self-start md:self-auto">Book another match <ArrowRight size={14} /></Link>
        </div>

        {/* Tabs */}
        <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto border-b border-white/[0.07] pb-3">
          {TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex flex-none items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition-all ${
                  active ? 'bg-lime text-void' : 'text-ash hover:bg-white/[0.05] hover:text-mist'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <t.icon size={15} /> {t.label}
                {t.key === 'tickets' && (data?.stats.tickets ?? 0) > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 font-mono text-[0.56rem] ${active ? 'bg-void/15 text-void' : 'bg-white/[0.07] text-ash'}`}>{data?.stats.tickets}</span>
                )}
              </button>
            );
          })}
        </div>

        {notice && <Notice tone={notice.tone} className="mt-6">{notice.text}</Notice>}

        <div className="mt-7">
          {loading && !data ? (
            <PageLoader label="Loading your account" />
          ) : error && !data ? (
            <Notice tone="error">{error}</Notice>
          ) : (
            tabContent[tab]
          )}
        </div>
      </div>

      {/* QR ticket modal */}
      <Modal
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title="Your digital ticket"
        subtitle={activeTicket ? `${activeTicket.competitionName} · ${activeTicket.stadiumName}` : undefined}
        size="md"
      >
        {activeTicket && (
          <div>
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className="flex-none rounded-2xl bg-white p-3">
                {activeTicket.qrDataUrl ? (
                  <img src={activeTicket.qrDataUrl} alt={`QR code for ticket ${activeTicket.ticketCode}`} className="h-[188px] w-[188px]" />
                ) : (
                  <div className="flex h-[188px] w-[188px] items-center justify-center text-void"><QrCode size={64} /></div>
                )}
              </div>
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex items-center justify-center gap-2 sm:justify-start">
                  <TeamCrest shortName={activeTicket.homeTeam.shortName} primaryColor={activeTicket.homeTeam.primaryColor} secondaryColor={activeTicket.homeTeam.secondaryColor} name={activeTicket.homeTeam.name} className="h-10 w-10" />
                  <TeamCrest shortName={activeTicket.awayTeam.shortName} primaryColor={activeTicket.awayTeam.primaryColor} secondaryColor={activeTicket.awayTeam.secondaryColor} name={activeTicket.awayTeam.name} className="h-10 w-10" />
                </div>
                <h3 className="mt-3 font-display text-2xl font-bold leading-tight tracking-tight text-mist">{activeTicket.eventTitle}</h3>
                <p className="mt-2 text-sm text-ash">{formatEventDate(activeTicket.kickoffAt).date} · {formatEventDate(activeTicket.kickoffAt).time}</p>
                <p className="mt-1 text-sm text-ash">{activeTicket.stadiumName}, {activeTicket.stadiumCity}</p>
                <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-lime/30 bg-lime/[0.08] px-3 py-1.5 font-mono text-[0.62rem] font-semibold tracking-[0.08em] text-lime">
                  <QrCode size={13} /> {activeTicket.ticketCode}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-2">
              <div className="rounded-2xl border border-line bg-white/[0.02] p-3.5 text-center">
                <p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Section</p>
                <p className="mt-1 font-display text-2xl font-bold text-mist">{activeTicket.sectionCode}</p>
              </div>
              <div className="rounded-2xl border border-line bg-white/[0.02] p-3.5 text-center">
                <p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Row</p>
                <p className="mt-1 font-display text-2xl font-bold text-mist">{activeTicket.row}</p>
              </div>
              <div className="rounded-2xl border border-line bg-white/[0.02] p-3.5 text-center">
                <p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Seat</p>
                <p className="mt-1 font-display text-2xl font-bold text-mist">{activeTicket.number}</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[0.68rem] text-ash">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={13} className="text-lime" /> Valid ticket · {activeTicket.sectionCategory.toUpperCase()} category</span>
              <span className="font-mono">Ticket #{activeTicket.id}</span>
            </div>
            <p className="mt-4 rounded-2xl border border-white/[0.07] bg-black/25 px-4 py-3 text-xs leading-relaxed text-ash">
              Show this QR code at the turnstile. Each scan is checked against the live booking status — keep it private and arrive at least 30 minutes before kick-off.
            </p>
            <p className="mt-3 flex items-start gap-2 text-[0.65rem] text-ash/70"><Clock size={12} className="mt-0.5 flex-none" /> Need to verify a ticket? Ticket codes can be checked by venue staff against the NEXORA API.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

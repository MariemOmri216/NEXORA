import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, Clock, CreditCard, Info, LockKeyhole, MapPin, QrCode,
  ShieldCheck, Ticket, XCircle,
} from 'lucide-react';
import type { BookingDto } from '@shared/types';
import { formatEventDate, formatMoney } from '@shared/format';
import { api, errorMessage } from '../lib/api';
import { StadiumPoster, posterVariantForSlug } from '../components/StadiumPoster';
import { TeamCrest } from '../components/brand/TeamCrest';
import { Notice, PageLoader } from '../components/ui/Feedback';

function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function statusBadge(booking: BookingDto) {
  const map: Record<string, { label: string; className: string }> = {
    pending: { label: 'Awaiting payment', className: 'border-gold/40 bg-gold/10 text-gold' },
    confirmed: { label: 'Confirmed', className: 'border-lime/40 bg-lime/10 text-lime' },
    cancelled: { label: 'Cancelled', className: 'border-white/15 bg-white/[0.04] text-ash' },
    expired: { label: 'Hold expired', className: 'border-danger/35 bg-danger/10 text-[#ffb4b4]' },
  };
  const item = map[booking.status] ?? map.pending;
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[0.6rem] font-semibold uppercase tracking-[0.12em] ${item.className}`}>{item.label}</span>;
}

function paymentLabel(booking: BookingDto): { text: string; demo: boolean } {
  const p = booking.payment;
  if (!p) return { text: 'No payment record', demo: false };
  if (p.provider === 'demo') {
    if (p.status === 'demo_paid') return { text: 'Demo checkout — no real charge', demo: true };
    if (p.status === 'refunded') return { text: 'Demo payment released (no real refund needed)', demo: true };
    if (p.status === 'failed') return { text: 'Demo payment not completed', demo: true };
    return { text: 'Demo checkout — card not charged', demo: true };
  }
  if (p.status === 'paid') return { text: 'Paid securely via Stripe Checkout', demo: false };
  if (p.status === 'refunded') return { text: 'Refunded via Stripe', demo: false };
  if (p.status === 'failed') return { text: 'Stripe payment was not completed', demo: false };
  return { text: 'Stripe Checkout — awaiting payment', demo: false };
}

export function CheckoutPage() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const [booking, setBooking] = useState<BookingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [now, setNow] = useState(Date.now());
  const syncTried = useRef(false);

  const fetchBooking = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const res = await api<{ booking: BookingDto }>(`/bookings/${id}`);
      setBooking(res.booking);
      setError(null);
      return res.booking;
    } catch (err) {
      setError(errorMessage(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, [id]);

  const pay = useCallback(async () => {
    if (!booking || paying) return;
    setPaying(true);
    setNotice(null);
    try {
      const res = await api<{ status: 'confirmed' | 'redirect'; booking?: BookingDto; checkoutUrl?: string }>(`/bookings/${booking.id}/pay`, { method: 'POST' });
      if (res.status === 'redirect' && res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      if (res.booking) setBooking(res.booking);
      setPaying(false);
    } catch (err) {
      setNotice(errorMessage(err));
      setPaying(false);
      await fetchBooking(false);
    }
  }, [booking, paying, fetchBooking]);

  // Initial load + Stripe return sync.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const b = await fetchBooking(true);
      if (cancelled || !b) return;
      const paidParam = sp.get('paid') === '1';
      const cancelledParam = sp.get('cancelled') === '1';
      if (cancelledParam) {
        setNotice('Stripe Checkout was cancelled. Your seats are still held until the timer runs out — you can try again below.');
        sp.delete('cancelled');
        setSp(sp, { replace: true });
      }
      if (paidParam && b.status === 'pending' && b.payment?.provider === 'stripe' && !syncTried.current) {
        syncTried.current = true;
        try {
          const res = await api<{ status: 'confirmed' | 'redirect'; booking?: BookingDto; checkoutUrl?: string }>(`/bookings/${b.id}/pay`, { method: 'POST' });
          if (!cancelled && res.booking) setBooking(res.booking);
        } catch (err) {
          if (!cancelled) setNotice(errorMessage(err));
        }
        sp.delete('paid');
        setSp(sp, { replace: true });
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Countdown ticker while a hold is active.
  useEffect(() => {
    if (booking?.status !== 'pending') return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [booking?.status]);

  const expiresAt = booking ? new Date(booking.expiresAt).getTime() : 0;
  const secondsLeft = booking?.status === 'pending' ? Math.max(0, Math.floor((expiresAt - now) / 1000)) : 0;

  // When the hold runs out, refresh from the API (the server releases the seats).
  useEffect(() => {
    if (booking?.status === 'pending' && secondsLeft === 0 && expiresAt > 0) {
      void fetchBooking(false);
    }
  }, [booking?.status, secondsLeft, expiresAt, fetchBooking]);

  useEffect(() => {
    document.title = 'Checkout — NEXORA';
  }, []);

  const cancel = async () => {
    if (!booking || cancelling) return;
    if (!window.confirm('Release these seats and cancel this booking?')) return;
    setCancelling(true);
    setNotice(null);
    try {
      const res = await api<{ booking: BookingDto }>(`/bookings/${booking.id}/cancel`, { method: 'POST' });
      setBooking(res.booking);
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  const event = booking?.event;
  const d = event ? formatEventDate(event.kickoffAt) : null;
  const payInfo = booking ? paymentLabel(booking) : null;
  const seconds = booking?.seats ? booking.seats.length : 0;
  const timerUrgent = secondsLeft > 0 && secondsLeft < 120;

  const sectionSummary = useMemo(() => {
    if (!booking) return '';
    const groups = new Map<string, number>();
    for (const s of booking.seats) groups.set(s.sectionCode, (groups.get(s.sectionCode) ?? 0) + 1);
    return [...groups.entries()].map(([code, n]) => `${code} ×${n}`).join(' · ');
  }, [booking]);

  if (loading) return <PageLoader label="Loading your booking" />;

  if (error || !booking) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center px-6 pt-24">
        <div className="card max-w-lg p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-lime"><Ticket size={24} /></div>
          <h1 className="mt-5 font-display text-3xl font-bold text-mist">We couldn’t open this booking.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ash">{error ?? 'The booking does not exist, or it belongs to another account.'}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/account?tab=bookings" className="btn btn-primary btn-sm">My bookings <ArrowRight size={15} /></Link>
            <Link to="/events" className="btn btn-secondary btn-sm">Browse matches</Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Confirmed state ───────────────────────────────────────────────
  if (booking.status === 'confirmed') {
    return (
      <div className="bg-void pb-24 pt-28 md:pb-32">
        <div className="nx-container">
          <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-ash">
            <Link to={`/events/${event?.slug ?? ''}`} className="inline-flex items-center gap-1.5 hover:text-lime"><ArrowLeft size={13} /> Back to match</Link>
            <span className="text-ash/40">/</span><span>Booking {booking.reference}</span>
          </div>

          <section className="card relative mt-5 overflow-hidden !rounded-[2rem] p-6 md:p-10">
            <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-lime/15 blur-[100px]" />
            <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4 md:gap-6">
                <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-lime text-void md:h-16 md:w-16"><CheckCircle2 size={30} strokeWidth={2.2} /></span>
                <div>
                  <span className="eyebrow">Booking confirmed</span>
                  <h1 className="display mt-3 text-[clamp(2.4rem,5vw,4.4rem)] uppercase text-mist">You’re going<br />to the match.</h1>
                  <p className="mt-4 max-w-xl text-sm leading-relaxed text-ash">
                    {seconds} digital ticket{seconds === 1 ? '' : 's'} {seconds === 1 ? 'is' : 'are'} ready for <strong className="text-mist">{event?.title}</strong>. Show the QR code{seconds === 1 ? '' : 's'} at the turnstile.
                  </p>
                </div>
              </div>
              <div className="flex flex-none flex-col gap-3 sm:flex-row lg:flex-col">
                <Link to="/account?tab=tickets" className="btn btn-primary"><QrCode size={16} /> Open my tickets</Link>
                <Link to="/events" className="btn btn-secondary">Browse more matches <ArrowRight size={15} /></Link>
              </div>
            </div>
          </section>

          {payInfo?.demo && <Notice tone="info" className="mt-5"><strong>Demo payment:</strong> this booking was confirmed in demo mode. No card was charged and no real payment was taken.</Notice>}
          {notice && <Notice tone="error" className="mt-5">{notice}</Notice>}

          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold tracking-tight text-mist">Your digital tickets</h2>
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">{booking.tickets?.length ?? 0} ticket{booking.tickets?.length === 1 ? '' : 's'}</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {(booking.tickets ?? []).map((t) => {
                  const td = formatEventDate(t.kickoffAt);
                  return (
                    <article key={t.id} className="card overflow-hidden">
                      <div className="flex items-start justify-between gap-3 border-b border-dashed border-white/12 p-4">
                        <div className="min-w-0">
                          <p className="font-mono text-[0.56rem] uppercase tracking-[0.16em] text-lime">{t.competitionName}</p>
                          <h3 className="mt-1 truncate font-display text-lg font-bold leading-tight text-mist">{t.eventTitle}</h3>
                          <p className="mt-1 flex items-center gap-1.5 text-[0.68rem] text-ash"><CalendarDays size={12} /> {td.weekday} {td.day} {td.month} · {td.time}</p>
                        </div>
                        {t.qrDataUrl ? (
                          <img src={t.qrDataUrl} alt={`QR code for ticket ${t.ticketCode}`} className="h-[76px] w-[76px] flex-none rounded-xl bg-white p-1" />
                        ) : (
                          <span className="flex h-[76px] w-[76px] flex-none items-center justify-center rounded-xl bg-white/[0.05] text-ash"><QrCode size={26} /></span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 p-4">
                        <div><p className="font-mono text-[0.52rem] uppercase tracking-[0.12em] text-ash">Section</p><p className="mt-1 font-display text-lg font-bold text-mist">{t.sectionCode}</p></div>
                        <div><p className="font-mono text-[0.52rem] uppercase tracking-[0.12em] text-ash">Row</p><p className="mt-1 font-display text-lg font-bold text-mist">{t.row}</p></div>
                        <div><p className="font-mono text-[0.52rem] uppercase tracking-[0.12em] text-ash">Seat</p><p className="mt-1 font-display text-lg font-bold text-mist">{t.number}</p></div>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-3">
                        <span className="truncate font-mono text-[0.6rem] text-ash">{t.ticketCode}</span>
                        <span className="flex-none text-[0.65rem] font-bold" style={{ color: t.sectionCategory === 'vip' ? '#ffc857' : t.sectionCategory === 'premium' ? '#c8ff3d' : '#8fa8c8' }}>{t.sectionCategory.toUpperCase()}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <aside className="space-y-4 lg:sticky lg:top-[92px]">
              <div className="glass-strong rounded-[1.6rem] p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-mist">Order summary</h2>
                  {statusBadge(booking)}
                </div>
                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between gap-4"><dt className="text-ash">Booking reference</dt><dd className="font-mono text-xs font-semibold text-mist">{booking.reference}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-ash">Match</dt><dd className="text-right font-semibold text-mist">{event?.title}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-ash">Venue</dt><dd className="text-right text-mist/85">{event?.stadium.name}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-ash">Kick-off</dt><dd className="text-right text-mist/85">{d ? `${d.date} · ${d.time}` : '—'}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-ash">Seats</dt><dd className="text-right text-mist/85">{booking.seats.map((s) => `${s.sectionCode}-${s.row}${s.number}`).join(', ')}</dd></div>
                </dl>
                <div className="mt-5 border-t border-white/[0.08] pt-4">
                  <div className="flex items-end justify-between"><span className="text-sm text-ash">Total paid</span><span className="font-display text-2xl font-bold text-mist">{formatMoney(booking.totalCents)}</span></div>
                  <p className="mt-3 flex items-start gap-2 text-[0.68rem] leading-relaxed text-ash"><CreditCard size={13} className="mt-0.5 flex-none text-lime/80" /> {payInfo?.text}</p>
                </div>
              </div>
              <div className="card flex items-start gap-3 p-4">
                <ShieldCheck size={18} className="mt-0.5 flex-none text-lime" />
                <p className="text-xs leading-relaxed text-ash">Each ticket has a unique code. If you sell or share a seat, make sure only one person presents its QR code.</p>
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  // ── Cancelled / expired state ─────────────────────────────────────
  if (booking.status === 'cancelled' || booking.status === 'expired') {
    const cancelled = booking.status === 'cancelled';
    return (
      <div className="flex min-h-[85vh] items-center justify-center px-6 pb-20 pt-28">
        <div className="card relative w-full max-w-xl overflow-hidden p-7 text-center md:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-ash">
            {cancelled ? <XCircle size={30} /> : <Clock size={30} />}
          </div>
          <span className="eyebrow mt-6 justify-center">{cancelled ? 'Booking cancelled' : 'Seat hold expired'}</span>
          <h1 className="display mt-3 text-4xl uppercase text-mist">{cancelled ? 'Those seats are back on sale.' : 'Time ran out on this hold.'}</h1>
          <p className="mt-4 text-sm leading-relaxed text-ash">
            {cancelled
              ? 'Your reservation was cancelled and the seats were released. No real charge was made in demo mode; Stripe refunds are handled by Stripe.'
              : 'Seats are held for 30 minutes while you pay. This hold expired and the seats were released for other fans.'}
          </p>
          <div className="mt-3 text-[0.68rem] text-ash/70">Reference {booking.reference} · {booking.seats.length} seat{booking.seats.length === 1 ? '' : 's'} · {formatMoney(booking.totalCents)}</div>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link to={event ? `/stadium/${event.stadium.slug}?event=${event.slug}` : '/events'} className="btn btn-primary">Choose seats again <ArrowRight size={15} /></Link>
            <Link to="/account?tab=bookings" className="btn btn-secondary">My bookings</Link>
          </div>
        </div>
      </div>
    );
  }

  // ── Pending payment state ─────────────────────────────────────────
  return (
    <div className="bg-void pb-24 pt-28 md:pt-32">
      <div className="nx-container">
        <div className="flex flex-wrap items-center gap-2 text-[0.7rem] text-ash">
          <Link to={event ? `/stadium/${event.stadium.slug}?event=${event.slug}` : '/events'} className="inline-flex items-center gap-1.5 hover:text-lime"><ArrowLeft size={13} /> Back to seats</Link>
          <span className="text-ash/40">/</span><span>Checkout</span>
        </div>

        <div className="mt-5 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="eyebrow">Secure checkout</span>
            <h1 className="display mt-3 text-[clamp(2.5rem,5vw,4.4rem)] uppercase text-mist">One last step.</h1>
          </div>
          <ol className="flex flex-wrap items-center gap-2 text-[0.66rem] font-semibold text-ash">
            <li className="inline-flex items-center gap-1.5 rounded-full border border-lime/30 bg-lime/[0.08] px-3 py-1.5 text-lime"><Check size={12} /> Seats held</li>
            <li className="inline-flex items-center gap-1.5 rounded-full bg-lime px-3 py-1.5 text-void"><span className="font-mono">2</span> Payment</li>
            <li className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5"><span className="font-mono">3</span> Tickets</li>
          </ol>
        </div>

        {notice && <Notice tone="error" className="mt-6">{notice}</Notice>}

        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_390px] lg:items-start">
          <div className="space-y-6">
            {/* Event card */}
            <section className="card overflow-hidden">
              <div className="relative h-[200px]">
                <StadiumPoster variant={event ? posterVariantForSlug(event.stadium.slug) : 'arena'} accent={event?.stadium.accent} className="absolute inset-0 h-full w-full" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070b08] via-[#070b08]/35 to-black/20" />
                <div className="absolute left-5 top-5 flex flex-wrap gap-2">
                  <span className="glass rounded-full px-3 py-1.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-mist">{event?.competition.name}</span>
                  {statusBadge(booking)}
                </div>
                <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {event && <TeamCrest shortName={event.homeTeam.shortName} primaryColor={event.homeTeam.primaryColor} secondaryColor={event.homeTeam.secondaryColor} name={event.homeTeam.name} className="h-11 w-11" />}
                    <span className="font-display text-2xl font-bold text-mist">{event?.title}</span>
                    {event && <TeamCrest shortName={event.awayTeam.shortName} primaryColor={event.awayTeam.primaryColor} secondaryColor={event.awayTeam.secondaryColor} name={event.awayTeam.name} className="h-11 w-11" />}
                  </div>
                </div>
              </div>
              <div className="grid gap-4 p-5 sm:grid-cols-3 md:p-6">
                <div className="flex items-start gap-2.5"><CalendarDays size={16} className="mt-0.5 flex-none text-lime" /><div><p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Kick-off</p><p className="mt-1 text-sm font-bold text-mist">{d ? `${d.weekday} ${d.day} ${d.month} ${d.year}` : '—'}</p><p className="text-xs text-ash">{d?.time} local time</p></div></div>
                <div className="flex items-start gap-2.5"><MapPin size={16} className="mt-0.5 flex-none text-lime" /><div><p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Venue</p><p className="mt-1 text-sm font-bold text-mist">{event?.stadium.name}</p><p className="text-xs text-ash">{event?.stadium.city}, {event?.stadium.country}</p></div></div>
                <div className="flex items-start gap-2.5"><Ticket size={16} className="mt-0.5 flex-none text-lime" /><div><p className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-ash">Your seats</p><p className="mt-1 text-sm font-bold text-mist">{sectionSummary || '—'}</p><p className="text-xs text-ash">{seconds} seat{seconds === 1 ? '' : 's'} · {booking.reference}</p></div></div>
              </div>
            </section>

            {/* Seat breakdown */}
            <section className="card p-5 md:p-6">
              <h2 className="font-display text-xl font-bold tracking-tight text-mist">Seat breakdown</h2>
              <div className="mt-4 overflow-hidden rounded-2xl border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-white/[0.03] font-mono text-[0.56rem] uppercase tracking-[0.14em] text-ash">
                    <tr>
                      <th className="px-4 py-3 font-medium">Section</th>
                      <th className="px-4 py-3 font-medium">Row</th>
                      <th className="px-4 py-3 font-medium">Seat</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 text-right font-medium">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {booking.seats.map((s) => (
                      <tr key={s.id} className="border-t border-line/70">
                        <td className="px-4 py-3 font-display text-base font-bold text-mist">{s.sectionCode}</td>
                        <td className="px-4 py-3 text-mist/85">{s.row}</td>
                        <td className="px-4 py-3 text-mist/85">{s.number}</td>
                        <td className="px-4 py-3 text-xs font-bold capitalize" style={{ color: s.sectionCategory === 'vip' ? '#ffc857' : s.sectionCategory === 'premium' ? '#c8ff3d' : '#8fa8c8' }}>{s.sectionCategory}</td>
                        <td className="px-4 py-3 text-right font-semibold text-mist">{formatMoney(s.priceCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-white/10 bg-white/[0.02]">
                    <tr>
                      <td colSpan={4} className="px-4 py-3.5 text-right text-sm font-bold text-mist">Total</td>
                      <td className="px-4 py-3.5 text-right font-display text-lg font-bold text-lime">{formatMoney(booking.totalCents)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </div>

          {/* Payment card */}
          <aside className="lg:sticky lg:top-[92px]">
            <div className="glass-strong overflow-hidden rounded-[1.7rem]">
              <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] p-5 md:p-6">
                <div>
                  <p className="font-mono text-[0.58rem] uppercase tracking-[0.16em] text-ash">Amount due</p>
                  <p className="mt-1 font-display text-[2.5rem] font-bold leading-none text-mist">{formatMoney(booking.totalCents)}</p>
                </div>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-lime/25 bg-lime/[0.08] text-lime"><CreditCard size={20} /></span>
              </div>

              <div className="p-5 md:p-6">
                <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${timerUrgent ? 'border-danger/35 bg-danger/[0.08]' : 'border-white/10 bg-white/[0.03]'}`}>
                  <span className="flex items-center gap-2 text-xs font-semibold text-mist"><Clock size={15} className={timerUrgent ? 'text-danger' : 'text-lime'} /> Seats held for you</span>
                  <span className={`font-mono text-xl font-semibold tabular-nums ${timerUrgent ? 'text-[#ff9a9a]' : 'text-lime'}`} aria-live="off">{formatCountdown(secondsLeft)}</span>
                </div>

                {payInfo?.demo ? (
                  <Notice tone="info" className="mt-4">
                    <strong>Demo payment mode.</strong> Pressing “Pay” confirms this booking instantly without a card and without any real charge.
                  </Notice>
                ) : (
                  <Notice tone="info" className="mt-4">
                    <strong>Stripe Checkout.</strong> You will be redirected to Stripe’s secure payment page. Use the Stripe test card configured for this environment (for example 4242 4242 4242 4242 in test mode).
                  </Notice>
                )}

                <button type="button" onClick={() => void pay()} disabled={paying || secondsLeft === 0} className="btn btn-primary btn-lg mt-5 w-full">
                  {paying ? 'Processing…' : payInfo?.demo ? `Pay ${formatMoney(booking.totalCents)} — demo` : `Continue to Stripe Checkout`} {!paying && <ArrowRight size={17} />}
                </button>

                <button type="button" onClick={() => void cancel()} disabled={cancelling || paying} className="btn btn-ghost btn-sm mt-2 w-full text-ash hover:text-[#ffb4b4]">
                  {cancelling ? 'Releasing seats…' : 'Cancel and release my seats'}
                </button>

                <ul className="mt-5 space-y-2.5 border-t border-white/[0.07] pt-5 text-xs text-ash">
                  <li className="flex items-start gap-2"><ShieldCheck size={14} className="mt-0.5 flex-none text-lime" /> Seat locks are enforced by the database, so nobody else can take your seats while the timer runs.</li>
                  <li className="flex items-start gap-2"><LockKeyhole size={14} className="mt-0.5 flex-none text-lime" /> NEXORA never stores card details. {payInfo?.demo ? 'Demo mode collects no payment information at all.' : 'Card details are handled only by Stripe.'}</li>
                  <li className="flex items-start gap-2"><QrCode size={14} className="mt-0.5 flex-none text-lime" /> Tickets and QR codes appear the moment payment is confirmed.</li>
                </ul>
                {payInfo?.demo && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2.5 text-[0.64rem] leading-relaxed text-ash">
                    <Info size={13} className="mt-0.5 flex-none" /> Demo mode is active because no Stripe secret key is configured on the server. Add <code className="text-mist/80">STRIPE_SECRET_KEY</code> to enable Stripe Checkout.
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Clock, Info, MapPin, QrCode, ShieldCheck, Ticket, Users,
} from 'lucide-react';
import type { EventDetailDto, SeatCategory } from '@shared/types';
import { formatEventDate, formatMoney } from '@shared/format';
import { CATEGORY_META, TIER_LABEL, TIER_ORDER } from '@shared/layout';
import { api, errorMessage } from '../lib/api';
import { StadiumPoster, posterVariantForSlug } from '../components/StadiumPoster';
import { TeamCrest } from '../components/brand/TeamCrest';
import { PageLoader, Notice } from '../components/ui/Feedback';

export function EventDetailPage() {
  const { slug = '' } = useParams();
  const [event, setEvent] = useState<EventDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    window.scrollTo({ top: 0 });
    api<{ event: EventDetailDto }>(`/events/${slug}`)
      .then((res) => {
        if (cancelled) return;
        setEvent(res.event);
        setError(null);
        document.title = `${res.event.title} — NEXORA`;
      })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug]);

  const categories = useMemo(() => {
    if (!event) return [];
    return (['vip', 'premium', 'standard'] as SeatCategory[])
      .map((cat) => {
        const secs = event.sections.filter((s) => s.category === cat);
        if (secs.length === 0) return null;
        return {
          cat,
          sections: secs.length,
          available: secs.reduce((sum, s) => sum + s.available, 0),
          total: secs.reduce((sum, s) => sum + s.total, 0),
          fromCents: Math.min(...secs.map((s) => s.priceCents)),
          tiers: TIER_ORDER.filter((t) => secs.some((s) => s.tier === t)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [event]);

  if (loading) return <PageLoader label="Loading match details" />;

  if (error || !event) {
    return (
      <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 pt-24 text-center">
        <span className="eyebrow">Match not found</span>
        <h1 className="display mt-4 text-4xl uppercase text-mist">This fixture has left the pitch.</h1>
        <p className="mt-4 max-w-md text-sm text-ash">{error ?? 'The match you are looking for does not exist or was removed.'}</p>
        <Link to="/events" className="btn btn-primary mt-7"><ArrowLeft size={16} /> Back to all matches</Link>
      </div>
    );
  }

  const d = formatEventDate(event.kickoffAt);
  const isPast = new Date(event.kickoffAt).getTime() < Date.now();
  const unavailable = event.available === 0 || event.status !== 'on_sale' || isPast;
  const statusLabel = isPast || event.status === 'completed' ? 'Match finished' : event.status === 'cancelled' ? 'Match cancelled' : event.available === 0 ? 'Sold out' : 'Tickets on sale';
  const availabilityPct = event.capacity > 0 ? Math.max(0, Math.min(100, Math.round((event.available / event.capacity) * 100))) : 0;
  const stadiumHref = `/stadium/${event.stadium.slug}?event=${event.slug}`;

  return (
    <div className="bg-void pb-24 pt-24 md:pb-32 md:pt-28">
      <div className="nx-container">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-2 text-[0.7rem] text-ash" aria-label="Breadcrumb">
          <Link to="/events" className="inline-flex items-center gap-1.5 transition-colors hover:text-lime"><ArrowLeft size={13} /> All matches</Link>
          <span className="text-ash/40">/</span>
          <span>{event.competition.name}</span>
          <span className="text-ash/40">/</span>
          <span className="text-mist/80">{event.title}</span>
        </nav>

        {/* Hero panel */}
        <section className="card relative mt-5 overflow-hidden !rounded-[2rem]">
          <div className="absolute inset-0">
            <StadiumPoster variant={posterVariantForSlug(event.stadium.slug)} accent={event.stadium.accent} className="h-full w-full" />
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#050806] via-[#050806]/85 to-[#050806]/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050806] via-transparent to-black/25" />

          <div className="relative flex flex-col gap-8 px-6 pb-8 pt-7 sm:px-9 md:px-12 md:pb-11 md:pt-10 lg:min-h-[440px] lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-mist">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: event.competition.color }} />
                {event.competition.name}
              </span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[0.62rem] font-semibold uppercase tracking-[0.14em] ${
                unavailable ? 'border border-white/10 bg-black/40 text-mist/70' : 'bg-lime text-void'
              }`}>
                {!unavailable && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-void" />}
                {statusLabel}
              </span>
              <span className="glass rounded-full px-3 py-1.5 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-mist/80">{event.sport} · {event.stadium.city}</span>
            </div>

            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-4 md:gap-6">
                <div className="flex items-center gap-3">
                  <TeamCrest shortName={event.homeTeam.shortName} primaryColor={event.homeTeam.primaryColor} secondaryColor={event.homeTeam.secondaryColor} name={event.homeTeam.name} className="h-12 w-12 md:h-16 md:w-16" />
                  <span className="font-display text-lg font-bold text-mist md:text-2xl">{event.homeTeam.name}</span>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-lime/30 bg-lime/[0.08] font-display text-[0.62rem] font-bold tracking-[0.14em] text-lime md:h-11 md:w-11">VS</span>
                <div className="flex items-center gap-3">
                  <TeamCrest shortName={event.awayTeam.shortName} primaryColor={event.awayTeam.primaryColor} secondaryColor={event.awayTeam.secondaryColor} name={event.awayTeam.name} className="h-12 w-12 md:h-16 md:w-16" />
                  <span className="font-display text-lg font-bold text-mist md:text-2xl">{event.awayTeam.name}</span>
                </div>
              </div>
              <h1 className="display mt-6 text-[clamp(2.4rem,5.8vw,5.4rem)] uppercase text-mist">
                {event.homeTeam.name} <span className="text-ash/35">vs</span> {event.awayTeam.name}
              </h1>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-8">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 flex-none flex-col items-center justify-center rounded-xl border border-white/12 bg-black/35">
                  <span className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-lime">{d.month}</span>
                  <span className="font-display text-base font-bold leading-none text-mist">{d.day}</span>
                </span>
                <div>
                  <p className="text-sm font-bold text-mist">{d.weekday} {d.day} {d.month} {d.year}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ash"><Clock size={12} /> Kick-off {d.time} local time</p>
                </div>
              </div>
              <div className="hidden h-9 w-px bg-white/10 sm:block" />
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl border border-white/12 bg-black/35 text-lime"><MapPin size={18} /></span>
                <div>
                  <p className="text-sm font-bold text-mist">{event.stadium.name}</p>
                  <p className="mt-0.5 text-xs text-ash">{event.stadium.city}, {event.stadium.country} · {event.stadium.capacity.toLocaleString()} seats</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Content + booking card */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
          <div className="space-y-6">
            <section className="card p-6 md:p-8">
              <span className="eyebrow">The fixture</span>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-mist">Match preview</h2>
              <p className="mt-4 text-[0.95rem] leading-relaxed text-mist/75">{event.description}</p>
              <div className="mt-6 grid gap-3 border-t border-white/[0.07] pt-6 sm:grid-cols-3">
                <div className="rounded-2xl border border-line bg-white/[0.02] p-4">
                  <p className="font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash">Competition</p>
                  <p className="mt-1.5 text-sm font-bold text-mist">{event.competition.name}</p>
                </div>
                <div className="rounded-2xl border border-line bg-white/[0.02] p-4">
                  <p className="font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash">Kick-off</p>
                  <p className="mt-1.5 text-sm font-bold text-mist">{d.weekday} {d.day} {d.month} · {d.time}</p>
                </div>
                <div className="rounded-2xl border border-line bg-white/[0.02] p-4">
                  <p className="font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash">Venue</p>
                  <p className="mt-1.5 text-sm font-bold text-mist">{event.stadium.name}</p>
                </div>
              </div>
            </section>

            <section className="card p-6 md:p-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="eyebrow">Seating categories</span>
                  <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-mist">Pick your stand</h2>
                </div>
                <Link to={`/stadium/${event.stadium.slug}`} className="btn btn-secondary btn-sm">Stadium overview <ArrowUpRight size={14} /></Link>
              </div>
              <div className="mt-6 space-y-3">
                {categories.map((c) => {
                  const meta = CATEGORY_META[c.cat];
                  return (
                    <div key={c.cat} className="flex flex-col gap-4 rounded-2xl border border-line bg-white/[0.02] p-4 sm:flex-row sm:items-center md:p-5">
                      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border" style={{ borderColor: `${meta.color}55`, background: `${meta.color}14` }}>
                        <span className="h-4 w-4 rounded-full" style={{ background: meta.color, boxShadow: `0 0 14px ${meta.color}88` }} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg font-bold text-mist">{meta.label}</h3>
                          <span className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[0.55rem] uppercase tracking-[0.1em] text-ash">{c.sections} sections</span>
                          {c.available === 0 && <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[0.55rem] uppercase tracking-[0.1em] text-ash">Sold out</span>}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-ash">{meta.blurb} {c.tiers.map((t) => TIER_LABEL[t]).join(' · ')}.</p>
                      </div>
                      <div className="flex flex-none items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                        <span className="font-display text-xl font-bold text-mist">from {formatMoney(c.fromCents)}</span>
                        <span className={`text-[0.66rem] ${c.available === 0 ? 'text-ash' : 'text-lime'}`}>{c.available.toLocaleString()} of {c.total.toLocaleString()} left</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {!unavailable && (
                <div className="mt-6 flex justify-center">
                  <Link to={stadiumHref} className="btn btn-primary btn-lg">Choose seats in 3D <ArrowRight size={17} /></Link>
                </div>
              )}
            </section>

            <section className="card overflow-hidden">
              <div className="grid sm:grid-cols-[0.9fr_1.1fr]">
                <div className="relative min-h-[200px]">
                  <StadiumPoster variant={posterVariantForSlug(event.stadium.slug)} accent={event.stadium.accent} className="absolute inset-0 h-full w-full" />
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent to-[#0c110e]/70" />
                </div>
                <div className="p-6 md:p-8">
                  <span className="eyebrow">The venue</span>
                  <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-mist">{event.stadium.name}</h2>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-ash"><MapPin size={13} /> {event.stadium.city}, {event.stadium.country}</p>
                  <p className="mt-3 text-sm leading-relaxed text-ash">{event.stadium.description}</p>
                  <Link to={`/stadium/${event.stadium.slug}?event=${event.slug}`} className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-lime transition-colors hover:text-mist">
                    Open the 3D stadium <ArrowUpRight size={15} />
                  </Link>
                </div>
              </div>
            </section>
          </div>

          {/* Sticky booking card */}
          <aside className="lg:sticky lg:top-[92px]">
            <div className="glass-strong overflow-hidden rounded-[1.7rem]">
              <div className="border-b border-white/[0.07] p-5 md:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[0.58rem] uppercase tracking-[0.18em] text-ash">Tickets from</p>
                    <p className="mt-1 font-display text-[2.4rem] font-bold leading-none text-lime">{formatMoney(event.priceFromCents)}</p>
                  </div>
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-lime/25 bg-lime/[0.08] text-lime"><Ticket size={20} /></span>
                </div>
                <div className="mt-5">
                  <div className="flex items-center justify-between text-[0.7rem]">
                    <span className={unavailable ? 'text-ash' : 'font-semibold text-mist'}>{unavailable ? statusLabel : `${event.available.toLocaleString()} seats still available`}</span>
                    <span className="text-ash">{availabilityPct}%</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="h-full rounded-full" style={{ width: `${Math.max(3, availabilityPct)}%`, background: unavailable ? '#3b463f' : 'linear-gradient(90deg,#8fd41f,#c8ff3d)' }} />
                  </div>
                  <p className="mt-2 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-ash/70">{event.sold.toLocaleString()} sold · {event.capacity.toLocaleString()} capacity</p>
                </div>
              </div>

              <div className="space-y-3 p-5 md:p-6">
                {categories.map((c) => (
                  <div key={c.cat} className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2.5 text-mist/85">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: CATEGORY_META[c.cat].color }} />
                      {CATEGORY_META[c.cat].label}
                    </span>
                    <span className="font-semibold text-mist">from {formatMoney(c.fromCents)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/[0.07] p-5 md:p-6">
                {unavailable ? (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-center">
                    <p className="text-sm font-bold text-mist">{statusLabel}</p>
                    <p className="mt-1 text-xs text-ash">This fixture cannot be booked right now. Explore other matches on the calendar.</p>
                    <Link to="/events" className="btn btn-secondary btn-sm mt-4">Browse other matches</Link>
                  </div>
                ) : (
                  <>
                    <Link to={stadiumHref} className="btn btn-primary btn-lg w-full">
                      Choose seats in 3D <ArrowUpRight size={17} />
                    </Link>
                    <p className="mt-3 flex items-start gap-2 text-[0.68rem] leading-relaxed text-ash">
                      <Info size={13} className="mt-0.5 flex-none text-lime/80" />
                      You will explore the stadium, select individual seats from live availability and confirm your booking in the next step.
                    </p>
                  </>
                )}
                <ul className="mt-5 space-y-2.5 border-t border-white/[0.07] pt-5 text-xs text-ash">
                  <li className="flex items-center gap-2"><ShieldCheck size={14} className="flex-none text-lime" /> Seats locked for 30 minutes during checkout</li>
                  <li className="flex items-center gap-2"><QrCode size={14} className="flex-none text-lime" /> Instant QR ticket for every seat</li>
                  <li className="flex items-center gap-2"><Users size={14} className="flex-none text-lime" /> Up to 8 seats per booking</li>
                </ul>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1 text-[0.68rem] text-ash">
              <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} /> {d.date}</span>
              <span className="inline-flex items-center gap-1.5"><MapPin size={13} /> {event.stadium.city}</span>
            </div>
            {event.status === 'cancelled' && <Notice tone="error" className="mt-4">This match has been cancelled by the organiser. Existing bookings are being refunded.</Notice>}
          </aside>
        </div>
      </div>
    </div>
  );
}

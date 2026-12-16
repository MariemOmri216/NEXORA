import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Check, CreditCard, Globe2, LockKeyhole, Mail, MapPin, QrCode,
  ScanLine, Sparkles, Ticket, Trophy, Users,
} from 'lucide-react';
import type { CompetitionDto, EventCardDto, StadiumDto } from '@shared/types';
import { formatEventDate, formatMoney } from '@shared/format';
import { CATEGORY_META } from '@shared/layout';
import { api, errorMessage } from '../lib/api';
import { HeroStadium } from '../components/home/HeroStadium';
import { EventCard } from '../components/events/EventCard';
import { StadiumPoster, posterVariantForSlug } from '../components/StadiumPoster';
import { TeamCrest } from '../components/brand/TeamCrest';
import { Notice } from '../components/ui/Feedback';

interface CompetitionCard extends CompetitionDto {
  eventCount: number;
  nextEvent: EventCardDto | null;
}

interface HomeData {
  featuredEvent: EventCardDto | null;
  featuredMatches: EventCardDto[];
  upcoming: EventCardDto[];
  events: EventCardDto[];
  stadiums: StadiumDto[];
  competitions: CompetitionCard[];
  stats: { events: number; stadiums: number; seats: number; members: number; seatsAvailable: number };
}

const STEPS = [
  {
    n: '01', icon: ScanLine, title: 'Discover your event',
    body: 'Browse the season, compare competitions and find the night that matters. Every fixture is live from the NEXORA database.',
  },
  {
    n: '02', icon: Globe2, title: 'Explore the stadium in 3D',
    body: 'Orbit the whole bowl, step into any section and pick the exact seats with the view you want before you pay.',
  },
  {
    n: '03', icon: QrCode, title: 'Book and receive your ticket',
    body: 'Reserve your seats, complete checkout and get a unique QR ticket instantly in your NEXORA account.',
  },
];

const MARQUEE = [
  '3D SEAT VIEWS', 'LIVE AVAILABILITY', 'INSTANT DIGITAL TICKETS', 'EVERY SEAT MAPPED TO THE BOWL', '30-MINUTE SEAT LOCK', 'NO DOUBLE BOOKINGS',
];

export function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [comp, setComp] = useState('all');
  const [venue, setVenue] = useState('all');
  const [when, setWhen] = useState<'all' | '7' | '14' | '30'>('all');

  const [email, setEmail] = useState('');
  const [newsState, setNewsState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [newsMsg, setNewsMsg] = useState('');

  useEffect(() => {
    document.title = 'NEXORA — The Next Dimension of Sports';
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api<HomeData>('/home')
      .then((res) => { if (!cancelled) { setData(res); setError(null); } })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const filteredEvents = useMemo(() => {
    if (!data) return [];
    const now = Date.now();
    return data.events.filter((e) => {
      if (comp !== 'all' && String(e.competition.id) !== comp) return false;
      if (venue !== 'all' && String(e.stadium.id) !== venue) return false;
      if (when !== 'all' && new Date(e.kickoffAt).getTime() > now + Number(when) * 86400000) return false;
      return true;
    });
  }, [data, comp, venue, when]);

  const resetFilters = () => { setComp('all'); setVenue('all'); setWhen('all'); };

  const subscribe = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setNewsState('sending');
    setNewsMsg('');
    try {
      const res = await api<{ message: string }>('/newsletter', { method: 'POST', body: { email } });
      setNewsState('ok');
      setNewsMsg(res.message);
      setEmail('');
    } catch (err) {
      setNewsState('error');
      setNewsMsg(errorMessage(err));
    }
  };

  const featured = data?.featuredEvent ?? null;
  const featuredDate = featured ? formatEventDate(featured.kickoffAt) : null;

  return (
    <div className="bg-void">
      {/* ── HERO ─────────────────────────────────────────────────── */}
      <section className="noise relative flex min-h-[100svh] flex-col overflow-hidden">
        <div className="absolute inset-0 z-0">
          <HeroStadium eventId={featured?.id} />
          {/* Cinematic readability gradients */}
          <div className="absolute inset-0 bg-gradient-to-r from-void via-void/70 to-transparent md:via-void/45" />
          <div className="absolute inset-0 bg-gradient-to-t from-void via-void/25 to-black/50" />
        </div>

        <div className="nx-container relative z-10 flex flex-1 flex-col justify-end pb-12 pt-32 md:pb-16 lg:pb-20">
          <div className="grid items-end gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14">
            <div className="animate-rise">
              <p className="eyebrow">Season 2026 / 27 · Immersive matchdays</p>
              <h1 className="display mt-5 text-[clamp(3.2rem,8.6vw,8.4rem)] uppercase text-mist">
                The next<br />
                <span className="text-lime">dimension</span><br />
                of sports.
              </h1>
              <p className="mt-6 max-w-xl text-[0.98rem] leading-relaxed text-mist/75 md:text-lg">
                Step inside the stadium before you buy. Orbit every stand in real-time 3D, choose your exact seat from the pitch view and carry your ticket in your pocket.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/events" className="btn btn-primary btn-lg">
                  Explore Events <ArrowRight size={17} />
                </Link>
                <Link to="/#stadiums" className="btn btn-secondary btn-lg">
                  Discover Stadiums <ArrowDown size={16} />
                </Link>
              </div>
              <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
                <div>
                  <dt className="font-mono text-[0.58rem] uppercase tracking-[0.18em] text-ash">Seats mapped in 3D</dt>
                  <dd className="mt-1.5 font-display text-2xl font-bold text-mist md:text-3xl">
                    {data ? data.stats.seats.toLocaleString() : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[0.58rem] uppercase tracking-[0.18em] text-ash">Live fixtures</dt>
                  <dd className="mt-1.5 font-display text-2xl font-bold text-mist md:text-3xl">{data ? data.stats.events : '—'}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[0.58rem] uppercase tracking-[0.18em] text-ash">Iconic venues</dt>
                  <dd className="mt-1.5 font-display text-2xl font-bold text-mist md:text-3xl">{data ? data.stats.stadiums : '—'}</dd>
                </div>
              </dl>
            </div>

            {/* Featured match card */}
            <div className="w-full lg:justify-self-end">
              {featured && featuredDate ? (
                <div className="glass-strong relative overflow-hidden rounded-[1.7rem] p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] md:p-6 lg:max-w-[420px]">
                  <div className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-lime/15 blur-3xl" />
                  <div className="relative flex items-center justify-between gap-3">
                    <span className="eyebrow">Featured match</span>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-mist/80">
                      {featured.competition.shortName}
                    </span>
                  </div>

                  <div className="relative mt-5 flex items-center justify-between gap-3">
                    <div className="flex flex-1 flex-col items-center gap-2 text-center">
                      <TeamCrest shortName={featured.homeTeam.shortName} primaryColor={featured.homeTeam.primaryColor} secondaryColor={featured.homeTeam.secondaryColor} name={featured.homeTeam.name} className="h-14 w-14 md:h-16 md:w-16" />
                      <span className="text-xs font-bold leading-tight text-mist">{featured.homeTeam.name}</span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full border border-lime/30 bg-lime/[0.08] font-display text-[0.68rem] font-bold tracking-[0.16em] text-lime">VS</span>
                      <span className="font-mono text-[0.58rem] uppercase tracking-[0.12em] text-ash">{featuredDate.time}</span>
                    </div>
                    <div className="flex flex-1 flex-col items-center gap-2 text-center">
                      <TeamCrest shortName={featured.awayTeam.shortName} primaryColor={featured.awayTeam.primaryColor} secondaryColor={featured.awayTeam.secondaryColor} name={featured.awayTeam.name} className="h-14 w-14 md:h-16 md:w-16" />
                      <span className="text-xs font-bold leading-tight text-mist">{featured.awayTeam.name}</span>
                    </div>
                  </div>

                  <div className="relative mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-white/[0.07] bg-black/25 p-3 text-xs">
                    <div className="flex items-center gap-2 text-mist/85">
                      <CalendarDays size={14} className="flex-none text-lime" />
                      <span><strong>{featuredDate.weekday} {featuredDate.day} {featuredDate.month}</strong><br /><span className="text-ash">{featuredDate.year} · {featuredDate.time}</span></span>
                    </div>
                    <div className="flex items-center gap-2 text-mist/85">
                      <MapPin size={14} className="flex-none text-lime" />
                      <span><strong>{featured.stadium.name}</strong><br /><span className="text-ash">{featured.stadium.city}</span></span>
                    </div>
                  </div>

                  <div className="relative mt-4 flex items-center justify-between text-xs">
                    <span className="text-ash"><span className="font-bold text-mist">{featured.available.toLocaleString()}</span> seats left</span>
                    <span className="text-ash">from <strong className="font-display text-lg text-lime">{formatMoney(featured.priceFromCents)}</strong></span>
                  </div>

                  <div className="relative mt-4 flex flex-col gap-2 sm:flex-row">
                    <Link to={`/stadium/${featured.stadium.slug}?event=${featured.slug}`} className="btn btn-primary flex-1">
                      Explore in 3D <ArrowUpRight size={16} />
                    </Link>
                    <Link to={`/events/${featured.slug}`} className="btn btn-secondary flex-1">Match details</Link>
                  </div>
                  <p className="relative mt-3 text-center font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash/70">
                    Live seat map · {featured.stadium.name}
                  </p>
                </div>
              ) : (
                <div className="glass-strong rounded-[1.7rem] p-6 lg:max-w-[420px]">
                  {error ? (
                    <Notice tone="error">The live match feed is offline: {error}</Notice>
                  ) : (
                    <div className="space-y-4">
                      <div className="skeleton h-3 w-28" />
                      <div className="flex items-center justify-between gap-4">
                        <div className="skeleton h-16 w-16 rounded-full" />
                        <div className="skeleton h-10 w-10 rounded-full" />
                        <div className="skeleton h-16 w-16 rounded-full" />
                      </div>
                      <div className="skeleton h-16 w-full" />
                      <div className="skeleton h-11 w-full rounded-full" />
                      <p className="text-center font-mono text-[0.6rem] uppercase tracking-[0.2em] text-ash">{loading ? 'Loading live fixtures' : 'No upcoming fixture'}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── MARQUEE ──────────────────────────────────────────────── */}
      <div className="overflow-hidden border-y border-white/[0.07] bg-carbon py-4">
        <div className="flex w-max animate-marquee items-center gap-8">
          {[...MARQUEE, ...MARQUEE, ...MARQUEE, ...MARQUEE].map((item, i) => (
            <span key={i} className="inline-flex items-center gap-8 font-mono text-[0.66rem] font-medium uppercase tracking-[0.24em] text-mist/60">
              {item}
              <Sparkles size={12} className="text-lime" />
            </span>
          ))}
        </div>
      </div>

      {/* ── UPCOMING EVENTS ──────────────────────────────────────── */}
      <section id="events" className="relative py-24 md:py-32">
        <div className="nx-container">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <span className="eyebrow">Upcoming events</span>
              <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.6rem)] uppercase text-mist">
                Your next matchday<br /><span className="text-ash/45">starts here.</span>
              </h2>
            </div>
            <Link to="/events" className="btn btn-secondary btn-sm self-start md:self-auto">
              All matches <ArrowUpRight size={15} />
            </Link>
          </div>

          {/* Filters */}
          <div className="glass mt-9 flex flex-col gap-3 rounded-[1.4rem] p-3 md:flex-row md:items-center md:p-2.5">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row">
              <select className="input !rounded-full !border-transparent !bg-white/[0.045] !py-2.5 !text-[0.8rem] md:min-w-[190px]" value={comp} onChange={(e) => setComp(e.target.value)} aria-label="Filter by competition">
                <option value="all">All competitions</option>
                {data?.competitions.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
              </select>
              <select className="input !rounded-full !border-transparent !bg-white/[0.045] !py-2.5 !text-[0.8rem] md:min-w-[180px]" value={venue} onChange={(e) => setVenue(e.target.value)} aria-label="Filter by venue">
                <option value="all">All stadiums</option>
                {data?.stadiums.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
              </select>
            </div>
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              {([['all', 'Any date'], ['7', 'Next 7 days'], ['14', 'Next 14 days'], ['30', 'Next 30 days']] as const).map(([v, label]) => (
                <button key={v} type="button" onClick={() => setWhen(v)} className={`chip flex-none !py-2.5 ${when === v ? 'chip-active' : ''}`} aria-pressed={when === v}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {error && !data ? (
            <div className="mt-8"><Notice tone="error">Could not load events: {error}</Notice></div>
          ) : loading && !data ? (
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => <div key={i} className="card h-[440px] skeleton !rounded-[1.4rem]" />)}
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="card mt-8 flex flex-col items-center justify-center px-6 py-14 text-center">
              <Ticket size={26} className="text-lime" />
              <h3 className="mt-4 font-display text-xl font-bold text-mist">No matches for these filters</h3>
              <p className="mt-2 max-w-md text-sm text-ash">Try a wider date range or another competition.</p>
              <button type="button" onClick={resetFilters} className="btn btn-secondary btn-sm mt-5">Reset filters</button>
            </div>
          ) : (
            <>
              <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {filteredEvents.slice(0, 6).map((event, i) => (
                  <EventCard key={event.id} event={event} className={i === 0 ? 'animate-rise' : ''} />
                ))}
              </div>
              <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
                <Link to="/events" className="btn btn-primary">
                  View all {data?.events.length ?? ''} matches <ArrowRight size={16} />
                </Link>
                {filteredEvents.length > 6 && <span className="text-xs text-ash">Showing 6 of {filteredEvents.length} filtered fixtures</span>}
              </div>
            </>
          )}
        </div>
      </section>

      {/* ── FEATURED STADIUMS ────────────────────────────────────── */}
      <section id="stadiums" className="relative scroll-mt-20 border-y border-white/[0.06] bg-carbon py-24 md:py-32">
        <div className="nx-container">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <span className="eyebrow">Featured stadiums</span>
              <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.6rem)] uppercase text-mist">
                Cathedrals of the<br /><span className="text-lime">next game.</span>
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-ash">
              Every venue is built seat by seat in 3D. Click a stadium, pick a fixture and step straight into the stand.
            </p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {(data?.stadiums ?? []).map((s, i) => (
              <article key={s.id} className="card card-hover group relative flex flex-col overflow-hidden">
                <div className="relative h-[270px] overflow-hidden md:h-[300px]">
                  <StadiumPoster variant={posterVariantForSlug(s.slug)} accent={s.accent} className="absolute inset-0 h-full w-full transition-transform duration-[1100ms] group-hover:scale-[1.06]" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070b08] via-transparent to-black/30" />
                  <div className="absolute left-5 top-5 flex flex-wrap gap-2">
                    <span className="glass rounded-full px-3 py-1.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-mist">
                      {s.city}, {s.country}
                    </span>
                  </div>
                  <span className="absolute right-5 top-5 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-mist backdrop-blur-md">
                    {s.capacity.toLocaleString()} seats
                  </span>
                  <div className="absolute inset-x-5 bottom-5">
                    <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em]" style={{ color: s.accent }}>Venue 0{i + 1}</p>
                    <h3 className="mt-1.5 font-display text-[2rem] font-bold leading-none tracking-tight text-mist">{s.name}</h3>
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5 md:p-6">
                  <p className="text-sm leading-relaxed text-ash">{s.description}</p>
                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                    <div className="min-w-0">
                      {s.nextEvent ? (
                        <>
                          <p className="font-mono text-[0.55rem] uppercase tracking-[0.16em] text-ash">Next match</p>
                          <p className="mt-0.5 truncate text-xs font-bold text-mist">{s.nextEvent.title}</p>
                        </>
                      ) : (
                        <p className="text-xs text-ash">No upcoming matches</p>
                      )}
                    </div>
                    <Link
                      to={s.nextEvent ? `/stadium/${s.slug}?event=${s.nextEvent.slug}` : `/events`}
                      className="btn btn-primary btn-sm flex-none"
                      aria-label={`Explore ${s.name} in 3D`}
                    >
                      Explore in 3D <ArrowUpRight size={14} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
            {!data && [0, 1, 2].map((i) => <div key={i} className="card h-[540px] skeleton !rounded-[1.4rem]" />)}
          </div>
        </div>
      </section>

      {/* ── THE EXPERIENCE ───────────────────────────────────────── */}
      <section id="experience" className="relative scroll-mt-20 overflow-hidden py-24 md:py-32">
        <div className="nx-container grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="relative order-2 lg:order-1">
            <div className="card relative aspect-[4/3] overflow-hidden !rounded-[2rem]">
              <StadiumPoster variant="arena" className="absolute inset-0 h-full w-full" />
              <div className="absolute inset-0 bg-gradient-to-t from-void/90 via-transparent to-transparent" />
              <div className="glass absolute left-5 top-5 flex items-center gap-2 rounded-full px-3 py-1.5">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime" />
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.16em] text-mist">NEXORA Arena · Live 3D</span>
              </div>
              <div className="glass absolute bottom-5 left-5 right-5 flex items-center justify-between gap-4 rounded-2xl px-4 py-3">
                <div>
                  <p className="font-mono text-[0.55rem] uppercase tracking-[0.16em] text-ash">Inside the bowl</p>
                  <p className="mt-0.5 text-sm font-bold text-mist">20,272 individual seats. One click away.</p>
                </div>
                <Link to="/stadium/nexora-arena" className="btn btn-primary btn-sm flex-none">
                  Open 3D <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>
            <div className="pointer-events-none absolute -left-20 -top-16 -z-10 h-72 w-72 rounded-full bg-lime/10 blur-[100px]" />
          </div>

          <div className="order-1 lg:order-2">
            <span className="eyebrow">The NEXORA experience</span>
            <h2 className="display mt-4 text-[clamp(2.5rem,5vw,4.7rem)] uppercase text-mist">
              Not a seat map.<br /><span className="text-stroke">A seat view.</span>
            </h2>
            <p className="mt-6 max-w-xl text-[0.98rem] leading-relaxed text-ash">
              Most ticketing sites show you a grid. NEXORA builds the whole stadium in real time: the roof, the stands, the floodlights and every individual seat, coloured by category and live availability.
            </p>
            <ul className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                { icon: Globe2, title: 'Orbit the whole bowl', body: 'Drag to rotate, scroll or pinch to zoom from any angle.' },
                { icon: MapPin, title: 'Step into any section', body: 'Click a section and fly to the spectator view.' },
                { icon: Ticket, title: 'Pick exact seats', body: 'Select seats in 3D or from the row map, then confirm.' },
                { icon: Users, title: 'Real live inventory', body: 'Seats turn grey the moment another fan reserves them.' },
              ].map((f) => (
                <li key={f.title} className="flex gap-3">
                  <span className="mt-0.5 flex h-9 w-9 flex-none items-center justify-center rounded-xl border border-lime/20 bg-lime/[0.07] text-lime">
                    <f.icon size={17} />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-mist">{f.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ash">{f.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to={featured ? `/stadium/${featured.stadium.slug}?event=${featured.slug}` : '/stadium/nexora-arena'} className="btn btn-primary">
                Enter the stadium <ArrowUpRight size={16} />
              </Link>
              <Link to="/#how-it-works" className="btn btn-secondary">See how it works</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ─────────────────────────────────────────── */}
      <section id="how-it-works" className="relative scroll-mt-20 border-y border-white/[0.06] bg-carbon py-24 md:py-32">
        <div className="nx-container">
          <div className="mx-auto max-w-2xl text-center">
            <span className="eyebrow justify-center">How it works</span>
            <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.4rem)] uppercase text-mist">
              From fixture to front row<br /><span className="text-ash/45">in three steps.</span>
            </h2>
          </div>
          <div className="relative mt-14 grid gap-5 md:grid-cols-3">
            <div className="pointer-events-none absolute left-[16%] right-[16%] top-[52px] hidden h-px bg-gradient-to-r from-transparent via-lime/30 to-transparent md:block" />
            {STEPS.map((s) => (
              <article key={s.n} className="card relative flex flex-col p-6 md:p-7">
                <div className="flex items-center justify-between">
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-lime/25 bg-lime/[0.08] text-lime">
                    <s.icon size={24} strokeWidth={1.8} />
                  </span>
                  <span className="font-display text-4xl font-bold tracking-tight text-white/[0.12]">{s.n}</span>
                </div>
                <h3 className="mt-6 font-display text-2xl font-bold tracking-tight text-mist">{s.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-ash">{s.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURED MATCHES ─────────────────────────────────────── */}
      {data && data.featuredMatches.length > 0 && (
        <section className="relative py-24 md:py-32">
          <div className="nx-container">
            <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
              <div>
                <span className="eyebrow">Featured matches</span>
                <h2 className="display mt-4 text-[clamp(2.5rem,5vw,4.8rem)] uppercase text-mist">
                  The nights<br /><span className="text-lime">everyone</span><br />remembers.
                </h2>
                <p className="mt-6 max-w-md text-[0.95rem] leading-relaxed text-ash">
                  Derbies, European nights and title deciders. These are the fixtures filling fastest across the NEXORA network this season.
                </p>
                <Link to="/events" className="btn btn-secondary mt-7">Browse the full calendar <ArrowRight size={16} /></Link>
              </div>
              <div className="flex flex-col gap-3">
                {data.featuredMatches.map((e, i) => {
                  const d = formatEventDate(e.kickoffAt);
                  return (
                    <Link
                      key={e.id}
                      to={`/events/${e.slug}`}
                      className="card card-hover group flex items-center gap-4 p-4 md:gap-5 md:p-5"
                    >
                      <div className="flex h-[70px] w-[62px] flex-none flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/30">
                        <span className="font-mono text-[0.55rem] uppercase tracking-[0.14em] text-lime">{d.month}</span>
                        <span className="font-display text-[1.8rem] font-bold leading-none text-mist">{d.day}</span>
                        <span className="mt-0.5 font-mono text-[0.55rem] text-ash">{d.time}</span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash">
                          {i === 0 ? 'Spotlight' : i === 1 ? 'Derby night' : 'European night'} · {e.competition.shortName}
                        </p>
                        <h3 className="mt-1 truncate font-display text-lg font-bold tracking-tight text-mist md:text-xl">{e.title}</h3>
                        <p className="mt-1 truncate text-xs text-ash">{e.stadium.name}, {e.stadium.city} · from <span className="font-bold text-lime">{formatMoney(e.priceFromCents)}</span></p>
                      </div>
                      <div className="hidden flex-none items-center -space-x-2 sm:flex">
                        <TeamCrest shortName={e.homeTeam.shortName} primaryColor={e.homeTeam.primaryColor} secondaryColor={e.homeTeam.secondaryColor} name={e.homeTeam.name} className="h-9 w-9" />
                        <TeamCrest shortName={e.awayTeam.shortName} primaryColor={e.awayTeam.primaryColor} secondaryColor={e.awayTeam.secondaryColor} name={e.awayTeam.name} className="h-9 w-9" />
                      </div>
                      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-white/10 text-mist transition-all group-hover:border-lime group-hover:bg-lime group-hover:text-void">
                        <ArrowUpRight size={17} />
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── POPULAR COMPETITIONS ─────────────────────────────────── */}
      <section className="relative border-y border-white/[0.06] bg-carbon py-24 md:py-28">
        <div className="nx-container">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <span className="eyebrow">Popular competitions</span>
              <h2 className="display mt-4 text-[clamp(2.2rem,4.5vw,4rem)] uppercase text-mist">Follow the football.</h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-ash">Four competitions, one seamless experience. Pick a league and see every upcoming night.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(data?.competitions ?? []).map((c) => {
              const next = c.nextEvent ? formatEventDate(c.nextEvent.kickoffAt) : null;
              return (
                <Link
                  key={c.id}
                  to={`/events?competition=${c.id}`}
                  className="card card-hover group relative flex min-h-[220px] flex-col justify-between overflow-hidden p-5"
                >
                  <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full opacity-20 blur-3xl transition-opacity group-hover:opacity-40" style={{ background: c.color }} />
                  <div className="flex items-start justify-between">
                    <Trophy size={20} style={{ color: c.color }} />
                    <span className="rounded-full border border-white/10 px-2.5 py-1 font-mono text-[0.56rem] uppercase tracking-[0.12em] text-ash">{c.country}</span>
                  </div>
                  <div className="pointer-events-none absolute -bottom-5 right-2 select-none font-display text-[5.4rem] font-bold leading-none tracking-tighter text-white/[0.055]">
                    {c.shortName}
                  </div>
                  <div>
                    <h3 className="font-display text-xl font-bold tracking-tight text-mist">{c.name}</h3>
                    <p className="mt-1.5 text-xs text-ash">
                      {c.eventCount} upcoming fixture{c.eventCount === 1 ? '' : 's'}
                      {next ? ` · next ${next.day} ${next.month}` : ''}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-mist transition-colors group-hover:text-lime">
                      View fixtures <ArrowUpRight size={14} />
                    </span>
                  </div>
                </Link>
              );
            })}
            {!data && [0, 1, 2, 3].map((i) => <div key={i} className="card h-[220px] skeleton" />)}
          </div>
        </div>
      </section>

      {/* ── WHY NEXORA ───────────────────────────────────────────── */}
      <section className="relative py-24 md:py-32">
        <div className="nx-container">
          <div className="max-w-2xl">
            <span className="eyebrow">Why choose NEXORA</span>
            <h2 className="display mt-4 text-[clamp(2.4rem,5vw,4.4rem)] uppercase text-mist">
              Built like a stadium.<br /><span className="text-ash/45">Engineered like a bank.</span>
            </h2>
          </div>

          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {/* Big card */}
            <article className="card relative overflow-hidden p-6 md:col-span-2 md:p-8">
              <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-lime/10 blur-[90px]" />
              <div className="relative flex h-full flex-col justify-between gap-8 md:flex-row md:items-end">
                <div className="max-w-md">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-lime/25 bg-lime/[0.08] text-lime"><ScanLine size={20} /></span>
                  <h3 className="mt-6 font-display text-[1.8rem] font-bold leading-tight tracking-tight text-mist md:text-[2.1rem]">Every seat is a real seat.</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ash">
                    Our 3D bowl is generated from the same database rows that handle your booking. When a fan reserves a seat, it changes colour in the stadium instantly — no static pictures, no fake availability.
                  </p>
                </div>
                <div className="grid w-full max-w-[260px] flex-none grid-cols-10 gap-1.5 self-start md:self-auto" aria-hidden="true">
                  {Array.from({ length: 70 }, (_, i) => {
                    const sold = i % 11 === 3 || i % 17 === 8 || i === 44;
                    const selected = i === 24 || i === 25;
                    const vip = i < 10;
                    const premium = i >= 10 && i < 20;
                    return (
                      <span
                        key={i}
                        className="aspect-square rounded-[3px]"
                        style={{
                          background: selected ? '#ffffff' : sold ? '#111814' : vip && !sold ? CATEGORY_META.vip.color : premium ? CATEGORY_META.premium.color : CATEGORY_META.standard.color,
                          opacity: sold ? 0.9 : 0.88,
                          boxShadow: selected ? '0 0 10px rgba(255,255,255,0.7)' : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            </article>

            <article className="card p-6 md:p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lime"><LockKeyhole size={20} /></span>
              <h3 className="mt-6 font-display text-[1.5rem] font-bold leading-tight tracking-tight text-mist">No double bookings. Ever.</h3>
              <p className="mt-3 text-sm leading-relaxed text-ash">
                Seats are locked inside a database transaction with a unique event-seat constraint. If two fans click the same seat, one gets it and the other is told immediately.
              </p>
            </article>

            <article className="card p-6 md:p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lime"><QrCode size={20} /></span>
              <h3 className="mt-6 font-display text-[1.5rem] font-bold leading-tight tracking-tight text-mist">Tickets that live in your phone.</h3>
              <p className="mt-3 text-sm leading-relaxed text-ash">
                Every reserved seat becomes its own digital ticket with a unique ID, QR code, section, row and seat. Yours to open in your account at the turnstile.
              </p>
            </article>

            <article className="card p-6 md:col-span-2 md:p-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lime"><CreditCard size={20} /></span>
                <div className="flex-1">
                  <h3 className="font-display text-[1.5rem] font-bold leading-tight tracking-tight text-mist">Payments you can trust — and demo mode you can spot.</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ash">
                    NEXORA ships with a secure Stripe Checkout integration for test keys. Without keys, checkout runs in clearly labelled demo mode: you can test the full booking flow, but no card is charged and no real payment is claimed.
                  </p>
                </div>
                <div className="flex flex-none flex-wrap gap-2 sm:flex-col">
                  <span className="chip !text-lime"><Check size={12} /> Unique QR tickets</span>
                  <span className="chip"><Check size={12} /> Card data never stored</span>
                  <span className="chip"><Check size={12} /> Clear demo labelling</span>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ── NEWSLETTER ───────────────────────────────────────────── */}
      <section id="newsletter" className="relative scroll-mt-20 pb-24 md:pb-32">
        <div className="nx-container">
          <div className="noise card relative overflow-hidden !rounded-[2rem] border-lime/15 p-6 sm:p-10 md:p-14">
            <div className="pointer-events-none absolute inset-0 opacity-[0.32]">
              <StadiumPoster variant="arena" className="h-full w-full" />
            </div>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070b08] via-[#070b08]/90 to-[#070b08]/35" />
            <div className="relative grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
              <div>
                <span className="eyebrow">The matchday drop</span>
                <h2 className="display mt-4 text-[clamp(2.3rem,4.6vw,4.2rem)] uppercase text-mist">
                  Get on the<br /><span className="text-lime">team sheet.</span>
                </h2>
                <p className="mt-4 max-w-lg text-sm leading-relaxed text-ash">
                  New fixture releases, away-day allocations and early access to the biggest nights — straight to your inbox. No noise, unsubscribe whenever you want.
                </p>
              </div>
              <div>
                {newsState === 'ok' ? (
                  <div className="glass-strong flex items-start gap-3 rounded-2xl p-5">
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-lime text-void"><Check size={19} strokeWidth={2.5} /></span>
                    <div>
                      <p className="font-display text-lg font-bold text-mist">You’re on the list.</p>
                      <p className="mt-1 text-sm text-ash">{newsMsg}</p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={subscribe} className="glass-strong rounded-[1.5rem] p-3">
                    <label htmlFor="newsletter-email" className="sr-only">Email address</label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex-1">
                        <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
                        <input
                          id="newsletter-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => { setEmail(e.target.value); setNewsState('idle'); }}
                          placeholder="you@example.com"
                          className="input !border-transparent !bg-transparent !py-3.5 !pl-11"
                        />
                      </div>
                      <button type="submit" className="btn btn-primary" disabled={newsState === 'sending'}>
                        {newsState === 'sending' ? 'Joining…' : 'Join the list'} <ArrowRight size={16} />
                      </button>
                    </div>
                    {newsState === 'error' && <p className="mt-2 px-2 text-xs text-[#ffb4b4]" role="alert">{newsMsg}</p>}
                    <p className="mt-2 px-2 text-[0.66rem] text-ash/70">By subscribing you agree to receive NEXORA matchday emails.</p>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

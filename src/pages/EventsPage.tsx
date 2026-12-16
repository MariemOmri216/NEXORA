import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarRange, Search, SlidersHorizontal, Ticket, X } from 'lucide-react';
import type { CompetitionDto, EventCardDto, StadiumDto } from '@shared/types';
import { api, errorMessage } from '../lib/api';
import { EventCard } from '../components/events/EventCard';
import { StadiumPoster } from '../components/StadiumPoster';
import { EmptyState, Notice } from '../components/ui/Feedback';

const WHEN_OPTIONS = [
  { value: '', label: 'Any date' },
  { value: '7', label: 'Next 7 days' },
  { value: '14', label: 'Next 14 days' },
  { value: '30', label: 'Next 30 days' },
  { value: '60', label: 'Next 60 days' },
];

export function EventsPage() {
  const [sp, setSp] = useSearchParams();
  const competition = sp.get('competition') ?? '';
  const stadium = sp.get('stadium') ?? '';
  const q = sp.get('q') ?? '';
  const when = sp.get('when') ?? '';

  const [queryInput, setQueryInput] = useState(q);
  const [competitions, setCompetitions] = useState<CompetitionDto[]>([]);
  const [stadiums, setStadiums] = useState<StadiumDto[]>([]);
  const [events, setEvents] = useState<EventCardDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Matches — NEXORA';
    void api<{ competitions: CompetitionDto[] }>('/competitions').then((r) => setCompetitions(r.competitions)).catch(() => undefined);
    void api<{ stadiums: StadiumDto[] }>('/stadiums').then((r) => setStadiums(r.stadiums)).catch(() => undefined);
  }, []);

  useEffect(() => setQueryInput(q), [q]);

  // Debounced search text → URL query
  useEffect(() => {
    const t = window.setTimeout(() => {
      const trimmed = queryInput.trim();
      if (trimmed === q) return;
      const next = new URLSearchParams(sp);
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
      setSp(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryInput]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (competition) params.set('competition', competition);
    if (stadium) params.set('stadium', stadium);
    if (q) params.set('q', q);
    if (when) params.set('to', new Date(Date.now() + Number(when) * 86400000).toISOString());
    params.set('limit', '60');
    api<{ events: EventCardDto[] }>(`/events?${params.toString()}`)
      .then((res) => { if (!cancelled) { setEvents(res.events); setError(null); } })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competition, stadium, q, when]);

  const activeCount = [competition, stadium, q, when].filter(Boolean).length;

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(sp);
    if (value) next.set(key, value);
    else next.delete(key);
    setSp(next, { replace: true });
  };

  const reset = () => {
    setQueryInput('');
    setSp(new URLSearchParams(), { replace: true });
  };

  const heroEvent = useMemo(() => events.find((e) => e.featured) ?? events[0] ?? null, [events]);

  return (
    <div className="bg-void">
      {/* Compact cinematic header */}
      <section className="noise relative overflow-hidden border-b border-white/[0.06] pb-16 pt-32 md:pb-20 md:pt-40">
        <div className="absolute inset-0 opacity-45">
          <StadiumPoster variant="lumen" className="h-full w-full" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-void via-void/85 to-void/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-void via-transparent to-void/60" />
        <div className="nx-container relative">
          <span className="eyebrow">Match calendar · 2026 / 27</span>
          <h1 className="display mt-4 max-w-4xl text-[clamp(2.8rem,6.6vw,6rem)] uppercase text-mist">
            Find your night<br /><span className="text-lime">under the lights.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[0.95rem] leading-relaxed text-ash">
            Every fixture on the NEXORA network, from Premier League title races to European knockout nights. Filter, compare, then choose your exact seat in 3D.
          </p>
          {heroEvent && !loading && (
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-ash">
              <span><strong className="text-lime">{events.length}</strong> fixture{events.length === 1 ? '' : 's'} found</span>
              <span className="hidden h-3 w-px bg-white/15 sm:block" />
              <span>Next up: <strong className="text-mist">{heroEvent.title}</strong></span>
            </div>
          )}
        </div>
      </section>

      {/* Filter panel */}
      <section className="relative z-10 -mt-7">
        <div className="nx-container">
          <div className="glass-strong rounded-[1.6rem] p-3 md:p-4">
            <div className="flex flex-col gap-2.5 lg:flex-row">
              <div className="relative flex-1">
                <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
                <input
                  type="search"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Search teams, competitions or stadiums…"
                  className="input !border-transparent !bg-white/[0.04] !py-3 !pl-11"
                  aria-label="Search matches"
                />
                {queryInput && (
                  <button type="button" onClick={() => setQueryInput('')} aria-label="Clear search" className="absolute right-4 top-1/2 -translate-y-1/2 text-ash hover:text-mist">
                    <X size={15} />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5 lg:flex">
                <select value={competition} onChange={(e) => update('competition', e.target.value)} className="input !border-transparent !bg-white/[0.04] !py-3 lg:w-[200px]" aria-label="Competition">
                  <option value="">All competitions</option>
                  {competitions.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </select>
                <select value={stadium} onChange={(e) => update('stadium', e.target.value)} className="input !border-transparent !bg-white/[0.04] !py-3 lg:w-[185px]" aria-label="Stadium">
                  <option value="">All stadiums</option>
                  {stadiums.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
                </select>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-2.5 border-t border-white/[0.06] pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                <span className="mr-1 hidden items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash sm:inline-flex"><CalendarRange size={13} /> Date</span>
                {WHEN_OPTIONS.map((o) => (
                  <button key={o.value} type="button" onClick={() => update('when', o.value)} className={`chip flex-none ${when === o.value ? 'chip-active' : ''}`} aria-pressed={when === o.value}>
                    {o.label}
                  </button>
                ))}
              </div>
              {activeCount > 0 && (
                <button type="button" onClick={reset} className="inline-flex flex-none items-center gap-1.5 self-start text-[0.7rem] font-bold text-ash transition-colors hover:text-lime sm:self-auto">
                  <SlidersHorizontal size={13} /> Reset {activeCount} filter{activeCount === 1 ? '' : 's'}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Results */}
      <section className="py-12 pb-28 md:py-16 md:pb-32">
        <div className="nx-container">
          {error && <Notice tone="error" className="mb-6">Could not load matches: {error}</Notice>}

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => <div key={i} className="card h-[450px] skeleton !rounded-[1.4rem]" />)}
            </div>
          ) : events.length === 0 ? (
            <EmptyState
              icon={<Ticket size={24} />}
              title="No matches fit those filters"
              body={activeCount > 0 ? 'Try removing a filter or searching for another team. New fixtures are added throughout the season.' : 'There are no upcoming fixtures on sale right now. Check back soon.'}
              action={activeCount > 0 ? <button type="button" onClick={reset} className="btn btn-primary btn-sm">Clear all filters</button> : undefined}
            />
          ) : (
            <>
              <div className="mb-6 flex items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-lime">Upcoming fixtures</p>
                  <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-mist md:text-3xl">
                    {events.length} match{events.length === 1 ? '' : 'es'} on sale
                  </h2>
                </div>
                <p className="hidden text-xs text-ash sm:block">Prices shown are the lowest available per match.</p>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {events.map((e) => <EventCard key={e.id} event={e} />)}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

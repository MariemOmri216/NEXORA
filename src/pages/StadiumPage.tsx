import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Armchair, ArrowLeft, ArrowRight, CalendarDays, Check, Flag, Info, Layers, MapPin, Maximize2, Orbit, RotateCcw,
  Scan, Ticket, Users, X,
} from 'lucide-react';
import type { BookingDto, EventCardDto, SeatTuple, SectionSummaryDto, StadiumDto, StadiumLayoutDto, TierKey } from '@shared/types';
import { CATEGORY_META, TIER_LABEL, TIER_ORDER, eventPrice } from '@shared/layout';
import { formatEventDate, formatMoney } from '@shared/format';
import { api, ApiError, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { supportsWebGL } from '../lib/webgl';
import { SceneErrorBoundary } from '../components/SceneErrorBoundary';
import { FallbackStadium2D } from '../stadium/FallbackStadium2D';
import {
  CAMERA_PRESETS, presetGoal, seatsGoal, sectionGoal, type PresetKey,
} from '../stadium/camera';
import type { CameraGoal } from '../stadium/CameraRig';

const StadiumCanvas = lazy(() => import('../stadium/StadiumCanvas'));

const PRESET_ICONS: Record<PresetKey, typeof Orbit> = { overview: Orbit, aerial: Scan, inside: Armchair, pitchside: Flag };
const TIER_TABS: { key: TierKey | 'all'; label: string }[] = [
  { key: 'all', label: 'All stands' },
  { key: 'lower', label: 'Lower bowl' },
  { key: 'premium', label: 'Club level' },
  { key: 'upper', label: 'Upper deck' },
];

function SpinnerBlock({ label }: { label: string }) {
  return (
    <div className="flex min-h-[100svh] flex-col items-center justify-center gap-5 bg-void">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <span className="absolute inset-0 rounded-2xl border border-lime/30" />
        <span className="absolute inset-0 animate-pulse-ring rounded-2xl border border-lime/60" />
        <Orbit className="relative h-7 w-7 animate-spin text-lime" style={{ animationDuration: '3.5s' }} />
      </div>
      <p className="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-ash">{label}</p>
    </div>
  );
}

export function StadiumPage() {
  const { slug = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const eventParam = searchParams.get('event');
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [layout, setLayout] = useState<StadiumLayoutDto | null>(null);
  const [events, setEvents] = useState<EventCardDto[]>([]);
  const [stadium, setStadium] = useState<StadiumDto | null>(null);

  const [focusedSection, setFocusedSection] = useState<number | null>(null);
  const [selected, setSelected] = useState<Map<number, SeatTuple>>(new Map());
  const [hoveredSeatIdx, setHoveredSeatIdx] = useState<number | null>(null);
  const [hoveredSection, setHoveredSection] = useState<number | null>(null);
  const [preset, setPreset] = useState<PresetKey | null>('overview');
  const [tierFilter, setTierFilter] = useState<TierKey | 'all'>('all');
  const [activeRow, setActiveRow] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cameraGoal, setCameraGoal] = useState<CameraGoal>(presetGoal('overview'));
  const nonce = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const webgl = useMemo(() => supportsWebGL(), []);

  useEffect(() => {
    if (stadium) document.title = `${stadium.name} — 3D Stadium Experience — NEXORA`;
  }, [stadium]);

  // ── Load stadium → selected event → full seat layout from the API ──
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const sd = await api<{ stadium: StadiumDto; events: EventCardDto[] }>(`/stadiums/${slug}`);
        if (cancelled) return;
        setStadium(sd.stadium);
        setEvents(sd.events);
        const ev = sd.events.find((e) => e.slug === eventParam) ?? sd.events[0];
        if (!ev) {
          setLayout(null);
          setError('There are no upcoming matches at this stadium right now.');
          setLoading(false);
          return;
        }
        if (ev.slug !== eventParam) {
          setSearchParams({ event: ev.slug }, { replace: true });
          return;
        }
        const lay = await api<StadiumLayoutDto>(`/events/${ev.id}/layout`);
        if (cancelled) return;

        // Restore a seat selection saved before sign-in or a refresh.
        const restored = new Map<number, SeatTuple>();
        try {
          const raw = sessionStorage.getItem(`nexora:selection:${lay.event.id}`);
          const ids: number[] = raw ? JSON.parse(raw) : [];
          const available = new Map<number, SeatTuple>();
          for (const s of lay.seats) if (s[8] === 0) available.set(s[0], s);
          for (const id of ids) {
            const s = available.get(id);
            if (s && restored.size < 8) restored.set(id, s);
          }
        } catch { /* ignore storage errors */ }

        setLayout(lay);
        setSelected(restored);
        setFocusedSection(null);
        setActiveRow(null);
        setTierFilter('all');
        setPreset('overview');
        setHoveredSeatIdx(null);
        setHoveredSection(null);
        nonce.current += 1;
        setCameraGoal(presetGoal('overview', nonce.current));
        setLoading(false);
      } catch (err) {
        if (cancelled) return;
        setError(errorMessage(err));
        setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [slug, eventParam, setSearchParams]);

  // Persist selection across sign-in.
  useEffect(() => {
    if (!layout) return;
    try {
      sessionStorage.setItem(`nexora:selection:${layout.event.id}`, JSON.stringify([...selected.keys()]));
    } catch { /* ignore */ }
  }, [selected, layout]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const selectedSeatIds = useMemo(() => new Set(selected.keys()), [selected]);

  const seatsBySection = useMemo(() => {
    if (!layout) return [] as SeatTuple[][];
    const arr: SeatTuple[][] = Array.from({ length: layout.sections.length }, () => []);
    for (const s of layout.seats) arr[s[1]].push(s);
    return arr;
  }, [layout]);

  const focused: SectionSummaryDto | null = layout && focusedSection !== null ? layout.sections[focusedSection] ?? null : null;

  const sectionRows = useMemo(() => {
    if (!layout || focusedSection === null) return [] as { row: string; seats: SeatTuple[]; available: number }[];
    const map = new Map<string, SeatTuple[]>();
    for (const s of seatsBySection[focusedSection] ?? []) {
      const g = map.get(s[2]);
      if (g) g.push(s);
      else map.set(s[2], [s]);
    }
    return [...map.entries()].map(([row, seats]) => ({
      row, seats: [...seats].sort((a, b) => a[3] - b[3]), available: seats.filter((s) => s[8] === 0).length,
    }));
  }, [layout, focusedSection, seatsBySection]);

  const currentRow = useMemo(() => {
    if (sectionRows.length === 0) return '';
    if (activeRow && sectionRows.some((r) => r.row === activeRow)) return activeRow;
    return (sectionRows.find((r) => r.available > 0) ?? sectionRows[0]).row;
  }, [sectionRows, activeRow]);

  const rowSeats = useMemo(
    () => sectionRows.find((r) => r.row === currentRow)?.seats ?? [],
    [sectionRows, currentRow],
  );

  const selectedTotal = useMemo(() => [...selected.values()].reduce((sum, s) => sum + s[9], 0), [selected]);

  const moveCamera = useCallback((goal: CameraGoal) => setCameraGoal(goal), []);

  // ── Actions ────────────────────────────────────────────────────────
  const selectSeat = useCallback((seat: SeatTuple) => {
    if (!layout) return;
    if (seat[8] !== 0) {
      setNotice('That seat is already taken. Pick another one.');
      return;
    }
    const already = selected.has(seat[0]);
    if (!already && selected.size >= 8) {
      setNotice('You can reserve up to 8 seats per booking.');
      return;
    }
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(seat[0])) next.delete(seat[0]);
      else next.set(seat[0], seat);
      return next;
    });
    if (!already) {
      setActiveRow(seat[2]);
      if (focusedSection !== seat[1]) {
        setFocusedSection(seat[1]);
        setPreset(null);
        nonce.current += 1;
        moveCamera(sectionGoal(layout.sections[seat[1]], nonce.current));
      }
    }
  }, [layout, selected, focusedSection, moveCamera]);

  const focusSection = useCallback((index: number) => {
    if (!layout) return;
    const sec = layout.sections[index];
    if (!sec) return;
    setFocusedSection(index);
    setActiveRow(null);
    setPreset(null);
    setHoveredSection(null);
    nonce.current += 1;
    moveCamera(sectionGoal(sec, nonce.current));
  }, [layout, moveCamera]);

  const applyPreset = useCallback((key: PresetKey) => {
    setFocusedSection(null);
    setActiveRow(null);
    setPreset(key);
    nonce.current += 1;
    moveCamera(presetGoal(key, nonce.current));
  }, [moveCamera]);

  const backToBowl = useCallback(() => {
    setFocusedSection(null);
    setActiveRow(null);
    setHoveredSeatIdx(null);
    applyPreset('overview');
  }, [applyPreset]);

  const viewFromSeats = useCallback(() => {
    if (!layout || selected.size === 0) return;
    const inFocus = [...selected.values()].filter((s) => s[1] === focusedSection);
    const list = inFocus.length ? inFocus : [...selected.values()];
    nonce.current += 1;
    setPreset(null);
    moveCamera(seatsGoal(list, nonce.current));
  }, [layout, selected, focusedSection, moveCamera]);

  const handleSeatHover = useCallback((idx: number | null) => {
    setHoveredSeatIdx(idx);
    if (idx === null || !layout) {
      setHoveredSection(null);
      return;
    }
    const s = layout.seats[idx];
    if (s) setHoveredSection(s[1]);
  }, [layout]);

  const handleSeatClick = useCallback((idx: number) => {
    if (!layout) return;
    const s = layout.seats[idx];
    if (s) selectSeat(s);
  }, [layout, selectSeat]);

  const reserve = useCallback(async () => {
    if (!layout || selected.size === 0 || submitting) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await api<{ booking: BookingDto }>('/bookings', {
        method: 'POST',
        body: { eventId: layout.event.id, seatIds: [...selected.keys()] },
      });
      try { sessionStorage.removeItem(`nexora:selection:${layout.event.id}`); } catch { /* ignore */ }
      navigate(`/checkout/${res.booking.id}`);
    } catch (err) {
      setNotice(errorMessage(err));
      if (err instanceof ApiError && err.status === 409) {
        // Someone reserved one of these seats first — refresh live availability from the database.
        try {
          const fresh = await api<StadiumLayoutDto>(`/events/${layout.event.id}/layout`);
          const available = new Map<number, SeatTuple>();
          for (const s of fresh.seats) if (s[8] === 0) available.set(s[0], s);
          setLayout(fresh);
          setSelected((prev) => {
            const next = new Map<number, SeatTuple>();
            for (const [id] of prev) {
              const s = available.get(id);
              if (s) next.set(id, s);
            }
            return next;
          });
        } catch { /* keep the current layout if refresh fails */ }
      }
      setSubmitting(false);
    }
  }, [layout, selected, submitting, user, navigate, location.pathname, location.search]);

  const toggleFullscreen = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void el.requestFullscreen?.().catch(() => undefined);
  };

  // ── Loading / error screens ────────────────────────────────────────
  if (loading) return <SpinnerBlock label="Building the bowl · loading live seats" />;

  if (error || !layout || !stadium) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center px-6 pt-24">
        <div className="card max-w-lg p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-lime">
            <Info size={24} />
          </div>
          <h1 className="mt-5 font-display text-3xl font-bold text-mist">The stadium is warming up.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ash">{error ?? 'This stadium is not available right now.'}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/events" className="btn btn-primary btn-sm">Browse matches <ArrowRight size={15} /></Link>
            <Link to="/" className="btn btn-secondary btn-sm">Back home</Link>
          </div>
        </div>
      </div>
    );
  }

  const event = layout.event;
  const date = formatEventDate(event.kickoffAt);
  const focusedCat = focused ? CATEGORY_META[focused.category] : null;
  const visibleSections = layout.sections
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => tierFilter === 'all' || s.tier === tierFilter);
  const hoveredSec = hoveredSection !== null ? layout.sections[hoveredSection] : null;
  const hoveredSeat = hoveredSeatIdx !== null ? layout.seats[hoveredSeatIdx] : null;
  const selectedInFocus = focused ? [...selected.values()].filter((s) => s[1] === focusedSection).length : 0;
  const totalSelected = selected.size;

  const canvas = webgl ? (
    <SceneErrorBoundary
      resetKey={`${layout.event.id}-${webgl}`}
      fallback={
        <FallbackStadium2D layout={layout} focusedSection={focusedSection} selectedSeatIds={selectedSeatIds} onSelectSection={focusSection} />
      }
    >
      <Suspense fallback={<div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#102018_0%,#040705_70%)]" />}>
        <StadiumCanvas
          key={layout.event.id}
          layout={layout}
          cameraGoal={cameraGoal}
          interactive
          selectedSeatIds={selectedSeatIds}
          focusedSection={focusedSection}
          hoveredSeatId={hoveredSeat ? hoveredSeat[0] : null}
          onSeatClick={handleSeatClick}
          onSeatHover={handleSeatHover}
          onSectionClick={focusSection}
        />
      </Suspense>
    </SceneErrorBoundary>
  ) : (
    <FallbackStadium2D layout={layout} focusedSection={focusedSection} selectedSeatIds={selectedSeatIds} onSelectSection={focusSection} />
  );

  return (
    <div ref={rootRef} className="relative h-[100svh] min-h-[620px] w-full overflow-hidden bg-void">
      {/* 3D viewport: full screen on desktop, upper half on mobile */}
      <div className="absolute inset-x-0 top-0 z-0 h-[54svh] md:inset-0 md:h-auto">
        {canvas}
      </div>
      {/* Cinematic edge vignette so overlays stay readable */}
      <div className="pointer-events-none absolute inset-0 z-10 hidden bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(2,4,3,0.55)_100%)] md:block" />

      {/* Notice toast */}
      {notice && (
        <div className="fixed left-1/2 top-[86px] z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 md:top-24" role="alert">
          <div className="glass-strong flex items-start gap-2.5 rounded-2xl border-danger/30 px-4 py-3 text-sm text-[#ffd0d0] shadow-2xl">
            <Info size={17} className="mt-0.5 flex-none text-danger" />
            <span className="flex-1">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message" className="text-ash hover:text-mist"><X size={15} /></button>
          </div>
        </div>
      )}

      {/* Context bar — desktop */}
      <div className="glass pointer-events-auto absolute left-4 top-[86px] z-20 hidden w-[330px] rounded-2xl p-3.5 md:block">
        <Link to={`/events/${event.slug}`} className="inline-flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-ash transition-colors hover:text-lime">
          <ArrowLeft size={13} /> Match details
        </Link>
        <div className="mt-2.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[0.6rem] uppercase tracking-[0.2em] text-lime">{layout.stadium.name}</p>
            <h1 className="mt-1 truncate font-display text-lg font-bold leading-tight text-mist">{event.title}</h1>
          </div>
          <span className="mt-0.5 flex-none rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-center font-mono text-[0.6rem] leading-tight text-mist">
            {date.month}<br /><strong className="text-sm text-lime">{date.day}</strong>
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-ash">
          <span className="inline-flex items-center gap-1"><CalendarDays size={12} /> {date.weekday} · {date.time}</span>
          <span className="inline-flex items-center gap-1"><MapPin size={12} /> {layout.stadium.city}</span>
        </div>
        {events.length > 1 && (
          <select
            className="input mt-3 !rounded-xl !py-2 !text-xs"
            value={event.slug}
            onChange={(e) => setSearchParams({ event: e.target.value })}
            aria-label="Choose another match at this stadium"
          >
            {events.map((e) => (
              <option key={e.id} value={e.slug}>{e.title} · {formatEventDate(e.kickoffAt).date}</option>
            ))}
          </select>
        )}
      </div>

      {/* Context bar — mobile */}
      <div className="glass absolute left-3 right-3 top-[80px] z-20 flex items-center gap-2 rounded-2xl p-2 md:hidden">
        <Link to={`/events/${event.slug}`} aria-label="Match details" className="flex h-9 w-9 flex-none items-center justify-center rounded-full border border-white/10 text-mist">
          <ArrowLeft size={16} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[0.55rem] uppercase tracking-[0.18em] text-lime">{layout.stadium.name}</p>
          <p className="truncate text-xs font-bold text-mist">{event.title}</p>
        </div>
        {events.length > 1 && (
          <select
            aria-label="Choose match"
            value={event.slug}
            onChange={(e) => setSearchParams({ event: e.target.value })}
            className="h-9 max-w-[120px] rounded-full border border-white/10 bg-white/[0.05] px-2.5 text-[0.68rem] font-semibold text-mist outline-none"
          >
            {events.map((e) => <option key={e.id} value={e.slug} className="bg-panel">{formatEventDate(e.kickoffAt).date}</option>)}
          </select>
        )}
      </div>

      {/* Camera preset rail — desktop */}
      <div className="glass-strong absolute left-4 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-1 rounded-[1.7rem] p-1.5 md:flex">
        {(Object.keys(CAMERA_PRESETS) as PresetKey[]).map((key) => {
          const Icon = PRESET_ICONS[key];
          const active = preset === key;
          return (
            <button
              key={key}
              type="button"
              title={`${CAMERA_PRESETS[key].label} — ${CAMERA_PRESETS[key].hint}`}
              onClick={() => applyPreset(key)}
              className={`flex w-[62px] flex-col items-center gap-1 rounded-[1.25rem] px-1.5 py-2.5 text-[0.6rem] font-bold transition-all ${
                active ? 'bg-lime text-void' : 'text-ash hover:bg-white/[0.06] hover:text-mist'
              }`}
              aria-pressed={active}
            >
              <Icon size={18} strokeWidth={1.9} />
              {CAMERA_PRESETS[key].label}
            </button>
          );
        })}
        <div className="mx-2 my-1 h-px bg-white/10" />
        <button
          type="button"
          title="Back to the bowl overview"
          onClick={backToBowl}
          className="flex w-[62px] flex-col items-center gap-1 rounded-[1.25rem] px-1.5 py-2.5 text-[0.6rem] font-bold text-ash transition-colors hover:bg-white/[0.06] hover:text-mist"
        >
          <RotateCcw size={17} strokeWidth={1.9} /> Reset
        </button>
        <button
          type="button"
          title="Toggle full screen"
          onClick={toggleFullscreen}
          className="flex w-[62px] flex-col items-center gap-1 rounded-[1.25rem] px-1.5 py-2.5 text-[0.6rem] font-bold text-ash transition-colors hover:bg-white/[0.06] hover:text-mist"
        >
          <Maximize2 size={17} strokeWidth={1.9} /> Full
        </button>
      </div>

      {/* Desktop selection tray */}
      <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 hidden justify-center pl-24 pr-[424px] md:flex">
        <div className="glass pointer-events-auto flex max-w-2xl items-center gap-3 rounded-2xl px-4 py-3">
          {totalSelected > 0 ? (
            <>
              <Ticket size={16} className="flex-none text-lime" />
              <div className="no-scrollbar flex max-w-[430px] items-center gap-1.5 overflow-x-auto">
                {[...selected.values()].map((s) => {
                  const sec = layout.sections[s[1]];
                  return (
                    <button
                      key={s[0]}
                      type="button"
                      onClick={() => selectSeat(s)}
                      title="Remove seat"
                      className="group inline-flex flex-none items-center gap-1.5 rounded-full border border-lime/25 bg-lime/[0.08] py-1.5 pl-2.5 pr-2 text-[0.68rem] font-bold text-lime transition-colors hover:border-danger/50 hover:bg-danger/10 hover:text-[#ffb4b4]"
                    >
                      {sec.code} · {s[2]}{s[3]}
                      <X size={12} className="opacity-60 group-hover:opacity-100" />
                    </button>
                  );
                })}
              </div>
              <button type="button" onClick={viewFromSeats} className="btn btn-secondary btn-sm flex-none">
                <Armchair size={14} /> View from my seat
              </button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-[0.72rem] font-medium text-ash">
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-lime"><Orbit size={14} /></span>
              Drag to orbit · scroll to zoom · click any seat or section code to step inside
            </p>
          )}
        </div>
      </div>

      {/* Right control panel — desktop card, mobile bottom sheet */}
      <aside className="glass-strong absolute inset-x-0 bottom-0 z-30 flex h-[52svh] flex-col overflow-hidden rounded-t-[1.8rem] border-t border-white/10 md:inset-auto md:bottom-[86px] md:right-4 md:top-[86px] md:h-auto md:w-[396px] md:rounded-[1.7rem] md:border">
        {/* Panel header */}
        <div className="flex-none border-b border-white/[0.07] px-5 pb-4 pt-4 md:pt-5">
          {focused && focusedCat ? (
            <>
              <button type="button" onClick={backToBowl} className="inline-flex items-center gap-1.5 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-ash transition-colors hover:text-lime">
                <ArrowLeft size={13} /> All sections
              </button>
              <div className="mt-2.5 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-3xl font-bold leading-none tracking-tight text-mist">Section {focused.code}</h2>
                    <span className="rounded-full px-2.5 py-1 font-mono text-[0.6rem] font-bold uppercase tracking-[0.1em]" style={{ background: focusedCat.color, color: '#050706' }}>
                      {focusedCat.label}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ash">{TIER_LABEL[focused.tier]} · {focusedCat.blurb}</p>
                </div>
                <div className="flex-none text-right">
                  <p className="font-mono text-[0.55rem] uppercase tracking-[0.16em] text-ash">Per seat</p>
                  <p className="font-display text-2xl font-bold leading-tight text-lime">{formatMoney(focused.priceCents)}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.68rem] text-ash">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1"><Users size={12} /> {focused.available} of {focused.total} available</span>
                {selectedInFocus > 0 && (
                  <button type="button" onClick={viewFromSeats} className="inline-flex items-center gap-1.5 rounded-full border border-lime/30 bg-lime/[0.08] px-2.5 py-1 font-bold text-lime transition-colors hover:bg-lime/15">
                    <Armchair size={12} /> View from my seat{selectedInFocus > 1 ? 's' : ''}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="eyebrow">Explore in 3D</span>
                <div className="hidden items-center gap-2 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash md:flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime" /> Live seats
                </div>
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold leading-[0.95] tracking-tight text-mist">Choose your view.</h2>
              <p className="mt-2 text-xs leading-relaxed text-ash">
                Click a section on the stadium or pick one below. Then choose your exact seats.
              </p>
            </>
          )}
        </div>

        {/* Panel body */}
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {/* Mobile camera presets */}
          <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 md:hidden">
            {(Object.keys(CAMERA_PRESETS) as PresetKey[]).map((key) => {
              const Icon = PRESET_ICONS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`chip flex-none ${preset === key ? 'chip-active' : ''}`}
                >
                  <Icon size={13} /> {CAMERA_PRESETS[key].label}
                </button>
              );
            })}
            <button type="button" onClick={backToBowl} className="chip flex-none"><RotateCcw size={13} /> Reset</button>
          </div>

          {focused && focusedCat ? (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="label !mb-0">Choose a row, then a seat</p>
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ash">Row {currentRow}</span>
              </div>
              {/* Row chips */}
              <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2">
                {sectionRows.map((r) => (
                  <button
                    key={r.row}
                    type="button"
                    onClick={() => setActiveRow(r.row)}
                    disabled={r.available === 0}
                    className={`flex h-9 min-w-[46px] flex-none flex-col items-center justify-center rounded-xl border text-[0.7rem] font-bold transition-all ${
                      currentRow === r.row
                        ? 'border-lime bg-lime text-void'
                        : r.available === 0
                          ? 'cursor-not-allowed border-line bg-transparent text-ash/35'
                          : 'border-line bg-white/[0.03] text-mist hover:border-lime/40'
                    }`}
                    title={`${r.available} seats available`}
                  >
                    {r.row}
                    <span className={`text-[0.5rem] font-medium leading-none ${currentRow === r.row ? 'text-void/70' : 'text-ash'}`}>{r.available}</span>
                  </button>
                ))}
              </div>

              {/* Visual seat map for the selected row */}
              <div className="mt-3 rounded-2xl border border-line bg-black/25 p-3">
                <div className="mb-2.5 flex items-center justify-center gap-1.5">
                  <span className="h-1 w-16 rounded-full bg-white/15" />
                  <span className="font-mono text-[0.52rem] uppercase tracking-[0.2em] text-ash">Pitch side</span>
                  <span className="h-1 w-16 rounded-full bg-white/15" />
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {rowSeats.map((seat) => {
                    const isSelected = selected.has(seat[0]);
                    const state = seat[8];
                    const available = state === 0;
                    return (
                      <button
                        key={seat[0]}
                        type="button"
                        disabled={!available}
                        onClick={() => selectSeat(seat)}
                        aria-pressed={isSelected}
                        aria-label={`Row ${seat[2]}, seat ${seat[3]}, ${available ? `${formatMoney(seat[9])}${isSelected ? ', selected' : ''}` : 'unavailable'}`}
                        title={available ? `Row ${seat[2]} · Seat ${seat[3]} · ${formatMoney(seat[9])}` : 'Unavailable'}
                        className={`flex h-8 min-w-[2.15rem] items-center justify-center rounded-lg border text-[0.68rem] font-bold transition-all ${
                          isSelected
                            ? 'scale-105 border-white bg-white text-void shadow-[0_0_18px_rgba(255,255,255,0.35)]'
                            : available
                              ? 'text-mist hover:-translate-y-0.5 hover:border-white/70 hover:bg-white/10'
                              : 'cursor-not-allowed border-white/[0.05] bg-white/[0.02] text-ash/25 line-through'
                        }`}
                        style={available && !isSelected ? { borderColor: `${focusedCat.color}66`, background: `${focusedCat.color}14` } : undefined}
                      >
                        {isSelected ? <Check size={13} strokeWidth={3} /> : seat[3]}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[0.6rem] text-ash">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border" style={{ borderColor: focusedCat.color, background: `${focusedCat.color}22` }} /> Available</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-white" /> Selected</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-white/10 bg-white/[0.03]" /> Taken</span>
                </div>
              </div>

              <p className="mt-3 flex items-start gap-2 text-[0.68rem] leading-relaxed text-ash">
                <Info size={13} className="mt-0.5 flex-none text-lime/80" />
                Tap the same seat again to release it. You can pick seats in more than one section before you reserve.
              </p>
            </div>
          ) : (
            <div>
              {/* Category legend */}
              <div className="grid grid-cols-3 gap-2">
                {(['standard', 'premium', 'vip'] as const).map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const count = layout.sections.filter((s) => s.category === cat && s.available > 0).length;
                  return (
                    <div key={cat} className="rounded-xl border border-line bg-white/[0.02] px-2.5 py-2">
                      <span className="flex items-center gap-1.5 text-[0.66rem] font-bold text-mist">
                        <span className="h-2 w-2 rounded-full" style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}88` }} />
                        {meta.label}
                      </span>
                      <span className="mt-0.5 block font-mono text-[0.55rem] uppercase tracking-[0.08em] text-ash">{count} sections left</span>
                    </div>
                  );
                })}
              </div>

              {/* Hover hint */}
              {(hoveredSec || hoveredSeat) && (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-lime/25 bg-lime/[0.06] px-3.5 py-2.5">
                  {hoveredSeat ? (
                    <>
                      <div>
                        <p className="text-xs font-bold text-mist">Section {layout.sections[hoveredSeat[1]]?.code} · Row {hoveredSeat[2]} · Seat {hoveredSeat[3]}</p>
                        <p className="mt-0.5 text-[0.65rem] text-ash">{hoveredSeat[8] === 0 ? 'Available — click to select and step into the stand' : hoveredSeat[8] === 1 ? 'Already taken' : 'Not for sale'}</p>
                      </div>
                      <span className="flex-none font-display text-base font-bold text-lime">{formatMoney(hoveredSeat[9])}</span>
                    </>
                  ) : hoveredSec ? (
                    <>
                      <div>
                        <p className="text-xs font-bold text-mist">Section {hoveredSec.code} · {CATEGORY_META[hoveredSec.category].label}</p>
                        <p className="mt-0.5 text-[0.65rem] text-ash">{TIER_LABEL[hoveredSec.tier]} · {hoveredSec.available} of {hoveredSec.total} seats available</p>
                      </div>
                      <span className="flex-none font-display text-base font-bold text-lime">{formatMoney(hoveredSec.priceCents)}</span>
                    </>
                  ) : null}
                </div>
              )}

              {/* Tier tabs */}
              <div className="no-scrollbar mt-4 flex gap-1.5 overflow-x-auto pb-1">
                {TIER_TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTierFilter(t.key)}
                    className={`chip flex-none ${tierFilter === t.key ? 'chip-active' : ''}`}
                    aria-pressed={tierFilter === t.key}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Section list */}
              <div className="mt-3 grid grid-cols-4 gap-2">
                {visibleSections.map(({ s, i }) => {
                  const meta = CATEGORY_META[s.category];
                  const soldOut = s.available === 0;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => focusSection(i)}
                      onMouseEnter={() => setHoveredSection(i)}
                      onMouseLeave={() => setHoveredSection((v) => (v === i ? null : v))}
                      className={`group relative rounded-xl border px-2 pb-2 pt-2.5 text-left transition-all ${
                        soldOut
                          ? 'border-line/60 bg-white/[0.012] opacity-55'
                          : 'border-line bg-white/[0.025] hover:-translate-y-0.5 hover:border-lime/45 hover:bg-white/[0.05]'
                      }`}
                      aria-label={`Section ${s.code}, ${meta.label}, from ${formatMoney(s.priceCents)}, ${s.available} available`}
                    >
                      <span className="absolute right-2 top-2.5 h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
                      <span className="block font-display text-sm font-bold leading-none text-mist">{s.code}</span>
                      <span className="mt-1.5 block font-mono text-[0.55rem] leading-none text-ash">{soldOut ? 'Sold out' : `${s.available} left`}</span>
                      <span className="mt-1.5 block text-[0.66rem] font-bold leading-none" style={{ color: meta.color }}>{formatMoney(s.priceCents)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Panel footer: running total + reserve */}
        <div className="flex-none border-t border-white/[0.07] bg-black/25 px-5 pb-4 pt-3.5">
          {hoveredSection !== null && !focused && (
            <p className="mb-2 truncate text-[0.65rem] text-ash">
              <Layers size={11} className="mr-1 inline" /> Previewing section {layout.sections[hoveredSection]?.code}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-[0.58rem] uppercase tracking-[0.16em] text-ash">
                {totalSelected === 0 ? 'No seats selected' : `${totalSelected} seat${totalSelected === 1 ? '' : 's'} held for checkout`}
              </p>
              <p className="mt-0.5 font-display text-2xl font-bold leading-none text-mist">
                {totalSelected === 0 ? <span className="text-lg text-ash/60">Select a seat</span> : formatMoney(selectedTotal)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void reserve()}
              disabled={totalSelected === 0 || submitting}
              className="btn btn-primary btn-sm flex-none !px-4"
            >
              {submitting ? 'Reserving…' : user ? 'Reserve seats' : 'Sign in to reserve'}
              {!submitting && <ArrowRight size={15} />}
            </button>
          </div>
          {totalSelected > 0 && (
            <p className="mt-2 text-[0.62rem] leading-relaxed text-ash">
              Seats are locked for 30 minutes after you reserve. {user ? 'Payment is the next step.' : 'Sign in and we will bring your seats back.'}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

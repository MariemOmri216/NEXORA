import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Armchair, Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import type { EventCardDto, StadiumDto } from '@shared/types';
import { formatMoney } from '@shared/format';
import { CATEGORY_META, TIER_LABEL, TIER_ORDER } from '@shared/layout';
import { api, errorFields, errorMessage } from '../../lib/api';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/Feedback';
import { AdminHeader, AdminNotice, AdminSection, ColorField, Field, LoadingRows, Pill, TableWrap, Td, Th } from './shared';

// ── Stadiums ──────────────────────────────────────────────────────
interface StadiumForm { name: string; slug: string; city: string; country: string; description: string; image: string; accent: string; template: 'flagship' | 'compact' | 'intimate' }
const EMPTY_STADIUM: StadiumForm = { name: '', slug: '', city: '', country: '', description: '', image: '', accent: '#C8FF3D', template: 'compact' };

const TEMPLATES: { value: StadiumForm['template']; label: string; detail: string }[] = [
  { value: 'flagship', label: 'Flagship bowl', detail: '~20,272 seats · 64 sections · three tiers' },
  { value: 'compact', label: 'Compact ground', detail: '~15,734 seats · 54 sections · three tiers' },
  { value: 'intimate', label: 'Intimate arena', detail: '~13,728 seats · 48 sections · three tiers' },
];

export function StadiumsTab() {
  const [stadiums, setStadiums] = useState<StadiumDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StadiumDto | null>(null);
  const [form, setForm] = useState<StadiumForm>(EMPTY_STADIUM);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setStadiums((await api<{ stadiums: StadiumDto[] }>('/admin/stadiums')).stadiums); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_STADIUM); setFields({}); setFormError(''); setOpen(true); };
  const openEdit = (s: StadiumDto) => {
    setEditing(s);
    setForm({ name: s.name, slug: s.slug, city: s.city, country: s.country, description: s.description, image: s.image, accent: s.accent, template: 'compact' });
    setFields({}); setFormError(''); setOpen(true);
  };
  const set = (patch: Partial<StadiumForm>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setFields({}); setFormError('');
    try {
      if (editing) {
        await api(`/admin/stadiums/${editing.id}`, { method: 'PATCH', body: form });
        setNotice({ tone: 'success', text: `${form.name} was updated.` });
      } else {
        await api('/admin/stadiums', { method: 'POST', body: form });
        setNotice({ tone: 'success', text: `${form.name} was added with a complete seating bowl and is ready for fixtures.` });
      }
      setOpen(false);
      await load();
    } catch (err) {
      setFields(errorFields(err)); setFormError(errorMessage(err));
    } finally { setSaving(false); }
  };

  const remove = async (s: StadiumDto) => {
    if (!window.confirm(`Delete stadium “${s.name}”? All of its empty seating sections will also be removed.`)) return;
    setDeletingId(s.id); setNotice(null);
    try { await api(`/admin/stadiums/${s.id}`, { method: 'DELETE' }); setNotice({ tone: 'success', text: `${s.name} was deleted.` }); await load(); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setDeletingId(null); }
  };

  return (
    <div>
      <AdminHeader eyebrow="Venues" title="Stadiums." subtitle="Each venue gets its own generated 3D bowl with thousands of individual seats stored in the database." actions={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={15} /> Add stadium</button>} />
      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}
      {loading ? <LoadingRows label="Loading stadiums" /> : stadiums.length === 0 ? (
        <EmptyState icon={<Building2 size={24} />} title="No stadiums yet" body="Add a venue and NEXORA will generate its seating bowl automatically." action={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={14} /> Add stadium</button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {stadiums.map((s) => (
            <article key={s.id} className="card relative flex flex-col overflow-hidden p-5">
              <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full opacity-20 blur-3xl" style={{ background: s.accent }} />
              <div className="relative flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-lime"><Building2 size={20} /></span>
                <span className="rounded-full border border-white/10 bg-black/25 px-2.5 py-1 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-ash">/{s.slug}</span>
              </div>
              <h2 className="relative mt-4 font-display text-2xl font-bold tracking-tight text-mist">{s.name}</h2>
              <p className="relative mt-1 text-xs text-ash">{s.city}, {s.country}</p>
              <p className="relative mt-3 line-clamp-3 text-xs leading-relaxed text-ash">{s.description || 'No description yet.'}</p>
              <div className="relative mt-4 flex flex-wrap items-center gap-2 text-[0.66rem]">
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-mist"><strong>{s.capacity.toLocaleString()}</strong> seats</span>
                <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-mist"><strong>{s.eventCount ?? 0}</strong> upcoming events</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[0.58rem] text-ash"><span className="h-2 w-2 rounded-full" style={{ background: s.accent }} />{s.accent}</span>
              </div>
              <div className="relative mt-5 flex items-center gap-2 border-t border-white/[0.07] pt-4">
                <button type="button" onClick={() => openEdit(s)} className="btn btn-secondary btn-sm flex-1"><Pencil size={13} /> Edit venue</button>
                <button type="button" onClick={() => void remove(s)} disabled={deletingId === s.id} className="inline-flex h-9 w-9 flex-none items-center justify-center rounded-full border border-line text-ash transition-colors hover:border-danger/40 hover:text-danger disabled:opacity-40" aria-label={`Delete ${s.name}`}>{deletingId === s.id ? '…' : <Trash2 size={14} />}</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit stadium' : 'Add stadium'} subtitle={editing ? 'Update venue details. The seating bowl is preserved.' : 'NEXORA generates every section and seat automatically from the selected bowl template.'} size="lg"
        footer={<><button type="button" onClick={() => setOpen(false)} className="btn btn-secondary btn-sm" disabled={saving}>Cancel</button><button type="submit" form="stadium-form" className="btn btn-primary btn-sm" disabled={saving}>{saving ? (editing ? 'Saving…' : 'Generating seats…') : editing ? 'Save changes' : 'Create stadium & seating'}</button></>}>
        <form id="stadium-form" onSubmit={submit} className="space-y-5" noValidate>
          {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Stadium name" error={fields.name}><input className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Harbour Stadium" /></Field>
            <Field label="URL slug" error={fields.slug} hint="Leave empty to generate from the name."><input className="input font-mono !text-xs" value={form.slug} onChange={(e) => set({ slug: e.target.value })} placeholder="harbour-stadium" /></Field>
            <Field label="City" error={fields.city}><input className="input" value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="Liverpool" /></Field>
            <Field label="Country" error={fields.country}><input className="input" value={form.country} onChange={(e) => set({ country: e.target.value })} placeholder="England" /></Field>
            {!editing && (
              <Field label="Seating bowl template" hint="Seat geometry is written to the database at creation time." className="sm:col-span-2">
                <div className="grid gap-2 sm:grid-cols-3">
                  {TEMPLATES.map((t) => (
                    <button key={t.value} type="button" onClick={() => set({ template: t.value })} className={`rounded-2xl border p-3 text-left transition-all ${form.template === t.value ? 'border-lime bg-lime/[0.08]' : 'border-line bg-white/[0.02] hover:border-white/20'}`} aria-pressed={form.template === t.value}>
                      <span className="block text-xs font-bold text-mist">{t.label}</span>
                      <span className="mt-1 block text-[0.62rem] leading-relaxed text-ash">{t.detail}</span>
                    </button>
                  ))}
                </div>
              </Field>
            )}
            <Field label="Description" error={fields.description} className="sm:col-span-2"><textarea className="input min-h-[90px] resize-y" value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="What makes this venue special…" /></Field>
            <ColorField label="Venue accent colour" value={form.accent} onChange={(v) => set({ accent: v })} error={fields.accent} />
            <Field label="Card image path (optional)" error={fields.image} hint="Visuals are illustrated on the site; this path is stored for future media use."><input className="input font-mono !text-xs" value={form.image} onChange={(e) => set({ image: e.target.value })} placeholder="/images/stadium-arena.jpg" /></Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ── Seating ───────────────────────────────────────────────────────
interface SeatRow { id: number; row: string; number: number; status: string; takenId: number | null; state: 0 | 1 | 2 }

export function SeatingTab() {
  const [stadiums, setStadiums] = useState<StadiumDto[]>([]);
  const [stadiumId, setStadiumId] = useState('');
  const [events, setEvents] = useState<EventCardDto[]>([]);
  const [eventId, setEventId] = useState('');
  const [sections, setSections] = useState<AdminSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [tick, setTick] = useState(0);

  const [editSection, setEditSection] = useState<AdminSection | null>(null);
  const [category, setCategory] = useState<'standard' | 'premium' | 'vip'>('standard');
  const [priceInput, setPriceInput] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [tierFilter, setTierFilter] = useState<'all' | 'lower' | 'premium' | 'upper'>('all');

  const [seatSection, setSeatSection] = useState<AdminSection | null>(null);
  const [seatRows, setSeatRows] = useState<SeatRow[]>([]);
  const [seatLoading, setSeatLoading] = useState(false);
  const [seatBusy, setSeatBusy] = useState<number | null>(null);
  const [seatError, setSeatError] = useState('');

  useEffect(() => {
    api<{ stadiums: StadiumDto[] }>('/admin/stadiums')
      .then((r) => {
        setStadiums(r.stadiums);
        if (r.stadiums[0]) setStadiumId((prev) => prev || String(r.stadiums[0].id));
        else setLoading(false);
      })
      .catch((err) => { setNotice({ tone: 'error', text: errorMessage(err) }); setLoading(false); });
  }, []);

  useEffect(() => {
    if (!stadiumId) return;
    let cancelled = false;
    setEvents([]);
    setEventId('');
    api<{ events: EventCardDto[] }>(`/events?stadium=${stadiumId}`)
      .then((r) => { if (!cancelled) setEvents(r.events); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [stadiumId]);

  useEffect(() => {
    if (!stadiumId) return;
    let cancelled = false;
    setLoading(true);
    const qs = eventId ? `?eventId=${eventId}` : '';
    api<{ sections: AdminSection[] }>(`/admin/stadiums/${stadiumId}/sections${qs}`)
      .then((r) => { if (!cancelled) { setSections(r.sections); setNotice(null); } })
      .catch((err) => { if (!cancelled) setNotice({ tone: 'error', text: errorMessage(err) }); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [stadiumId, eventId, tick]);

  const currentStadium = stadiums.find((s) => String(s.id) === stadiumId);
  const shown = useMemo(() => sections.filter((s) => tierFilter === 'all' || s.tier === tierFilter), [sections, tierFilter]);
  const totals = useMemo(() => sections.reduce((acc, s) => ({ seats: acc.seats + Number(s.total), available: acc.available + Number(s.available), sold: acc.sold + Number(s.sold), blocked: acc.blocked + Number(s.blocked) }), { seats: 0, available: 0, sold: 0, blocked: 0 }), [sections]);

  const openEdit = (s: AdminSection) => {
    setEditSection(s); setCategory(s.category); setPriceInput((s.priceCents / 100).toFixed(2)); setFields({}); setFormError('');
  };

  const saveSection = async (e: FormEvent) => {
    e.preventDefault();
    if (!editSection) return;
    const euros = Number(priceInput);
    if (!Number.isFinite(euros) || euros < 0) { setFields({ priceCents: 'Enter a valid price of 0 or more.' }); return; }
    setSaving(true); setFields({}); setFormError('');
    try {
      await api(`/admin/sections/${editSection.id}`, { method: 'PATCH', body: { category, priceCents: Math.round(euros * 100) } });
      setNotice({ tone: 'success', text: `Section ${editSection.code} updated: ${CATEGORY_META[category].label} at ${formatMoney(Math.round(euros * 100))} base price.` });
      setEditSection(null);
      setTick((t) => t + 1);
    } catch (err) {
      setFields(errorFields(err)); setFormError(errorMessage(err));
    } finally { setSaving(false); }
  };

  const openSeats = async (s: AdminSection) => {
    setSeatSection(s); setSeatRows([]); setSeatError(''); setSeatLoading(true);
    try {
      const qs = eventId ? `?eventId=${eventId}` : '';
      const res = await api<{ seats: SeatRow[] }>(`/admin/sections/${s.id}/seats${qs}`);
      setSeatRows(res.seats);
    } catch (err) {
      setSeatError(errorMessage(err));
    } finally { setSeatLoading(false); }
  };

  const toggleSeat = async (seat: SeatRow) => {
    if (!seatSection || seatBusy !== null) return;
    if (seat.state === 1) { setSeatError('This seat is reserved or sold for the selected event. Cancel that booking before blocking the seat.'); return; }
    const nextStatus = seat.state === 2 ? 'active' : 'blocked';
    setSeatBusy(seat.id); setSeatError('');
    try {
      await api(`/admin/seats/${seat.id}`, { method: 'PATCH', body: { status: nextStatus } });
      setSeatRows((prev) => prev.map((r) => (r.id === seat.id ? { ...r, status: nextStatus, state: nextStatus === 'blocked' ? 2 : 0 } : r)));
      setTick((t) => t + 1);
    } catch (err) {
      setSeatError(errorMessage(err));
    } finally { setSeatBusy(null); }
  };

  const seatRowGroups = useMemo(() => {
    const map = new Map<string, SeatRow[]>();
    for (const s of seatRows) { const g = map.get(s.row); if (g) g.push(s); else map.set(s.row, [s]); }
    return [...map.entries()];
  }, [seatRows]);

  return (
    <div>
      <AdminHeader eyebrow="Inventory" title="Seating & pricing." subtitle="Inspect every section, set category pricing and block individual seats. Availability always reflects live bookings for the selected event." />

      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}

      <div className="card mb-5 flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
        <Field label="Stadium" className="flex-1">
          <select className="input" value={stadiumId} onChange={(e) => setStadiumId(e.target.value)}>
            {stadiums.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.capacity.toLocaleString()} seats</option>)}
          </select>
        </Field>
        <Field label="Availability context" className="flex-1" hint="Pick an event to see which seats are sold for that match.">
          <select className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">All seats for sale (no event bookings applied)</option>
            {events.map((e) => <option key={e.id} value={e.id}>{e.title} · {e.sold.toLocaleString()} sold</option>)}
          </select>
        </Field>
        <div className="flex flex-wrap gap-2">
          {(['all', ...TIER_ORDER] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTierFilter(t)} className={`chip ${tierFilter === t ? 'chip-active' : ''}`}>{t === 'all' ? 'All tiers' : TIER_LABEL[t]}</button>
          ))}
        </div>
      </div>

      {currentStadium && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: 'Sections', value: sections.length.toLocaleString() },
            { label: 'Total seats', value: totals.seats.toLocaleString() },
            { label: eventId ? 'Available now' : 'For sale', value: totals.available.toLocaleString() },
            { label: 'Sold for event', value: eventId ? totals.sold.toLocaleString() : '—' },
            { label: 'Blocked by venue', value: totals.blocked.toLocaleString() },
          ].map((c) => (
            <div key={c.label} className="card p-3.5">
              <p className="font-mono text-[0.54rem] uppercase tracking-[0.14em] text-ash">{c.label}</p>
              <p className="mt-1.5 font-display text-xl font-bold text-mist">{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {loading ? <LoadingRows label="Loading sections" /> : shown.length === 0 ? (
        <EmptyState icon={<Armchair size={24} />} title="No sections found" body="Choose another stadium or tier to inspect its seating." />
      ) : (
        <TableWrap>
          <thead className="bg-white/[0.025]">
            <tr><Th>Section</Th><Th>Tier</Th><Th>Category</Th><Th>Base price</Th><Th>Event price</Th><Th>Seats</Th><Th>Sold</Th><Th>Blocked</Th><Th>Available</Th><Th className="text-right">Actions</Th></tr>
          </thead>
          <tbody>
            {shown.map((s) => {
              const meta = CATEGORY_META[s.category];
              return (
                <tr key={s.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                  <Td><span className="font-display text-base font-bold text-mist">{s.code}</span></Td>
                  <Td className="text-xs">{TIER_LABEL[s.tier]}</Td>
                  <Td><span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/25 px-2.5 py-1 text-[0.62rem] font-bold" style={{ color: meta.color }}><span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />{meta.label}</span></Td>
                  <Td className="whitespace-nowrap text-xs font-semibold text-mist">{formatMoney(s.priceCents)}</Td>
                  <Td className="whitespace-nowrap text-xs text-ash">{eventId ? formatMoney(s.effectivePriceCents) : '—'}</Td>
                  <Td className="text-xs">{Number(s.total).toLocaleString()}</Td>
                  <Td className="text-xs">{eventId ? Number(s.sold).toLocaleString() : '—'}</Td>
                  <Td className="text-xs">{Number(s.blocked).toLocaleString()}</Td>
                  <Td className={`text-xs font-bold ${Number(s.available) === 0 ? 'text-ash' : 'text-lime'}`}>{Number(s.available).toLocaleString()}</Td>
                  <Td className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => openEdit(s)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime"><Pencil size={12} /> Price</button>
                      <button type="button" onClick={() => void openSeats(s)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime"><Armchair size={12} /> Seats</button>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      )}

      {/* Edit section modal */}
      <Modal open={Boolean(editSection)} onClose={() => setEditSection(null)} title={editSection ? `Edit section ${editSection.code}` : 'Edit section'} subtitle="Base prices are multiplied by each event's price factor to calculate the ticket price." size="md"
        footer={<><button type="button" onClick={() => setEditSection(null)} className="btn btn-secondary btn-sm">Cancel</button><button type="submit" form="section-form" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : 'Save section'}</button></>}>
        {editSection && (
          <form id="section-form" onSubmit={saveSection} className="space-y-5" noValidate>
            {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-line bg-white/[0.02] p-3 text-center">
              <div><p className="font-mono text-[0.52rem] uppercase tracking-[0.12em] text-ash">Tier</p><p className="mt-1 text-sm font-bold text-mist">{TIER_LABEL[editSection.tier]}</p></div>
              <div><p className="font-mono text-[0.52rem] uppercase tracking-[0.12em] text-ash">Seats</p><p className="mt-1 text-sm font-bold text-mist">{Number(editSection.total).toLocaleString()}</p></div>
              <div><p className="font-mono text-[0.52rem] uppercase tracking-[0.12em] text-ash">Sold for event</p><p className="mt-1 text-sm font-bold text-mist">{eventId ? Number(editSection.sold).toLocaleString() : '—'}</p></div>
            </div>
            <Field label="Seating category" error={fields.category} hint="Category controls the colour in the 3D bowl and the label on tickets.">
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value as 'standard' | 'premium' | 'vip')}>
                <option value="standard">Standard — {CATEGORY_META.standard.blurb}</option>
                <option value="premium">Premium — {CATEGORY_META.premium.blurb}</option>
                <option value="vip">VIP — {CATEGORY_META.vip.blurb}</option>
              </select>
            </Field>
            <Field label="Base price per seat (EUR)" error={fields.priceCents} hint={eventId ? `With this event's ${(editSection.effectivePriceCents / editSection.priceCents).toFixed(2)}× factor, the event price will be recalculated automatically.` : 'This is the price before any event multiplier.'}>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-ash">€</span>
                <input type="number" min={0} step="0.01" className="input !pl-8" value={priceInput} onChange={(e) => setPriceInput(e.target.value)} aria-invalid={Boolean(fields.priceCents)} />
              </div>
            </Field>
            <p className="text-xs leading-relaxed text-ash">Changing a section updates future availability and prices immediately in the 3D stadium and on match pages. Existing bookings keep the price that was paid.</p>
          </form>
        )}
      </Modal>

      {/* Seat inspector modal */}
      <Modal open={Boolean(seatSection)} onClose={() => { setSeatSection(null); setSeatError(''); }} title={seatSection ? `Section ${seatSection.code} — individual seats` : 'Seats'} subtitle={eventId ? 'Availability is shown for the selected event. Click a seat to block or release it.' : 'No event selected: click an available seat to block it for every event.'} size="xl">
        {seatSection && (
          <div>
            {seatError && <AdminNotice tone="error" onClose={() => setSeatError('')}>{seatError}</AdminNotice>}
            <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ash">
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded" style={{ background: '#c8ff3d' }} /> Available</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-white/15" /> Reserved / sold</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[#ff6b6b]" /> Blocked by venue</span>
              <span className="ml-auto font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ash">{seatRows.length} seats · {seatRows.filter((s) => s.state === 0).length} available</span>
            </div>
            {seatLoading ? <LoadingRows label="Loading seats" /> : (
              <div className="space-y-3">
                {seatRowGroups.map(([row, seats]) => (
                  <div key={row} className="flex flex-col gap-2 rounded-2xl border border-line bg-black/20 p-3 sm:flex-row sm:items-center">
                    <span className="w-10 flex-none font-mono text-[0.62rem] uppercase tracking-[0.12em] text-ash">Row {row}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {seats.map((s) => {
                        const bg = s.state === 0 ? 'border-lime/40 bg-lime/[0.1] text-mist hover:bg-lime hover:text-void' : s.state === 1 ? 'border-white/5 bg-white/[0.04] text-ash/50 cursor-not-allowed' : 'border-danger/40 bg-danger/[0.14] text-[#ffb4b4] hover:bg-danger/25';
                        return (
                          <button
                            key={s.id}
                            type="button"
                            disabled={seatBusy !== null || s.state === 1}
                            onClick={() => void toggleSeat(s)}
                            title={s.state === 0 ? `Seat ${s.number} — available · click to block` : s.state === 1 ? `Seat ${s.number} — reserved or sold` : `Seat ${s.number} — blocked · click to release`}
                            className={`h-8 min-w-[2rem] rounded-lg border px-1 text-[0.66rem] font-bold transition-all disabled:cursor-not-allowed ${bg} ${seatBusy === s.id ? 'opacity-40' : ''}`}
                            aria-label={`Row ${s.row} seat ${s.number}, ${s.state === 0 ? 'available' : s.state === 1 ? 'sold' : 'blocked'}`}
                          >
                            {s.number}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-4 text-[0.68rem] leading-relaxed text-ash">Blocked seats cannot be selected in 3D or booked. Seats held by an active booking cannot be blocked until that booking is cancelled from the Bookings tab.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

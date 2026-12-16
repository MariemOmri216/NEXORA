import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CalendarPlus, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import type { CompetitionDto, EventCardDto, StadiumDto, TeamDto } from '@shared/types';
import { formatDateTime } from '@shared/format';
import { api, errorFields, errorMessage } from '../../lib/api';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/Feedback';
import { AdminEvent, AdminHeader, AdminNotice, Field, LoadingRows, Pill, TableWrap, Td, Th, defaultKickoffLocal, toLocalInput } from './shared';

interface FormState {
  title: string; slug: string; sport: string; competitionId: string; homeTeamId: string; awayTeamId: string; stadiumId: string;
  kickoffAt: string; status: string; priceFactor: string; featured: boolean; description: string;
}

const EMPTY_FORM: FormState = {
  title: '', slug: '', sport: 'Football', competitionId: '', homeTeamId: '', awayTeamId: '', stadiumId: '',
  kickoffAt: defaultKickoffLocal(), status: 'on_sale', priceFactor: '100', featured: false, description: '',
};

export function EventsTab() {
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [teams, setTeams] = useState<TeamDto[]>([]);
  const [competitions, setCompetitions] = useState<CompetitionDto[]>([]);
  const [stadiums, setStadiums] = useState<StadiumDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminEvent | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [ev, tm, cp, st] = await Promise.all([
        api<{ events: AdminEvent[] }>('/admin/events'),
        api<{ teams: TeamDto[] }>('/admin/teams'),
        api<{ competitions: CompetitionDto[] }>('/admin/competitions'),
        api<{ stadiums: StadiumDto[] }>('/admin/stadiums'),
      ]);
      setEvents(ev.events); setTeams(tm.teams); setCompetitions(cp.competitions); setStadiums(st.stadiums);
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter((e) => `${e.title} ${e.competition.name} ${e.stadium.name} ${e.status}`.toLowerCase().includes(q));
  }, [events, query]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      competitionId: competitions[0] ? String(competitions[0].id) : '',
      stadiumId: stadiums[0] ? String(stadiums[0].id) : '',
      homeTeamId: teams[0] ? String(teams[0].id) : '',
      awayTeamId: teams[1] ? String(teams[1].id) : (teams[0] ? String(teams[0].id) : ''),
      kickoffAt: defaultKickoffLocal(),
    });
    setTitleTouched(false);
    setFields({}); setFormError(''); setModalOpen(true);
  };

  const openEdit = (e: AdminEvent) => {
    setEditing(e);
    setForm({
      title: e.title, slug: e.slug, sport: e.sport, competitionId: String(e.competition.id),
      homeTeamId: String(e.homeTeam.id), awayTeamId: String(e.awayTeam.id), stadiumId: String(e.stadium.id),
      kickoffAt: toLocalInput(e.kickoffAt), status: e.status === 'sold_out' ? 'on_sale' : e.status,
      priceFactor: String(e.priceFactor), featured: e.featured, description: e.description,
    });
    setTitleTouched(true);
    setFields({}); setFormError(''); setModalOpen(true);
  };

  const [titleTouched, setTitleTouched] = useState(false);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  const teamName = (id: string) => teams.find((t) => String(t.id) === id)?.name ?? '';

  const onHomeChange = (id: string) => {
    set({ homeTeamId: id });
    if (!editing && !titleTouched) set({ title: `${teamName(id)} vs ${teamName(form.awayTeamId)}`.trim() });
  };
  const onAwayChange = (id: string) => {
    set({ awayTeamId: id });
    if (!editing && !titleTouched) set({ title: `${teamName(form.homeTeamId)} vs ${teamName(id)}`.trim() });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setFields({}); setFormError('');
    const payload = {
      title: form.title, slug: form.slug, sport: form.sport || 'Football',
      competitionId: Number(form.competitionId), homeTeamId: Number(form.homeTeamId), awayTeamId: Number(form.awayTeamId),
      stadiumId: Number(form.stadiumId), kickoffAt: new Date(form.kickoffAt).toISOString(), status: form.status,
      priceFactor: Number(form.priceFactor), featured: form.featured, description: form.description,
    };
    try {
      if (editing) await api(`/admin/events/${editing.id}`, { method: 'PATCH', body: payload });
      else await api('/admin/events', { method: 'POST', body: payload });
      setModalOpen(false);
      setNotice({ tone: 'success', text: editing ? `“${form.title}” was updated.` : `“${form.title}” was created and is now on sale.` });
      await load();
    } catch (err) {
      setFields(errorFields(err));
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (e: AdminEvent) => {
    if (!window.confirm(`Delete event “${e.title}”? This cannot be undone.`)) return;
    setDeletingId(e.id); setNotice(null);
    try {
      await api(`/admin/events/${e.id}`, { method: 'DELETE' });
      setNotice({ tone: 'success', text: `“${e.title}” was deleted.` });
      await load();
    } catch (err) {
      setNotice({ tone: 'error', text: errorMessage(err) });
    } finally {
      setDeletingId(null);
    }
  };

  const previewFactor = Number(form.priceFactor) || 100;

  return (
    <div>
      <AdminHeader
        eyebrow="Event management"
        title="Fixtures & tickets."
        subtitle="Create fixtures, set dynamic pricing and control what goes on sale across the network."
        actions={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm" disabled={teams.length < 2 || competitions.length === 0 || stadiums.length === 0}><Plus size={15} /> New event</button>}
      />

      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ash" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search fixtures…" className="input !rounded-full !py-2.5 !pl-10 !text-xs" aria-label="Search events" />
        </div>
        <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">{filtered.length} of {events.length} fixtures</p>
      </div>

      {loading ? <LoadingRows label="Loading events" /> : filtered.length === 0 ? (
        <EmptyState icon={<CalendarPlus size={24} />} title={events.length === 0 ? 'No events yet' : 'No fixtures match your search'} body={events.length === 0 ? 'Create your first fixture, choose a stadium and put tickets on sale.' : 'Try a different search term.'} action={events.length === 0 ? <button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={14} /> New event</button> : undefined} />
      ) : (
        <TableWrap>
          <thead className="bg-white/[0.025]">
            <tr><Th>Match</Th><Th>Kick-off</Th><Th>Venue</Th><Th>Status</Th><Th>Sales</Th><Th>Price</Th><Th className="text-right">Actions</Th></tr>
          </thead>
          <tbody>
            {filtered.map((e) => (
              <tr key={e.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                <Td>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-[0.95rem] font-bold text-mist">{e.title}</span>
                    {e.featured && <Star size={13} className="flex-none fill-lime text-lime" aria-label="Featured" />}
                  </div>
                  <p className="mt-0.5 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-ash">{e.competition.name} · /{e.slug}</p>
                </Td>
                <Td className="whitespace-nowrap text-xs">{formatDateTime(e.kickoffAt)}</Td>
                <Td className="text-xs">{e.stadium.name}<p className="text-[0.62rem] text-ash">{e.stadium.city}</p></Td>
                <Td><Pill value={e.status} label={e.status === 'on_sale' && e.available === 0 ? 'sold out' : undefined} /></Td>
                <Td className="whitespace-nowrap text-xs">{e.sold.toLocaleString()} / {e.capacity.toLocaleString()}<p className="text-[0.62rem] text-ash">{e.available.toLocaleString()} available</p></Td>
                <Td className="whitespace-nowrap text-xs">{e.priceFactor}%<p className="text-[0.62rem] text-ash">from €{Math.round(e.priceFromCents / 100)}</p></Td>
                <Td className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(e)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime" aria-label={`Edit ${e.title}`}><Pencil size={12} /> Edit</button>
                    <button type="button" onClick={() => void remove(e)} disabled={deletingId === e.id} className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-ash transition-colors hover:border-danger/40 hover:text-danger disabled:opacity-40" aria-label={`Delete ${e.title}`}>{deletingId === e.id ? '…' : <Trash2 size={13} />}</button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit event' : 'Create event'}
        subtitle={editing ? 'Changes apply immediately to the public match page and 3D booking.' : 'The event goes on sale as soon as it is created.'}
        size="xl"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button type="submit" form="event-form" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create event'}</button>
          </>
        }
      >
        <form id="event-form" onSubmit={submit} className="space-y-5" noValidate>
          {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Match title" error={fields.title} className="sm:col-span-2">
              <input className="input" value={form.title} onChange={(e) => { set({ title: e.target.value }); setTitleTouched(true); }} placeholder="Arsenal vs Manchester City" aria-invalid={Boolean(fields.title)} />
            </Field>
            <Field label="Competition" error={fields.competitionId}>
              <select className="input" value={form.competitionId} onChange={(e) => set({ competitionId: e.target.value })}>
                {competitions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Stadium" error={fields.stadiumId}>
              <select className="input" value={form.stadiumId} onChange={(e) => set({ stadiumId: e.target.value })}>
                {stadiums.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.capacity.toLocaleString()} seats</option>)}
              </select>
            </Field>
            <Field label="Home team" error={fields.homeTeamId}>
              <select className="input" value={form.homeTeamId} onChange={(e) => onHomeChange(e.target.value)}>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            <Field label="Away team" error={fields.awayTeamId}>
              <select className="input" value={form.awayTeamId} onChange={(e) => onAwayChange(e.target.value)}>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            <Field label="Kick-off (your local time)" error={fields.kickoffAt}>
              <input type="datetime-local" className="input" value={form.kickoffAt} onChange={(e) => set({ kickoffAt: e.target.value })} aria-invalid={Boolean(fields.kickoffAt)} />
            </Field>
            <Field label="Sport">
              <input className="input" value={form.sport} onChange={(e) => set({ sport: e.target.value })} placeholder="Football" />
            </Field>
            <Field label="Status" error={fields.status}>
              <select className="input" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                <option value="on_sale">On sale</option>
                <option value="sold_out">Sold out (pause sales)</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </Field>
            <Field label="Price factor (%)" error={fields.priceFactor} hint={`Section base prices are multiplied by ${previewFactor}%. Example: a €45 section becomes ${`€${Math.round(45 * previewFactor) / 100}`}.`}>
              <input type="number" min={25} max={1000} step={1} className="input" value={form.priceFactor} onChange={(e) => set({ priceFactor: e.target.value })} aria-invalid={Boolean(fields.priceFactor)} />
            </Field>
            <Field label="URL slug" error={fields.slug} hint="Leave empty when creating to generate it from the title." className="sm:col-span-2">
              <input className="input font-mono !text-xs" value={form.slug} onChange={(e) => set({ slug: e.target.value })} placeholder="arsenal-vs-manchester-city" aria-invalid={Boolean(fields.slug)} />
            </Field>
            <Field label="Match description" error={fields.description} hint="Shown on the public match page and the 3D stadium context." className="sm:col-span-2">
              <textarea className="input min-h-[104px] resize-y" value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={3000} placeholder="A title-race collision under the lights…" />
            </Field>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white/[0.02] px-4 py-3">
            <input type="checkbox" checked={form.featured} onChange={(e) => set({ featured: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[#c8ff3d]" />
            <span>
              <span className="block text-sm font-bold text-mist">Feature this match</span>
              <span className="mt-0.5 block text-xs text-ash">Featured matches appear in the hero rotation and the homepage spotlight section.</span>
            </span>
          </label>
        </form>
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Shield, Trash2, Trophy } from 'lucide-react';
import type { CompetitionDto, TeamDto } from '@shared/types';
import { api, errorFields, errorMessage } from '../../lib/api';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/Feedback';
import { TeamCrest } from '../../components/brand/TeamCrest';
import { AdminHeader, AdminNotice, ColorField, Field, LoadingRows, TableWrap, Td, Th } from './shared';

// ── Teams ─────────────────────────────────────────────────────────
interface TeamForm { name: string; shortName: string; city: string; primaryColor: string; secondaryColor: string }
const EMPTY_TEAM: TeamForm = { name: '', shortName: '', city: '', primaryColor: '#C8FF3D', secondaryColor: '#050706' };

export function TeamsTab() {
  const [teams, setTeams] = useState<TeamDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TeamDto | null>(null);
  const [form, setForm] = useState<TeamForm>(EMPTY_TEAM);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setTeams((await api<{ teams: TeamDto[] }>('/admin/teams')).teams); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_TEAM); setFields({}); setFormError(''); setOpen(true); };
  const openEdit = (t: TeamDto) => { setEditing(t); setForm({ name: t.name, shortName: t.shortName, city: t.city, primaryColor: t.primaryColor, secondaryColor: t.secondaryColor }); setFields({}); setFormError(''); setOpen(true); };
  const set = (patch: Partial<TeamForm>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setFields({}); setFormError('');
    try {
      if (editing) await api(`/admin/teams/${editing.id}`, { method: 'PATCH', body: form });
      else await api('/admin/teams', { method: 'POST', body: form });
      setOpen(false);
      setNotice({ tone: 'success', text: editing ? `${form.name} was updated.` : `${form.name} was added.` });
      await load();
    } catch (err) {
      setFields(errorFields(err)); setFormError(errorMessage(err));
    } finally { setSaving(false); }
  };

  const remove = async (t: TeamDto) => {
    if (!window.confirm(`Delete team “${t.name}”?`)) return;
    setDeletingId(t.id); setNotice(null);
    try { await api(`/admin/teams/${t.id}`, { method: 'DELETE' }); setNotice({ tone: 'success', text: `${t.name} was deleted.` }); await load(); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setDeletingId(null); }
  };

  return (
    <div>
      <AdminHeader eyebrow="Catalog" title="Teams." subtitle="Clubs available for fixtures. Crests are generated from each team's short code and colours." actions={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={15} /> Add team</button>} />
      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}
      {loading ? <LoadingRows label="Loading teams" /> : teams.length === 0 ? (
        <EmptyState icon={<Shield size={24} />} title="No teams yet" body="Add two teams before creating your first fixture." action={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={14} /> Add team</button>} />
      ) : (
        <TableWrap>
          <thead className="bg-white/[0.025]"><tr><Th>Team</Th><Th>Short code</Th><Th>Home city</Th><Th>Colours</Th><Th className="text-right">Actions</Th></tr></thead>
          <tbody>
            {teams.map((t) => (
              <tr key={t.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                <Td>
                  <div className="flex items-center gap-3">
                    <TeamCrest shortName={t.shortName} primaryColor={t.primaryColor} secondaryColor={t.secondaryColor} name={t.name} className="h-9 w-9" />
                    <span className="font-display text-[0.95rem] font-bold text-mist">{t.name}</span>
                  </div>
                </Td>
                <Td><span className="rounded-lg border border-white/10 bg-black/25 px-2 py-1 font-mono text-[0.66rem] font-semibold text-mist">{t.shortName}</span></Td>
                <Td className="text-xs">{t.city || '—'}</Td>
                <Td><div className="flex items-center gap-2"><span className="h-5 w-5 rounded-md border border-white/15" style={{ background: t.primaryColor }} /><span className="h-5 w-5 rounded-md border border-white/15" style={{ background: t.secondaryColor }} /><span className="font-mono text-[0.6rem] text-ash">{t.primaryColor}</span></div></Td>
                <Td className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(t)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime"><Pencil size={12} /> Edit</button>
                    <button type="button" onClick={() => void remove(t)} disabled={deletingId === t.id} className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-ash transition-colors hover:border-danger/40 hover:text-danger disabled:opacity-40" aria-label={`Delete ${t.name}`}>{deletingId === t.id ? '…' : <Trash2 size={13} />}</button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit team' : 'Add team'} subtitle="Used across fixtures, tickets and the 3D match boards." size="md"
        footer={<><button type="button" onClick={() => setOpen(false)} className="btn btn-secondary btn-sm">Cancel</button><button type="submit" form="team-form" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add team'}</button></>}>
        <form id="team-form" onSubmit={submit} className="space-y-5" noValidate>
          {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
          <div className="flex items-center gap-4 rounded-2xl border border-line bg-black/20 p-4">
            <TeamCrest shortName={(form.shortName || 'NEW').slice(0, 4).toUpperCase()} primaryColor={/^#[0-9a-fA-F]{6}$/.test(form.primaryColor) ? form.primaryColor : '#C8FF3D'} secondaryColor={/^#[0-9a-fA-F]{6}$/.test(form.secondaryColor) ? form.secondaryColor : '#050706'} className="h-16 w-16" />
            <div><p className="text-sm font-bold text-mist">Crest preview</p><p className="mt-1 text-xs text-ash">Generated automatically from the short code and two club colours.</p></div>
          </div>
          <Field label="Team name" error={fields.name}><input className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Arsenal" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Short code" error={fields.shortName} hint="2–4 letters, e.g. ARS."><input className="input uppercase" value={form.shortName} onChange={(e) => set({ shortName: e.target.value.toUpperCase() })} maxLength={4} placeholder="ARS" /></Field>
            <Field label="City" error={fields.city}><input className="input" value={form.city} onChange={(e) => set({ city: e.target.value })} placeholder="London" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <ColorField label="Primary colour" value={form.primaryColor} onChange={(v) => set({ primaryColor: v })} error={fields.primaryColor} />
            <ColorField label="Secondary colour" value={form.secondaryColor} onChange={(v) => set({ secondaryColor: v })} error={fields.secondaryColor} />
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ── Competitions ──────────────────────────────────────────────────
interface CompForm { name: string; shortName: string; country: string; color: string }
const EMPTY_COMP: CompForm = { name: '', shortName: '', country: '', color: '#C8FF3D' };

export function CompetitionsTab() {
  const [items, setItems] = useState<CompetitionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CompetitionDto | null>(null);
  const [form, setForm] = useState<CompForm>(EMPTY_COMP);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try { setItems((await api<{ competitions: CompetitionDto[] }>('/admin/competitions')).competitions); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_COMP); setFields({}); setFormError(''); setOpen(true); };
  const openEdit = (c: CompetitionDto) => { setEditing(c); setForm({ name: c.name, shortName: c.shortName, country: c.country, color: c.color }); setFields({}); setFormError(''); setOpen(true); };
  const set = (patch: Partial<CompForm>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true); setFields({}); setFormError('');
    try {
      if (editing) await api(`/admin/competitions/${editing.id}`, { method: 'PATCH', body: form });
      else await api('/admin/competitions', { method: 'POST', body: form });
      setOpen(false);
      setNotice({ tone: 'success', text: editing ? `${form.name} was updated.` : `${form.name} was added.` });
      await load();
    } catch (err) {
      setFields(errorFields(err)); setFormError(errorMessage(err));
    } finally { setSaving(false); }
  };

  const remove = async (c: CompetitionDto) => {
    if (!window.confirm(`Delete competition “${c.name}”?`)) return;
    setDeletingId(c.id); setNotice(null);
    try { await api(`/admin/competitions/${c.id}`, { method: 'DELETE' }); setNotice({ tone: 'success', text: `${c.name} was deleted.` }); await load(); }
    catch (err) { setNotice({ tone: 'error', text: errorMessage(err) }); }
    finally { setDeletingId(null); }
  };

  return (
    <div>
      <AdminHeader eyebrow="Catalog" title="Competitions." subtitle="Leagues and cups that group your fixtures and power the homepage competition filters." actions={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={15} /> Add competition</button>} />
      {notice && <AdminNotice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</AdminNotice>}
      {loading ? <LoadingRows label="Loading competitions" /> : items.length === 0 ? (
        <EmptyState icon={<Trophy size={24} />} title="No competitions yet" body="Add a league or cup before creating fixtures." action={<button type="button" onClick={openCreate} className="btn btn-primary btn-sm"><Plus size={14} /> Add competition</button>} />
      ) : (
        <TableWrap>
          <thead className="bg-white/[0.025]"><tr><Th>Competition</Th><Th>Code</Th><Th>Region</Th><Th>Accent</Th><Th className="text-right">Actions</Th></tr></thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-t border-line/70 transition-colors hover:bg-white/[0.018]">
                <Td><span className="font-display text-[0.95rem] font-bold text-mist">{c.name}</span></Td>
                <Td><span className="rounded-lg border border-white/10 bg-black/25 px-2 py-1 font-mono text-[0.64rem] font-semibold text-mist">{c.shortName}</span></Td>
                <Td className="text-xs">{c.country || '—'}</Td>
                <Td><div className="flex items-center gap-2"><span className="h-5 w-5 rounded-full border border-white/15" style={{ background: c.color }} /><span className="font-mono text-[0.6rem] text-ash">{c.color}</span></div></Td>
                <Td className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(c)} className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 text-[0.68rem] font-bold text-mist transition-colors hover:border-lime/40 hover:text-lime"><Pencil size={12} /> Edit</button>
                    <button type="button" onClick={() => void remove(c)} disabled={deletingId === c.id} className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line text-ash transition-colors hover:border-danger/40 hover:text-danger disabled:opacity-40" aria-label={`Delete ${c.name}`}>{deletingId === c.id ? '…' : <Trash2 size={13} />}</button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit competition' : 'Add competition'} subtitle="Appears in match cards, filters and homepage competition tiles." size="md"
        footer={<><button type="button" onClick={() => setOpen(false)} className="btn btn-secondary btn-sm">Cancel</button><button type="submit" form="comp-form" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add competition'}</button></>}>
        <form id="comp-form" onSubmit={submit} className="space-y-5" noValidate>
          {formError && <AdminNotice tone="error">{formError}</AdminNotice>}
          <Field label="Competition name" error={fields.name}><input className="input" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Premier League" /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Short code" error={fields.shortName} hint="2–10 characters."><input className="input uppercase" value={form.shortName} onChange={(e) => set({ shortName: e.target.value.toUpperCase() })} maxLength={10} placeholder="PL" /></Field>
            <Field label="Region / country" error={fields.country}><input className="input" value={form.country} onChange={(e) => set({ country: e.target.value })} placeholder="England" /></Field>
          </div>
          <ColorField label="Accent colour" value={form.color} onChange={(v) => set({ color: v })} error={fields.color} />
        </form>
      </Modal>
    </div>
  );
}

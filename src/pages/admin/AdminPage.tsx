import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Armchair, ArrowUpRight, Building2, CalendarDays, CreditCard, LayoutDashboard, LogOut, Menu, ReceiptText, ShieldCheck,
  Trophy, Users, UsersRound, X,
} from 'lucide-react';
import { Logo, LogoMark } from '../../components/brand/Logo';
import { useAuth } from '../../lib/auth';
import { OverviewTab } from './OverviewTab';
import { EventsTab } from './EventsTab';
import { CompetitionsTab, TeamsTab } from './CatalogTabs';
import { SeatingTab, StadiumsTab } from './StadiumsTabs';
import { BookingsTab, TransactionsTab, UsersTab } from './BookingsUsersTabs';

const NAV = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'events', label: 'Events', icon: CalendarDays },
  { key: 'teams', label: 'Teams', icon: UsersRound },
  { key: 'competitions', label: 'Competitions', icon: Trophy },
  { key: 'stadiums', label: 'Stadiums', icon: Building2 },
  { key: 'seating', label: 'Seating & pricing', icon: Armchair },
  { key: 'bookings', label: 'Bookings', icon: ReceiptText },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'transactions', label: 'Transactions', icon: CreditCard },
];

const VALID = new Set(NAV.map((n) => n.key));

function AdminSidebar({ tab, onNavigate, onLogout, onClose }: { tab: string; onNavigate: (key: string) => void; onLogout: () => void; onClose?: () => void }) {
  const { user } = useAuth();
  const initials = (user?.name ?? 'NX').split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
  return (
    <div className="flex h-full flex-col border-r border-white/[0.07] bg-carbon">
      <div className="flex h-[72px] flex-none items-center justify-between gap-3 border-b border-white/[0.07] px-5">
        <Logo />
        {onClose && (
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-mist" aria-label="Close admin menu"><X size={17} /></button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-5">
        <p className="px-3 font-mono text-[0.56rem] uppercase tracking-[0.2em] text-ash/60">Control room</p>
        <nav className="mt-3 space-y-1" aria-label="Admin sections">
          {NAV.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onNavigate(item.key)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-all ${
                  active ? 'bg-lime text-void shadow-[0_8px_24px_-10px_rgba(200,255,61,0.5)]' : 'text-mist/70 hover:bg-white/[0.045] hover:text-mist'
                }`}
              >
                <item.icon size={17} strokeWidth={1.9} />
                {item.label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-void/60" />}
              </button>
            );
          })}
        </nav>
      </div>
      <div className="flex-none border-t border-white/[0.07] p-4">
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-lime font-display text-xs font-bold text-void">{initials}</span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-mist">{user?.name}</p>
            <p className="flex items-center gap-1 font-mono text-[0.54rem] uppercase tracking-[0.1em] text-lime"><ShieldCheck size={10} /> Administrator</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Link to="/" className="btn btn-secondary btn-sm !px-2 !text-[0.68rem]">View site <ArrowUpRight size={13} /></Link>
          <button type="button" onClick={onLogout} className="btn btn-ghost btn-sm !px-2 !text-[0.68rem] text-ash hover:text-mist"><LogOut size={13} /> Sign out</button>
        </div>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const rawTab = sp.get('tab') ?? 'overview';
  const tab = VALID.has(rawTab) ? rawTab : 'overview';
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    document.title = `Admin · ${NAV.find((n) => n.key === tab)?.label ?? 'Overview'} — NEXORA`;
  }, [tab]);

  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawer]);

  const go = (key: string) => {
    const next = new URLSearchParams(sp);
    if (key === 'overview') next.delete('tab');
    else next.set('tab', key);
    setSp(next, { replace: true });
    setDrawer(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  if (user?.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-void px-6">
        <div className="card max-w-md p-8 text-center">
          <LogoMark className="mx-auto h-10 w-10" />
          <h1 className="mt-5 font-display text-3xl font-bold text-mist">Admins only.</h1>
          <p className="mt-3 text-sm text-ash">This workspace requires an administrator account.</p>
          <Link to="/" className="btn btn-primary btn-sm mt-6">Back to NEXORA</Link>
        </div>
      </div>
    );
  }

  const current = NAV.find((n) => n.key === tab);

  return (
    <div className="min-h-screen bg-void">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] lg:block">
        <AdminSidebar tab={tab} onNavigate={go} onLogout={() => void handleLogout()} />
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-[80] lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation">
          <button type="button" className="absolute inset-0 bg-black/70 backdrop-blur-sm" aria-label="Close menu" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] shadow-2xl">
            <AdminSidebar tab={tab} onNavigate={go} onLogout={() => void handleLogout()} onClose={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-[252px]">
        {/* Mobile top bar */}
        <div className="sticky top-0 z-30 flex h-[64px] items-center justify-between gap-3 border-b border-white/[0.07] bg-void/85 px-4 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setDrawer(true)} className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-mist" aria-label="Open admin menu"><Menu size={18} /></button>
            <div>
              <p className="font-mono text-[0.52rem] uppercase tracking-[0.16em] text-lime">Admin</p>
              <p className="text-sm font-bold text-mist">{current?.label}</p>
            </div>
          </div>
          <Link to="/" className="btn btn-secondary btn-sm !px-3">Site <ArrowUpRight size={13} /></Link>
        </div>

        <div className="mx-auto w-full max-w-[1500px] px-4 py-7 md:px-8 md:py-9">
          {tab === 'overview' && <OverviewTab onNavigate={go} />}
          {tab === 'events' && <EventsTab />}
          {tab === 'teams' && <TeamsTab />}
          {tab === 'competitions' && <CompetitionsTab />}
          {tab === 'stadiums' && <StadiumsTab />}
          {tab === 'seating' && <SeatingTab />}
          {tab === 'bookings' && <BookingsTab />}
          {tab === 'users' && <UsersTab />}
          {tab === 'transactions' && <TransactionsTab />}
          <p className="mt-12 text-center font-mono text-[0.56rem] uppercase tracking-[0.16em] text-ash/40">NEXORA Control Room · all changes are written to the live database</p>
        </div>
      </div>
    </div>
  );
}

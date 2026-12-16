import type { ReactNode } from 'react';
import type { EventCardDto } from '@shared/types';

export interface AdminEvent extends EventCardDto {
  description: string;
}

export interface AdminSection {
  id: number;
  code: string;
  tier: 'lower' | 'premium' | 'upper';
  category: 'standard' | 'premium' | 'vip';
  priceCents: number;
  sortOrder: number;
  total: number;
  blocked: number;
  sold: number;
  available: number;
  effectivePriceCents: number;
}

export interface AdminBookingRow {
  id: number;
  reference: string;
  status: string;
  totalCents: number;
  createdAt: string;
  expiresAt: string;
  userId: number;
  userName: string;
  userEmail: string;
  eventId: number;
  eventTitle: string;
  kickoffAt: string;
  seatCount: number;
  paymentProvider: string | null;
  paymentStatus: string | null;
}

export interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  phone: string | null;
  createdAt: string;
  bookingCount: number;
  confirmedCount: number;
  spendCents: number;
}

export interface AdminTransactionRow {
  id: number;
  bookingId: number;
  amountCents: number;
  currency: string;
  provider: 'demo' | 'stripe';
  status: string;
  providerRef: string | null;
  createdAt: string;
  userName: string;
  userEmail: string;
  reference: string;
  eventTitle: string;
}

export function AdminHeader({ eyebrow, title, subtitle, actions }: { eyebrow: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1 className="display mt-3 text-[clamp(2.1rem,4vw,3.3rem)] uppercase text-mist">{title}</h1>
        {subtitle && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ash">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ label, error, hint, children, className = '' }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {error && <p className="mt-1.5 text-xs text-[#ff9a9a]">{error}</p>}
      {hint && !error && <p className="mt-1.5 text-[0.66rem] text-ash/70">{hint}</p>}
    </div>
  );
}

export function ColorField({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex items-center gap-2">
        <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#c8ff3d'} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-11 w-12 flex-none cursor-pointer rounded-xl border border-line bg-transparent p-1" aria-label={`${label} picker`} />
        <input type="text" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} maxLength={7} className="input !py-2.5 font-mono !text-xs uppercase" aria-invalid={Boolean(error)} />
      </div>
      {error && <p className="mt-1.5 text-xs text-[#ff9a9a]">{error}</p>}
    </div>
  );
}

const PILL_STYLES: Record<string, string> = {
  confirmed: 'border-lime/40 bg-lime/10 text-lime',
  on_sale: 'border-lime/40 bg-lime/10 text-lime',
  pending: 'border-gold/40 bg-gold/10 text-gold',
  cancelled: 'border-white/15 bg-white/[0.04] text-ash',
  expired: 'border-danger/35 bg-danger/10 text-[#ffb4b4]',
  sold_out: 'border-danger/35 bg-danger/10 text-[#ffb4b4]',
  completed: 'border-white/15 bg-white/[0.04] text-ash',
  paid: 'border-lime/40 bg-lime/10 text-lime',
  demo_paid: 'border-info/35 bg-info/10 text-info',
  failed: 'border-danger/35 bg-danger/10 text-[#ffb4b4]',
  refunded: 'border-gold/40 bg-gold/10 text-gold',
  admin: 'border-gold/40 bg-gold/10 text-gold',
  user: 'border-white/15 bg-white/[0.04] text-ash',
  blocked: 'border-danger/35 bg-danger/10 text-[#ffb4b4]',
  active: 'border-lime/40 bg-lime/10 text-lime',
};

export function Pill({ value, label }: { value: string; label?: string }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[0.56rem] font-semibold uppercase tracking-[0.1em] ${PILL_STYLES[value] ?? 'border-white/15 bg-white/[0.04] text-ash'}`}>
      {label ?? value.replace(/_/g, ' ')}
    </span>
  );
}

export function Th({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <th className={`whitespace-nowrap px-4 py-3 text-left font-mono text-[0.56rem] font-medium uppercase tracking-[0.14em] text-ash ${className}`}>{children}</th>;
}

export function Td({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <td className={`px-4 py-3.5 align-middle text-sm text-mist/85 ${className}`}>{children}</td>;
}

export function TableWrap({ children }: { children: ReactNode }) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">{children}</table>
      </div>
    </div>
  );
}

export function AdminNotice({ tone, children, onClose }: { tone: 'success' | 'error' | 'info'; children: ReactNode; onClose?: () => void }) {
  const styles = {
    success: 'border-lime/30 bg-lime/[0.08] text-[#e4ffab]',
    error: 'border-danger/30 bg-danger/[0.09] text-[#ffb4b4]',
    info: 'border-info/25 bg-info/[0.07] text-[#bfeaff]',
  }[tone];
  return (
    <div className={`mb-5 flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${styles}`} role={tone === 'error' ? 'alert' : 'status'}>
      <span>{children}</span>
      {onClose && <button type="button" onClick={onClose} className="text-xs opacity-70 hover:opacity-100" aria-label="Dismiss">✕</button>}
    </div>
  );
}

export function LoadingRows({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="card space-y-3 p-6">
      <div className="skeleton h-4 w-40" />
      <div className="skeleton h-12 w-full" />
      <div className="skeleton h-12 w-full" />
      <div className="skeleton h-12 w-full" />
      <p className="pt-1 font-mono text-[0.6rem] uppercase tracking-[0.18em] text-ash">{label}</p>
    </div>
  );
}

export function toLocalInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 7 * 86400000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function defaultKickoffLocal(): string {
  const d = new Date(Date.now() + 7 * 86400000);
  d.setHours(20, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

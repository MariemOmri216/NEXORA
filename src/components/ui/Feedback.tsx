import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2 } from 'lucide-react';

export function PageLoader({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <Loader2 className="h-8 w-8 animate-spin text-lime" />
      <p className="font-mono text-[0.68rem] uppercase tracking-[0.22em] text-ash">{label}</p>
    </div>
  );
}

export function Notice({
  tone = 'info', children, className = '',
}: { tone?: 'info' | 'success' | 'error'; children: ReactNode; className?: string }) {
  const styles = {
    info: 'border-info/25 bg-info/[0.07] text-[#bfeaff]',
    success: 'border-lime/30 bg-lime/[0.08] text-[#e4ffab]',
    error: 'border-danger/30 bg-danger/[0.09] text-[#ffb4b4]',
  }[tone];
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;
  return (
    <div className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm leading-relaxed ${styles} ${className}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={17} className="mt-0.5 flex-none" />
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-lime">{icon}</div>
      <h3 className="mt-5 font-display text-xl font-bold text-mist">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ash">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

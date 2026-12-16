import { Link } from 'react-router-dom';

export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#C8FF3D" />
      <path d="M8 24V8h4.2l7.6 9.6V8H24v16h-4.2l-7.6-9.6V24z" fill="#050706" />
    </svg>
  );
}

export function Logo({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  return (
    <Link to="/" className={`group inline-flex items-center gap-2.5 ${className}`} aria-label="NEXORA home">
      <LogoMark className="h-8 w-8 transition-transform duration-300 group-hover:-rotate-6" />
      {!compact && (
        <span className="font-display text-[1.32rem] font-bold leading-none tracking-[0.16em] text-mist">
          NEXORA<span className="text-lime">.</span>
        </span>
      )}
    </Link>
  );
}

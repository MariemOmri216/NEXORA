import { Link } from 'react-router-dom';
import { ArrowUpRight, Mail } from 'lucide-react';
import { Logo } from '../brand/Logo';

const explore = [
  { label: 'All matches', to: '/events' },
  { label: 'Premier League', to: '/events?competition=1' },
  { label: 'Champions League', to: '/events?competition=2' },
  { label: 'La Liga', to: '/events?competition=3' },
];
const venues = [
  { label: 'NEXORA Arena', to: '/stadium/nexora-arena' },
  { label: 'Lumen Park', to: '/stadium/lumen-park' },
  { label: 'Estadio Prisma', to: '/stadium/estadio-prisma' },
  { label: 'How it works', to: '/#how-it-works' },
];

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-white/[0.07] bg-carbon">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[700px] -translate-x-1/2 rounded-full bg-lime/[0.07] blur-[120px]" />
      <div className="nx-container relative pb-10 pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_0.7fr_0.7fr_1fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-ash">
              The next dimension of sports. Explore every stand in real-time 3D, pick the exact seat with the view you want, and carry your ticket in your pocket.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="chip">3D Stadium Exploration</span>
              <span className="chip">Smart Ticketing</span>
            </div>
          </div>

          <div>
            <h3 className="font-mono text-[0.66rem] uppercase tracking-[0.2em] text-ash">Explore</h3>
            <ul className="mt-5 space-y-3 text-sm">
              {explore.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-mist/80 transition-colors hover:text-lime">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-[0.66rem] uppercase tracking-[0.2em] text-ash">Venues</h3>
            <ul className="mt-5 space-y-3 text-sm">
              {venues.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="text-mist/80 transition-colors hover:text-lime">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-mono text-[0.66rem] uppercase tracking-[0.2em] text-ash">Matchday desk</h3>
            <p className="mt-5 text-sm leading-relaxed text-ash">
              Group bookings, accessibility seats or venue questions? Our matchday team replies within one business day.
            </p>
            <a href="mailto:hello@nexora.example" className="btn btn-secondary btn-sm mt-5">
              <Mail size={15} /> hello@nexora.example
            </a>
          </div>
        </div>

        <div className="mt-16 select-none overflow-hidden" aria-hidden="true">
          <div className="display whitespace-nowrap text-[17vw] leading-[0.78] tracking-[-0.04em] text-white/[0.045] lg:text-[14.5rem]">
            NEXORA
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-4 border-t border-white/[0.07] pt-6 text-xs text-ash sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} NEXORA Sports Technologies. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/events" className="inline-flex items-center gap-1 transition-colors hover:text-lime">
              Find your next match <ArrowUpRight size={13} />
            </Link>
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.16em] text-ash/70">Built for matchday</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

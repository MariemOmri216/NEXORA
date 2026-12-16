import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, LayoutDashboard, LogOut, Menu, ShieldCheck, Ticket, UserRound, X } from 'lucide-react';
import { Logo } from '../brand/Logo';
import { useAuth } from '../../lib/auth';

const NAV = [
  { label: 'Matches', to: '/events' },
  { label: 'Stadiums', to: '/#stadiums' },
  { label: 'The Experience', to: '/#experience' },
  { label: 'How it works', to: '/#how-it-works' },
];

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const overlay = location.pathname === '/' || location.pathname.startsWith('/stadium/');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  const handleLogout = async () => {
    await logout();
    setOpen(false);
    navigate('/');
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
          scrolled || !overlay
            ? 'border-b border-white/[0.07] bg-void/80 backdrop-blur-2xl'
            : 'border-b border-transparent bg-gradient-to-b from-black/65 via-black/25 to-transparent'
        }`}
      >
        <div className="nx-container flex h-[72px] items-center justify-between gap-6">
          <Logo />

          <nav className="hidden items-center gap-8 lg:flex" aria-label="Primary">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `link-underline text-[0.84rem] font-semibold tracking-wide transition-colors ${
                    isActive && !item.to.includes('#') ? 'text-lime' : 'text-mist/80 hover:text-mist'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <>
                {user.role === 'admin' && (
                  <Link to="/admin" className="btn btn-ghost btn-sm hidden lg:inline-flex">
                    <ShieldCheck size={15} /> Admin
                  </Link>
                )}
                <Link
                  to="/account"
                  className="group flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pl-1.5 pr-4 transition-colors hover:border-lime/40 hover:bg-white/[0.07]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lime font-display text-xs font-bold text-void">
                    {initials(user.name)}
                  </span>
                  <span className="max-w-[110px] truncate text-xs font-bold text-mist">{user.name.split(' ')[0]}</span>
                  <ArrowUpRight size={13} className="text-ash transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-lime" />
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm text-mist/85">Sign in</Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Join NEXORA <ArrowUpRight size={15} />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-mist md:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile menu */}
      <div
        className={`fixed inset-0 z-40 bg-void/95 backdrop-blur-2xl transition-all duration-300 md:hidden ${
          open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex h-full flex-col px-6 pb-8 pt-28">
          <nav className="flex flex-col" aria-label="Mobile">
            {NAV.map((item, i) => (
              <Link
                key={item.to}
                to={item.to}
                className="flex items-center justify-between border-b border-white/[0.07] py-5 font-display text-3xl font-semibold tracking-tight text-mist"
                onClick={() => setOpen(false)}
              >
                {item.label}
                <span className="font-mono text-[10px] tracking-widest text-ash">0{i + 1}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-3 pt-8">
            {user ? (
              <>
                <div className="mb-2 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-lime font-display text-sm font-bold text-void">
                    {initials(user.name)}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-mist">{user.name}</p>
                    <p className="text-xs text-ash">{user.email}</p>
                  </div>
                </div>
                <Link to="/account" className="btn btn-primary w-full" onClick={() => setOpen(false)}>
                  <Ticket size={16} /> My tickets
                </Link>
                {user.role === 'admin' && (
                  <Link to="/admin" className="btn btn-secondary w-full" onClick={() => setOpen(false)}>
                    <LayoutDashboard size={16} /> Admin dashboard
                  </Link>
                )}
                <button type="button" className="btn btn-ghost w-full" onClick={handleLogout}>
                  <LogOut size={16} /> Sign out
                </button>
              </>
            ) : (
              <>
                <Link to="/register" className="btn btn-primary w-full" onClick={() => setOpen(false)}>
                  <UserRound size={16} /> Create account
                </Link>
                <Link to="/login" className="btn btn-secondary w-full" onClick={() => setOpen(false)}>
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

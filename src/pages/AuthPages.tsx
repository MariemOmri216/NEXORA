import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, ShieldEllipsis, Ticket, UserRound } from 'lucide-react';
import { Logo, LogoMark } from '../components/brand/Logo';
import { StadiumPoster } from '../components/StadiumPoster';
import { Notice } from '../components/ui/Feedback';
import { useAuth } from '../lib/auth';
import { api, ApiError, errorFields, errorMessage } from '../lib/api';

function safeNext(raw: string | null): string {
  if (!raw) return '/account';
  return raw.startsWith('/') && !raw.startsWith('//') ? raw : '/account';
}

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-void lg:grid-cols-[1.02fr_0.98fr]">
      <div className="noise relative hidden overflow-hidden lg:block">
        <StadiumPoster variant="prisma" className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-void via-void/35 to-void/55" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <Logo />
          <div className="max-w-xl">
            <span className="eyebrow">One account · Every seat</span>
            <h2 className="display mt-5 text-[clamp(3rem,4.6vw,5rem)] uppercase text-mist">
              The next<br /><span className="text-lime">dimension</span><br />of sports.
            </h2>
            <p className="mt-6 max-w-md text-[0.95rem] leading-relaxed text-mist/70">
              Your NEXORA account keeps every ticket, every QR code and every matchday in one place — from the first seat view to the final whistle.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-mist"><Ticket size={14} className="text-lime" /> 3D seat selection</span>
              <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-mist"><ShieldCheck size={14} className="text-lime" /> Secure seat locks</span>
              <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold text-mist"><LockKeyhole size={14} className="text-lime" /> QR digital tickets</span>
            </div>
          </div>
          <p className="text-[0.66rem] text-ash/60">© {new Date().getFullYear()} NEXORA Sports Technologies</p>
        </div>
      </div>

      <div className="relative flex min-h-screen flex-col px-5 py-6 sm:px-8 lg:px-14">
        <div className="flex items-center justify-between">
          <div className="lg:hidden"><Logo /></div>
          <Link to="/" className="btn btn-ghost btn-sm ml-auto">Back to home <ArrowUpRight size={14} /></Link>
        </div>
        <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col justify-center py-10">{children}</div>
        <p className="text-center font-mono text-[0.58rem] uppercase tracking-[0.16em] text-ash/50">Encrypted sessions · Hashed passwords · Role-based access</p>
      </div>
    </div>
  );
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  autoComplete?: string;
  placeholder?: string;
}

function PasswordField({ id, label, value, onChange, error, autoComplete, placeholder }: PasswordFieldProps) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <LockKeyhole size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className="input !py-3 !pl-11 !pr-12"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ash transition-colors hover:bg-white/[0.06] hover:text-mist" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-xs text-[#ff9a9a]">{error}</p>}
    </div>
  );
}

function FormHeader({ eyebrow, title, subtitle }: { eyebrow: string; title: ReactNode; subtitle: string }) {
  return (
    <div className="mb-8">
      <span className="eyebrow">{eyebrow}</span>
      <h1 className="display mt-4 text-[clamp(2.5rem,5vw,3.6rem)] uppercase text-mist">{title}</h1>
      <p className="mt-4 text-sm leading-relaxed text-ash">{subtitle}</p>
    </div>
  );
}

function AuthError({ message }: { message: string }) {
  if (!message) return null;
  return <Notice tone="error" className="mb-5">{message}</Notice>;
}

// ── Login ─────────────────────────────────────────────────────────
export function LoginPage() {
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.title = 'Sign in — NEXORA'; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(''); setFields({});
    try {
      await login(email, password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setFields(errorFields(err));
    } finally { setBusy(false); }
  };

  const fillDemo = (role: 'fan' | 'admin') => {
    setEmail(role === 'fan' ? 'fan@nexora.example' : 'admin@nexora.example');
    setPassword(role === 'fan' ? 'NexoraFan!2026' : 'NexoraAdmin!2026');
    setError(''); setFields({});
  };

  return (
    <AuthShell>
      <FormHeader eyebrow="Welcome back" title={<>Sign in to<br /><span className="text-lime">NEXORA.</span></>} subtitle="Open your tickets, manage bookings and pick your next seat from the pitch view." />
      <AuthError message={error} />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="login-email" className="label">Email address</label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
            <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="input !py-3 !pl-11" aria-invalid={Boolean(fields.email)} />
          </div>
          {fields.email && <p className="mt-1.5 text-xs text-[#ff9a9a]">{fields.email}</p>}
        </div>
        <PasswordField id="login-password" label="Password" value={password} onChange={setPassword} error={fields.password} autoComplete="current-password" placeholder="Your password" />
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-ash/70">Sessions stay signed in for 7 days.</span>
          <Link to="/forgot-password" className="font-bold text-lime transition-colors hover:text-mist">Forgot password?</Link>
        </div>
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'} {!busy && <ArrowRight size={17} />}
        </button>
      </form>

      <div className="mt-7 rounded-2xl border border-line bg-white/[0.02] p-4">
        <div className="flex items-center gap-2">
          <ShieldEllipsis size={15} className="text-lime" />
          <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-ash">Local demo accounts</p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => fillDemo('fan')} className="rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-lime/40">
            <span className="flex items-center gap-1.5 text-xs font-bold text-mist"><UserRound size={13} className="text-lime" /> Fan account</span>
            <span className="mt-0.5 block truncate font-mono text-[0.58rem] text-ash">fan@nexora.example</span>
          </button>
          <button type="button" onClick={() => fillDemo('admin')} className="rounded-xl border border-line bg-white/[0.03] px-3 py-2.5 text-left transition-colors hover:border-lime/40">
            <span className="flex items-center gap-1.5 text-xs font-bold text-mist"><ShieldCheck size={13} className="text-lime" /> Admin account</span>
            <span className="mt-0.5 block truncate font-mono text-[0.58rem] text-ash">admin@nexora.example</span>
          </button>
        </div>
        <p className="mt-2.5 text-[0.64rem] leading-relaxed text-ash/70">Tap a card to fill the seeded credentials, then press Sign in. Change these in <code className="text-ash">.env</code> before going live.</p>
      </div>

      <p className="mt-7 text-center text-sm text-ash">
        New to NEXORA? <Link to={`/register${next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-lime transition-colors hover:text-mist">Create an account</Link>
      </p>
    </AuthShell>
  );
}

// ── Register ──────────────────────────────────────────────────────
export function RegisterPage() {
  const [sp] = useSearchParams();
  const next = safeNext(sp.get('next'));
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { document.title = 'Create account — NEXORA'; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const local: Record<string, string> = {};
    if (password !== confirm) local.confirm = 'Passwords do not match.';
    if (Object.keys(local).length) { setFields(local); return; }
    setFields({});
    setBusy(true);
    try {
      await register(name, email, password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      setFields(errorFields(err));
    } finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <FormHeader eyebrow="Join the next dimension" title={<>Create your<br /><span className="text-lime">account.</span></>} subtitle="One account for 3D seat selection, secure reservations and all of your digital tickets." />
      <AuthError message={error} />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="reg-name" className="label">Full name</label>
          <div className="relative">
            <UserRound size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
            <input id="reg-name" type="text" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Morgan" className="input !py-3 !pl-11" aria-invalid={Boolean(fields.name)} />
          </div>
          {fields.name && <p className="mt-1.5 text-xs text-[#ff9a9a]">{fields.name}</p>}
        </div>
        <div>
          <label htmlFor="reg-email" className="label">Email address</label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
            <input id="reg-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="input !py-3 !pl-11" aria-invalid={Boolean(fields.email)} />
          </div>
          {fields.email && <p className="mt-1.5 text-xs text-[#ff9a9a]">{fields.email}</p>}
        </div>
        <PasswordField id="reg-password" label="Password" value={password} onChange={setPassword} error={fields.password} autoComplete="new-password" placeholder="At least 8 characters" />
        <PasswordField id="reg-confirm" label="Confirm password" value={confirm} onChange={setConfirm} error={fields.confirm ?? fields.password} autoComplete="new-password" placeholder="Repeat your password" />
        <ul className="grid grid-cols-2 gap-2 text-[0.68rem] text-ash">
          <li className={`flex items-center gap-1.5 ${password.length >= 8 ? 'text-lime' : ''}`}><Check size={12} /> 8+ characters</li>
          <li className={`flex items-center gap-1.5 ${/[A-Za-z]/.test(password) && /[0-9]/.test(password) ? 'text-lime' : ''}`}><Check size={12} /> Letters and numbers</li>
        </ul>
        <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'} {!busy && <ArrowRight size={17} />}
        </button>
        <p className="text-center text-[0.66rem] leading-relaxed text-ash/70">By creating an account you agree to use NEXORA responsibly and keep your sign-in details private.</p>
      </form>
      <p className="mt-6 text-center text-sm text-ash">
        Already have an account? <Link to={`/login${next !== '/account' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-lime transition-colors hover:text-mist">Sign in</Link>
      </p>
    </AuthShell>
  );
}

// ── Forgot password ───────────────────────────────────────────────
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ message: string; devResetUrl?: string; devNote?: string } | null>(null);

  useEffect(() => { document.title = 'Reset password — NEXORA'; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api<{ ok: boolean; message: string; devResetUrl?: string; devNote?: string }>('/auth/forgot-password', { method: 'POST', body: { email } });
      setResult(res);
    } catch (err) {
      setError(errorMessage(err));
    } finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <FormHeader eyebrow="Account recovery" title={<>Forgot your<br /><span className="text-lime">password?</span></>} subtitle="Enter the email linked to your NEXORA account and we will create a secure reset link that expires in 30 minutes." />
      <AuthError message={error} />
      {result ? (
        <div className="space-y-4">
          <Notice tone="success">{result.message}</Notice>
          {result.devResetUrl && (
            <div className="rounded-2xl border border-info/25 bg-info/[0.06] p-4">
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-info">Local development only</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#cceeff]">{result.devNote}</p>
              <a href={result.devResetUrl} className="btn btn-primary btn-sm mt-4">Open reset link <ArrowRight size={14} /></a>
            </div>
          )}
          <button type="button" onClick={() => { setResult(null); setEmail(''); }} className="btn btn-secondary w-full">Use another email</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div>
            <label htmlFor="forgot-email" className="label">Email address</label>
            <div className="relative">
              <Mail size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ash" />
              <input id="forgot-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="input !py-3 !pl-11" />
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
            {busy ? 'Creating reset link…' : 'Send reset link'} {!busy && <ArrowRight size={17} />}
          </button>
        </form>
      )}
      <p className="mt-7 text-center text-sm text-ash">
        <Link to="/login" className="inline-flex items-center gap-1.5 font-bold text-lime transition-colors hover:text-mist"><ArrowLeft size={14} /> Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

// ── Reset password ────────────────────────────────────────────────
export function ResetPasswordPage() {
  const [sp] = useSearchParams();
  const token = sp.get('token') ?? '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => { document.title = 'Choose a new password — NEXORA'; }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setFields({ confirm: 'Passwords do not match.' }); return; }
    setFields({});
    setBusy(true);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
      setFields(errorFields(err));
    } finally { setBusy(false); }
  };

  return (
    <AuthShell>
      <FormHeader eyebrow="Choose a new password" title={<>Almost<br /><span className="text-lime">match ready.</span></>} subtitle="Set a new password for your account. All existing sessions will be signed out for security." />
      {!token ? (
        <Notice tone="error">This reset link is missing its token. Request a new link from the forgot password page.</Notice>
      ) : done ? (
        <div className="space-y-5">
          <Notice tone="success">Your password has been updated. Sign in with your new password to continue.</Notice>
          <button type="button" onClick={() => navigate('/login', { replace: true })} className="btn btn-primary btn-lg w-full">Go to sign in <ArrowRight size={17} /></button>
        </div>
      ) : (
        <>
          <AuthError message={error} />
          <form onSubmit={submit} className="space-y-5" noValidate>
            <PasswordField id="reset-password" label="New password" value={password} onChange={setPassword} error={fields.password} autoComplete="new-password" placeholder="At least 8 characters" />
            <PasswordField id="reset-confirm" label="Confirm new password" value={confirm} onChange={setConfirm} error={fields.confirm} autoComplete="new-password" placeholder="Repeat your new password" />
            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy ? 'Updating password…' : 'Update password'} {!busy && <ArrowRight size={17} />}
            </button>
          </form>
        </>
      )}
      <div className="mt-7 flex items-center justify-center gap-4 text-sm">
        <Link to="/login" className="inline-flex items-center gap-1.5 font-bold text-lime transition-colors hover:text-mist"><ArrowLeft size={14} /> Sign in</Link>
        <span className="text-ash/30">·</span>
        <Link to="/forgot-password" className="text-ash transition-colors hover:text-mist">Request a new link</Link>
      </div>
      <div className="mt-10 flex items-center justify-center gap-2 opacity-40">
        <LogoMark className="h-5 w-5" />
        <span className="font-mono text-[0.58rem] uppercase tracking-[0.2em] text-ash">NEXORA account security</span>
      </div>
    </AuthShell>
  );
}

// Re-export for any legacy import; ApiError is used for instanceof checks elsewhere.
export { ApiError };

import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Boxes,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Receipt,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Receipt,
    title: 'Bill at counter speed',
    detail: 'Invoices, discounts and printing in a few keystrokes.',
  },
  {
    icon: Boxes,
    title: 'Control every batch',
    detail: 'Stock, expiry alerts and warehouse dispatch together.',
  },
  {
    icon: Wallet,
    title: 'Track udhaar clearly',
    detail: 'Store ledgers, recoveries and aging in one place.',
  },
];

export default function AdminLogin() {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    setError('');
    setPending(true);
    try {
      const result = await login(identifier.trim(), password);
      if (!result.success) setError(result.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-brand" aria-label="PharmaDistro">
        <div className="login-wordmark">
          <img src="/pharmadistro.svg" alt="" width="42" height="42" />
          <span>PharmaDistro</span>
        </div>

        <div className="login-brand-body">
          <h2 className="login-brand-title">
            Your whole pharma business, one workspace.
          </h2>
          <p className="login-brand-sub">
            Billing, stock, dispatch and recovery &mdash; built for wholesale medicine
            distributors.
          </p>

          <ul className="login-features">
            {FEATURES.map(({ icon: Icon, title, detail }) => (
              <li className="login-feature" key={title}>
                <span className="login-feature-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span>
                  <strong>{title}</strong>
                  <em>{detail}</em>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="login-brand-foot">Trusted counter &amp; accounts workspace</p>
      </section>

      <section className="login-content" aria-labelledby="sign-in-title">
        <div className="login-card">
          <span className="login-badge">
            <ShieldCheck size={15} aria-hidden="true" /> Secure sign-in
          </span>
          <h1 id="sign-in-title">Welcome back</h1>
          <p className="login-intro">
            Sign in with your PharmaDistro account to open your workspace.
          </p>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label htmlFor="login-username">Email or username</label>
              <div className="login-field">
                <UserRound aria-hidden="true" size={18} />
                <input
                  id="login-username"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@business.com"
                  aria-describedby={error ? 'login-error' : undefined}
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password">Password</label>
              <div className="login-field">
                <LockKeyhole aria-hidden="true" size={18} />
                <input
                  id="login-password"
                  type={visible ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  aria-describedby={error ? 'login-error' : undefined}
                  required
                />
                <button
                  type="button"
                  className="reveal-password"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" id="login-error" className="login-error">
                <AlertCircle size={18} aria-hidden="true" />
                {error}
              </p>
            )}

            <button className="login-submit" disabled={pending}>
              {pending ? 'Signing in\u2026' : 'Sign in'}
              {pending ? (
                <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight size={18} aria-hidden="true" />
              )}
            </button>
          </form>

          <p className="login-foot">
            Need access? Ask the business owner to create a staff account for you.
          </p>
        </div>
      </section>
    </main>
  );
}

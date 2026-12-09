import { useEffect, useState } from 'react';
import api from '../api/client';

const empty = { name: '', email: '', username: '', password: '', workspaceRole: 'operator' };

export default function StaffAccounts() {
  const [accounts, setAccounts] = useState([]);
  const [values, setValues] = useState(empty);
  const [reset, setReset] = useState(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data } = await api.get('/users');
    setAccounts(data.data);
  }

  useEffect(() => { load().catch(() => setError('Could not load staff accounts.')); }, []);

  async function update(request, success) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request();
      setNotice(success);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || 'Account could not be updated.');
    } finally { setBusy(false); }
  }

  return (
    <section className="space-y-5 rounded-2xl bg-[var(--bg-surface)] p-5">
      <h2 className="text-xl font-bold">Staff accounts</h2>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => {
        event.preventDefault();
        update(async () => { await api.post('/users', values); setValues(empty); }, 'Staff account created.');
      }}>
        {['name', 'email', 'username', 'password'].map(field => (
          <label key={field} className="grid capitalize">{field}
            <input required type={field === 'password' ? 'password' : field === 'email' ? 'email' : 'text'}
              minLength={field === 'password' ? 12 : undefined} autoComplete={field === 'password' ? 'new-password' : undefined}
              value={values[field]} onChange={event => setValues({ ...values, [field]: event.target.value })}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] p-2" />
          </label>
        ))}
        <label className="grid">Role
          <select value={values.workspaceRole} onChange={event => setValues({ ...values, workspaceRole: event.target.value })}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] p-2">
            <option value="operator">Operator</option><option value="salesman">Salesman</option>
          </select>
        </label>
        <button disabled={busy} className="self-end rounded-lg bg-[var(--btn-primary)] p-2 font-medium text-white">Add staff account</button>
      </form>
      {error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}
      {notice && <p role="status" className="text-[var(--success-text)]">{notice}</p>}
      {accounts.length === 0 && <p className="text-[var(--text-primary)]">Add a staff account using the form above.</p>}
      <ul className="divide-y divide-[var(--border)]">
        {accounts.map(account => (
          <li key={account._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span>{account.name} · @{account.username} · {account.workspaceRole} · {account.isActive ? 'Active' : 'Disabled'}</span>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} className="text-[var(--primary)]" onClick={() => { setReset(account); setPassword(''); }}>Reset password</button>
              <button type="button" disabled={busy} className="text-[var(--warning-text)]" onClick={() => {
                if (account.isActive && !window.confirm(`Disable ${account.name} and revoke their sessions?`)) return;
                update(() => api.patch(`/users/${account._id}`, { isActive: !account.isActive }), 'Account status updated.');
              }}>{account.isActive ? 'Disable' : 'Enable'}</button>
            </div>
          </li>
        ))}
      </ul>
      {reset && <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        update(async () => {
          await api.patch(`/users/${reset._id}`, { password });
          setReset(null);
          setPassword('');
        }, 'Password reset. Existing sessions were revoked.');
      }}>
        <label className="grid">New password for {reset.name}
          <input required minLength={12} type="password" autoComplete="new-password" value={password}
            onChange={event => setPassword(event.target.value)} className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] p-2" />
        </label>
        <button disabled={busy} className="rounded-lg bg-[var(--btn-primary)] px-4 py-2">Reset</button>
        <button type="button" onClick={() => { setReset(null); setPassword(''); }}>Cancel</button>
      </form>}
    </section>
  );
}

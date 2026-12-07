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
    <section className="space-y-5 rounded-2xl bg-slate-900 p-5">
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
              className="rounded-lg border border-slate-700 bg-slate-950 p-2" />
          </label>
        ))}
        <label className="grid">Role
          <select value={values.workspaceRole} onChange={event => setValues({ ...values, workspaceRole: event.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-950 p-2">
            <option value="operator">Operator</option><option value="salesman">Salesman</option>
          </select>
        </label>
        <button disabled={busy} className="self-end rounded-lg bg-teal-600 p-2 font-medium text-white">Add staff account</button>
      </form>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {notice && <p role="status" className="text-emerald-300">{notice}</p>}
      {accounts.length === 0 && <p className="text-slate-300">Add a staff account using the form above.</p>}
      <ul className="divide-y divide-slate-700">
        {accounts.map(account => (
          <li key={account._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span>{account.name} · @{account.username} · {account.workspaceRole} · {account.isActive ? 'Active' : 'Disabled'}</span>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} className="text-teal-300" onClick={() => { setReset(account); setPassword(''); }}>Reset password</button>
              <button type="button" disabled={busy} className="text-amber-300" onClick={() => {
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
            onChange={event => setPassword(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 p-2" />
        </label>
        <button disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2">Reset</button>
        <button type="button" onClick={() => { setReset(null); setPassword(''); }}>Cancel</button>
      </form>}
    </section>
  );
}

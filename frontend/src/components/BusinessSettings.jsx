import { useState } from 'react';
import { defaultLogo, useBusinessProfile } from '../context/BusinessProfile';

function ProfileForm({ profile, save }) {
  const [values, setValues] = useState({ name: '', address: '', phone: '', license: '', logo: '', ...profile });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  async function upload(event) {
    const file = event.target.files[0];
    if (!file) return;
    setSaved(false);
    setError('');
    if (file.size > 300_000 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Choose a PNG, JPEG or WebP logo under 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setValues(previous => ({ ...previous, logo: reader.result }));
    reader.onerror = () => setError('Could not read the selected logo.');
    reader.readAsDataURL(file);
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await save(values);
      setSaved(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save business details.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-5">
      <h2 className="text-xl font-bold">Business settings</h2>
      <p className="text-[var(--text-primary)]">These details appear on invoice printouts.</p>
      <div className="flex flex-wrap items-center gap-4">
        <img src={values.logo || defaultLogo} alt="Business logo preview" className="h-16 w-16 rounded-lg object-contain" />
        <label className="grid gap-1">Business logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} disabled={busy} /></label>
        {values.logo && <button type="button" onClick={() => setValues(previous => ({ ...previous, logo: '' }))}>Use default logo</button>}
      </div>
      {Object.entries({ name: 'Business name', address: 'Address', phone: 'Phone', license: 'Drug license number' }).map(([field, label]) => (
        <label key={field} className="grid gap-2">{label}
          <input required value={values[field]} onChange={event => setValues({ ...values, [field]: event.target.value })}
            disabled={busy} className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] p-2" />
        </label>
      ))}
      {error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}
      {saved && <p role="status" className="text-[var(--success-text)]">Business details saved.</p>}
      <button disabled={busy} className="rounded-lg bg-[var(--btn-primary)] px-4 py-2 font-medium text-white disabled:opacity-50">Save business details</button>
    </form>
  );
}

export default function BusinessSettings() {
  const { profile, status, refresh, save } = useBusinessProfile();
  if (status === 'loading') return <p role="status">Loading business settings...</p>;
  if (status === 'error') return <button type="button" onClick={() => refresh()}>Unable to load settings. Retry</button>;
  return <ProfileForm profile={profile} save={save} />;
}

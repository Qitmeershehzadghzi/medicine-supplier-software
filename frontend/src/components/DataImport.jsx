import { useState } from 'react';
import api from '../api/client';

const importTypes = {
  companies: 'Companies and opening payables',
  stores: 'Medical stores and opening balances',
  medicines: 'Medicines master list',
  stock: 'Opening stock'
};

export default function DataImport({ onSaved }) {
  const [kind, setKind] = useState('companies');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [addToExisting, setAddToExisting] = useState([]);
  const ready = preview?.token && preview.rows.every(row => !row.conflict || addToExisting.includes(row.row));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function downloadTemplate() {
    try {
      const { data } = await api.get(`/imports/templates/${kind}`, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `pharmadistro-${kind}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError('Could not download the template.');
    }
  }

  async function previewFile(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setPreview(null);
    setAddToExisting([]);
    setBusy(true);
    try {
      if (!file || !/\.(csv|xlsx)$/i.test(file.name)) throw new Error('Choose a CSV or XLSX file.');
      if (file.size > 1_000_000) throw new Error('The file exceeds 1 MB. Split it into smaller files and try again.');
      const source = /\.xlsx$/i.test(file.name)
        ? await (await import('../utils/workbookToCsv.js')).workbookToCsv(new Uint8Array(await file.arrayBuffer()))
        : await file.text();
      const { data } = await api.post(`/imports/${kind}/preview`, { source });
      setPreview({ ...data.data, source });
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post(`/imports/${kind}/confirm`, { source: preview.source, token: preview.token, addToExisting });
      setNotice(`${data.data.count} records imported.`);
      setPreview(null);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-5">
      <h2 className="text-xl font-bold">Import data</h2>
      <p className="text-sm text-[var(--text-primary)]">Use the CSV template or upload an XLSX workbook with the same headers on its first worksheet. Each file can contain up to 300 data rows and be up to 1 MB. Import companies before medicines, and medicines before opening stock.</p>
      <form onSubmit={previewFile} className="flex flex-wrap items-end gap-4">
        <label className="grid gap-2">Import type
          <select value={kind} disabled={busy} onChange={event => { setKind(event.target.value); setPreview(null); setNotice(''); }}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-app)] p-2">
            {Object.entries(importTypes).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
          </select>
        </label>
        <button type="button" onClick={downloadTemplate} className="rounded-lg border border-[var(--border-strong)] px-4 py-2">Download template</button>
        <label className="grid gap-2">CSV or XLSX file
          <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={busy} onChange={event => { setFile(event.target.files[0]); setPreview(null); }} />
        </label>
        <button type="submit" disabled={busy || !file} className="rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-white disabled:opacity-50">Preview rows</button>
      </form>
      {busy && <p role="status">Working...</p>}
      {error && <p role="alert" className="text-[var(--danger-text)]">{error}</p>}
      {notice && <p role="status" className="text-[var(--success-text)]">{notice}</p>}
      {preview && (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr>
                <th scope="col" className="p-2">Row</th>
                {Object.keys(preview.rows[0].input).map(key => <th key={key} scope="col" className="p-2">{key}</th>)}
                <th scope="col" className="p-2">Result</th>
              </tr></thead>
              <tbody>{preview.rows.map(({ row, input, error: rowError, conflict }) => (
                <tr key={row} className="border-t border-[var(--border)]">
                  <td className="p-2">{row}</td>
                  {Object.entries(input).map(([key, value]) => <td key={key} className="p-2">{value}</td>)}
                  <td className={rowError ? 'p-2 text-[var(--danger-text)]' : 'p-2 text-[var(--success-text)]'}>{rowError || 'Ready'}
                    {preview.token && conflict?.canAdd && (
                      <label className="mt-2 flex items-center gap-2 text-[var(--text-primary)]">
                        <input type="checkbox" disabled={busy} checked={addToExisting.includes(row)}
                          onChange={event => {
                            const checked = event.target.checked;
                            setAddToExisting(current => checked ? [...current, row] : current.filter(number => number !== row));
                          }} />
                        Add to existing <span className="sr-only">batch for row {row}</span>
                      </label>
                    )}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {preview.alreadyImported ? <p role="status">This file has already been imported.</p> : preview.token ? (
            <button type="button" onClick={save} disabled={busy || !ready}
              className="rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-white disabled:opacity-50">Confirm import of {preview.rows.length} rows</button>
          ) : <p role="alert">Correct the highlighted rows, then upload the corrected file.</p>}
        </div>
      )}
    </section>
  );
}

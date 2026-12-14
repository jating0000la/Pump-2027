import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
const keys = {
  tanks: 'tank-master',
  rates: 'fuel-rates',
  nozzleEntries: 'nozzle-entries',
  fuelInEntries: 'fuel-in-entries',
  dipTests: 'dip-tests',
  openingStocks: 'opening-stocks',
  collections: 'payment-collections',
};
function browserExport() {
  return Object.fromEntries(
    Object.entries(keys).map(([field, key]) => {
      const value = JSON.parse(localStorage.getItem(`pump2027.${key}.v1`) ?? '[]') as unknown;
      if (!Array.isArray(value))
        throw new Error(
          'Invalid browser records. Export the raw browser data before correcting it.',
        );
      return [field, value];
    }),
  );
}
export function LegacyImport() {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const cache = useQueryClient();
  let present = false;
  try {
    present = Object.values(keys).some((key) =>
      Boolean(localStorage.getItem(`pump2027.${key}.v1`)),
    );
  } catch {
    /* Browser storage may be disabled; server records remain usable. */
  }
  if (!present) return null;
  function backup() {
    try {
      const blob = new Blob([JSON.stringify(browserExport(), null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'pump2027-browser-backup.json';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Export failed.');
    }
  }
  async function migrate() {
    if (
      !window.confirm(
        'Import this browser’s records into the empty server database? All records must pass validation.',
      )
    )
      return;
    setBusy(true);
    setMessage('');
    try {
      const result = await apiFetch<{ data: { count: number } }>('/import-browser', {
        method: 'POST',
        body: JSON.stringify(browserExport()),
      });
      setMessage(`Imported ${result.data.count} records. Browser copies are preserved.`);
      await cache.invalidateQueries({ queryKey: ['records'] });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Import failed. No records were imported.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <h2>Previous browser records</h2>
      <p>
        Export a backup, then import this browser’s records before entering server data. The import
        validates every record and rolls back entirely if any record fails.
      </p>
      <div className="form-actions">
        <button className="button" onClick={backup}>
          Export browser backup
        </button>
        <button className="button" disabled={busy} onClick={() => void migrate()}>
          {busy ? 'Importing…' : 'Import browser records'}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}

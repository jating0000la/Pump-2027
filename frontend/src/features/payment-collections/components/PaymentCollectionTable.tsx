import { formatTimestamp } from '../../daily-entry/daily-entry-utils';
import { formatCollectionAmount } from '../payment-collection-utils';
import type { PaymentCollection } from '../types';

export function PaymentCollectionTable({ collections }: { collections: PaymentCollection[] }) {
  if (!collections.length) return (
    <div className="empty-state empty-state-compact">
      <h3>No collections for this date</h3>
      <p>Saved payments will appear here with their machine, nozzles, and collection time.</p>
    </div>
  );

  const sorted = [...collections].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="table-wrap">
      <table className="data-table collection-table">
        <caption className="sr-only">Payment collection history for the selected shift date</caption>
        <thead><tr>
          <th scope="col">Collected at</th><th scope="col">Machine</th><th scope="col">Salesperson</th>
          <th scope="col">Nozzles / fuel</th><th scope="col">Method</th>
          <th scope="col" className="numeric">Amount</th><th scope="col">Reference / note</th>
        </tr></thead>
        <tbody>{sorted.map((collection) => (
          <tr key={collection.id}>
            <td className="date-cell">{formatTimestamp(collection.createdAt)}</td>
            <td><strong>{collection.machine}</strong></td>
            <td>{collection.salesperson || '—'}</td>
            <td><div className="cell-stack">{collection.nozzles.map((nozzle) => (
              <span key={nozzle.nozzle} title={nozzle.tank}>{nozzle.nozzle} · {nozzle.fuel}</span>
            ))}</div></td>
            <td><span className={`badge${collection.method === 'Cash' ? ' badge-accent' : ''}`}>{collection.method}</span></td>
            <td className="numeric sale-qty">{formatCollectionAmount(collection.amount)}</td>
            <td className="collection-reference">{collection.reference || '—'}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { AppError } from '../../lib/app-error.ts';
import { audit } from '../../lib/transaction.ts';
import type { AuthUser } from '../auth/auth.types.ts';
import { saveResource, type Resource } from './domain.service.ts';
const row = z.record(z.string(), z.unknown());
const legacySchema = z
  .object({
    tanks: z.array(row).max(1000),
    rates: z.array(row).max(10000),
    nozzleEntries: z.array(row).max(10000),
    fuelInEntries: z.array(row).max(10000),
    dipTests: z.array(row).max(10000),
    openingStocks: z.array(row).max(10000),
    collections: z.array(row).max(10000),
  })
  .strict();
const fields: Record<Resource, string[]> = {
  tanks: ['name', 'fuel', 'diameterCm', 'lengthCm', 'nozzles', 'machines'],
  'fuel-rates': ['shiftDate', 'fuelName', 'ratePerLiter'],
  'nozzle-entries': ['shiftDate', 'tank', 'fuel', 'nozzle', 'currentReading'],
  'fuel-in-entries': ['shiftDate', 'tank', 'fuel', 'qty', 'purpose', 'invoiceNo', 'nozzle'],
  'dip-tests': ['shiftDate', 'tank', 'fuel', 'diameterCm', 'lengthCm', 'dipCm'],
  'opening-stocks': ['shiftDate', 'tank', 'fuel', 'qty'],
  'payment-collections': [
    'shiftDate',
    'machine',
    'method',
    'amount',
    'salesperson',
    'reference',
    'nozzles',
  ],
};
export async function importLegacy(client: PoolClient, body: unknown, user: AuthUser) {
  const input = legacySchema.parse(body);
  await client.query('SELECT pg_advisory_xact_lock(736027,2)');
  const occupied = await client.query(
    `SELECT EXISTS(SELECT 1 FROM tanks UNION ALL SELECT 1 FROM fuel_rates UNION ALL SELECT 1 FROM nozzle_entries UNION ALL SELECT 1 FROM fuel_in_entries UNION ALL SELECT 1 FROM dip_tests UNION ALL SELECT 1 FROM opening_stocks UNION ALL SELECT 1 FROM payment_collections) AS occupied`,
  );
  if (occupied.rows[0].occupied)
    throw new AppError(
      409,
      'IMPORT_REQUIRES_EMPTY_DATABASE',
      'Browser import is available only before any operational records exist.',
    );
  let count = 0;
  const groups: [Resource, Record<string, unknown>[]][] = [
    ['tanks', input.tanks],
    ['fuel-rates', input.rates],
    ['nozzle-entries', input.nozzleEntries],
    ['fuel-in-entries', input.fuelInEntries],
    ['dip-tests', input.dipTests],
    ['opening-stocks', input.openingStocks],
    ['payment-collections', input.collections],
  ];
  for (const [resource, records] of groups) {
    const seen = new Set<string>();
    for (const record of [...records].sort((a, b) =>
      String(a.shiftDate).localeCompare(String(b.shiftDate)),
    )) {
      const key =
        resource === 'nozzle-entries'
          ? `${String(record.nozzle).toLowerCase()}:${record.shiftDate}`
          : resource === 'fuel-rates'
            ? `${String(record.fuelName).toLowerCase()}:${record.shiftDate}`
            : resource === 'opening-stocks'
              ? `${String(record.tank).toLowerCase()}:${record.shiftDate}`
              : null;
      if (key && seen.has(key))
        throw new AppError(
          400,
          'IMPORT_DUPLICATE',
          'The browser export contains duplicate records. Resolve them before importing.',
        );
      if (key) seen.add(key);
      const draft = Object.fromEntries(
        fields[resource]
          .filter((field) => record[field] !== undefined)
          .map((field) => [field, record[field]]),
      );
      if (resource === 'payment-collections') draft.idempotencyKey = randomUUID();
      const createdAt = z.iso.datetime({ offset: true }).parse(record.createdAt);
      const id = await saveResource(client, resource, draft, user, undefined, createdAt);
      const table = {
        tanks: 'tanks',
        'fuel-rates': 'fuel_rates',
        'nozzle-entries': 'nozzle_entries',
        'fuel-in-entries': 'fuel_in_entries',
        'dip-tests': 'dip_tests',
        'opening-stocks': 'opening_stocks',
        'payment-collections': 'payment_collections',
      }[resource];
      const stored = (await client.query(`SELECT * FROM ${table} WHERE id=$1`, [id])).rows[0];
      for (const [legacyField, column] of [
        ['tank', 'tank'],
        ['fuel', 'fuel'],
        ['machine', 'machine'],
      ] as const) {
        if (
          typeof record[legacyField] === 'string' &&
          stored[column] &&
          String(record[legacyField]).toLowerCase() !== String(stored[column]).toLowerCase()
        )
          throw new AppError(
            400,
            'IMPORT_MAPPING_MISMATCH',
            `A ${resource} record does not match Tank Master. No records were imported. Export a backup and review its mappings.`,
          );
      }
      if (
        resource === 'nozzle-entries' &&
        ['previousReading', 'saleQty'].some(
          (field) =>
            typeof record[field] === 'number' &&
            Math.abs(
              Number(record[field]) -
                Number(stored[field === 'saleQty' ? 'sale_qty' : 'previous_reading']),
            ) > 0.001,
        )
      )
        throw new AppError(
          400,
          'IMPORT_READING_MISMATCH',
          'Browser nozzle readings are inconsistent. No records were imported. Review backdated readings before importing.',
        );
      if (resource === 'payment-collections') {
        const snapshots = (
          await client.query(
            'SELECT nozzle,tank,fuel FROM payment_collection_nozzles WHERE collection_id=$1',
            [id],
          )
        ).rows;
        for (const selected of z.array(row).parse(record.nozzles)) {
          const saved = snapshots.find(
            (item) => String(item.nozzle).toLowerCase() === String(selected.nozzle).toLowerCase(),
          );
          if (
            !saved ||
            ['tank', 'fuel'].some(
              (field) =>
                typeof selected[field] === 'string' &&
                String(selected[field]).toLowerCase() !== String(saved[field]).toLowerCase(),
            )
          )
            throw new AppError(
              400,
              'IMPORT_MAPPING_MISMATCH',
              'A collection snapshot does not match Tank Master. No records were imported.',
            );
        }
      }
      const column = ['tanks', 'fuel-rates'].includes(resource) ? 'created_at' : 'recorded_at';
      if (resource !== 'payment-collections')
        await client.query(`UPDATE ${table} SET ${column}=$1 WHERE id=$2`, [createdAt, id]);
      count++;
    }
  }
  await audit(client, user.id, 'browser_import', 'system', null, { count });
  return { count };
}

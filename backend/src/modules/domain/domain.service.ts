import { createHash } from 'node:crypto';
import type { PoolClient, QueryResultRow } from 'pg';
import { z } from 'zod';
import { env } from '../../config/env.ts';
import { AppError } from '../../lib/app-error.ts';
import { audit } from '../../lib/transaction.ts';
import { canAccess, type AuthUser, type Page } from '../auth/auth.types.ts';
import {
  calculateCapacityLiters,
  calculateDipVolumeLiters,
  roundTo,
} from '../dip-tests/dip-tests.calculations.ts';
import { createDipTestSchema } from '../dip-tests/dip-tests.schemas.ts';
import { createFuelInEntrySchema } from '../fuel-in-entries/fuel-in-entries.schemas.ts';
import { upsertFuelRateSchema } from '../fuel-rates/fuel-rates.schemas.ts';
import { upsertNozzleEntrySchema } from '../nozzle-entries/nozzle-entries.schemas.ts';
import { upsertOpeningStockSchema } from '../opening-stocks/opening-stocks.schemas.ts';

export const resources = [
  'tanks',
  'fuel-rates',
  'nozzle-entries',
  'fuel-in-entries',
  'dip-tests',
  'opening-stocks',
  'payment-collections',
] as const;
export type Resource = (typeof resources)[number];
const tables: Record<Exclude<Resource, 'tanks' | 'payment-collections'>, string> = {
  'fuel-rates': 'fuel_rates',
  'nozzle-entries': 'nozzle_entries',
  'fuel-in-entries': 'fuel_in_entries',
  'dip-tests': 'dip_tests',
  'opening-stocks': 'opening_stocks',
};
const readPages: Record<Resource, Page[]> = {
  tanks: [
    'tank-master',
    'daily-entry',
    'stock-report',
    'fuel-rate',
    'payment-collection',
    'payment-collection-report',
  ],
  'fuel-rates': ['fuel-rate', 'stock-report', 'payment-collection-report'],
  'nozzle-entries': ['daily-entry', 'stock-report', 'payment-collection-report'],
  'fuel-in-entries': ['daily-entry', 'stock-report', 'payment-collection-report'],
  'dip-tests': ['daily-entry', 'stock-report'],
  'opening-stocks': ['daily-entry', 'stock-report'],
  'payment-collections': ['payment-collection', 'payment-collection-report'],
};

export function canRead(user: AuthUser, resource: Resource) {
  return readPages[resource].some((page) => canAccess(user, page));
}
export function assertWrite(user: AuthUser, resource: Resource, deleting = false) {
  if (user.role === 'admin') return;
  const page = resource === 'payment-collections' ? 'payment-collection' : 'daily-entry';
  if (deleting || resource === 'tanks' || resource === 'fuel-rates' || !canAccess(user, page)) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to make this change.');
  }
}

export function assertShiftDate(date: string) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  if (date > today) throw new AppError(400, 'FUTURE_SHIFT', 'Shift date cannot be in the future.');
}

const name = z.string().trim().min(1).max(60);
export const tankSchema = z
  .object({
    name,
    fuel: z.string().trim().min(1).max(80),
    diameterCm: z.number().min(0.01).max(10000).multipleOf(0.01),
    lengthCm: z.number().min(0.01).max(10000).multipleOf(0.01),
    nozzles: z.array(name).min(1).max(32),
    machines: z.array(name).min(1).max(32),
  })
  .strict()
  .refine((value) => value.nozzles.length === value.machines.length, 'Every nozzle needs a machine')
  .refine(
    (value) =>
      new Set(value.nozzles.map((item) => item.toLowerCase())).size === value.nozzles.length,
    'Nozzles must be unique',
  );

export const paymentSchema = z
  .object({
    shiftDate: z.iso.date(),
    machine: name,
    nozzles: z
      .array(z.object({ nozzle: name }).passthrough())
      .min(1)
      .max(32),
    method: z.enum(['Cash', 'UPI', 'Fleet', 'Bank Transfer', 'Other']),
    amount: z.number().positive().max(999999999.99).multipleOf(0.01),
    salesperson: z.string().trim().max(80).default(''),
    reference: z.string().trim().max(160).default(''),
    idempotencyKey: z.uuid(),
  })
  .strict()
  .refine(
    (value) =>
      new Set(value.nozzles.map((item) => item.nozzle.toLowerCase())).size === value.nozzles.length,
    'Select each nozzle once',
  );

const numericFields = new Set([
  'rate_per_liter',
  'current_reading',
  'previous_reading',
  'sale_qty',
  'qty',
  'diameter_cm',
  'length_cm',
  'dip_cm',
  'dip_liters',
  'capacity_liters',
  'amount',
]);
function dto(row: QueryResultRow) {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (['deleted_at', 'password_hash', 'request_hash', 'idempotency_key'].includes(key)) continue;
    const field =
      key === 'recorded_at'
        ? 'createdAt'
        : key.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
    result[field] =
      (key === 'invoice_no' || key === 'nozzle' || key === 'machine') && value === null
        ? ''
        : numericFields.has(key)
          ? Number(value)
          : value instanceof Date
            ? value.toISOString()
            : value;
  }
  return result;
}

export async function listResource(client: PoolClient, resource: Resource) {
  if (resource === 'tanks') {
    const result =
      await client.query(`SELECT t.*,coalesce(array_agg(n.name ORDER BY lower(n.name)) FILTER(WHERE n.active),ARRAY[]::text[]) AS nozzles,
      coalesce(array_agg(n.machine ORDER BY lower(n.name)) FILTER(WHERE n.active),ARRAY[]::text[]) AS machines
      FROM tanks t LEFT JOIN tank_nozzles n ON n.tank_id=t.id WHERE t.deleted_at IS NULL GROUP BY t.id ORDER BY lower(t.name)`);
    return result.rows.map((row) => ({
      ...dto(row),
      radiusCm: roundTo(Number(row.diameter_cm) / 2, 2),
      capacityLiters: roundTo(
        calculateCapacityLiters(Number(row.diameter_cm), Number(row.length_cm)),
        2,
      ),
    }));
  }
  if (resource === 'payment-collections') {
    const result =
      await client.query(`SELECT p.id,p.shift_date,p.machine,p.method,p.amount,p.salesperson,p.reference,p.recorded_by,p.created_at,
      jsonb_agg(jsonb_build_object('nozzle',n.nozzle,'tank',n.tank,'fuel',n.fuel) ORDER BY n.nozzle) AS nozzles
      FROM payment_collections p JOIN payment_collection_nozzles n ON n.collection_id=p.id GROUP BY p.id ORDER BY p.created_at DESC`);
    return result.rows.map(dto);
  }
  const result = await client.query(
    `SELECT * FROM ${tables[resource]} WHERE deleted_at IS NULL ORDER BY shift_date DESC,${resource === 'fuel-rates' ? 'created_at' : 'recorded_at'} DESC`,
  );
  return result.rows.map(dto);
}

async function tankByName(client: PoolClient, tank: string) {
  const result = await client.query(
    'SELECT * FROM tanks WHERE lower(name)=lower($1) AND deleted_at IS NULL FOR UPDATE',
    [tank],
  );
  if (!result.rows[0])
    throw new AppError(400, 'TANK_NOT_FOUND', 'Choose an active tank from Tank Master.');
  return result.rows[0];
}
async function nozzleByName(client: PoolClient, nozzle: string) {
  const result = await client.query(
    `SELECT n.id,n.name,n.machine,n.tank_id,t.name AS tank,t.fuel,t.diameter_cm,t.length_cm
    FROM tank_nozzles n JOIN tanks t ON t.id=n.tank_id WHERE lower(n.name)=lower($1) AND n.active AND t.deleted_at IS NULL FOR UPDATE OF n,t`,
    [nozzle],
  );
  if (!result.rows[0])
    throw new AppError(400, 'NOZZLE_NOT_FOUND', 'Choose an active nozzle from Tank Master.');
  return result.rows[0];
}

async function saveTank(client: PoolClient, input: z.infer<typeof tankSchema>, id?: string) {
  let tankId = id;
  if (id) {
    const old = await client.query(
      'SELECT * FROM tanks WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',
      [id],
    );
    if (!old.rows[0]) throw new AppError(404, 'TANK_NOT_FOUND', 'Tank not found.');
    if (input.name !== old.rows[0].name || input.fuel !== old.rows[0].fuel) {
      const used = await client.query(
        `SELECT EXISTS(SELECT 1 FROM nozzle_entries WHERE tank_id=$1 OR lower(tank)=lower($2)
        UNION ALL SELECT 1 FROM fuel_in_entries WHERE tank_id=$1 OR lower(tank)=lower($2)
        UNION ALL SELECT 1 FROM dip_tests WHERE tank_id=$1 OR lower(tank)=lower($2)
        UNION ALL SELECT 1 FROM opening_stocks WHERE tank_id=$1 OR lower(tank)=lower($2)
        UNION ALL SELECT 1 FROM payment_collection_nozzles WHERE lower(tank)=lower($2)) AS used`,
        [id, old.rows[0].name],
      );
      if (used.rows[0].used)
        throw new AppError(
          409,
          'TANK_HAS_HISTORY',
          'Tank name and fuel cannot change after operational entries have been recorded.',
        );
    }
    await client.query(
      'UPDATE tanks SET name=$1,fuel=$2,diameter_cm=$3,length_cm=$4,updated_at=now() WHERE id=$5',
      [input.name, input.fuel, input.diameterCm, input.lengthCm, id],
    );
    await client.query('UPDATE tank_nozzles SET active=false WHERE tank_id=$1', [id]);
  } else {
    const result = await client.query(
      'INSERT INTO tanks(name,fuel,diameter_cm,length_cm) VALUES($1,$2,$3,$4) RETURNING id',
      [input.name, input.fuel, input.diameterCm, input.lengthCm],
    );
    tankId = result.rows[0].id as string;
  }
  for (let index = 0; index < input.nozzles.length; index += 1) {
    const result = await client.query(
      `INSERT INTO tank_nozzles(tank_id,name,machine) VALUES($1,$2,$3)
      ON CONFLICT(lower(name)) DO UPDATE SET machine=EXCLUDED.machine,active=true WHERE tank_nozzles.tank_id=EXCLUDED.tank_id RETURNING id`,
      [tankId, input.nozzles[index], input.machines[index]],
    );
    if (!result.rows[0])
      throw new AppError(409, 'NOZZLE_IN_USE', 'A selected nozzle belongs to another tank.');
  }
  return tankId!;
}

async function saveReading(
  client: PoolClient,
  input: z.infer<typeof upsertNozzleEntrySchema>,
  actor: string,
) {
  const nozzle = await nozzleByName(client, input.nozzle);
  const previous = await client.query(
    'SELECT current_reading FROM nozzle_entries WHERE nozzle_id=$1 AND shift_date<$2 AND deleted_at IS NULL ORDER BY shift_date DESC LIMIT 1',
    [nozzle.id, input.shiftDate],
  );
  const next = await client.query(
    'SELECT id,current_reading FROM nozzle_entries WHERE nozzle_id=$1 AND shift_date>$2 AND deleted_at IS NULL ORDER BY shift_date LIMIT 1',
    [nozzle.id, input.shiftDate],
  );
  const before = previous.rows[0] ? Number(previous.rows[0].current_reading) : 0;
  if (
    input.currentReading < before ||
    (next.rows[0] && input.currentReading > Number(next.rows[0].current_reading))
  ) {
    throw new AppError(
      400,
      'INVALID_READING',
      'Reading must be between the previous and next recorded readings.',
    );
  }
  const result = await client.query(
    `INSERT INTO nozzle_entries(shift_date,tank,fuel,nozzle,machine,tank_id,nozzle_id,recorded_by,current_reading,previous_reading,sale_qty)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(lower(nozzle),shift_date) DO UPDATE SET
    current_reading=EXCLUDED.current_reading,previous_reading=EXCLUDED.previous_reading,sale_qty=EXCLUDED.sale_qty,
    tank_id=EXCLUDED.tank_id,nozzle_id=EXCLUDED.nozzle_id,machine=coalesce(nozzle_entries.machine,EXCLUDED.machine),recorded_by=EXCLUDED.recorded_by,recorded_at=now(),deleted_at=NULL RETURNING id`,
    [
      input.shiftDate,
      nozzle.tank,
      nozzle.fuel,
      nozzle.name,
      nozzle.machine,
      nozzle.tank_id,
      nozzle.id,
      actor,
      input.currentReading.toFixed(3),
      before.toFixed(3),
      (input.currentReading - before).toFixed(3),
    ],
  );
  if (next.rows[0]) {
    await client.query(
      'UPDATE nozzle_entries SET previous_reading=$1,sale_qty=current_reading-$1 WHERE id=$2',
      [input.currentReading.toFixed(3), next.rows[0].id],
    );
  }
  return result.rows[0].id as string;
}

export async function saveResource(
  client: PoolClient,
  resource: Resource,
  body: unknown,
  user: AuthUser,
  id?: string,
  importedAt?: string,
) {
  assertWrite(user, resource);
  await client.query('SELECT pg_advisory_xact_lock(736027,2)');
  let savedId: string;
  let before: Record<string, unknown> | undefined;
  const candidate = z.record(z.string(), z.unknown()).parse(body);
  if (resource === 'tanks' && id)
    before = (await client.query('SELECT * FROM tanks WHERE id=$1 FOR UPDATE', [id])).rows[0];
  if (resource === 'fuel-rates' || resource === 'nozzle-entries' || resource === 'opening-stocks') {
    const field =
      resource === 'fuel-rates' ? 'fuel_name' : resource === 'nozzle-entries' ? 'nozzle' : 'tank';
    const value =
      resource === 'fuel-rates'
        ? candidate.fuelName
        : resource === 'nozzle-entries'
          ? candidate.nozzle
          : candidate.tank;
    if (typeof value === 'string' && z.iso.date().safeParse(candidate.shiftDate).success)
      before = (
        await client.query(
          `SELECT * FROM ${tables[resource]} WHERE lower(${field})=lower($1) AND shift_date=$2 FOR UPDATE`,
          [value, candidate.shiftDate],
        )
      ).rows[0];
  }
  if (resource === 'tanks') {
    savedId = await saveTank(client, tankSchema.parse(body), id);
  } else if (resource === 'fuel-rates') {
    const input = upsertFuelRateSchema.parse(body);
    const fuel = await client.query(
      'SELECT fuel FROM tanks WHERE lower(fuel)=lower($1) AND deleted_at IS NULL LIMIT 1',
      [input.fuelName],
    );
    if (!fuel.rows[0]) throw new AppError(400, 'FUEL_NOT_FOUND', 'Choose a fuel from Tank Master.');
    const result = await client.query(
      `INSERT INTO fuel_rates(shift_date,fuel_name,rate_per_liter,recorded_by) VALUES($1,$2,$3,$4)
      ON CONFLICT(lower(fuel_name),shift_date) DO UPDATE SET rate_per_liter=EXCLUDED.rate_per_liter,recorded_by=EXCLUDED.recorded_by,created_at=now(),deleted_at=NULL RETURNING id`,
      [input.shiftDate, fuel.rows[0].fuel, input.ratePerLiter.toFixed(2), user.id],
    );
    savedId = result.rows[0].id as string;
  } else if (resource === 'nozzle-entries') {
    const input = upsertNozzleEntrySchema.parse(body);
    assertShiftDate(input.shiftDate);
    savedId = await saveReading(client, input, user.id);
  } else if (resource === 'fuel-in-entries') {
    const input = createFuelInEntrySchema.parse(body);
    assertShiftDate(input.shiftDate);
    const nozzle = input.purpose === 'Testing' ? await nozzleByName(client, input.nozzle!) : null;
    const tank = nozzle ? null : await tankByName(client, input.tank);
    const result = await client.query(
      `INSERT INTO fuel_in_entries(shift_date,tank,fuel,qty,purpose,invoice_no,nozzle,machine,tank_id,nozzle_id,recorded_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        input.shiftDate,
        nozzle?.tank ?? tank!.name,
        nozzle?.fuel ?? tank!.fuel,
        input.qty.toFixed(3),
        input.purpose,
        input.invoiceNo || null,
        nozzle?.name ?? null,
        nozzle?.machine ?? null,
        nozzle?.tank_id ?? tank!.id,
        nozzle?.id ?? null,
        user.id,
      ],
    );
    savedId = result.rows[0].id as string;
  } else if (resource === 'opening-stocks') {
    const input = upsertOpeningStockSchema.parse(body);
    assertShiftDate(input.shiftDate);
    const tank = await tankByName(client, input.tank);
    if (
      input.qty >
      calculateCapacityLiters(Number(tank.diameter_cm), Number(tank.length_cm)) + 0.01
    )
      throw new AppError(400, 'CAPACITY_EXCEEDED', 'Opening stock exceeds tank capacity.');
    const result = await client.query(
      `INSERT INTO opening_stocks(shift_date,tank,fuel,qty,tank_id,recorded_by) VALUES($1,$2,$3,$4,$5,$6)
      ON CONFLICT(lower(tank),shift_date) DO UPDATE SET qty=EXCLUDED.qty,recorded_by=EXCLUDED.recorded_by,recorded_at=now(),deleted_at=NULL RETURNING id`,
      [input.shiftDate, tank.name, tank.fuel, input.qty.toFixed(3), tank.id, user.id],
    );
    savedId = result.rows[0].id as string;
  } else if (resource === 'dip-tests') {
    const input = createDipTestSchema.parse(body);
    assertShiftDate(input.shiftDate);
    const tank = await tankByName(client, input.tank);
    const diameter = importedAt ? roundTo(input.diameterCm, 2) : Number(tank.diameter_cm);
    const length = importedAt ? roundTo(input.lengthCm, 2) : Number(tank.length_cm);
    const dip = roundTo(input.dipCm, 2);
    if (dip > diameter)
      throw new AppError(400, 'INVALID_DIP', 'Dip cannot exceed the tank diameter.');
    const result = await client.query(
      `INSERT INTO dip_tests(shift_date,tank,fuel,diameter_cm,length_cm,dip_cm,dip_liters,capacity_liters,tank_id,recorded_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [
        input.shiftDate,
        tank.name,
        tank.fuel,
        diameter,
        length,
        dip,
        roundTo(calculateDipVolumeLiters(diameter, length, dip), 3),
        roundTo(calculateCapacityLiters(diameter, length), 3),
        tank.id,
        user.id,
      ],
    );
    savedId = result.rows[0].id as string;
  } else {
    const input = paymentSchema.parse(body);
    assertShiftDate(input.shiftDate);
    const nozzles = [];
    for (const selected of [...input.nozzles].sort((a, b) => a.nozzle.localeCompare(b.nozzle))) {
      const nozzle = await nozzleByName(client, selected.nozzle);
      if (nozzle.machine.toLowerCase() !== input.machine.toLowerCase())
        throw new AppError(400, 'WRONG_MACHINE', 'Select only nozzles belonging to this machine.');
      nozzles.push(nozzle);
    }
    const canonical = {
      shiftDate: input.shiftDate,
      machine: nozzles[0]!.machine,
      method: input.method,
      amount: input.amount.toFixed(2),
      salesperson: input.salesperson,
      reference: input.reference,
      nozzles: nozzles.map((nozzle) => nozzle.id).sort(),
    };
    const hash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    const existing = await client.query(
      'SELECT id,request_hash,recorded_by FROM payment_collections WHERE idempotency_key=$1',
      [input.idempotencyKey],
    );
    if (existing.rows[0]) {
      if (existing.rows[0].request_hash !== hash || existing.rows[0].recorded_by !== user.id)
        throw new AppError(
          409,
          'IDEMPOTENCY_CONFLICT',
          'This collection key has already been used.',
        );
      return existing.rows[0].id as string;
    }
    const result = await client.query(
      `INSERT INTO payment_collections(shift_date,machine,method,amount,salesperson,reference,idempotency_key,request_hash,recorded_by,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce($10::timestamptz,now())) RETURNING id`,
      [
        canonical.shiftDate,
        canonical.machine,
        canonical.method,
        canonical.amount,
        canonical.salesperson,
        canonical.reference,
        input.idempotencyKey,
        hash,
        user.id,
        importedAt ?? null,
      ],
    );
    savedId = result.rows[0].id as string;
    for (const nozzle of nozzles)
      await client.query(
        'INSERT INTO payment_collection_nozzles(collection_id,nozzle_id,nozzle,tank,fuel) VALUES($1,$2,$3,$4,$5)',
        [savedId, nozzle.id, nozzle.name, nozzle.tank, nozzle.fuel],
      );
  }
  const table =
    resource === 'tanks'
      ? 'tanks'
      : resource === 'payment-collections'
        ? 'payment_collections'
        : tables[resource];
  const after = (await client.query(`SELECT * FROM ${table} WHERE id=$1`, [savedId])).rows[0];
  await audit(client, user.id, before ? 'updated' : 'saved', resource, savedId, {
    ...(before ? { before: dto(before) } : {}),
    after: dto(after),
  });
  return savedId;
}

export async function removeResource(
  client: PoolClient,
  resource: Resource,
  id: string,
  user: AuthUser,
) {
  assertWrite(user, resource, true);
  if (resource === 'payment-collections')
    throw new AppError(405, 'APPEND_ONLY', 'Collection receipts are append-only.');
  await client.query('SELECT pg_advisory_xact_lock(736027,2)');
  const table = resource === 'tanks' ? 'tanks' : tables[resource];
  const old = await client.query(
    `SELECT * FROM ${table} WHERE id=$1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );
  if (!old.rows[0]) throw new AppError(404, 'RECORD_NOT_FOUND', 'Record not found.');
  if (resource === 'tanks') {
    const used = await client.query(
      `SELECT EXISTS(SELECT 1 FROM nozzle_entries WHERE tank_id=$1 UNION ALL SELECT 1 FROM fuel_in_entries WHERE tank_id=$1 UNION ALL SELECT 1 FROM dip_tests WHERE tank_id=$1 UNION ALL SELECT 1 FROM opening_stocks WHERE tank_id=$1 UNION ALL SELECT 1 FROM payment_collection_nozzles p JOIN tank_nozzles n ON n.id=p.nozzle_id WHERE n.tank_id=$1) AS used`,
      [id],
    );
    if (used.rows[0].used)
      throw new AppError(
        409,
        'TANK_HAS_HISTORY',
        'A tank with recorded history cannot be removed.',
      );
    await client.query('UPDATE tank_nozzles SET active=false WHERE tank_id=$1', [id]);
  }
  await client.query(`UPDATE ${table} SET deleted_at=now() WHERE id=$1`, [id]);
  if (resource === 'nozzle-entries') {
    const entry = old.rows[0];
    const previous = await client.query(
      'SELECT current_reading FROM nozzle_entries WHERE lower(nozzle)=lower($1) AND shift_date<$2 AND deleted_at IS NULL ORDER BY shift_date DESC LIMIT 1',
      [entry.nozzle, entry.shift_date],
    );
    const next = await client.query(
      'SELECT id FROM nozzle_entries WHERE lower(nozzle)=lower($1) AND shift_date>$2 AND deleted_at IS NULL ORDER BY shift_date LIMIT 1',
      [entry.nozzle, entry.shift_date],
    );
    if (next.rows[0])
      await client.query(
        'UPDATE nozzle_entries SET previous_reading=$1,sale_qty=current_reading-$1 WHERE id=$2',
        [previous.rows[0]?.current_reading ?? '0', next.rows[0].id],
      );
  }
  await audit(client, user.id, 'deleted', resource, id, { before: dto(old.rows[0]) });
}

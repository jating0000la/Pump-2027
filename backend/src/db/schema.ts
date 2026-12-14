import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    username: text('username').notNull(),
    passwordHash: text('password_hash').notNull(),
    role: text('role').notNull().default('collector'),
    permissions: text('permissions')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    active: boolean('active').notNull().default(true),
    mustChangePassword: boolean('must_change_password').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_username_unique').on(sql`lower(${table.username})`),
    check('users_role_valid', sql`${table.role} in ('admin', 'collector')`),
    check('users_username_valid', sql`${table.username} ~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,39}$'`),
    check(
      'users_permissions_valid',
      sql`${table.permissions} <@ ARRAY['tank-master','daily-entry','fuel-rate','stock-report','payment-collection','payment-collection-report']::text[]`,
    ),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expiry_idx').on(table.expiresAt),
  ],
);

export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    key: text('key').primaryKey(),
    attempts: integer('attempts').notNull().default(1),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('auth_rate_limits_expiry_idx').on(table.expiresAt)],
);

export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    details: jsonb('details')
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_events_created_idx').on(table.createdAt),
    index('audit_events_actor_idx').on(table.actorId),
  ],
);

export const tankMasters = pgTable(
  'tanks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    fuel: text('fuel').notNull(),
    diameterCm: numeric('diameter_cm', { precision: 8, scale: 2 }).notNull(),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('tanks_name_unique').on(sql`lower(${table.name})`),
    check(
      'tanks_dimensions_valid',
      sql`${table.diameterCm} > 0 and ${table.diameterCm} <= 10000 and ${table.lengthCm} > 0 and ${table.lengthCm} <= 10000`,
    ),
  ],
);

export const tankNozzles = pgTable(
  'tank_nozzles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tankId: uuid('tank_id')
      .notNull()
      .references(() => tankMasters.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    machine: text('machine').notNull(),
    active: boolean('active').notNull().default(true),
  },
  (table) => [
    uniqueIndex('tank_nozzles_name_unique').on(sql`lower(${table.name})`),
    index('tank_nozzles_tank_idx').on(table.tankId),
  ],
);

export const paymentCollections = pgTable(
  'payment_collections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shiftDate: date('shift_date', { mode: 'string' }).notNull(),
    machine: text('machine').notNull(),
    method: text('method').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    salesperson: text('salesperson').notNull().default(''),
    reference: text('reference').notNull().default(''),
    idempotencyKey: uuid('idempotency_key').notNull().unique(),
    requestHash: text('request_hash').notNull(),
    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('payment_collections_shift_machine_idx').on(table.shiftDate, table.machine),
    check(
      'payment_collections_amount_valid',
      sql`${table.amount} > 0 and ${table.amount} <= 999999999.99`,
    ),
    check(
      'payment_collections_method_valid',
      sql`${table.method} in ('Cash','UPI','Fleet','Bank Transfer','Other')`,
    ),
  ],
);

export const paymentCollectionNozzles = pgTable(
  'payment_collection_nozzles',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => paymentCollections.id, { onDelete: 'restrict' }),
    nozzleId: uuid('nozzle_id')
      .notNull()
      .references(() => tankNozzles.id, { onDelete: 'restrict' }),
    nozzle: text('nozzle').notNull(),
    tank: text('tank').notNull(),
    fuel: text('fuel').notNull(),
  },
  (table) => [
    uniqueIndex('payment_collection_nozzles_unique').on(table.collectionId, table.nozzleId),
  ],
);

/**
 * Example table that demonstrates the full vertical slice:
 * schema -> migration -> repository -> route.
 *
 * Rename or remove it once the real domain model exists.
 */
export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    description: text('description'),
    completed: boolean('completed').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('tasks_created_at_idx').on(table.createdAt)],
);

export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;

/**
 * Fuel Rate master: one rate per fuel per shift date. Re-saving the same
 * fuel + shift date updates the existing row and refreshes created_at.
 */
export const fuelRates = pgTable(
  'fuel_rates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shiftDate: date('shift_date', { mode: 'string' }).notNull(),
    fuelName: text('fuel_name').notNull(),
    ratePerLiter: numeric('rate_per_liter', { precision: 10, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    recordedBy: uuid('recorded_by').references(() => users.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('fuel_rates_fuel_name_shift_date_idx').on(
      sql`lower(${table.fuelName})`,
      table.shiftDate,
    ),
    index('fuel_rates_shift_date_idx').on(table.shiftDate),
    check(
      'fuel_rates_rate_valid',
      sql`${table.ratePerLiter} > 0 and ${table.ratePerLiter} <= 100000`,
    ),
  ],
);

export type FuelRate = typeof fuelRates.$inferSelect;
export type NewFuelRate = typeof fuelRates.$inferInsert;

/**
 * Daily nozzle reading. Sale quantity is the difference between the current
 * and previous totaliser reading, kept as a snapshot for reporting.
 * One row per nozzle + shift date.
 */
export const nozzleEntries = pgTable(
  'nozzle_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    shiftDate: date('shift_date', { mode: 'string' }).notNull(),
    tank: text('tank').notNull(),
    fuel: text('fuel').notNull(),
    nozzle: text('nozzle').notNull(),
    machine: text('machine'),
    tankId: uuid('tank_id').references(() => tankMasters.id),
    nozzleId: uuid('nozzle_id').references(() => tankNozzles.id),
    recordedBy: uuid('recorded_by').references(() => users.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    currentReading: numeric('current_reading', { precision: 14, scale: 3 }).notNull(),
    previousReading: numeric('previous_reading', { precision: 14, scale: 3 }).notNull(),
    saleQty: numeric('sale_qty', { precision: 14, scale: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('nozzle_entries_nozzle_shift_date_idx').on(
      sql`lower(${table.nozzle})`,
      table.shiftDate,
    ),
    index('nozzle_entries_shift_date_idx').on(table.shiftDate),
    check(
      'nozzle_entries_readings_valid',
      sql`${table.currentReading} >= ${table.previousReading} and ${table.previousReading} >= 0 and ${table.saleQty} = ${table.currentReading} - ${table.previousReading}`,
    ),
  ],
);

export const fuelInPurposeEnum = pgEnum('fuel_in_purpose', ['Purchase', 'Testing']);

/**
 * Fuel added to stock. Purchases add to a tank; testing records a measured
 * draw from a nozzle. Append-only log.
 */
export const fuelInEntries = pgTable(
  'fuel_in_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    shiftDate: date('shift_date', { mode: 'string' }).notNull(),
    tank: text('tank').notNull(),
    fuel: text('fuel').notNull(),
    qty: numeric('qty', { precision: 12, scale: 3 }).notNull(),
    purpose: fuelInPurposeEnum('purpose').notNull(),
    invoiceNo: text('invoice_no'),
    nozzle: text('nozzle'),
    machine: text('machine'),
    tankId: uuid('tank_id').references(() => tankMasters.id),
    nozzleId: uuid('nozzle_id').references(() => tankNozzles.id),
    recordedBy: uuid('recorded_by').references(() => users.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('fuel_in_entries_shift_date_idx').on(table.shiftDate),
    index('fuel_in_entries_purpose_idx').on(table.purpose),
    check('fuel_in_entries_qty_valid', sql`${table.qty} > 0 and ${table.qty} <= 100000`),
    check(
      'fuel_in_entries_details_valid',
      sql`(${table.purpose} = 'Purchase' and coalesce(length(trim(${table.invoiceNo})),0) > 0) or (${table.purpose} = 'Testing' and coalesce(length(trim(${table.nozzle})),0) > 0)`,
    ),
  ],
);

export type NozzleEntry = typeof nozzleEntries.$inferSelect;
export type NewNozzleEntry = typeof nozzleEntries.$inferInsert;
export type FuelInEntry = typeof fuelInEntries.$inferSelect;
export type NewFuelInEntry = typeof fuelInEntries.$inferInsert;

/**
 * Dip test on a horizontal cylindrical tank. The operator reads the fuel
 * depth from the tank bottom with a steel scale; the litre volume is derived
 * from the tank diameter and length at save time and kept as a snapshot.
 */
export const dipTests = pgTable(
  'dip_tests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    shiftDate: date('shift_date', { mode: 'string' }).notNull(),
    tank: text('tank').notNull(),
    fuel: text('fuel').notNull(),
    diameterCm: numeric('diameter_cm', { precision: 8, scale: 2 }).notNull(),
    lengthCm: numeric('length_cm', { precision: 8, scale: 2 }).notNull(),
    dipCm: numeric('dip_cm', { precision: 8, scale: 2 }).notNull(),
    dipLiters: numeric('dip_liters', { precision: 16, scale: 3 }).notNull(),
    capacityLiters: numeric('capacity_liters', { precision: 16, scale: 3 }).notNull(),
    tankId: uuid('tank_id').references(() => tankMasters.id),
    recordedBy: uuid('recorded_by').references(() => users.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('dip_tests_shift_date_idx').on(table.shiftDate),
    index('dip_tests_tank_idx').on(table.tank),
    check(
      'dip_tests_geometry_valid',
      sql`${table.diameterCm} > 0 and ${table.lengthCm} > 0 and ${table.dipCm} >= 0 and ${table.dipCm} <= ${table.diameterCm} and ${table.dipLiters} >= 0 and ${table.dipLiters} <= ${table.capacityLiters}`,
    ),
  ],
);

export type DipTest = typeof dipTests.$inferSelect;
export type NewDipTest = typeof dipTests.$inferInsert;

/**
 * Book stock at the start of a shift, one row per tank + shift date.
 * Re-saving the same pair updates the row.
 */
export const openingStocks = pgTable(
  'opening_stocks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    shiftDate: date('shift_date', { mode: 'string' }).notNull(),
    tank: text('tank').notNull(),
    fuel: text('fuel').notNull(),
    qty: numeric('qty', { precision: 16, scale: 3 }).notNull(),
    tankId: uuid('tank_id').references(() => tankMasters.id),
    recordedBy: uuid('recorded_by').references(() => users.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('opening_stocks_tank_shift_date_idx').on(
      sql`lower(${table.tank})`,
      table.shiftDate,
    ),
    index('opening_stocks_shift_date_idx').on(table.shiftDate),
    check('opening_stocks_qty_valid', sql`${table.qty} >= 0 and ${table.qty} <= 1000000000000`),
  ],
);

export type OpeningStock = typeof openingStocks.$inferSelect;
export type NewOpeningStock = typeof openingStocks.$inferInsert;

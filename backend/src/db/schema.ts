import {
  boolean,
  date,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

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
  },
  (table) => [
    uniqueIndex('fuel_rates_fuel_name_shift_date_idx').on(table.fuelName, table.shiftDate),
    index('fuel_rates_shift_date_idx').on(table.shiftDate),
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
    currentReading: numeric('current_reading', { precision: 14, scale: 3 }).notNull(),
    previousReading: numeric('previous_reading', { precision: 14, scale: 3 }).notNull(),
    saleQty: numeric('sale_qty', { precision: 14, scale: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex('nozzle_entries_nozzle_shift_date_idx').on(table.nozzle, table.shiftDate),
    index('nozzle_entries_shift_date_idx').on(table.shiftDate),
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
  },
  (table) => [
    index('fuel_in_entries_shift_date_idx').on(table.shiftDate),
    index('fuel_in_entries_purpose_idx').on(table.purpose),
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
  },
  (table) => [
    index('dip_tests_shift_date_idx').on(table.shiftDate),
    index('dip_tests_tank_idx').on(table.tank),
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
  },
  (table) => [
    uniqueIndex('opening_stocks_tank_shift_date_idx').on(table.tank, table.shiftDate),
    index('opening_stocks_shift_date_idx').on(table.shiftDate),
  ],
);

export type OpeningStock = typeof openingStocks.$inferSelect;
export type NewOpeningStock = typeof openingStocks.$inferInsert;

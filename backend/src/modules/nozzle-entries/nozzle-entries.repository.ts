import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { db } from '../../db/client.ts';
import { nozzleEntries, type NozzleEntry } from '../../db/schema.ts';
import { AppError } from '../../lib/app-error.ts';
import type { UpsertNozzleEntryInput } from './nozzle-entries.schemas.ts';

export type NozzleEntryDto = {
  id: string;
  createdAt: string;
  shiftDate: string;
  tank: string;
  fuel: string;
  nozzle: string;
  currentReading: number;
  previousReading: number;
  saleQty: number;
};

function roundReading(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function toDto(row: NozzleEntry): NozzleEntryDto {
  return {
    id: row.id,
    createdAt: row.recordedAt.toISOString(),
    shiftDate: row.shiftDate,
    tank: row.tank,
    fuel: row.fuel,
    nozzle: row.nozzle,
    currentReading: Number(row.currentReading),
    previousReading: Number(row.previousReading),
    saleQty: Number(row.saleQty),
  };
}

async function findPreviousReading(input: UpsertNozzleEntryInput): Promise<number> {
  const [previous] = await db
    .select({ currentReading: nozzleEntries.currentReading })
    .from(nozzleEntries)
    .where(
      and(
        sql`lower(${nozzleEntries.nozzle}) = lower(${input.nozzle})`,
        lt(nozzleEntries.shiftDate, input.shiftDate),
      ),
    )
    .orderBy(desc(nozzleEntries.shiftDate), desc(nozzleEntries.recordedAt))
    .limit(1);

  return previous ? Number(previous.currentReading) : 0;
}

export const nozzleEntriesRepository = {
  async list(): Promise<NozzleEntryDto[]> {
    const rows = await db
      .select()
      .from(nozzleEntries)
      .orderBy(desc(nozzleEntries.shiftDate), desc(nozzleEntries.recordedAt));

    return rows.map(toDto);
  },

  async upsert(input: UpsertNozzleEntryInput): Promise<NozzleEntryDto> {
    const previousReading = await findPreviousReading(input);

    if (input.currentReading < previousReading) {
      throw new AppError(
        400,
        'INVALID_READING',
        `Current reading cannot be lower than the previous reading (${previousReading}).`,
      );
    }

    const saleQty = roundReading(input.currentReading - previousReading);

    const [existing] = await db
      .select({ id: nozzleEntries.id })
      .from(nozzleEntries)
      .where(
        and(
          sql`lower(${nozzleEntries.nozzle}) = lower(${input.nozzle})`,
          eq(nozzleEntries.shiftDate, input.shiftDate),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(nozzleEntries)
        .set({
          tank: input.tank,
          fuel: input.fuel,
          currentReading: input.currentReading.toFixed(3),
          previousReading: previousReading.toFixed(3),
          saleQty: saleQty.toFixed(3),
          recordedAt: new Date(),
        })
        .where(eq(nozzleEntries.id, existing.id))
        .returning();

      if (!updated) {
        throw new Error('Nozzle entry update did not return a row');
      }

      return toDto(updated);
    }

    const [created] = await db
      .insert(nozzleEntries)
      .values({
        shiftDate: input.shiftDate,
        tank: input.tank,
        fuel: input.fuel,
        nozzle: input.nozzle,
        currentReading: input.currentReading.toFixed(3),
        previousReading: previousReading.toFixed(3),
        saleQty: saleQty.toFixed(3),
      })
      .returning();

    if (!created) {
      throw new Error('Nozzle entry insert did not return a row');
    }

    return toDto(created);
  },

  async remove(id: string): Promise<boolean> {
    const [deleted] = await db
      .delete(nozzleEntries)
      .where(eq(nozzleEntries.id, id))
      .returning({ id: nozzleEntries.id });

    return deleted !== undefined;
  },
};

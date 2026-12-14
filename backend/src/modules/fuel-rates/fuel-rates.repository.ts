import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.ts';
import { fuelRates, type FuelRate } from '../../db/schema.ts';
import type { UpsertFuelRateInput } from './fuel-rates.schemas.ts';

export type FuelRateDto = {
  id: string;
  shiftDate: string;
  fuelName: string;
  ratePerLiter: number;
  createdAt: string;
};

function toDto(row: FuelRate): FuelRateDto {
  return {
    id: row.id,
    shiftDate: row.shiftDate,
    fuelName: row.fuelName,
    ratePerLiter: Number(row.ratePerLiter),
    createdAt: row.createdAt.toISOString(),
  };
}

export const fuelRatesRepository = {
  async list(): Promise<FuelRateDto[]> {
    const rows = await db
      .select()
      .from(fuelRates)
      .orderBy(desc(fuelRates.shiftDate), desc(fuelRates.createdAt));

    return rows.map(toDto);
  },

  async upsert(input: UpsertFuelRateInput): Promise<FuelRateDto> {
    const [existing] = await db
      .select({ id: fuelRates.id })
      .from(fuelRates)
      .where(
        and(
          sql`lower(${fuelRates.fuelName}) = lower(${input.fuelName})`,
          eq(fuelRates.shiftDate, input.shiftDate),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(fuelRates)
        .set({
          ratePerLiter: input.ratePerLiter.toFixed(2),
          createdAt: new Date(),
        })
        .where(eq(fuelRates.id, existing.id))
        .returning();

      if (!updated) {
        throw new Error('Fuel rate update did not return a row');
      }

      return toDto(updated);
    }

    const [created] = await db
      .insert(fuelRates)
      .values({
        shiftDate: input.shiftDate,
        fuelName: input.fuelName,
        ratePerLiter: input.ratePerLiter.toFixed(2),
      })
      .returning();

    if (!created) {
      throw new Error('Fuel rate insert did not return a row');
    }

    return toDto(created);
  },

  async remove(id: string): Promise<boolean> {
    const [deleted] = await db
      .delete(fuelRates)
      .where(eq(fuelRates.id, id))
      .returning({ id: fuelRates.id });

    return deleted !== undefined;
  },
};

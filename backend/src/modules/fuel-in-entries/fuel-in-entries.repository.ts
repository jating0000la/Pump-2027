import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.ts';
import { fuelInEntries, type FuelInEntry } from '../../db/schema.ts';
import type { CreateFuelInEntryInput } from './fuel-in-entries.schemas.ts';

export type FuelInEntryDto = {
  id: string;
  createdAt: string;
  shiftDate: string;
  tank: string;
  fuel: string;
  qty: number;
  purpose: 'Purchase' | 'Testing';
  invoiceNo: string;
  nozzle: string;
};

function toDto(row: FuelInEntry): FuelInEntryDto {
  return {
    id: row.id,
    createdAt: row.recordedAt.toISOString(),
    shiftDate: row.shiftDate,
    tank: row.tank,
    fuel: row.fuel,
    qty: Number(row.qty),
    purpose: row.purpose,
    invoiceNo: row.invoiceNo ?? '',
    nozzle: row.nozzle ?? '',
  };
}

export const fuelInEntriesRepository = {
  async list(): Promise<FuelInEntryDto[]> {
    const rows = await db
      .select()
      .from(fuelInEntries)
      .orderBy(desc(fuelInEntries.shiftDate), desc(fuelInEntries.recordedAt));

    return rows.map(toDto);
  },

  async create(input: CreateFuelInEntryInput): Promise<FuelInEntryDto> {
    const [created] = await db
      .insert(fuelInEntries)
      .values({
        shiftDate: input.shiftDate,
        tank: input.tank,
        fuel: input.fuel,
        qty: input.qty.toFixed(3),
        purpose: input.purpose,
        invoiceNo: input.invoiceNo?.trim() || null,
        nozzle: input.purpose === 'Testing' ? input.nozzle?.trim() || null : null,
      })
      .returning();

    if (!created) {
      throw new Error('Fuel in insert did not return a row');
    }

    return toDto(created);
  },

  async remove(id: string): Promise<boolean> {
    const [deleted] = await db
      .delete(fuelInEntries)
      .where(eq(fuelInEntries.id, id))
      .returning({ id: fuelInEntries.id });

    return deleted !== undefined;
  },
};

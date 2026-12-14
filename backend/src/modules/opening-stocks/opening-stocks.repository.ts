import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client.ts';
import { openingStocks, type OpeningStock } from '../../db/schema.ts';
import type { UpsertOpeningStockInput } from './opening-stocks.schemas.ts';

export type OpeningStockDto = {
  id: string;
  createdAt: string;
  shiftDate: string;
  tank: string;
  fuel: string;
  qty: number;
};

function toDto(row: OpeningStock): OpeningStockDto {
  return {
    id: row.id,
    createdAt: row.recordedAt.toISOString(),
    shiftDate: row.shiftDate,
    tank: row.tank,
    fuel: row.fuel,
    qty: Number(row.qty),
  };
}

export const openingStocksRepository = {
  async list(): Promise<OpeningStockDto[]> {
    const rows = await db
      .select()
      .from(openingStocks)
      .orderBy(desc(openingStocks.shiftDate), desc(openingStocks.recordedAt));

    return rows.map(toDto);
  },

  async upsert(input: UpsertOpeningStockInput): Promise<OpeningStockDto> {
    const [existing] = await db
      .select({ id: openingStocks.id })
      .from(openingStocks)
      .where(
        and(
          sql`lower(${openingStocks.tank}) = lower(${input.tank})`,
          eq(openingStocks.shiftDate, input.shiftDate),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await db
        .update(openingStocks)
        .set({
          tank: input.tank,
          fuel: input.fuel,
          qty: input.qty.toFixed(3),
          recordedAt: new Date(),
        })
        .where(eq(openingStocks.id, existing.id))
        .returning();

      if (!updated) {
        throw new Error('Opening stock update did not return a row');
      }

      return toDto(updated);
    }

    const [created] = await db
      .insert(openingStocks)
      .values({
        shiftDate: input.shiftDate,
        tank: input.tank,
        fuel: input.fuel,
        qty: input.qty.toFixed(3),
      })
      .returning();

    if (!created) {
      throw new Error('Opening stock insert did not return a row');
    }

    return toDto(created);
  },

  async remove(id: string): Promise<boolean> {
    const [deleted] = await db
      .delete(openingStocks)
      .where(eq(openingStocks.id, id))
      .returning({ id: openingStocks.id });

    return deleted !== undefined;
  },
};

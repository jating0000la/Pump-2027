import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.ts';
import { dipTests, type DipTest } from '../../db/schema.ts';
import {
  calculateCapacityLiters,
  calculateDipVolumeLiters,
  calculateFillPercent,
  roundTo,
} from './dip-tests.calculations.ts';
import type { CreateDipTestInput } from './dip-tests.schemas.ts';

export type DipTestDto = {
  id: string;
  createdAt: string;
  shiftDate: string;
  tank: string;
  fuel: string;
  diameterCm: number;
  lengthCm: number;
  dipCm: number;
  dipLiters: number;
  capacityLiters: number;
  fillPercent: number;
};

function toDto(row: DipTest): DipTestDto {
  const dipLiters = Number(row.dipLiters);
  const capacityLiters = Number(row.capacityLiters);

  return {
    id: row.id,
    createdAt: row.recordedAt.toISOString(),
    shiftDate: row.shiftDate,
    tank: row.tank,
    fuel: row.fuel,
    diameterCm: Number(row.diameterCm),
    lengthCm: Number(row.lengthCm),
    dipCm: Number(row.dipCm),
    dipLiters,
    capacityLiters,
    fillPercent: calculateFillPercent(dipLiters, capacityLiters),
  };
}

export const dipTestsRepository = {
  async list(): Promise<DipTestDto[]> {
    const rows = await db
      .select()
      .from(dipTests)
      .orderBy(desc(dipTests.shiftDate), desc(dipTests.recordedAt));

    return rows.map(toDto);
  },

  async create(input: CreateDipTestInput): Promise<DipTestDto> {
    const diameterCm = roundTo(input.diameterCm, 2);
    const lengthCm = roundTo(input.lengthCm, 2);
    const dipCm = roundTo(input.dipCm, 2);
    const capacityLiters = roundTo(
      calculateCapacityLiters(diameterCm, lengthCm),
      3,
    );
    const dipLiters = roundTo(
      calculateDipVolumeLiters(diameterCm, lengthCm, dipCm),
      3,
    );

    const [created] = await db
      .insert(dipTests)
      .values({
        shiftDate: input.shiftDate,
        tank: input.tank,
        fuel: input.fuel,
        diameterCm: diameterCm.toFixed(2),
        lengthCm: lengthCm.toFixed(2),
        dipCm: dipCm.toFixed(2),
        dipLiters: dipLiters.toFixed(3),
        capacityLiters: capacityLiters.toFixed(3),
      })
      .returning();

    if (!created) {
      throw new Error('Dip test insert did not return a row');
    }

    return toDto(created);
  },

  async remove(id: string): Promise<boolean> {
    const [deleted] = await db
      .delete(dipTests)
      .where(eq(dipTests.id, id))
      .returning({ id: dipTests.id });

    return deleted !== undefined;
  },
};

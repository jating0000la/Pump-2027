import { loadTanks } from '../tanks/tank-storage';

export type TankOption = {
  tank: string;
  fuel: string;
  diameterCm: number;
  lengthCm: number;
  capacityLiters: number;
};

export type NozzleOption = TankOption & {
  nozzle: string;
  machine: string;
};

export type DailyEntryOptions = {
  tanks: TankOption[];
  nozzles: NozzleOption[];
};

/** Build the tank and nozzle pickers from the Tank Master mappings. */
export function loadDailyEntryOptions(): DailyEntryOptions {
  const tanks = loadTanks();

  const tankOptions: TankOption[] = tanks
    .map((tank) => ({
      tank: tank.name,
      fuel: tank.fuel,
      diameterCm: tank.diameterCm,
      lengthCm: tank.lengthCm,
      capacityLiters: tank.capacityLiters,
    }))
    .sort((a, b) => a.tank.localeCompare(b.tank));

  const nozzleOptions: NozzleOption[] = tanks
    .flatMap((tank) =>
      tank.nozzles.map((nozzle, index) => ({
        nozzle,
        machine: tank.machines[index] ?? '',
        tank: tank.name,
        fuel: tank.fuel,
        diameterCm: tank.diameterCm,
        lengthCm: tank.lengthCm,
        capacityLiters: tank.capacityLiters,
      })),
    )
    .sort((a, b) => a.nozzle.localeCompare(b.nozzle));

  return { tanks: tankOptions, nozzles: nozzleOptions };
}

export function findNozzleOption(
  options: NozzleOption[],
  nozzle: string,
): NozzleOption | null {
  const key = nozzle.trim().toLowerCase();
  return options.find((option) => option.nozzle.toLowerCase() === key) ?? null;
}

export function findTankOption(options: TankOption[], tank: string): TankOption | null {
  const key = tank.trim().toLowerCase();
  return options.find((option) => option.tank.toLowerCase() === key) ?? null;
}

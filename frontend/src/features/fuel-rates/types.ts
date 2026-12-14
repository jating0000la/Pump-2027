export type FuelRateRecord = {
  id: string;
  /** Shift date in YYYY-MM-DD form. */
  shiftDate: string;
  fuelName: string;
  ratePerLiter: number;
  /** ISO timestamp of when this rate entry was saved. */
  createdAt: string;
};

export type FuelRateDraft = Pick<FuelRateRecord, 'shiftDate' | 'fuelName' | 'ratePerLiter'>;

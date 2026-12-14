export type NozzleEntry = {
  machine?: string;
  id: string;
  /** ISO timestamp of when this reading was saved. */
  createdAt: string;
  /** Shift date in YYYY-MM-DD form. */
  shiftDate: string;
  tank: string;
  fuel: string;
  nozzle: string;
  currentReading: number;
  previousReading: number;
  saleQty: number;
};

export type NozzleEntryDraft = Pick<
  NozzleEntry,
  'shiftDate' | 'tank' | 'fuel' | 'nozzle' | 'currentReading'
>;

export type FuelInPurpose = 'Purchase' | 'Testing';

export type FuelInEntry = {
  machine?: string;
  id: string;
  createdAt: string;
  shiftDate: string;
  tank: string;
  fuel: string;
  qty: number;
  purpose: FuelInPurpose;
  invoiceNo: string;
  /** Empty for purchase entries. */
  nozzle: string;
};

export type FuelInDraft = Pick<
  FuelInEntry,
  'shiftDate' | 'tank' | 'fuel' | 'qty' | 'purpose' | 'invoiceNo' | 'nozzle'
>;

/**
 * Tank dip test on a horizontal cylindrical tank. The steel scale reads the
 * fuel depth from the tank bottom in centimetres; the volume is converted
 * from the tank geometry stored in Tank Master.
 */
export type DipTestEntry = {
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
};

export type DipTestDraft = Pick<
  DipTestEntry,
  'shiftDate' | 'tank' | 'fuel' | 'diameterCm' | 'lengthCm' | 'dipCm'
>;

/**
 * Book stock at the start of a shift, recorded per tank. One row per tank +
 * shift date; saving the same pair updates the existing row.
 */
export type OpeningStockEntry = {
  id: string;
  createdAt: string;
  shiftDate: string;
  tank: string;
  fuel: string;
  qty: number;
};

export type OpeningStockDraft = Pick<OpeningStockEntry, 'shiftDate' | 'tank' | 'fuel' | 'qty'>;

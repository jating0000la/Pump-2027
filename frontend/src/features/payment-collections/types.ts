export const PAYMENT_METHODS = ['Cash', 'UPI', 'Fleet', 'Bank Transfer', 'Other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type CollectionNozzle = {
  nozzle: string;
  tank: string;
  fuel: string;
};

export type CollectionMachine = {
  machine: string;
  nozzles: CollectionNozzle[];
};

export type PaymentCollectionDraft = {
  shiftDate: string;
  machine: string;
  nozzles: CollectionNozzle[];
  method: PaymentMethod;
  amount: number;
  salesperson: string;
  reference: string;
};

export type PaymentCollection = PaymentCollectionDraft & {
  id: string;
  createdAt: string;
};

export type CollectionFormValues = {
  machine: string;
  nozzles: string[];
  method: PaymentMethod;
  amount: string;
  salesperson: string;
  reference: string;
};

export type CollectionFormErrors = Partial<
  Record<keyof CollectionFormValues | 'shiftDate', string>
>;

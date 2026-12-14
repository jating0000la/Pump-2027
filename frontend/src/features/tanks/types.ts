export type TankRecord = {
  id: string;
  name: string;
  fuel: string;
  diameterCm: number;
  lengthCm: number;
  radiusCm: number;
  capacityLiters: number;
  nozzles: string[];
  machines: string[];
  createdAt: string;
  updatedAt: string;
};

export type TankDraft = Pick<
  TankRecord,
  'name' | 'fuel' | 'diameterCm' | 'lengthCm' | 'nozzles' | 'machines'
>;

import { Router } from 'express';
import { SERVICE_NAME, SERVICE_VERSION } from './config/constants.ts';
import { healthRouter } from './modules/health/health.routes.ts';
import { dipTestsRouter } from './modules/dip-tests/dip-tests.routes.ts';
import { fuelInEntriesRouter } from './modules/fuel-in-entries/fuel-in-entries.routes.ts';
import { fuelRatesRouter } from './modules/fuel-rates/fuel-rates.routes.ts';
import { nozzleEntriesRouter } from './modules/nozzle-entries/nozzle-entries.routes.ts';
import { openingStocksRouter } from './modules/opening-stocks/opening-stocks.routes.ts';
import { tasksRouter } from './modules/tasks/tasks.routes.ts';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  res.json({
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    endpoints: {
      health: '/api/health',
      readiness: '/api/health/ready',
      tasks: '/api/tasks',
      fuelRates: '/api/fuel-rates',
      nozzleEntries: '/api/nozzle-entries',
      fuelInEntries: '/api/fuel-in-entries',
      dipTests: '/api/dip-tests',
      openingStocks: '/api/opening-stocks',
    },
  });
});

apiRouter.use('/health', healthRouter);
apiRouter.use('/tasks', tasksRouter);
apiRouter.use('/fuel-rates', fuelRatesRouter);
apiRouter.use('/nozzle-entries', nozzleEntriesRouter);
apiRouter.use('/fuel-in-entries', fuelInEntriesRouter);
apiRouter.use('/dip-tests', dipTestsRouter);
apiRouter.use('/opening-stocks', openingStocksRouter);

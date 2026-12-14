import { Router } from 'express';
import { SERVICE_NAME, SERVICE_VERSION } from './config/constants.ts';
import { healthRouter } from './modules/health/health.routes.ts';
import { authRouter, usersRouter } from './modules/auth/auth.routes.ts';
import { domainRouter } from './modules/domain/domain.routes.ts';
import { requireAuth } from './modules/auth/auth.service.ts';

export const apiRouter = Router();

apiRouter.get('/', requireAuth, (_req, res) => {
  res.json({
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    endpoints: {
      health: '/api/health',
      readiness: '/api/health/ready',
      auth: '/api/auth',
      users: '/api/users',
      data: '/api/data',
      tanks: '/api/tanks',
      paymentCollections: '/api/payment-collections',
      fuelRates: '/api/fuel-rates',
      nozzleEntries: '/api/nozzle-entries',
      fuelInEntries: '/api/fuel-in-entries',
      dipTests: '/api/dip-tests',
      openingStocks: '/api/opening-stocks',
    },
  });
});

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use(domainRouter);

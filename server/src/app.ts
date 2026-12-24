import Fastify, { type FastifyServerOptions } from 'fastify';
import cors from '@fastify/cors';
import { orderRoutes } from './routes/orders.js';
import { OrderStore } from './store.js';

export interface AppOptions {
  logger?: FastifyServerOptions['logger'];
  store?: OrderStore;
}

export function buildApp({ logger = false, store = new OrderStore() }: AppOptions = {}) {
  const app = Fastify({ logger });
  const origin = process.env.CORS_ORIGIN;
  app.register(cors, {
    origin: !origin || origin === '*' ? '*' : [
      /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/,
      origin,
    ],
    methods: ['GET', 'PATCH', 'POST', 'OPTIONS'],
    exposedHeaders: ['Content-Disposition'],
  });
  app.register(orderRoutes, { store });
  return app;
}

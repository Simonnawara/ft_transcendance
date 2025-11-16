import 'reflect-metadata';
import './global-crypto';
import Fastify, { FastifyInstance } from 'fastify';
import { initializeDatabase } from './utils/database';
import { registerPlugins } from './config/plugins';
import { registerRoutes } from './routes';
import { setupWebSockets } from './websockets';

const server: FastifyInstance = Fastify({
  logger: process.env.NODE_ENV !== 'production',
});

async function start() {
  try {
    await initializeDatabase();
    await registerPlugins(server);
    await registerRoutes(server);
    setupWebSockets(server);

    const port = parseInt(process.env.PORT || '3000', 10);
    await server.listen({ port, host: '0.0.0.0' });

    console.log(`🚀 Server running at http://localhost:${port}`);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`📚 API Documentation: http://localhost:${port}/api-docs`);
    }
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();

export default server;

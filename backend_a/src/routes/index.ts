import { FastifyInstance } from 'fastify';
import { registerAuthRoutes } from './auth.routes';
import { registerUsersRoutes } from './users.routes';
import { registerChatRoutes } from './chat.routes';
import { registerGameRoutes } from './game.routes';
import { registerTournamentRoutes } from './tournament.routes';

export async function registerRoutes(server: FastifyInstance) {
  // Health check
  server.get('/health', async () => {
    return { 
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    };
  });

  // Auth routes
  await registerAuthRoutes(server);
  
  // Users routes
  await registerUsersRoutes(server);
  
  // Chat routes
  await registerChatRoutes(server);
  
  // Game routes
  await registerGameRoutes(server);
  
  // Tournament & Challenge routes
  await registerTournamentRoutes(server);
}

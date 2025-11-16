import { FastifyInstance } from 'fastify';

export function setupWebSockets(server: FastifyInstance) {
  const io = (server as any).io;

  if (!io) {
    console.warn('Socket.IO not initialized');
    return;
  }

  // Game namespace
  const gameNs = io.of('/game');
  gameNs.on('connection', (socket: any) => {
    console.log(`[GAME] Client connected: ${socket.id}`);
    
    socket.on('disconnect', () => {
      console.log(`[GAME] Client disconnected: ${socket.id}`);
    });
  });

  // Chat namespace
  const chatNs = io.of('/chat');
  chatNs.on('connection', (socket: any) => {
    console.log(`[CHAT] Client connected: ${socket.id}`);
    
    socket.on('disconnect', () => {
      console.log(`[CHAT] Client disconnected: ${socket.id}`);
    });
  });
}

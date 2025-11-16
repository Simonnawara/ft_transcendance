import { FastifyRequest } from 'fastify';
import { Server } from 'socket.io';

declare module 'fastify' {
  interface FastifyInstance {
    io: Server;
  }
  
  interface FastifyRequest {
    user?: {
      sub: number;
      id: number;
      username: string;
      email?: string;
    };
  }
}

import { FastifyInstance, FastifyRequest } from 'fastify';
import { ChatService } from '../services/chat.service';
import { authenticate } from '../middleware/auth.middleware';

const chatService = new ChatService();

export async function registerChatRoutes(server: FastifyInstance) {

  server.get('/chat/conversations', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const userId = (request as any).user.sub;
    return await chatService.getConversations(userId);
  });

  server.get<{ Params: { userId: string } }>('/chat/conversations/:userId', {
    preHandler: authenticate,
  }, async (request) => {
    const currentUserId = (request as any).user.sub;
    const otherUserId = parseInt(request.params.userId);
    return await chatService.getConversationWith(currentUserId, otherUserId);
  });

  server.post<{ Params: { userId: string } }>('/chat/conversations/:userId/read', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const currentUserId = (request as any).user.sub;
    const otherUserId = parseInt(request.params.userId);
    await chatService.markAsRead(currentUserId, otherUserId);
    return { success: true };
  });

  server.post('/chat/test-notification', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const userId = (request as any).user.sub;
    console.log(`[CHAT TEST] User ${userId} testing notifications`);
    return reply.send({ 
      message: 'Test notification sent',
      userId 
    });
  });
}

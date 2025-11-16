import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { UsersService } from '../services/users.service';
import { GameService } from '../services/game.service';
import { authenticate } from '../middleware/auth.middleware';

const usersService = new UsersService();
const gameService = new GameService();

export async function registerUsersRoutes(server: FastifyInstance) {

  server.get('/users', {
    preHandler: authenticate,
  }, async () => {
    return await usersService.findAll();
  });

  server.get('/users/me', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const userId = (request as any).user.sub;
    return await usersService.findOne(userId);
  });

  server.get<{ Querystring: { q: string } }>('/users/search', {
    preHandler: authenticate,
  }, async (request) => {
    const { q } = request.query;
    if (!q || q.trim().length === 0) {
      return [];
    }
    return await usersService.search(q);
  });

  server.get<{ Params: { id: string } }>('/users/:id', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = parseInt(request.params.id);
    const user = await usersService.findOne(userId);
    if (!user) {
      throw new Error('User not found');
    }
    return user;
  });

  server.put<{ Params: { id: string }; Body: any }>('/users/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = parseInt(request.params.id);
    const currentUserId = (request as any).user.sub;
    
    if (userId !== currentUserId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    
    const user = await usersService.update(userId, request.body);
    return user;
  });

  server.delete<{ Params: { id: string } }>('/users/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = parseInt(request.params.id);
    const currentUserId = (request as any).user.sub;
    
    if (userId !== currentUserId) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    
    await usersService.remove(userId);
    return { message: 'User deleted' };
  });

  // Friends routes
  server.post<{ Body: { addresseeId: number } }>('/users/friends/request', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const requesterId = (request as any).user.sub;
    const { addresseeId } = request.body;
    
    try {
      const friendship = await usersService.sendFriendRequest(requesterId, addresseeId);
      return reply.code(201).send(friendship);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.patch<{ Params: { requestId: string }; Body: { accept: boolean } }>('/users/friends/requests/:requestId', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = (request as any).user.sub;
    const requestId = parseInt(request.params.requestId);
    const { accept } = request.body;
    
    try {
      const friendship = await usersService.respondToFriendRequest(requestId, userId, accept);
      return friendship;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.get('/users/me/friends', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await usersService.getFriends(userId);
  });

  server.get<{ Params: { id: string } }>('/users/:id/friends', async (request) => {
    const userId = parseInt(request.params.id);
    return await usersService.getFriends(userId);
  });

  server.get('/users/me/friends/requests', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await usersService.getPendingFriendRequests(userId);
  });

  server.get('/users/me/friends/online', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await usersService.getOnlineFriends(userId);
  });

  server.delete<{ Params: { friendId: string } }>('/users/friends/:friendId', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = (request as any).user.sub;
    const friendId = parseInt(request.params.friendId);
    
    try {
      await usersService.removeFriend(userId, friendId);
      return { message: 'Friend removed' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.post<{ Params: { userId: string } }>('/users/friends/:userId/block', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const blockerId = (request as any).user.sub;
    const blockedId = parseInt(request.params.userId);
    
    try {
      await usersService.blockUser(blockerId, blockedId);
      return { message: 'User blocked' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.delete<{ Params: { userId: string } }>('/users/friends/:userId/block', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = (request as any).user.sub;
    const blockedId = parseInt(request.params.userId);
    
    try {
      await usersService.unblockUser(userId, blockedId);
      return { message: 'User unblocked' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.get('/users/me/blocked', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await usersService.getBlockedUsers(userId);
  });

  // Stats routes
  server.get('/users/me/stats', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await usersService.getUserStats(userId);
  });

  server.get<{ Params: { id: string } }>('/users/:id/stats', async (request) => {
    const userId = parseInt(request.params.id);
    return await usersService.getUserStats(userId);
  });

  server.get('/users/me/matches', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await gameService.getUserMatches(userId);
  });

  server.get<{ Params: { id: string } }>('/users/:id/matches', async (request) => {
    const userId = parseInt(request.params.id);
    return await gameService.getUserMatches(userId);
  });
}

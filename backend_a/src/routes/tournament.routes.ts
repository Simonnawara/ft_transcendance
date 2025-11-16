import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { TournamentService } from '../services/tournament.service';
import { ChallengeService } from '../services/challenge.service';
import { authenticate } from '../middleware/auth.middleware';

const tournamentService = new TournamentService();
const challengeService = new ChallengeService();

export async function registerTournamentRoutes(server: FastifyInstance) {

  // Tournaments
  server.get<{ Querystring: { status?: string; limit?: number; offset?: number } }>('/tournaments', async (request) => {
    const { status, limit = 20, offset = 0 } = request.query;
    return await tournamentService.findAll({ status, limit, offset });
  });

  server.get<{ Querystring: { status?: string; limit?: number } }>('/tournaments/my-tournaments', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    const { status, limit = 20 } = request.query;
    return await tournamentService.findMyTournaments(userId, { status, limit });
  });

  server.get<{ Params: { id: string } }>('/tournaments/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const tournament = await tournamentService.findOne(tournamentId);
    if (!tournament) {
      return reply.code(404).send({ error: 'Tournament not found' });
    }
    return tournament;
  });

  server.post<{
    Body: {
      name: string;
      description?: string;
      maxParticipants?: number;
      prizePool?: number;
      entryFee?: number;
      isPublic?: boolean;
    };
  }>('/tournaments', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const creatorId = (request as any).user.sub;
    const tournament = await tournamentService.create(creatorId, request.body);
    return reply.code(201).send(tournament);
  });

  server.put<{
    Params: { id: string };
    Body: { name?: string; description?: string; maxParticipants?: number };
  }>('/tournaments/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      const tournament = await tournamentService.update(tournamentId, userId, request.body);
      return tournament;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.delete<{ Params: { id: string } }>('/tournaments/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      await tournamentService.delete(tournamentId, userId);
      return { message: 'Tournament deleted' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.post<{ Params: { id: string } }>('/tournaments/:id/join', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      const tournament = await tournamentService.addParticipant(tournamentId, userId);
      return tournament;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.delete<{ Params: { id: string } }>('/tournaments/:id/leave', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      await tournamentService.removeParticipant(tournamentId, userId);
      return { message: 'Left tournament' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.post<{ Params: { id: string } }>('/tournaments/:id/start', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      const tournament = await tournamentService.start(tournamentId, userId);
      return tournament;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.post<{ Params: { id: string } }>('/tournaments/:id/cancel', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      await tournamentService.cancel(tournamentId, userId);
      return { message: 'Tournament cancelled' };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.post<{ Params: { id: string } }>('/tournaments/:id/regenerate-brackets', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const tournamentId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      const tournament = await tournamentService.regenerateBrackets(tournamentId, userId);
      return tournament;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.post<{
    Params: { tournamentId: string; matchId: string };
  }>('/tournaments/:tournamentId/matches/:matchId/start', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const { tournamentId, matchId } = request.params;
    const userId = (request as any).user.sub;
    const match = await tournamentService.startMatch(parseInt(tournamentId), parseInt(matchId), userId);
    return match;
  });

  server.post<{
    Params: { tournamentId: string; matchId: string };
    Body: { winnerId: number; player1Score: number; player2Score: number };
  }>('/tournaments/:tournamentId/matches/:matchId/result', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const { tournamentId, matchId } = request.params;
    const { winnerId, player1Score, player2Score } = request.body;
    
    const result = await tournamentService.updateMatchResult(
      parseInt(tournamentId),
      parseInt(matchId),
      { winnerId, player1Score, player2Score }
    );
    return result;
  });

  // Challenges
  server.post<{
    Body: { challengedId: number; message?: string };
  }>('/challenges', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const challengerId = (request as any).user.sub;
    const { challengedId, message } = request.body;
    
    try {
      const challenge = await challengeService.createChallenge(challengerId, challengedId, message);
      return reply.code(201).send(challenge);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.get<{
    Querystring: { status?: string; limit?: number; offset?: number };
  }>('/challenges/received', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    const { status, limit = 20, offset = 0 } = request.query;
    return await challengeService.getReceivedChallenges(userId, status, limit, offset);
  });

  server.get<{
    Querystring: { status?: string; limit?: number; offset?: number };
  }>('/challenges/sent', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    const { status, limit = 20, offset = 0 } = request.query;
    return await challengeService.getSentChallenges(userId, status, limit, offset);
  });

  server.get('/challenges/history', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await challengeService.getChallengeHistory(userId);
  });

  server.post<{
    Params: { id: string };
    Body: { accept: boolean };
  }>('/challenges/:id/respond', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const challengeId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    const { accept } = request.body;
    
    try {
      const challenge = await challengeService.respondToChallenge(challengeId, userId, accept);
      return challenge;
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  server.delete<{ Params: { id: string } }>('/challenges/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const challengeId = parseInt(request.params.id);
    const userId = (request as any).user.sub;
    
    try {
      const challenge = await challengeService.cancelChallenge(challengeId, userId);
      return {
        message: 'Challenge cancelled successfully',
        challenge,
      };
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });
}

import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { GameService } from '../services/game.service';
import { SnakeService } from '../services/snake.service';
import { authenticate } from '../middleware/auth.middleware';
import { AppDataSource } from '../utils/database';
import { Match } from '../models/match.entity';

const gameService = new GameService();
const snakeService = new SnakeService();

export async function registerGameRoutes(server: FastifyInstance) {

  server.get<{ Querystring: { status?: string } }>('/game/matches', async (request) => {
    const { status } = request.query;
    return await gameService.getMatches(status);
  });

  server.get<{ Params: { id: string } }>('/game/matches/:id', async (request, reply) => {
    const matchId = parseInt(request.params.id);
    const match = await gameService.getMatchById(matchId);
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    return match;
  });

  server.post<{ Body: { player1Id: number; player2Id: number } }>('/game/matches', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const { player1Id, player2Id } = request.body;
    const match = await gameService.createMatch(player1Id, player2Id);
    return reply.code(201).send(match);
  });

  server.post<{ 
    Params: { id: string };
    Body: { winnerId: number; player1Score: number; player2Score: number };
  }>('/game/matches/:id/finish', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const matchId = parseInt(request.params.id);
    const { winnerId, player1Score, player2Score } = request.body;
    const match = await gameService.finishMatch(matchId, winnerId, player1Score, player2Score);
    return match;
  });

  // AI Match
  server.post<{ Body: { difficulty?: string } }>('/games/ai-match', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = (request as any).user.sub;
    const { difficulty = 'medium' } = request.body;
    
    const match = await gameService.createAIMatch(userId, difficulty);
    return reply.code(201).send(match);
  });

  // Snake routes
  server.post('/games/snake-match', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const userId = (request as any).user.sub;
    
    const match = await snakeService.createSnakeMatch(userId);
    return reply.code(201).send(match);
  });

  server.get('/games/snake-stats', {
    preHandler: authenticate,
  }, async (request) => {
    const userId = (request as any).user.sub;
    return await snakeService.getSnakeStats(userId);
  });

  server.post<{
    Params: { gameId: string };
    Body: { score: number; duration: number };
  }>('/games/snake/:gameId/finish', {
    preHandler: authenticate,
  }, async (request, reply) => {
    const { gameId } = request.params;
    const { score, duration } = request.body;
    const userId = (request as any).user.sub;
    
    const match = await snakeService.finishSnakeMatch(gameId, userId, score, duration);
    return match;
  });

  // Get match by gameId
  server.get<{ Params: { gameId: string } }>('/matches/by-gameid/:gameId', async (request, reply) => {
    const { gameId } = request.params;
    
    const matchRepo = AppDataSource.getRepository(Match);
    const match = await matchRepo.findOne({
      where: { gameId },
      relations: ['player1', 'player2', 'winner'],
    });
    
    if (!match) {
      return reply.code(404).send({ error: 'Match not found' });
    }
    
    return match;
  });
}

/**
 * Game Service - Manages Pong matches and game state
 * Handles match creation, finishing, and database persistence of game results
 * Works with GameGateway for real-time gameplay via WebSockets
 */

import { Repository } from 'typeorm';
import { Match } from '../models/match.entity';
import { AppDataSource } from '../utils/database';

export class GameService {
  private matchRepo: Repository<Match>;
  private gameGateway: any;
  private tournamentsService: any;
  private usersService: any;

  constructor() {
    this.matchRepo = AppDataSource.getRepository(Match);
  }

  /**
   * Sets GameGateway reference to avoid circular dependency
   * Allows service to interact with WebSocket gateway for game events
   * @param gameGateway - GameGateway instance
   */
  setGameGateway(gameGateway: any) {
    this.gameGateway = gameGateway;
  }

  /**
   * Sets TournamentsService reference for tournament match handling
   * @param tournamentsService - TournamentsService instance
   */
  setTournamentsService(tournamentsService: any) {
    this.tournamentsService = tournamentsService;
  }

  /**
   * Sets UsersService reference for updating player statistics
   * @param usersService - UsersService instance
   */
  setUsersService(usersService: any) {
    this.usersService = usersService;
  }

  /**
   * Creates a new match record in database
   * Initializes match with pending status and player references
   * @param dto - Match creation data with player IDs
   * @returns Created match entity
   */
  async createMatch(dto: { player1Id: number; player2Id: number }) {
    const match = this.matchRepo.create({
      player1: { id: dto.player1Id },
      player2: { id: dto.player2Id },
      status: 'pending',
    });
    return this.matchRepo.save(match);
  }

  /**
   * Retrieves all matches, optionally filtered by status
   * Includes player relations for complete match information
   * @param status - Optional status filter (pending/finished/etc)
   * @returns Array of match entities with player info
   */
  async findAllMatches(status?: string) {
    const where = status ? { status } : {};
    return this.matchRepo.find({
      where,
      relations: ['player1', 'player2'],
      select: {
        player1: { id: true, username: true },
        player2: { id: true, username: true },
      },
    });
  }

  /**
   * Finds a single match by ID with full player details
   * @param id - Match ID to retrieve
   * @returns Match entity with player and avatar info
   * @throws Error if match not found
   */
  async findOneMatch(id: number) {
    const match = await this.matchRepo.findOne({
      where: { id },
      relations: ['player1', 'player2'],
      select: {
        player1: { id: true, username: true, avatar: true },
        player2: { id: true, username: true, avatar: true },
      },
    });
    if (!match) throw new Error(`Match ${id} not found`);
    return match;
  }

  /**
   * Completes a match with final scores and determines winner
   * Updates player statistics and tournament progression if applicable
   * @param id - Match ID to finish
   * @param dto - Final match data (scores, winner, duration)
   * @returns Updated match entity with final results
   * @throws Error if match not found or already finished
   */
  async finishMatch(id: number, dto: { scorePlayer1: number; scorePlayer2: number; winnerId?: number; duration?: number }) {
    const match = await this.matchRepo.findOne({
      where: { id },
      relations: ['player1', 'player2', 'tournament'],
    });

    if (!match) throw new Error(`Match ${id} not found`);
    if (match.status === 'finished') throw new Error('Match already finished');

    match.scorePlayer1 = dto.scorePlayer1;
    match.scorePlayer2 = dto.scorePlayer2;
    match.duration = dto.duration || 0;
    match.status = 'finished';
    match.finishedAt = new Date();

    const winnerId = dto.winnerId || (dto.scorePlayer1 > dto.scorePlayer2 ? match.player1.id : match.player2.id);
    match.winner = winnerId === match.player1.id ? match.player1 : match.player2;

    const saved = await this.matchRepo.save(match);

    if (this.usersService) {
      const loserId = winnerId === match.player1.id ? match.player2.id : match.player1.id;
      await this.usersService.updateGameStats(winnerId, loserId);
    }

    if (match.tournament && this.tournamentsService) {
      await this.tournamentsService.updateTournamentAfterMatch(match.tournament.id, saved);
    }

    return saved;
  }

  /**
   * Creates a challenge game room in the gateway for 1v1 matches
   * Sets up WebSocket room with both players for real-time gameplay
   * @param gameId - Unique game room identifier
   * @param player1Id - First player user ID
   * @param player2Id - Second player user ID  
   * @param player1Name - First player display name
   * @param player2Name - Second player display name
   * @returns Created game room object
   * @throws Error if gateway not initialized
   */
  createChallengeRoom(gameId: string, player1Id: number, player2Id: number, player1Name: string, player2Name: string) {
    if (!this.gameGateway) {
      throw new Error('GameGateway not initialized');
    }
    return this.gameGateway.createChallengeGameRoom(gameId, player1Id, player2Id, player1Name, player2Name);
  }
}

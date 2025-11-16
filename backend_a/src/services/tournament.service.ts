/**
 * Tournament Service - Handles all tournament-related business logic
 * Manages tournament creation, participation, bracket generation, and match progression
 */

import { AppDataSource } from '../utils/database';
import { Tournament, TournamentStatus } from '../models/tournament.entity';
import { User } from '../models/user.entity';
import { Match } from '../models/match.entity';
import { sanitizeTournamentName, sanitizeTournamentDescription } from '../utils/sanitize';
import { ChatService } from './chat.service';

export class TournamentService {
  private tournamentRepo = AppDataSource.getRepository(Tournament);
  private userRepo = AppDataSource.getRepository(User);
  private matchRepo = AppDataSource.getRepository(Match);
  private chatService: ChatService;

  constructor() {
    this.chatService = new ChatService();
  }

  /**
   * Create a new tournament
   */
  async create(creatorId: number, data: {
    name: string;
    description?: string;
    maxParticipants: number;
    startDate?: Date;
    isPublic?: boolean;
  }) {
    const creator = await this.userRepo.findOne({ where: { id: creatorId } });
    if (!creator) {
      throw new Error('Creator not found');
    }

    // Sanitize tournament input to prevent XSS attacks
    const sanitizedName = sanitizeTournamentName(data.name);
    const sanitizedDescription = data.description ? sanitizeTournamentDescription(data.description) : undefined;

    if (!sanitizedName || sanitizedName.length < 3) {
      throw new Error('Tournament name must be at least 3 characters');
    }

    // Validate maxParticipants is a power of 2
    const isPowerOfTwo = (n: number) => n > 0 && (n & (n - 1)) === 0;
    if (!isPowerOfTwo(data.maxParticipants)) {
      throw new Error('Max participants must be a power of 2 (2, 4, 8, 16, 32, etc.)');
    }

    const tournament = this.tournamentRepo.create({
      name: sanitizedName,
      description: sanitizedDescription,
      maxParticipants: data.maxParticipants,
      currentParticipants: 1, // Creator is first participant
      status: TournamentStatus.OPEN,
      isPublic: data.isPublic ?? true,
      creator: creator,
      creatorId: creatorId,
      participants: [creator], // Add creator as first participant
      bracketGenerated: false,
    });

    const savedTournament = await this.tournamentRepo.save(tournament);

    return this.findOne(savedTournament.id);
  }

  /**
   * Find all tournaments with optional filters
   */
  async findAll(filters?: {
    status?: string;
    isPublic?: boolean;
    limit?: number;
    offset?: number;
  }) {
    console.error(`[TOURNAMENT] findAll() called with filters:`, filters);

    const query = this.tournamentRepo.createQueryBuilder('tournament')
      .leftJoinAndSelect('tournament.creator', 'creator')
      .leftJoinAndSelect('tournament.participants', 'participants')
      .orderBy('tournament.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('tournament.status = :status', { status: filters.status });
    }

    if (filters?.isPublic !== undefined) {
      query.andWhere('tournament.isPublic = :isPublic', { isPublic: filters.isPublic });
    }

    if (filters?.limit) {
      query.take(filters.limit);
    }

    if (filters?.offset) {
      query.skip(filters.offset);
    }

    const [tournaments, total] = await query.getManyAndCount();

    console.error(`[TOURNAMENT] findAll() loaded ${tournaments.length} tournaments. Details:`);
    tournaments.forEach((t, idx) => {
      console.error(`  [${idx}] ID=${t.id}, name="${t.name}", dbColumn=${t.currentParticipants}, arrayLength=${t.participants?.length || 0}`);
    });

    return {
      tournaments: tournaments.map(t => this.formatTournament(t)),
      total,
    };
  }

  /**
   * Find tournaments where user is a participant
   */
  async findMyTournaments(userId: number, filters?: {
    status?: string;
    limit?: number;
  }) {
    const query = this.tournamentRepo.createQueryBuilder('tournament')
      .leftJoinAndSelect('tournament.creator', 'creator')
      .leftJoinAndSelect('tournament.participants', 'participants')
      .where('participants.id = :userId', { userId })
      .orderBy('tournament.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('tournament.status = :status', { status: filters.status });
    }

    if (filters?.limit) {
      query.take(filters.limit);
    }

    const [tournaments, total] = await query.getManyAndCount();

    return {
      tournaments: tournaments.map(t => this.formatTournament(t)),
      total,
    };
  }

  /**
   * Find a single tournament by ID
   */
  async findOne(id: number) {
    const tournament = await this.tournamentRepo.findOne({
      where: { id },
      relations: ['creator', 'participants', 'matches', 'matches.player1', 'matches.player2', 'matches.winner', 'winner'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    return this.formatTournament(tournament);
  }

  /**
   * Add a participant to a tournament
   */
  async addParticipant(tournamentId: number, userId: number) {
    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['participants'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.status !== TournamentStatus.OPEN && tournament.status !== TournamentStatus.DRAFT) {
      throw new Error('Tournament is not open for registration');
    }

    const actualParticipantCount = tournament.participants?.length || 0;
    if (actualParticipantCount >= tournament.maxParticipants) {
      throw new Error('Tournament is full');
    }

    // Check if user is already a participant
    const isAlreadyParticipant = tournament.participants?.some(p => p.id === userId);
    if (isAlreadyParticipant) {
      throw new Error('User is already a participant');
    }

    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new Error('User not found');
    }

    tournament.participants = [...(tournament.participants || []), user];
    tournament.currentParticipants = tournament.participants.length;

    // If tournament is full, change status to 'full'
    if (tournament.currentParticipants >= tournament.maxParticipants) {
      tournament.status = TournamentStatus.FULL;
    }

    await this.tournamentRepo.save(tournament);

    return this.findOne(tournamentId);
  }

  /**
   * Remove a participant from a tournament
   */
  async removeParticipant(tournamentId: number, userId: number) {
    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator', 'participants'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.status === TournamentStatus.IN_PROGRESS || tournament.status === TournamentStatus.COMPLETED) {
      throw new Error('Cannot leave a tournament that has started or completed');
    }

    // Creator cannot leave their own tournament
    if (tournament.creatorId === userId) {
      throw new Error('Creator cannot leave their own tournament');
    }

    const participantIndex = tournament.participants?.findIndex(p => p.id === userId) ?? -1;
    if (participantIndex === -1) {
      throw new Error('User is not a participant');
    }

    tournament.participants = tournament.participants?.filter(p => p.id !== userId) || [];
    tournament.currentParticipants = tournament.participants.length;

    // If tournament was full, change status back to 'open'
    if (tournament.status === TournamentStatus.FULL) {
      tournament.status = TournamentStatus.OPEN;
    }

    await this.tournamentRepo.save(tournament);

    return this.findOne(tournamentId);
  }

  /**
   * Start a tournament and generate brackets
   */
  async start(tournamentId: number, userId: number) {
    console.error(`[BACKEND] start() called - tournamentId=${tournamentId}, userId=${userId}`);

    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator', 'participants', 'matches'],
    });

    console.error(`[BACKEND] Tournament found:`, tournament ? {
      id: tournament.id,
      status: tournament.status,
      participantCount: tournament.participants?.length,
      matchCount: tournament.matches?.length,
      creatorId: tournament.creatorId,
      canStart: tournament.canStart
    } : 'NULL');

    if (!tournament) {
      console.error(`[BACKEND] ERROR: Tournament not found`);
      throw new Error('Tournament not found');
    }

    if (tournament.creatorId !== userId) {
      console.error(`[BACKEND] ERROR: User ${userId} is not the creator (creator is ${tournament.creatorId})`);
      throw new Error('Only the creator can start the tournament');
    }

    if (!tournament.canStart) {
      console.error(`[BACKEND] ERROR: Tournament cannot be started (canStart=false)`);
      throw new Error('Tournament cannot be started');
    }

    const actualParticipantCount = tournament.participants?.length || 0;
    if (actualParticipantCount < 2) {
      throw new Error('Tournament needs at least 2 participants');
    }

    // Generate bracket
    await this.generateBracket(tournament);

    tournament.status = TournamentStatus.IN_PROGRESS;
    tournament.bracketGenerated = true;
    await this.tournamentRepo.save(tournament);

    // Envoyer une notification à tous les participants via System
    const participants = tournament.participants || [];
    
    for (const participant of participants) {
      try {
        await this.chatService.sendSystemNotification(
          participant.id,
          `🏆 Le tournoi "${tournament.name}" a commencé ! Rendez-vous sur la page du tournoi pour voir vos matchs. ID: ${tournamentId}`
        );
      } catch (error) {
        console.error(`Failed to send notification to user ${participant.id}:`, error);
      }
    }

    return this.findOne(tournamentId);
  }

  /**
   * Generate tournament bracket
   */
  private async generateBracket(tournament: Tournament) {
    const participants = tournament.participants || [];
    const numParticipants = participants.length;

    console.error(`[TOURNAMENT] Generating bracket for tournament ${tournament.id} with ${numParticipants} participants`);

    // Generate first round matches
    const matchesInRound = Math.ceil(numParticipants / 2);
    console.error(`[TOURNAMENT] Will create ${matchesInRound} matches for round 1`);

    for (let i = 0; i < matchesInRound; i++) {
      const player1 = participants[i * 2];
      const player2 = participants[i * 2 + 1] || null; // Handle odd number of participants (bye)

      console.error(`[TOURNAMENT] Creating match ${i}: player1=${player1?.id}, player2=${player2?.id || 'null'}`);

      const match = this.matchRepo.create({
        tournament,
        tournamentId: tournament.id,
        player1: player1,
        player2: player2,
        status: player2 ? 'pending' : 'finished', // If no player2, it's a bye
        winner: player2 ? null : player1, // Automatic win for bye
        player1Score: player2 ? 0 : 11, // Auto-win score
        player2Score: 0,
        round: 1,
        bracketPosition: i,
      });

      console.error(`[TOURNAMENT] Match object created:`, JSON.stringify({
        tournamentId: match.tournamentId,
        player1Id: match.player1?.id,
        player2Id: match.player2?.id,
        status: match.status,
        round: match.round,
        bracketPosition: match.bracketPosition,
      }));

      try {
        const savedMatch = await this.matchRepo.save(match);
        console.error(`[TOURNAMENT] Match saved with ID: ${savedMatch.id}`);
        
        // Notifier les joueurs de leur premier match (envoyé par le créateur du tournoi)
        
        if (player1 && player2) {
          try {
            // Notifier player1
            await this.chatService.sendSystemNotification(
              player1.id,
              `🎮 Tournoi "${tournament.name}" - Round 1: Vous affrontez ${player2.username}. Bonne chance ! ID: ${tournament.id}`
            );
            // Notifier player2
            await this.chatService.sendSystemNotification(
              player2.id,
              `🎮 Tournoi "${tournament.name}" - Round 1: Vous affrontez ${player1.username}. Bonne chance ! ID: ${tournament.id}`
            );
          } catch (notifError) {
            console.error(`Failed to send first round notification:`, notifError);
          }
        } else if (player1 && !player2) {
          // Notifier le joueur qu'il passe automatiquement au prochain tour
          try {
            await this.chatService.sendSystemNotification(
              player1.id,
              `🎮 Tournoi "${tournament.name}" - Round 1: Vous passez automatiquement au prochain tour (bye). ID: ${tournament.id}`
            );
          } catch (notifError) {
            console.error(`Failed to send bye notification:`, notifError);
          }
        }
      } catch (error) {
        console.error(`[TOURNAMENT] ERROR saving match:`, error);
        throw error;
      }
    }

    console.error(`[TOURNAMENT] Bracket generation complete for tournament ${tournament.id}`);
  }

  /**
   * Start a tournament match
   */
  async startMatch(tournamentId: number, matchId: number, userId: number) {
    const match = await this.matchRepo.findOne({
      where: { id: matchId },
      relations: ['tournament', 'player1', 'player2'],
    });

    if (!match || match.tournament.id !== tournamentId) {
      throw new Error('Match not found');
    }

    // Verify user is one of the players
    if (match.player1?.id !== userId && match.player2?.id !== userId) {
      throw new Error('You are not a player in this match');
    }

    if (match.status === 'finished') {
      throw new Error('Match is already finished');
    }

    if (match.status === 'active') {
      // Match already started, return existing game info
      return {
        matchId: match.id,
        gameId: match.gameId,
        status: match.status,
      };
    }

    // Update match status to active
    match.status = 'active';
    
    // Generate a unique game ID for the match
    const gameId = `tournament_${tournamentId}_match_${matchId}_${Date.now()}`;
    match.gameId = gameId;

    await this.matchRepo.save(match);

    return {
      matchId: match.id,
      gameId: gameId,
      status: 'active',
      player1: {
        id: match.player1.id,
        username: match.player1.username,
      },
      player2: match.player2 ? {
        id: match.player2.id,
        username: match.player2.username,
      } : null,
    };
  }

  /**
   * Update match result
   */
  async updateMatchResult(tournamentId: number, matchId: number, data: {
    winnerId: number;
    score1: number;
    score2: number;
  }) {
    const match = await this.matchRepo.findOne({
      where: { id: matchId },
      relations: ['tournament', 'player1', 'player2', 'winner'],
    });

    if (!match || match.tournament.id !== tournamentId) {
      throw new Error('Match not found');
    }

    if (match.status === 'finished') {
      throw new Error('Match is already finished');
    }

    const winner = await this.userRepo.findOne({ where: { id: data.winnerId } });
    if (!winner) {
      throw new Error('Winner not found');
    }

    // Verify winner is one of the players
    if (match.player1.id !== data.winnerId && match.player2?.id !== data.winnerId) {
      throw new Error('Winner must be one of the match players');
    }

    match.winner = winner;
    match.player1Score = data.score1;
    match.player2Score = data.score2;
    match.status = 'finished';

    await this.matchRepo.save(match);
    
    // Update player stats for this match
    if (match.player1) {
      if (match.winner?.id === match.player1.id) {
        match.player1.gamesWon = (match.player1.gamesWon || 0) + 1;
      } else {
        match.player1.gamesLost = (match.player1.gamesLost || 0) + 1;
      }
      match.player1.totalScore = (match.player1.totalScore || 0) + data.score1;
      await this.userRepo.save(match.player1);
    }
    
    if (match.player2) {
      if (match.winner?.id === match.player2.id) {
        match.player2.gamesWon = (match.player2.gamesWon || 0) + 1;
      } else {
        match.player2.gamesLost = (match.player2.gamesLost || 0) + 1;
      }
      match.player2.totalScore = (match.player2.totalScore || 0) + data.score2;
      await this.userRepo.save(match.player2);
    }

    // Check if we need to create next round match or complete tournament
    await this.advanceTournament(tournamentId);

    return this.findOne(tournamentId);
  }

  /**
   * Advance tournament to next round if current round is complete
   */
  private async advanceTournament(tournamentId: number) {
    console.log(`[TOURNAMENT] advanceTournament called for tournament ${tournamentId}`);
    
    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['matches', 'matches.winner'],
    });

    if (!tournament) {
      console.log(`[TOURNAMENT] Tournament ${tournamentId} not found`);
      return;
    }

    const matches = tournament.matches || [];
    console.log(`[TOURNAMENT] Tournament has ${matches.length} total matches`);
    
    // Get the current (highest) round
    const currentRound = Math.max(...matches.map(m => m.round || 1));
    console.log(`[TOURNAMENT] Current round: ${currentRound}`);
    
    // Get matches of the current round only
    const currentRoundMatches = matches.filter(m => m.round === currentRound);
    const completedCurrentRoundMatches = currentRoundMatches.filter(m => m.status === 'finished');
    
    console.log(`[TOURNAMENT] Current round ${currentRound} has ${currentRoundMatches.length} matches, ${completedCurrentRoundMatches.length} completed`);
    
    // If not all matches of current round are completed, return
    if (currentRoundMatches.length === 0 || completedCurrentRoundMatches.length !== currentRoundMatches.length) {
      console.log(`[TOURNAMENT] Not all matches completed yet, waiting...`);
      return;
    }

    // Get winners of the current round only
    const winners = completedCurrentRoundMatches
      .map(m => m.winner)
      .filter(w => w !== null && w !== undefined);
    
    console.log(`[TOURNAMENT] Round ${currentRound} complete with ${winners.length} winners`);

    // If only one winner, tournament is complete
    if (winners.length === 1) {
      console.log(`[TOURNAMENT] Tournament complete! Winner: ${winners[0].username}`);
      tournament.status = TournamentStatus.COMPLETED;
      tournament.winner = winners[0];
      await this.tournamentRepo.save(tournament);
      
      // Update winner's stats
      const winner = winners[0];
      if (winner) {
        winner.tournamentsWon = (winner.tournamentsWon || 0) + 1;
        await this.userRepo.save(winner);
        console.log(`[TOURNAMENT] Updated stats for winner ${winner.username}: tournamentsWon = ${winner.tournamentsWon}`);
        
        // Notifier tous les participants de la fin du tournoi
        const fullTournament = await this.tournamentRepo.findOne({
          where: { id: tournamentId },
          relations: ['participants', 'winner'],
        });
        
        if (fullTournament && fullTournament.participants) {
          for (const participant of fullTournament.participants) {
            try {
              if (participant.id === winner.id) {
                await this.chatService.sendSystemNotification(
                  participant.id,
                  `🏆 Félicitations ! Vous avez gagné le tournoi "${tournament.name}" ! ID: ${tournamentId}`
                );
              } else {
                await this.chatService.sendSystemNotification(
                  participant.id,
                  `🏁 Le tournoi "${tournament.name}" est terminé. Champion: ${winner.username}. Merci d'avoir participé ! ID: ${tournamentId}`
                );
              }
            } catch (error) {
              console.error(`Failed to send tournament completion notification:`, error);
            }
          }
        }
      }
      
      return;
    }

    // Create next round matches
    const matchesInNextRound = Math.ceil(winners.length / 2);
    console.log(`[TOURNAMENT] Creating ${matchesInNextRound} matches for round ${currentRound + 1}`);

    for (let i = 0; i < matchesInNextRound; i++) {
      const player1 = winners[i * 2];
      const player2 = winners[i * 2 + 1] || null;

      const match = this.matchRepo.create({
        tournament,
        tournamentId: tournament.id,
        player1,
        player2,
        status: player2 ? 'pending' : 'finished',
        winner: player2 ? null : player1,
        player1Score: player2 ? 0 : 11,
        player2Score: 0,
        round: currentRound + 1,
        bracketPosition: i,
      });

      await this.matchRepo.save(match);
      
      // Notifier les joueurs de leur prochain match
      if (player1 && player2) {
        try {
          // Notifier player1
          await this.chatService.sendSystemNotification(
            player1.id,
            `🎮 Tournoi "${tournament.name}" - Round ${currentRound + 1}: Vous affrontez ${player2.username}. Bonne chance ! ID: ${tournamentId}`
          );
          // Notifier player2
          await this.chatService.sendSystemNotification(
            player2.id,
            `🎮 Tournoi "${tournament.name}" - Round ${currentRound + 1}: Vous affrontez ${player1.username}. Bonne chance ! ID: ${tournamentId}`
          );
        } catch (error) {
          console.error(`Failed to send match notification:`, error);
        }
      }
    }
  }

  /**
   * Cancel a tournament
   */
  async cancel(tournamentId: number, userId: number) {
    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.creatorId !== userId) {
      throw new Error('Only the creator can cancel the tournament');
    }

    if (tournament.status === TournamentStatus.COMPLETED || tournament.status === TournamentStatus.CANCELLED) {
      throw new Error('Tournament cannot be cancelled');
    }

    tournament.status = TournamentStatus.CANCELLED;
    await this.tournamentRepo.save(tournament);

    return this.findOne(tournamentId);
  }

  /**
   * Regenerate brackets - Reset and regenerate all matches
   */
  async regenerateBrackets(tournamentId: number, userId: number) {
    console.error(`[BACKEND] regenerateBrackets() called - tournamentId=${tournamentId}, userId=${userId}`);

    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator', 'participants', 'matches'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.creatorId !== userId) {
      throw new Error('Only the creator can regenerate brackets');
    }

    const actualParticipantCount = tournament.participants?.length || 0;
    if (actualParticipantCount < 2) {
      throw new Error('Tournament needs at least 2 participants');
    }

    // Delete all existing matches
    if (tournament.matches && tournament.matches.length > 0) {
      console.error(`[BACKEND] Deleting ${tournament.matches.length} existing matches`);
      await this.matchRepo.remove(tournament.matches);
    }

    // Reload tournament after deletion to get fresh state
    const freshTournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator', 'participants'],
    });

    if (!freshTournament) {
      throw new Error('Tournament not found after match deletion');
    }

    // Regenerate bracket
    await this.generateBracket(freshTournament);

    // Update tournament status
    freshTournament.status = TournamentStatus.IN_PROGRESS;
    freshTournament.bracketGenerated = true;
    await this.tournamentRepo.save(freshTournament);

    console.error(`[BACKEND] Brackets regenerated successfully`);
    return this.findOne(tournamentId);
  }

  /**
   * Delete a tournament
   */
  async delete(tournamentId: number, userId: number) {
    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator', 'matches'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.creatorId !== userId) {
      throw new Error('Only the creator can delete the tournament');
    }

    // Delete all associated matches first
    if (tournament.matches && tournament.matches.length > 0) {
      await this.matchRepo.remove(tournament.matches);
    }

    // Now delete the tournament
    await this.tournamentRepo.remove(tournament);
  }

  /**
   * Update tournament details
   */
  async update(tournamentId: number, userId: number, data: {
    name?: string;
    description?: string;
    startDate?: Date;
  }) {
    const tournament = await this.tournamentRepo.findOne({
      where: { id: tournamentId },
      relations: ['creator'],
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.creatorId !== userId) {
      throw new Error('Only the creator can update the tournament');
    }

    // Allow updating name and description even if tournament has started
    // Only the creator can update the tournament, regardless of status

    // Sanitize tournament input to prevent XSS attacks
    if (data.name) {
      const sanitizedName = sanitizeTournamentName(data.name);
      if (!sanitizedName || sanitizedName.length < 3) {
        throw new Error('Tournament name must be at least 3 characters');
      }
      tournament.name = sanitizedName;
    }

    if (data.description !== undefined) {
      tournament.description = data.description ? sanitizeTournamentDescription(data.description) : undefined;
    }

    await this.tournamentRepo.save(tournament);

    return this.findOne(tournamentId);
  }

  /**
   * Format tournament data for API response
   */
  private formatTournament(tournament: Tournament) {
    // Log debugging info for participant count mismatch
    const participantsArrayLength = tournament.participants?.length || 0;
    const dbCurrentParticipants = tournament.currentParticipants || 0;

    if (participantsArrayLength !== dbCurrentParticipants) {
      console.error(`[TOURNAMENT] ⚠️ PARTICIPANT COUNT MISMATCH for tournament ${tournament.id}:`);
      console.error(`  - Database column current_participants: ${dbCurrentParticipants}`);
      console.error(`  - Participants array length: ${participantsArrayLength}`);
      console.error(`  - Tournament name: ${tournament.name}`);
      console.error(`  - Status: ${tournament.status}`);
    }

    // Use the database column value as the source of truth, with fallback to array length
    const currentParticipantCount = dbCurrentParticipants || participantsArrayLength;

    return {
      id: tournament.id,
      name: tournament.name,
      description: tournament.description,
      maxParticipants: tournament.maxParticipants,
      currentParticipants: currentParticipantCount,
      status: tournament.status,
      isPublic: tournament.isPublic,
      bracketGenerated: tournament.bracketGenerated || false,
      startDate: null,
      createdAt: tournament.createdAt,
      creator: tournament.creator ? {
        id: tournament.creator.id,
        username: tournament.creator.username,
        displayName: tournament.creator.displayName,
        avatar: tournament.creator.avatar,
      } : null,
      participants: tournament.participants?.map(p => ({
        id: p.id,
        username: p.username,
        displayName: p.displayName,
        avatar: p.avatar,
      })) || [],
      matches: tournament.matches?.map(m => ({
        id: m.id,
        round: m.round || 1,
        matchNumber: m.id,
        player1: m.player1 ? {
          id: m.player1.id,
          username: m.player1.username,
          displayName: m.player1.displayName,
        } : null,
        player2: m.player2 ? {
          id: m.player2.id,
          username: m.player2.username,
          displayName: m.player2.displayName,
        } : null,
        winner: m.winner ? {
          id: m.winner.id,
          username: m.winner.username,
          displayName: m.winner.displayName,
        } : null,
        score1: m.player1Score,
        score2: m.player2Score,
        status: m.status,
        completedAt: null,
      })) || [],
      winner: tournament.winner ? {
        id: tournament.winner.id,
        username: tournament.winner.username,
        displayName: tournament.winner.displayName,
      } : null,
    };
  }
}

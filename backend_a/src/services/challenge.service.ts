// backend_a/src/services/challenge.service.ts

import { Repository } from 'typeorm';
import { Challenge, ChallengeStatus } from '../models/challenge.entity';
import { User } from '../models/user.entity';
import { AppDataSource } from '../utils/database';
import { GameService } from './game.service';

export class ChallengeService {
  private challengeRepository: Repository<Challenge>;
  private userRepository: Repository<User>;
  private gameService: GameService;

  constructor() {
    this.challengeRepository = AppDataSource.getRepository(Challenge);
    this.userRepository = AppDataSource.getRepository(User);
    this.gameService = new GameService();
  }

  /**
   * Créer un nouveau défi
   */
  async createChallenge(
    challengerId: number,
    challengedId: number,
    message?: string
  ): Promise<{ challenge: Challenge; gameId?: string }> {
    // Vérifier que les deux utilisateurs existent
    const challenger = await this.userRepository.findOne({ where: { id: challengerId } });
    const challenged = await this.userRepository.findOne({ where: { id: challengedId } });

    if (!challenger || !challenged) {
      throw new Error('User not found');
    }

    // Vérifier qu'on ne se défie pas soi-même
    if (challengerId === challengedId) {
      throw new Error('You cannot challenge yourself');
    }

    // Vérifier qu'il n'y a pas déjà un défi en attente entre ces deux joueurs
    const existingChallenge = await this.challengeRepository.findOne({
      where: [
        { challengerId, challengedId, status: ChallengeStatus.PENDING },
        { challengerId: challengedId, challengedId: challengerId, status: ChallengeStatus.PENDING },
      ],
    });

    if (existingChallenge) {
      throw new Error('A pending challenge already exists between these users');
    }

    // Créer le défi
    const challenge = this.challengeRepository.create({
      challengerId,
      challengedId,
      message,
      status: ChallengeStatus.PENDING,
    });

    await this.challengeRepository.save(challenge);

    // Recharger avec les relations
    const savedChallenge = await this.challengeRepository.findOne({
      where: { id: challenge.id },
      relations: ['challenger', 'challenged'],
    });

    return { challenge: savedChallenge! };
  }

  /**
   * Répondre à un défi (accepter ou refuser)
   */
  async respondToChallenge(
    challengeId: number,
    userId: number,
    accept: boolean
  ): Promise<{ challenge: Challenge; gameId?: string }> {
    const challenge = await this.challengeRepository.findOne({
      where: { id: challengeId },
      relations: ['challenger', 'challenged'],
    });

    if (!challenge) {
      throw new Error('Challenge not found');
    }

    // Vérifier que c'est bien le joueur défié qui répond
    if (challenge.challengedId !== userId) {
      throw new Error('You are not authorized to respond to this challenge');
    }

    // Vérifier que le défi est en attente
    if (challenge.status !== ChallengeStatus.PENDING) {
      throw new Error('This challenge is no longer pending');
    }

    if (accept) {
      // Accepter le défi : créer un vrai match dans la base de données
      const match = await this.gameService.createMatch({
        player1Id: challenge.challengerId,
        player2Id: challenge.challengedId,
      });

      // Utiliser l'ID du match comme gameId (sans préfixe)
      const gameId = String(match.id);

      challenge.status = ChallengeStatus.ACCEPTED;
      challenge.matchId = match.id;
      challenge.gameId = gameId;

      await this.challengeRepository.save(challenge);

      return { challenge, gameId };
    } else {
      // Refuser le défi
      challenge.status = ChallengeStatus.DECLINED;
      await this.challengeRepository.save(challenge);

      return { challenge };
    }
  }

  /**
   * Annuler un défi (par le créateur uniquement)
   */
  async cancelChallenge(challengeId: number, userId: number): Promise<Challenge> {
    const challenge = await this.challengeRepository.findOne({
      where: { id: challengeId },
      relations: ['challenger', 'challenged'],
    });

    if (!challenge) {
      throw new Error('Challenge not found');
    }

    // Vérifier que c'est bien le créateur qui annule
    if (challenge.challengerId !== userId) {
      throw new Error('You are not authorized to cancel this challenge');
    }

    // Vérifier que le défi est en attente
    if (challenge.status !== ChallengeStatus.PENDING) {
      throw new Error('You can only cancel pending challenges');
    }

    challenge.status = ChallengeStatus.CANCELLED;
    await this.challengeRepository.save(challenge);

    return challenge;
  }

  /**
   * Récupérer les défis reçus par un utilisateur
   */
  async getReceivedChallenges(userId: number, status?: ChallengeStatus): Promise<Challenge[]> {
    const whereClause: any = { challengedId: userId };
    if (status) {
      whereClause.status = status;
    }

    return this.challengeRepository.find({
      where: whereClause,
      relations: ['challenger', 'challenged'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Récupérer les défis envoyés par un utilisateur
   */
  async getSentChallenges(userId: number, status?: ChallengeStatus): Promise<Challenge[]> {
    const whereClause: any = { challengerId: userId };
    if (status) {
      whereClause.status = status;
    }

    return this.challengeRepository.find({
      where: whereClause,
      relations: ['challenger', 'challenged'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Récupérer l'historique complet des défis d'un utilisateur
   */
  async getChallengeHistory(userId: number): Promise<Challenge[]> {
    return this.challengeRepository
      .createQueryBuilder('challenge')
      .leftJoinAndSelect('challenge.challenger', 'challenger')
      .leftJoinAndSelect('challenge.challenged', 'challenged')
      .where('challenge.challengerId = :userId OR challenge.challengedId = :userId', { userId })
      .orderBy('challenge.createdAt', 'DESC')
      .getMany();
  }

  /**
   * Marquer un défi comme terminé
   */
  async completeChallenge(challengeId: number, matchId?: number): Promise<Challenge> {
    const challenge = await this.challengeRepository.findOne({
      where: { id: challengeId },
    });

    if (!challenge) {
      throw new Error('Challenge not found');
    }

    challenge.status = ChallengeStatus.COMPLETED;
    if (matchId) {
      challenge.matchId = matchId;
    }

    await this.challengeRepository.save(challenge);

    return challenge;
  }
}

/**
 * User Entity - Core user model for authentication, profile, and social features
 *
 * Represents a user account in the Transcendence platform with support for:
 * - Local and OAuth (42) authentication
 * - Two-factor authentication (2FA)
 * - Profile management (avatar, display name)
 * - Online status tracking
 * - Game statistics (wins, losses, tournaments)
 * - Social relationships (friends, matches, messages)
 *
 * @entity User
 */
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  Unique,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Match } from './match.entity';
import { ChatMessage } from './chat-message.entity';
import { Friendship } from './friendship.entity';

@Entity()
@Unique(['username'])
@Unique(['email'])
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', unique: true, length: 50 })
  username: string;

  @Column({ type: 'varchar', unique: true, length: 50 })
  email: string;

  @Column({ type: 'varchar', nullable: true })
  password: string;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  avatar?: string;

  @Column({ type: 'varchar', nullable: true, length: 50 })
  provider: string;

  @Column({ type: 'varchar', nullable: true, length: 100 })
  providerId: string;

  @Column({ type: 'boolean', default: false })
  twoFactorEnabled: boolean;

  @Column({ type: 'varchar', nullable: true })
  twoFactorSecret: string;

  @Column({ nullable: true, type: 'bigint' })
  lastTwoFaStep: number;

  // ===== NOUVEAUX CHAMPS POUR CAHIER DES CHARGES =====

  // Statut en ligne
  @Column({ type: 'boolean', default: false })
  isOnline: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastSeen: Date;

  // Statistiques de jeu
  @Column({ type: 'int', default: 0 })
  gamesWon: number;

  @Column({ type: 'int', default: 0 })
  gamesLost: number;

  @Column({ type: 'int', default: 0 })
  tournamentsWon: number;

  @Column({ type: 'int', default: 0 })
  totalScore: number;

  // Display name pour les tournois
  @Column({ type: 'varchar', nullable: true, length: 100 })
  displayName: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // ===== RELATIONS =====

  @OneToMany(() => Match, (match) => match.player1)
  matchesAsPlayer1: Match[];

  @OneToMany(() => Match, (match) => match.player2)
  matchesAsPlayer2: Match[];

  @OneToMany(() => ChatMessage, (message) => message.sender)
  messages: ChatMessage[];

  // Relations d'amitié
  @OneToMany(() => Friendship, (friendship) => friendship.requester)
  sentFriendRequests: Friendship[];

  @OneToMany(() => Friendship, (friendship) => friendship.addressee)
  receivedFriendRequests: Friendship[];

  // ===== MÉTHODES UTILITAIRES =====

  get winRate(): number {
    const totalGames = this.gamesWon + this.gamesLost;
    return totalGames > 0 ? (this.gamesWon / totalGames) * 100 : 0;
  }

  get totalGames(): number {
    return this.gamesWon + this.gamesLost;
  }
}

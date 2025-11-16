/**
 * Match Entity - Represents a single game match
 *
 * Stores match data including:
 * - Game type (pong, snake, etc.)
 * - Player participants and their scores
 * - Match status (pending, active, finished, cancelled)
 * - Winner determination and game duration
 * - Tournament association (if part of a tournament)
 * - Bracket position for tournament elimination rounds
 *
 * Supports both standalone matches and tournament matches.
 * Used for recording game history and calculating player statistics.
 *
 * @entity Match
 */
import {
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';
import { Tournament } from './tournament.entity';

@Entity()
export class Match {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({
    type: 'enum',
    enum: ['pong', 'snake'],
    default: 'pong',
  })
  gameType: string;

  @ManyToOne(() => User, (user) => user.matchesAsPlayer1, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'player1_id' })
  player1: User;

  @ManyToOne(() => User, (user) => user.matchesAsPlayer2, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'player2_id' })
  player2: User | null;

  @Column({ default: 0, type: 'int' })
  player1Score: number;

  @Column({ default: 0, type: 'int' })
  player2Score: number;

  // Aliases for compatibility
  get scorePlayer1(): number { return this.player1Score; }
  set scorePlayer1(value: number) { this.player1Score = value; }

  get scorePlayer2(): number { return this.player2Score; }
  set scorePlayer2(value: number) { this.player2Score = value; }

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'winner_id' })
  winner: User;

  @Column({ type: 'int', default: 0 })
  duration: number;

  @Column({
    type: 'enum',
    enum: ['pending', 'active', 'finished', 'cancelled'],
    default: 'pending',
  })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updateAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  finishedAt: Date;

  @ManyToOne(() => Tournament, (tournament) => tournament.matches, {
    nullable: true,
  })
  @JoinColumn({ name: 'tournament_id' })
  tournament: Tournament;

  @Column({ name: 'tournament_id', type: 'int', nullable: true })
  tournamentId: number;

  @Column({ name: 'round', type: 'int', nullable: true })
  round: number; // Pour savoir à quel tour du tournoi appartient ce match

  @Column({ name: 'bracket_position', type: 'int', nullable: true })
  bracketPosition: number; // Position dans l'arbre d'élimination

  @Column({ name: 'game_id', type: 'varchar', nullable: true })
  gameId: string; // ID de jeu compatible avec le système existant
}

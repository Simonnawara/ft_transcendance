/**
 * Tournament Entities - Database models for tournament system
 * Defines Tournament, TournamentParticipant, and TournamentMatch tables
 */

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';

/**
 * Tournament entity - Main tournament table
 */
@Entity('tournaments')
export class Tournament {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column()
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'max_participants' })
  maxParticipants!: number;

  @Column({ name: 'current_participants', default: 0 })
  currentParticipants!: number;

  @Column({
    type: 'varchar',
    default: 'open',
    comment: 'open, full, in_progress, completed, cancelled',
  })
  status!: string;

  @Column({ name: 'is_public', default: true })
  isPublic!: boolean;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'creator_id' })
  creator!: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'winner_id' })
  winner?: User;

  @OneToMany(() => TournamentParticipant, (participant) => participant.tournament, {
    cascade: true,
  })
  participants?: TournamentParticipant[];

  @OneToMany(() => TournamentMatch, (match) => match.tournament, {
    cascade: true,
  })
  matches?: TournamentMatch[];

  @Column({ name: 'start_date', type: 'timestamp', nullable: true })
  startDate?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

/**
 * TournamentParticipant entity - Junction table for tournament participants
 */
@Entity('tournament_participants')
export class TournamentParticipant {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Tournament, (tournament) => tournament.participants, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tournament_id' })
  tournament!: Tournament;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ default: 0 })
  seed!: number;

  @CreateDateColumn({ name: 'joined_at' })
  joinedAt!: Date;
}

/**
 * TournamentMatch entity - Individual matches within a tournament
 */
@Entity('tournament_matches')
export class TournamentMatch {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Tournament, (tournament) => tournament.matches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tournament_id' })
  tournament!: Tournament;

  @Column()
  round!: number;

  @Column({ name: 'match_number' })
  matchNumber!: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'player1_id' })
  player1!: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'player2_id' })
  player2?: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'winner_id' })
  winner?: User;

  @Column({ name: 'score1', nullable: true })
  score1?: number;

  @Column({ name: 'score2', nullable: true })
  score2?: number;

  @Column({
    type: 'varchar',
    default: 'pending',
    comment: 'pending, in_progress, completed',
  })
  status!: string;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt?: Date;
}

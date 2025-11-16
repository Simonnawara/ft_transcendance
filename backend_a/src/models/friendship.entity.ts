/**
 * Friendship Entity - Manages user relationships and social connections
 *
 * Represents friendship requests, accepted friendships, and user blocks.
 * Implements a bidirectional relationship model where:
 * - PENDING: Friend request sent but not yet accepted
 * - ACCEPTED: Mutual friendship established
 * - BLOCKED: User has blocked another user (prevents interactions)
 *
 * Uses requester/addressee pattern to track who initiated the relationship.
 *
 * @entity Friendship
 */
import {
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { User } from './user.entity';

export enum FriendshipStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  BLOCKED = 'blocked',
}

@Entity('friendships')
@Unique(['requesterId', 'addresseeId'])
export class Friendship {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  requesterId: number;

  @ManyToOne(() => User, { eager: true })
  requester: User;

  @Column({ type: 'int' })
  addresseeId: number;

  @ManyToOne(() => User, { eager: true })
  addressee: User;

  @Column({
    type: 'enum',
    enum: FriendshipStatus,
    default: FriendshipStatus.PENDING,
  })
  status: FriendshipStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

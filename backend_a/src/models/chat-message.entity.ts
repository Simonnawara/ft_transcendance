/**
 * ChatMessage Entity - Private messaging system for user communication
 *
 * Stores chat messages between users with support for:
 * - Private direct messages between two users
 * - Global/public messages (future feature)
 * - Read/unread status tracking
 * - Message threading by sender and recipient
 *
 * Used by ChatService and WebSocket chat gateway for real-time messaging.
 *
 * @entity ChatMessage
 */
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
} from 'typeorm';
import { User } from './user.entity';

export enum MessageType {
  GLOBAL = 'global',
  PRIVATE = 'private',
}

@Entity()
export class ChatMessage {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int' })
  senderId: number;

  @ManyToOne(() => User, (user) => user.messages, { eager: true })
  sender: User;

  @Column({ type: 'int', nullable: true })
  recipientId: number;

  @ManyToOne(() => User, { eager: true, nullable: true })
  recipient: User;

  @Column({
    type: 'enum',
    enum: MessageType,
    default: MessageType.GLOBAL,
  })
  type: MessageType;

  @Column({ type: 'boolean', default: false })
  isRead: boolean;

  @CreateDateColumn()
  sentAt: Date;
}

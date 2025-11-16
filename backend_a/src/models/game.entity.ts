/**
 * Game Entity - Represents active game sessions and modes
 *
 * Tracks currently active game rooms and their modes:
 * - 1v1 casual matches
 * - Tournament matches
 * - AI matches
 * - Custom game modes
 *
 * Simple entity for tracking game state and mode information.
 *
 * @entity Game
 */
import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity()
export class Game {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar' })
  mode: string; // exemple : '1v1', 'tournament', etc.

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}

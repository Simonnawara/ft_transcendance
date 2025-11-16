/**
 * Tournament Entity - Competitive tournament system for organized Pong competitions
 *
 * Manages tournament lifecycle and bracket generation:
 * - Single elimination tournament type only
 * - Registration and participant management with capacity limits
 * - Automatic bracket generation for elimination tournaments
 * - Match scheduling and progression tracking
 * - Prize pool and entry fee support
 * - Public/private tournament visibility
 *
 * Status flow: DRAFT → OPEN → FULL → IN_PROGRESS → COMPLETED/CANCELLED
 * Participants are stored as Many-to-Many relationship with users.
 *
 * @entity Tournament
 */
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  ManyToMany,
  OneToMany,
  JoinTable,
  CreateDateColumn,
  UpdateDateColumn,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { User } from './user.entity';
import { Match } from './match.entity';

export enum TournamentStatus {
  DRAFT = 'draft',
  OPEN = 'open',
  FULL = 'full',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum TournamentType {
  SINGLE_ELIMINATION = 'single_elimination',
}

@Entity('tournament')
export class Tournament {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TournamentStatus,
    default: TournamentStatus.DRAFT,
  })
  status: TournamentStatus;

  @Column({
    type: 'enum',
    enum: TournamentType,
    default: TournamentType.SINGLE_ELIMINATION,
  })
  type: TournamentType;

  @Column({ name: 'max_participants', type: 'int', default: 8 })
  maxParticipants: number;

  @Column({ name: 'current_participants', type: 'int', default: 0 })
  currentParticipants: number;


  @Column({
    name: 'prize_pool',
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  prizePool: number;

  @Column({
    name: 'entry_fee',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
  })
  entryFee: number;

  @Column({ name: 'is_public', type: 'boolean', default: true })
  isPublic: boolean;

  @Column({ name: 'bracket_generated', type: 'boolean', default: false })
  bracketGenerated: boolean;

  @ManyToOne(() => User, { eager: true })
  creator: User;

  @Column({ name: 'creator_id', type: 'int' })
  creatorId: number;

  @ManyToMany(() => User, { cascade: true })
  @JoinTable({
    name: 'tournament_participants',
    joinColumn: { name: 'tournaments_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'user_id', referencedColumnName: 'id' },
  })
  participants: User[];

  @OneToMany(() => Match, (match) => match.tournament, { cascade: true })
  matches: Match[];

  @ManyToOne(() => User, { nullable: true })
  winner: User;

  @Column({ name: 'winner_id', type: 'int', nullable: true })
  winnerId: number;

  @CreateDateColumn({ name: 'create_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'update_at' })
  updateAt: Date;

  get isRegistrationOpen(): boolean {
    return (
      (this.status == TournamentStatus.DRAFT ||
        this.status == TournamentStatus.OPEN) &&
      this.currentParticipants < this.maxParticipants
    );
  }

  get isFull(): boolean {
    // Toujours utiliser la longueur réelle de la liste de participants
    const actualParticipantCount = this.participants?.length || 0;
    return actualParticipantCount >= this.maxParticipants;
  }

  get canStart(): boolean {
    // Toujours utiliser la longueur réelle de la liste de participants
    const actualParticipantCount = this.participants?.length || 0;

    // Allow starting if status is DRAFT, OPEN, or FULL
    // Also allow if status is IN_PROGRESS but there are no matches (corrupted state that needs fixing)
    const validStatus = this.status === TournamentStatus.DRAFT ||
                       this.status === TournamentStatus.OPEN ||
                       this.status === TournamentStatus.FULL ||
                       (this.status === TournamentStatus.IN_PROGRESS && (this.matches?.length || 0) === 0);

    return (
      validStatus &&
      actualParticipantCount >= 2 &&
      (!this.bracketGenerated || this.matches?.length === 0) // Allow if no actual matches exist
    );
  }

  // Synchroniser automatiquement currentParticipants avec la longueur réelle
  @BeforeInsert()
  @BeforeUpdate()
  syncParticipantCount() {
    if (this.participants) {
      this.currentParticipants = this.participants.length;
    }
  }
}

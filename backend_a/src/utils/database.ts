/**
 * Database connection configuration for PostgreSQL using TypeORM
 * This module initializes and exports the TypeORM DataSource that manages
 * database connections, entity mappings, and query execution throughout the application.
 */

import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { User } from '../models/user.entity';
import { Friendship } from '../models/friendship.entity';
import { Match } from '../models/match.entity';
import { Game } from '../models/game.entity';
import { Tournament } from '../models/tournament.entity';
import { Challenge } from '../models/challenge.entity';
import { ChatMessage } from '../models/chat-message.entity';

/**
 * Creates and configures the TypeORM DataSource for database operations
 * Reads configuration from environment variables with sensible defaults
 * @returns Configured DataSource instance ready for initialization
 */
export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USER || process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASS || process.env.DB_PASSWORD || 'postgres',
  database: process.env.DB_NAME || 'transcendence_dev',
  synchronize: process.env.NODE_ENV !== 'production' && process.env.TYPEORM_SYNC === 'true',
  logging: process.env.NODE_ENV !== 'production',
  entities: [User, Friendship, Match, Game, Tournament, Challenge, ChatMessage],
  subscribers: [],
  migrations: [],
});

/**
 * Initializes the database connection
 * Should be called at application startup before handling any requests
 * @returns Promise that resolves when connection is established
 */
export async function initializeDatabase(): Promise<void> {
  try {
    await AppDataSource.initialize();
    console.log('✅ Database connection established');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }
}

/**
 * Users Service - Handles all user-related database operations
 * Manages user CRUD, friendships, blocking, statistics, and profile management
 * Provides data layer for user routes and other services
 */

import { Repository, Not } from 'typeorm';
import { User } from '../models/user.entity';
import { Friendship, FriendshipStatus } from '../models/friendship.entity';
import { Match } from '../models/match.entity';
import { AppDataSource } from '../utils/database';
import { hashPassword } from '../utils/auth';
import {
  sanitizeUsername,
  sanitizeEmail,
  sanitizeDisplayName,
} from '../utils/sanitize';
import * as fs from 'fs';
import * as path from 'path';

type SafeUser = Omit<User, 'password' | 'twoFactorSecret'>;

/**
 * Removes sensitive fields from user object
 * Ensures password and 2FA secret are never exposed to clients
 * @param u - User entity or null
 * @returns Safe user object without sensitive fields, or null
 */
function toSafe(u: User | null | undefined): SafeUser | null {
  if (!u) return null;
  const { password, twoFactorSecret, ...safe } = u;
  return safe as SafeUser;
}

export class UsersService {
  private userRepo: Repository<User>;
  private friendshipRepo: Repository<Friendship>;
  private matchRepo: Repository<Match>;

  constructor() {
    this.userRepo = AppDataSource.getRepository(User);
    this.friendshipRepo = AppDataSource.getRepository(Friendship);
    this.matchRepo = AppDataSource.getRepository(Match);
  }

  /**
   * Retrieves all users from database with limited fields for privacy
   * Returns only public profile information suitable for user lists
   * @returns Array of safe user objects
   */
  async findAll(): Promise<SafeUser[]> {
    const users = await this.userRepo.find({
      select: ['id', 'username', 'email', 'avatar', 'isOnline', 'displayName'],
    });
    return users as SafeUser[];
  }

  /**
   * Finds a single user by ID and returns safe profile
   * @param id - User ID to find
   * @returns Safe user object or null if not found
   */
  async findOne(id: number): Promise<SafeUser | null> {
    const user = await this.userRepo.findOne({ where: { id } });
    return toSafe(user);
  }

  /**
   * Finds user by ID including sensitive fields (for internal use only)
   * Used by authentication and 2FA operations that need full user data
   * @param id - User ID to find
   * @returns Full user entity or null
   */
  async findById(id: number): Promise<User | null> {
    return await this.userRepo.findOne({ where: { id } });
  }

  /**
   * Finds user by email including password for authentication
   * Used during login to verify credentials
   * @param email - User email address
   * @returns Full user entity or null
   */
  async findOneRawByEmail(email: string): Promise<User | null> {
    return await this.userRepo.findOne({ where: { email } });
  }

  /**
   * Creates a new user account with hashed password
   * Validates uniqueness of username and email before creating
   * @param dto - User creation data (username, email, password)
   * @returns Safe user object of created user
   * @throws Error if username or email already exists
   */
  async create(dto: { username: string; email: string; password: string }): Promise<SafeUser> {
    // Sanitize user input to prevent XSS attacks
    const sanitizedUsername = sanitizeUsername(dto.username);
    const sanitizedEmail = sanitizeEmail(dto.email);

    if (!sanitizedUsername || sanitizedUsername.length < 3) {
      throw new Error('Username must be at least 3 characters and contain only valid characters');
    }

    const exists = await this.userRepo.findOne({
      where: [{ username: sanitizedUsername }, { email: sanitizedEmail }],
      select: ['id'],
    });
    if (exists) throw new Error('Username or email already exists');

    const passwordHash = await hashPassword(dto.password);
    const user = this.userRepo.create({
      provider: 'local',
      username: sanitizedUsername,
      email: sanitizedEmail,
      password: passwordHash,
      displayName: sanitizedUsername,
    });
    const saved = await this.userRepo.save(user);
    return toSafe(saved)!;
  }

  /**
   * Finds existing user by email or creates new OAuth user
   * Used for OAuth 42 authentication flow - backfills provider for legacy users
   * @param userData - OAuth user data (username, email)
   * @returns Safe user object
   * @throws Error if username/email conflict exists
   */
  async findOrCreate(userData: { username: string; email: string }): Promise<SafeUser> {
    // Sanitize OAuth user data to prevent XSS attacks
    const sanitizedUsername = sanitizeUsername(userData.username);
    const sanitizedEmail = sanitizeEmail(userData.email);

    let user = await this.userRepo.findOne({ where: { email: sanitizedEmail } });

    if (!user) {
      const exists = await this.userRepo.findOne({
        where: [{ username: sanitizedUsername }, { email: sanitizedEmail }],
        select: ['id'],
      });
      if (exists) throw new Error('Username or email already exists');

      user = this.userRepo.create({
        provider: '42',
        username: sanitizedUsername,
        email: sanitizedEmail,
        password: '',
      });
      user = await this.userRepo.save(user);
    } else if (!user.provider) {
      user.provider = user.password && user.password.length > 0 ? 'local' : '42';
      user = await this.userRepo.save(user);
    }

    return toSafe(user)!;
  }

  /**
   * Updates user profile information
   * Validates uniqueness constraints for username and email changes
   * Hashes new password if provided
   * @param id - User ID to update
   * @param dto - Fields to update
   * @returns Updated safe user object
   * @throws Error if user not found or uniqueness constraint violated
   */
  async update(id: number, dto: any): Promise<SafeUser> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new Error(`User ${id} not found`);

    // Sanitize user input to prevent XSS attacks
    const sanitizedDto: any = {};

    if (dto.username) {
      sanitizedDto.username = sanitizeUsername(dto.username);
      const conflictU = await this.userRepo.findOne({
        where: { username: sanitizedDto.username, id: Not(id) as any },
        select: ['id'],
      });
      if (conflictU) throw new Error('Username already exists');
    }

    if (dto.email) {
      sanitizedDto.email = sanitizeEmail(dto.email);
      const conflictE = await this.userRepo.findOne({
        where: { email: sanitizedDto.email, id: Not(id) as any },
        select: ['id'],
      });
      if (conflictE) throw new Error('Email already exists');
    }

    if (dto.displayName) {
      sanitizedDto.displayName = sanitizeDisplayName(dto.displayName);
    }

    // Avatar is controlled by system, so it's safe
    if (dto.avatar) {
      sanitizedDto.avatar = dto.avatar;
    }

    let passwordHash: string | undefined;
    if (dto.password) {
      passwordHash = await hashPassword(dto.password);
    }

    await this.userRepo.update(id, {
      ...sanitizedDto,
      ...(passwordHash ? { password: passwordHash } : {}),
    });

    const updated = await this.userRepo.findOne({ where: { id } });
    if (!updated) throw new Error(`User ${id} not found after update`);
    return toSafe(updated)!;
  }

  /**
   * Deletes a user account from database
   * @param id - User ID to delete
   */
  async remove(id: number): Promise<void> {
    await this.userRepo.delete(id);
  }

  /**
   * Sends a friend request from one user to another
   * Validates both users exist and checks for existing friendship or blocks
   * @param requesterId - ID of user sending request
   * @param addresseeId - ID of user receiving request
   * @returns Created friendship entity
   * @throws Error if users not found, self-friending, or friendship exists
   */
  async sendFriendRequest(requesterId: number, addresseeId: number): Promise<Friendship> {
    const [requester, addressee] = await Promise.all([
      this.userRepo.findOne({ where: { id: requesterId } }),
      this.userRepo.findOne({ where: { id: addresseeId } }),
    ]);

    if (!requester) throw new Error('Requester not found');
    if (!addressee) throw new Error('Addressee not found');
    if (requesterId === addresseeId) throw new Error('Cannot add yourself as friend');

    const existing = await this.friendshipRepo.findOne({
      where: [
        { requesterId, addresseeId },
        { requesterId: addresseeId, addresseeId: requesterId },
      ],
    });

    if (existing) {
      if (existing.status === FriendshipStatus.BLOCKED) {
        throw new Error('Cannot send friend request to this user');
      }
      throw new Error('Friendship already exists or pending');
    }

    const friendship = this.friendshipRepo.create({
      requesterId,
      addresseeId,
      requester,
      addressee,
      status: FriendshipStatus.PENDING,
    });

    return await this.friendshipRepo.save(friendship);
  }

  /**
   * Accepts a pending friend request
   * Validates request exists, is pending, and user is the addressee
   * @param friendshipId - ID of friendship/request to accept
   * @param userId - ID of user accepting (must be addressee)
   * @returns Updated friendship with ACCEPTED status
   * @throws Error if not found, not pending, or wrong user
   */
  async acceptFriendRequest(friendshipId: number, userId: number): Promise<Friendship> {
    const friendship = await this.friendshipRepo.findOne({
      where: { id: friendshipId },
      relations: ['requester', 'addressee'],
    });

    if (!friendship) throw new Error('Friend request not found');
    if (friendship.addresseeId !== userId) {
      throw new Error('You can only accept requests sent to you');
    }
    if (friendship.status !== FriendshipStatus.PENDING) {
      throw new Error('Friend request is not pending');
    }

    friendship.status = FriendshipStatus.ACCEPTED;
    return await this.friendshipRepo.save(friendship);
  }

  /**
   * Rejects and deletes a pending friend request
   * @param friendshipId - ID of request to reject
   * @param userId - ID of user rejecting (must be addressee)
   * @throws Error if not found or wrong user
   */
  async rejectFriendRequest(friendshipId: number, userId: number): Promise<void> {
    const friendship = await this.friendshipRepo.findOne({
      where: { id: friendshipId },
    });

    if (!friendship) throw new Error('Friend request not found');
    if (friendship.addresseeId !== userId) {
      throw new Error('You can only reject requests sent to you');
    }

    await this.friendshipRepo.delete(friendshipId);
  }

  /**
   * Removes an accepted friendship between two users
   * @param userId - ID of user removing friend
   * @param friendId - ID of friend to remove
   * @throws Error if friendship not found
   */
  async removeFriend(userId: number, friendId: number): Promise<void> {
    const friendship = await this.friendshipRepo.findOne({
      where: [
        { requesterId: userId, addresseeId: friendId, status: FriendshipStatus.ACCEPTED },
        { requesterId: friendId, addresseeId: userId, status: FriendshipStatus.ACCEPTED },
      ],
    });

    if (!friendship) throw new Error('Friendship not found');
    await this.friendshipRepo.delete(friendship.id);
  }

  /**
   * Gets list of user's accepted friends
   * Returns friends from both directions of friendship (requester/addressee)
   * @param userId - User ID to get friends for
   * @returns Array of safe user objects representing friends
   */
  async getFriends(userId: number): Promise<SafeUser[]> {
    const friendships = await this.friendshipRepo.find({
      where: [
        { requesterId: userId, status: FriendshipStatus.ACCEPTED },
        { addresseeId: userId, status: FriendshipStatus.ACCEPTED },
      ],
      relations: ['requester', 'addressee'],
    });

    const friends = friendships.map((friendship) => {
      return friendship.requesterId === userId ? friendship.addressee : friendship.requester;
    });

    return friends.map((friend) => toSafe(friend)!);
  }

  /**
   * Gets pending friend requests where user is the addressee
   * @param userId - User ID to get pending requests for
   * @returns Array of friendship entities with requester/addressee loaded
   */
  async getPendingFriendRequests(userId: number): Promise<Friendship[]> {
    return await this.friendshipRepo.find({
      where: { addresseeId: userId, status: FriendshipStatus.PENDING },
      relations: ['requester', 'addressee'],
    });
  }

  /**
   * Gets list of friends who are currently online
   * @param userId - User ID to get online friends for
   * @returns Array of online friend user objects
   */
  async getOnlineFriends(userId: number): Promise<SafeUser[]> {
    const friends = await this.getFriends(userId);
    return friends.filter((friend) => friend.isOnline);
  }

  /**
   * Blocks a user, preventing all interactions
   * Removes any existing friendship before creating block relationship
   * @param userId - ID of user doing the blocking
   * @param blockedUserId - ID of user being blocked
   * @returns Created block relationship (Friendship with BLOCKED status)
   * @throws Error if users not found or already blocked
   */
  async blockUser(userId: number, blockedUserId: number): Promise<Friendship> {
    if (userId === blockedUserId) {
      throw new Error('Cannot block yourself');
    }

    const [blocker, blocked] = await Promise.all([
      this.userRepo.findOne({ where: { id: userId } }),
      this.userRepo.findOne({ where: { id: blockedUserId } }),
    ]);

    if (!blocker) throw new Error('User not found');
    if (!blocked) throw new Error('User to block not found');

    const existingFriendship = await this.friendshipRepo.findOne({
      where: [
        { requesterId: userId, addresseeId: blockedUserId },
        { requesterId: blockedUserId, addresseeId: userId },
      ],
    });

    if (existingFriendship && existingFriendship.status === FriendshipStatus.BLOCKED) {
      if (existingFriendship.requesterId === userId) {
        throw new Error('User already blocked');
      }
    }

    if (existingFriendship) {
      await this.friendshipRepo.delete(existingFriendship.id);
    }

    const blockRelation = this.friendshipRepo.create({
      requesterId: userId,
      addresseeId: blockedUserId,
      requester: blocker,
      addressee: blocked,
      status: FriendshipStatus.BLOCKED,
    });

    return await this.friendshipRepo.save(blockRelation);
  }

  /**
   * Unblocks a previously blocked user
   * @param userId - ID of user removing the block
   * @param blockedUserId - ID of user being unblocked
   * @throws Error if block relationship not found
   */
  async unblockUser(userId: number, blockedUserId: number): Promise<void> {
    const blockRelation = await this.friendshipRepo.findOne({
      where: {
        requesterId: userId,
        addresseeId: blockedUserId,
        status: FriendshipStatus.BLOCKED,
      },
    });

    if (!blockRelation) {
      throw new Error('Block relationship not found');
    }

    await this.friendshipRepo.delete(blockRelation.id);
  }

  /**
   * Gets list of users blocked by the specified user
   * @param userId - User ID to get blocked list for
   * @returns Array of blocked user objects
   */
  async getBlockedUsers(userId: number): Promise<SafeUser[]> {
    const blockRelations = await this.friendshipRepo.find({
      where: {
        requesterId: userId,
        status: FriendshipStatus.BLOCKED,
      },
      relations: ['addressee'],
    });

    return blockRelations.map((relation) => toSafe(relation.addressee)!);
  }

  /**
   * Get list of users who have blocked the current user
   * Used to filter out their content from the user's view
   */
  async getUsersWhoBlockedMe(userId: number): Promise<SafeUser[]> {
    const blockRelations = await this.friendshipRepo.find({
      where: {
        addresseeId: userId,
        status: FriendshipStatus.BLOCKED,
      },
      relations: ['requester'],
    });

    return blockRelations.map((relation) => toSafe(relation.requester)!);
  }

  /**
   * Checks if a user has blocked another user
   * @param userId - ID of potentially blocked user
   * @param potentialBlockerId - ID of user who may have blocked
   * @returns True if blocked, false otherwise
   */
  async isUserBlocked(userId: number, potentialBlockerId: number): Promise<boolean> {
    const blockRelation = await this.friendshipRepo.findOne({
      where: {
        requesterId: potentialBlockerId,
        addresseeId: userId,
        status: FriendshipStatus.BLOCKED,
      },
    });

    return !!blockRelation;
  }

  /**
   * Updates user avatar from uploaded file
   * Deletes old avatar file if exists, saves new avatar path to database
   * @param userId - User ID to update avatar for
   * @param filename - New avatar filename in uploads directory
   * @returns Updated safe user object
   * @throws Error if user not found
   */
  async updateAvatar(userId: number, filename: string): Promise<SafeUser> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    if (user.avatar) {
      const oldAvatarPath = path.join('./uploads/avatars', path.basename(user.avatar));
      if (fs.existsSync(oldAvatarPath)) {
        fs.unlinkSync(oldAvatarPath);
      }
    }

    user.avatar = `/uploads/avatars/${filename}`;
    const updated = await this.userRepo.save(user);
    return toSafe(updated)!;
  }

  /**
   * Removes user avatar, deletes file and clears database field
   * @param userId - User ID to remove avatar for
   * @returns Updated safe user object without avatar
   * @throws Error if user not found
   */
  async removeAvatar(userId: number): Promise<SafeUser> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new Error('User not found');

    if (user.avatar) {
      const avatarPath = path.join('./uploads/avatars', path.basename(user.avatar));
      if (fs.existsSync(avatarPath)) {
        fs.unlinkSync(avatarPath);
      }
    }

    user.avatar = undefined;
    const updated = await this.userRepo.save(user);
    return toSafe(updated)!;
  }

  /**
   * Updates user display name (used in tournaments)
   * Validates uniqueness of display name
   * @param userId - User ID to update
   * @param displayName - New display name
   * @returns Updated safe user object
   * @throws Error if display name already taken
   */
  async updateDisplayName(userId: number, displayName: string): Promise<SafeUser> {
    const existing = await this.userRepo.findOne({
      where: { displayName, id: Not(userId) as any },
    });

    if (existing) {
      throw new Error('Display name already taken');
    }

    await this.userRepo.update(userId, { displayName });
    const updated = await this.userRepo.findOne({ where: { id: userId } });
    return toSafe(updated)!;
  }

  /**
   * Sets user online/offline status and updates last seen timestamp
   * @param userId - User ID to update status for
   * @param isOnline - New online status (true/false)
   */
  async setOnlineStatus(userId: number, isOnline: boolean): Promise<void> {
    const updateData: Partial<User> = {
      isOnline,
      lastSeen: new Date(),
    };
    await this.userRepo.update(userId, updateData);
  }

  /**
   * Retrieves user match history from database
   * Gets matches where user was either player1 or player2, ordered by newest first
   * @param userId - User ID to get match history for
   * @returns Array of match entities with player and tournament relations loaded
   */
  async getMatchHistory(userId: number): Promise<Match[]> {
    const matches = await this.matchRepo.find({
      where: [{ player1: { id: userId } }, { player2: { id: userId } }],
      relations: ['player1', 'player2', 'tournament'],
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return matches;
  }

  /**
   * Calculates and returns user game statistics
   * Computes wins, losses, win rate, total score from database fields
   * @param userId - User ID to get stats for
   * @returns Statistics object with games, scores, and computed metrics
   * @throws Error if user not found
   */
  async getUserStats(userId: number) {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      cache: false,
    });
    if (!user) throw new Error('User not found');

    const wins = user.gamesWon || 0;
    const losses = user.gamesLost || 0;
    const totalScore = user.totalScore || 0;
    const totalGames = wins + losses;
    const winRate = totalGames > 0 ? (wins / totalGames) * 100 : 0;

    return {
      id: user.id,
      username: user.username,
      gamesWon: wins,
      gamesLost: losses,
      totalGames,
      winRate,
      totalScore,
      tournamentsWon: user.tournamentsWon || 0,
      lastUpdated: new Date().toISOString(),
    };
  }

  /**
   * Increments game win/loss counters for two players after match
   * Updates stats atomically using TypeORM increment operations
   * @param winnerId - ID of winning player
   * @param loserId - ID of losing player
   */
  async updateGameStats(winnerId: number, loserId: number): Promise<void> {
    await Promise.all([
      this.userRepo.increment({ id: winnerId }, 'gamesWon', 1),
      this.userRepo.increment({ id: loserId }, 'gamesLost', 1),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  /**
   * Forces refresh of user stats by bypassing cache
   * @param userId - User ID to refresh stats for
   * @returns Fresh statistics object
   */
  async refreshUserStats(userId: number) {
    const freshUser = await this.userRepo.findOne({
      where: { id: userId },
      cache: false,
    });

    if (!freshUser) throw new Error('User not found');
    return this.getUserStats(userId);
  }

  /**
   * Searches users by username or display name with optional filters
   * Excludes current user and blocked users from results
   * @param searchQuery - Search term to match against username/displayName
   * @param currentUserId - Optional ID of current user (for filtering)
   * @returns Array of matching safe user objects (max 20 results)
   */
  async searchUsers(searchQuery: string, currentUserId?: number): Promise<SafeUser[]> {
    const queryBuilder = this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.username',
        'user.email',
        'user.avatar',
        'user.displayName',
        'user.isOnline',
        'user.gamesWon',
        'user.gamesLost',
      ])
      .where('LOWER(user.username) LIKE LOWER(:search)', {
        search: `%${searchQuery}%`,
      })
      .orWhere('LOWER(user.displayName) LIKE LOWER(:search)', {
        search: `%${searchQuery}%`,
      });

    if (currentUserId) {
      queryBuilder.andWhere('user.id != :currentUserId', { currentUserId });
    }

    const users = await queryBuilder.orderBy('user.username', 'ASC').take(20).getMany();

    if (currentUserId) {
      const blockedRelations = await this.friendshipRepo.find({
        where: [
          { requesterId: currentUserId, status: FriendshipStatus.BLOCKED },
          { addresseeId: currentUserId, status: FriendshipStatus.BLOCKED },
        ],
      });

      const blockedUserIds = new Set(
        blockedRelations.map((rel) =>
          rel.requesterId === currentUserId ? rel.addresseeId : rel.requesterId
        )
      );

      return users.filter((user) => !blockedUserIds.has(user.id)).map((user) => toSafe(user)!);
    }

    return users.map((user) => toSafe(user)!);
  }

  /**
   * Sets user's 2FA secret for enabling two-factor authentication
   * @param userId - User ID
   * @param base32 - Base32 encoded 2FA secret
   */
  async setTwoFactorSecret(userId: number, base32: string): Promise<void> {
    await this.userRepo.update(userId, {
      twoFactorSecret: base32,
      lastTwoFaStep: undefined,
    });
  }

  /**
   * Enables two-factor authentication for user
   * @param userId - User ID
   */
  async enableTwoFactor(userId: number): Promise<void> {
    await this.userRepo.update(userId, { twoFactorEnabled: true });
  }

  /**
   * Disables two-factor authentication and clears related data
   * @param userId - User ID
   */
  async disableTwoFactor(userId: number): Promise<void> {
    await this.userRepo.update(userId, {
      twoFactorEnabled: false,
      twoFactorSecret: undefined,
      lastTwoFaStep: undefined,
    });
  }

  /**
   * Sets user online status to true
   * Called when user connects to websocket
   * @param userId - User ID
   */
  async setUserOnline(userId: number): Promise<void> {
    await this.userRepo.update(userId, {
      isOnline: true,
      lastSeen: new Date(),
    });
  }

  /**
   * Sets user online status to false
   * Called when user disconnects from websocket
   * @param userId - User ID
   */
  async setUserOffline(userId: number): Promise<void> {
    await this.userRepo.update(userId, {
      isOnline: false,
      lastSeen: new Date(),
    });
  }
}

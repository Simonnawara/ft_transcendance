/**
 * Chat Service - Handles private messaging between users
 * Manages message storage, conversation retrieval, read status, and user blocking integration
 */

import { Repository } from 'typeorm';
import { ChatMessage, MessageType } from '../models/chat-message.entity';
import { User } from '../models/user.entity';
import { Friendship, FriendshipStatus } from '../models/friendship.entity';
import { AppDataSource } from '../utils/database';
import { sanitizeChatMessage } from '../utils/sanitize';

export class ChatService {
  private messageRepo: Repository<ChatMessage>;
  private userRepo: Repository<User>;
  private friendshipRepo: Repository<Friendship>;

  constructor() {
    this.messageRepo = AppDataSource.getRepository(ChatMessage);
    this.userRepo = AppDataSource.getRepository(User);
    this.friendshipRepo = AppDataSource.getRepository(Friendship);
  }

  /**
   * Sends a private message from one user to another
   * Creates and stores message entity with sender and recipient relations
   * @param senderId - ID of user sending the message
   * @param recipientId - ID of user receiving the message
   * @param content - Message text content
   * @returns Created ChatMessage entity with relations loaded
   * @throws Error if sender or recipient not found
   */
  async sendPrivateMessage(senderId: number, recipientId: number, content: string): Promise<ChatMessage> {
    const [sender, recipient] = await Promise.all([
      this.userRepo.findOne({ where: { id: senderId } }),
      this.userRepo.findOne({ where: { id: recipientId } }),
    ]);

    if (!sender) throw new Error('Sender not found');
    if (!recipient) throw new Error('Recipient not found');

    // Sanitize message content to prevent XSS attacks
    const sanitizedContent = sanitizeChatMessage(content);

    if (!sanitizedContent || sanitizedContent.trim().length === 0) {
      throw new Error('Message content cannot be empty');
    }

    const message = this.messageRepo.create({
      content: sanitizedContent,
      senderId,
      sender,
      recipientId,
      recipient,
      type: MessageType.PRIVATE,
      isRead: false,
    });

    return await this.messageRepo.save(message);
  }

  /**
   * Retrieves conversation history between two users
   * Returns messages in chronological order, limited to last 100 messages
   * @param userId - ID of first user
   * @param otherUserId - ID of second user
   * @returns Array of messages between the two users with relations loaded
   */
  async getConversation(userId: number, otherUserId: number): Promise<ChatMessage[]> {
    return await this.messageRepo.find({
      where: [
        { senderId: userId, recipientId: otherUserId },
        { senderId: otherUserId, recipientId: userId },
      ],
      relations: ['sender', 'recipient'],
      order: { sentAt: 'ASC' },
      take: 100,
    });
  }

  /**
   * Gets list of all conversations for a user with last message and unread count
   * Filters out conversations with blocked users
   * @param userId - User ID to get conversations for
   * @returns Array of conversation objects with user info, last message, and unread count
   */
  async getConversations(userId: number): Promise<any[]> {
    const messages = await this.messageRepo
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.sender', 'sender')
      .leftJoinAndSelect('message.recipient', 'recipient')
      .where('message.senderId = :userId OR message.recipientId = :userId', { userId })
      .andWhere('message.type = :type', { type: MessageType.PRIVATE })
      .orderBy('message.sentAt', 'DESC')
      .getMany();

    const conversationsMap = new Map();

    for (const message of messages) {
      const otherUserId = message.senderId === userId ? message.recipientId : message.senderId;

      if (!conversationsMap.has(otherUserId)) {
        const blocked = await this.isBlocked(userId, otherUserId);
        if (blocked) continue;

        const otherUser = message.senderId === userId ? message.recipient : message.sender;
        const unreadCount = await this.getUnreadCount(userId, otherUserId);

        conversationsMap.set(otherUserId, {
          user: {
            id: otherUser.id,
            username: otherUser.username,
            avatar: otherUser.avatar,
            isOnline: otherUser.isOnline,
          },
          lastMessage: {
            content: message.content,
            sentAt: message.sentAt,
            senderId: message.senderId,
          },
          unreadCount,
        });
      }
    }

    return Array.from(conversationsMap.values());
  }

  /**
   * Counts unread messages from a specific user
   * @param userId - ID of message recipient
   * @param fromUserId - ID of message sender
   * @returns Count of unread messages
   */
  async getUnreadCount(userId: number, fromUserId: number): Promise<number> {
    return await this.messageRepo.count({
      where: {
        recipientId: userId,
        senderId: fromUserId,
        isRead: false,
        type: MessageType.PRIVATE,
      },
    });
  }

  /**
   * Marks specific messages as read by their IDs
   * @param messageIds - Array of message IDs to mark as read
   */
  async markAsRead(messageIds: number[]): Promise<void> {
    await this.messageRepo.update(messageIds, { isRead: true });
  }

  /**
   * Marks all unread messages in a conversation as read
   * Updates all messages from otherUserId to userId
   * @param userId - ID of message recipient marking as read
   * @param otherUserId - ID of message sender
   */
  async markConversationAsRead(userId: number, otherUserId: number): Promise<void> {
    await this.messageRepo
      .createQueryBuilder()
      .update(ChatMessage)
      .set({ isRead: true })
      .where('recipientId = :userId', { userId })
      .andWhere('senderId = :otherUserId', { otherUserId })
      .andWhere('isRead = :isRead', { isRead: false })
      .execute();
  }

  /**
   * Checks if either user has blocked the other
   * Used to filter conversations and prevent blocked users from interacting
   * @param userId1 - First user ID
   * @param userId2 - Second user ID
   * @returns True if either user has blocked the other
   */
  private async isBlocked(userId1: number, userId2: number): Promise<boolean> {
    try {
      const count = await this.friendshipRepo.count({
        where: [
          { requesterId: userId1, addresseeId: userId2, status: FriendshipStatus.BLOCKED },
          { requesterId: userId2, addresseeId: userId1, status: FriendshipStatus.BLOCKED },
        ],
      });
      return count > 0;
    } catch (error) {
      console.error('Error checking block status:', error);
      return false;
    }
  }

  /**
   * Sends a system notification message to a user
   * Used for tournament updates and other automated notifications
   * Creates a permanent "System" user that everyone has in their chat
   * @param recipientId - ID of user receiving the notification
   * @param content - Notification message content
   * @returns Created ChatMessage entity
   */
  async sendSystemNotification(recipientId: number, content: string): Promise<ChatMessage> {
    const recipient = await this.userRepo.findOne({ where: { id: recipientId } });
    if (!recipient) throw new Error('Recipient not found');

    // Find or create the System user
    let systemUser = await this.userRepo.findOne({ where: { username: 'System' } });
    
    if (!systemUser) {
      // Create System user if it doesn't exist
      systemUser = this.userRepo.create({
        username: 'System',
        email: 'system@transcendence.local',
        password: '$2b$10$SYSTEMUSERNOLOGINALLOWED', // Password hash that will never match
        avatar: '/assets/system-avatar.png',
        isOnline: true,
      });
      systemUser = await this.userRepo.save(systemUser);
      console.log(`[CHAT] System user created with ID: ${systemUser.id}`);
    }

    const message = this.messageRepo.create({
      content,
      senderId: systemUser.id,
      sender: systemUser,
      recipientId,
      recipient,
      type: MessageType.PRIVATE,
      isRead: false,
    });

    return await this.messageRepo.save(message);
  }
}

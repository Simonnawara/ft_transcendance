/**
 * Fastify Server - Main application entry point
 * Initializes Fastify with plugins, middleware, routes, and WebSocket support
 */

import 'reflect-metadata';
import './global-crypto';
import Fastify, { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyJwt from '@fastify/jwt';
import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifySocketIO from 'fastify-socket.io';
import { join } from 'path';
import axios from 'axios';
import { initializeDatabase, AppDataSource } from './utils/database';
import { UsersService } from './services/users.service';
import { ChatService } from './services/chat.service';
import { GameService } from './services/game.service';
import { TournamentService } from './services/tournament.service';
import { ChallengeService } from './services/challenge.service';
import { SnakeService } from './services/snake.service';
import { Match } from './models/match.entity';
import { User } from './models/user.entity';
import { authenticate, optionalAuthenticate } from './middleware/auth.middleware';
import {
  generateJwt,
  generateTwoFAToken,
  verifyTwoFAToken,
  comparePassword,
  cookieName,
  cookieOpts,
} from './utils/auth';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';

const server: FastifyInstance = Fastify({
  logger: process.env.NODE_ENV !== 'production',
});

// Service instances
const usersService = new UsersService();
const chatService = new ChatService();
const gameService = new GameService();
const tournamentService = new TournamentService();
const snakeService = new SnakeService();
const challengeService = new ChallengeService();

// In-memory lobby storage (in production, use Redis or database)
interface Lobby {
  id: string;
  lobbyId: string;
  creatorId: number;
  creatorName: string;
  status: 'waiting' | 'in_progress' | 'finished';
  playersCount: number;
  maxPlayers: number;
  createdAt: string;
  gameType?: 'pong' | 'snake';
  host: {
    id: string;
    username: string;
  };
}

const lobbies = new Map<string, Lobby>();

// Clean up old lobbies periodically (older than 10 minutes)
setInterval(() => {
  const now = Date.now();
  lobbies.forEach((lobby, id) => {
    const age = now - new Date(lobby.createdAt).getTime();
    if (age > 10 * 60 * 1000) { // 10 minutes
      lobbies.delete(id);
    }
  });
}, 60000); // Check every minute

/**
 * Registers Fastify plugins for CORS, security, authentication, file uploads, and API documentation
 * Configures each plugin with appropriate settings for the application environment
 */
async function registerPlugins() {
  // CORS
  await server.register(fastifyCors, {
    origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:5173'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });

  // Helmet for security headers with strict CSP
  await server.register(fastifyHelmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // Images: Allow from self, data URIs (for QR codes), and blob URIs
        imgSrc: ["'self'", 'data:', 'blob:', 'https://cdn.intra.42.fr'],
        // Styles: Allow inline styles (needed for React/Vite)
        styleSrc: ["'self'", "'unsafe-inline'"],
        // Scripts: Restrict to self only (no inline scripts, no eval)
        scriptSrc: ["'self'"],
        // WebSocket connections for Socket.IO
        connectSrc: [
          "'self'",
          process.env.CORS_ORIGIN || 'http://localhost:5173',
          'ws://localhost:3000',
          'wss://localhost:3000',
        ],
        // Font sources
        fontSrc: ["'self'", 'data:'],
        // Object/embed sources (disabled for security)
        objectSrc: ["'none'"],
        // Base URI restriction
        baseUri: ["'self'"],
        // Form action restriction
        formAction: ["'self'"],
        // Frame ancestors (prevent clickjacking)
        frameAncestors: ["'none'"],
        // Upgrade insecure requests in production
        ...(process.env.NODE_ENV === 'production' ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    // Additional security headers
    xFrameOptions: { action: 'deny' },
    xContentTypeOptions: 'nosniff',
    xXssProtection: '1; mode=block',
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  // JWT
  await server.register(fastifyJwt, {
    secret: process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'secret',
  });

  // Cookie
  await server.register(fastifyCookie);

  // Multipart for file uploads
  await server.register(fastifyMultipart, {
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB
    },
  });

  // Static files for uploads
  await server.register(fastifyStatic, {
    root: join(__dirname, '..', 'uploads'),
    prefix: '/uploads/',
  });

  // Rate limiting - Configuration plus généreuse pour le développement
  await server.register(fastifyRateLimit, {
    max: 10000, // Très large pour développement
    timeWindow: '15 minutes',
  });

  // Socket.IO for WebSockets
  await server.register(fastifySocketIO, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      credentials: true,
    },
  });

  // Swagger documentation
  if (process.env.NODE_ENV !== 'production') {
    await server.register(fastifySwagger, {
      swagger: {
        info: {
          title: 'Transcendence API',
          description: 'Fastify Backend for ft_transcendence',
          version: '1.0.0',
        },
        securityDefinitions: {
          bearerAuth: {
            type: 'apiKey',
            name: 'Authorization',
            in: 'header',
          },
        },
      },
    });

    await server.register(fastifySwaggerUi, {
      routePrefix: '/api-docs',
    });
  }
}

/**
 * Registers all application routes organized by feature domain
 * Each route group handles specific functionality with proper authentication and validation
 */
async function registerRoutes() {
  // ===== HEALTH CHECK =====
  /**
   * Health check endpoint for monitoring and load balancers
   * Returns 200 OK if server is running
   */
  server.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  // ===== AUTH ROUTES =====
  /**
   * POST /auth/register - Register new user account
   * Creates user with hashed password and returns JWT token in cookie
   */
  server.post('/auth/register', async (request: FastifyRequest<{
    Body: { username: string; email: string; password: string };
  }>, reply: FastifyReply) => {
    try {
      const { username, email, password } = request.body;
      if (!username || !email || !password) {
        return reply.code(400).send({ error: 'username, email and password are required' });
      }

      const user = await usersService.create({ username, email, password });
      const access_token = generateJwt({
        id: user.id,
        username: user.username,
        email: user.email!,
      });

      reply.setCookie(cookieName, access_token, cookieOpts);
      return reply.code(201).send({
        message: 'User registered successfully',
        access_token,
        user,
      });
    } catch (error: any) {
      return reply.code(409).send({ error: error.message });
    }
  });

  /**
   * POST /auth/login - Authenticate user with email and password
   * Checks for 2FA requirement, returns temporary token if enabled, otherwise full access
   */
  server.post('/auth/login', async (request: FastifyRequest<{
    Body: { email?: string; password?: string };
  }>, reply: FastifyReply) => {
    try {
      const { email, password } = request.body;
      if (!email || !password) {
        return reply.code(400).send({ error: 'email and password are required' });
      }

      const user = await usersService.findOneRawByEmail(email);
      if (!user || !user.password) {
        return reply.code(401).send({ error: 'Invalid credentials' });
      }

      const valid = await comparePassword(password, user.password);
      if (!valid) {
        return reply.code(401).send({ error: 'Invalid credentials' });
      }

      // Check 2FA
      if (user.twoFactorEnabled) {
        const twofa_token = generateTwoFAToken({ id: user.id, username: user.username });
        return reply.code(200).send({
          status: '2FA_REQUIRED',
          twofa_token,
          user: {
            id: user.id,
            username: user.username,
            twoFactorEnabled: true,
          },
        });
      }

      const access_token = generateJwt({
        id: user.id,
        username: user.username,
        email: user.email,
      });

      reply.setCookie(cookieName, access_token, cookieOpts);
      const safeUser = await usersService.findOne(user.id);
      return reply.code(200).send({
        message: 'Logged in',
        access_token,
        user: safeUser,
      });
    } catch (error: any) {
      return reply.code(500).send({ error: error.message });
    }
  });

  /**
   * GET /auth/me - Get current authenticated user profile
   * Returns user data from JWT token and database
   */
  server.get('/auth/me', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const userId = (request as any).user.sub;
    const user = await usersService.findOne(userId);
    return user || request.user;
  });

  /**
   * POST /auth/logout - Clear authentication cookie
   * Removes access token cookie to log user out
   */
  server.post('/auth/logout', async (request, reply) => {
    reply.clearCookie(cookieName, { ...cookieOpts, maxAge: undefined });
    reply.setCookie(cookieName, '', { ...cookieOpts, maxAge: 0 });
    return reply.code(204).send();
  });

  // ===== 2FA ROUTES =====
  /**
   * POST /auth/2fa/generate - Generate 2FA QR code for authenticated user
   * Creates TOTP secret and returns QR code for authenticator app setup
   */
  server.post('/auth/2fa/generate', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const userId = (request as any).user.sub;
    const username = (request as any).user.username;

    const secret = speakeasy.generateSecret({
      name: `Transcendence (${username})`,
      length: 32,
    });

    await usersService.setTwoFactorSecret(userId, secret.base32);

    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url!);
    return { secret: secret.base32, qrCode: qrCodeUrl };
  });

  /**
   * POST /auth/2fa/enable - Enable 2FA after verifying initial TOTP code
   * Validates provided code against generated secret before enabling
   */
  server.post('/auth/2fa/enable', {
    preHandler: authenticate,
  }, async (request: FastifyRequest<{ Body: { token: string } }>, reply) => {
    const userId = (request as any).user.sub;
    const { token } = request.body;

    const user = await usersService.findById(userId);
    if (!user || !user.twoFactorSecret) {
      return reply.code(400).send({ error: '2FA not initialized' });
    }

    const verified = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token,
      window: 2,
    });

    if (!verified) {
      return reply.code(401).send({ error: 'Invalid code' });
    }

    await usersService.enableTwoFactor(userId);
    return { message: '2FA enabled successfully' };
  });

  /**
   * POST /auth/2fa/verify-login - Complete 2FA login challenge
   * Exchanges temporary 2FA token + TOTP code for full access token
   */
  server.post('/auth/2fa/verify-login', async (request: FastifyRequest<{
    Body: { twofa_token: string; code: string };
  }>, reply) => {
    try {
      const { twofa_token, code } = request.body;
      const payload = verifyTwoFAToken(twofa_token);

      if (!payload?.need2fa || !payload?.sub) {
        return reply.code(401).send({ error: 'Invalid 2FA token' });
      }

      const user = await usersService.findById(payload.sub);
      if (!user || !user.twoFactorSecret) {
        return reply.code(401).send({ error: 'User not found or 2FA not enabled' });
      }

      const verified = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: 'base32',
        token: code,
        window: 2,
      });

      if (!verified) {
        return reply.code(401).send({ error: 'Invalid 2FA code' });
      }

      const access_token = generateJwt({
        id: user.id,
        username: user.username,
        email: user.email,
      });

      reply.setCookie(cookieName, access_token, cookieOpts);
      return { success: true, access_token };
    } catch (error: any) {
      return reply.code(401).send({ error: error.message });
    }
  });

  /**
   * POST /auth/2fa/disable - Disable 2FA for authenticated user
   * Removes 2FA requirement and clears secret from database
   */
  server.post('/auth/2fa/disable', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const userId = (request as any).user.sub;
    await usersService.disableTwoFactor(userId);
    return { message: '2FA disabled successfully' };
  });

  // ===== 42 OAUTH ROUTES =====
  /**
   * GET /auth/42 - Initiate 42 OAuth flow
   * Redirects user to 42 OAuth authorization page
   */
  server.get('/auth/42', async (request, reply) => {
    const clientId = process.env.FT_CLIENT_ID;
    const redirectUri = process.env.FT_CALLBACK_URL || 'http://localhost:3000/auth/42/callback';
    const state = Math.random().toString(36).substring(7); // Simple state for CSRF protection

    const authUrl = `https://api.intra.42.fr/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&state=${state}`;

    return reply.redirect(authUrl);
  });

  /**
   * GET /auth/42/callback - Handle 42 OAuth callback
   * Exchanges authorization code for access token, fetches user profile, and logs user in
   */
  server.get('/auth/42/callback', async (request: FastifyRequest<{
    Querystring: { code?: string; state?: string; error?: string };
  }>, reply) => {
    try {
      const { code, error } = request.query as any;

      if (error || !code) {
        // Return HTML page with error if frontend redirect fails
        return reply.type('text/html').send(`
          <!DOCTYPE html>
          <html>
          <head><title>Authentication Error</title></head>
          <body style="font-family: Arial; padding: 50px; text-align: center;">
            <h1>⚠️ Authentication Failed</h1>
            <p>OAuth authorization was denied or failed.</p>
            <p><a href="${process.env.FRONTEND_BASE_URL || 'http://localhost:8443'}/login">Return to Login</a></p>
          </body>
          </html>
        `);
      }

      // Exchange code for access token
      const tokenResponse = await axios.post('https://api.intra.42.fr/oauth/token', {
        grant_type: 'authorization_code',
        client_id: process.env.FT_CLIENT_ID,
        client_secret: process.env.FT_CLIENT_SECRET,
        code,
        redirect_uri: process.env.FT_CALLBACK_URL || 'http://localhost:3000/auth/42/callback',
      });

      const accessToken = tokenResponse.data.access_token;

      // Fetch user profile from 42 API
      const profileResponse = await axios.get('https://api.intra.42.fr/v2/me', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      const profile = profileResponse.data;

      // Find or create user
      const user = await usersService.findOrCreate({
        username: profile.login,
        email: profile.email,
      });

      // Generate JWT
      const jwt_token = generateJwt({
        id: user.id,
        username: user.username,
        email: user.email!,
      });

      // Set cookie
      reply.setCookie(cookieName, jwt_token, cookieOpts);

      // Return success page with auto-redirect
      const frontendUrl = process.env.FRONTEND_BASE_URL || 'http://localhost:8443';
      // Escape user.username to prevent XSS attacks
      const escapeHtml = (text: string) => {
        const map: Record<string, string> = {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#x27;',
        };
        return text.replace(/[&<>"']/g, (char) => map[char]);
      };
      const safeUsername = escapeHtml(user.username);

      return reply.type('text/html').send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Authentication Success</title>
          <meta http-equiv="refresh" content="2;url=${frontendUrl}">
        </head>
        <body style="font-family: Arial; padding: 50px; text-align: center;">
          <h1>Authentication Successful!</h1>
          <p>Welcome, ${safeUsername}!</p>
          <p>Redirecting to application...</p>
          <p>If not redirected, <a href="${frontendUrl}">click here</a></p>
          <script>
            // Store token and redirect
            setTimeout(function() { window.location.href = '${frontendUrl}'; }, 1000);
          </script>
        </body>
        </html>
      `);
    } catch (error: any) {
      console.error('42 OAuth error:', error.response?.data || error.message);
      const frontendUrl = process.env.FRONTEND_BASE_URL || 'http://localhost:8443';
      // Escape error message to prevent XSS attacks
      const escapeHtml = (text: string) => {
        const map: Record<string, string> = {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#x27;',
        };
        return text.replace(/[&<>"']/g, (char) => map[char]);
      };
      const safeErrorMessage = escapeHtml(error.message || 'An error occurred during authentication');

      return reply.type('text/html').send(`
        <!DOCTYPE html>
        <html>
        <head><title>Authentication Error</title></head>
        <body style="font-family: Arial; padding: 50px; text-align: center;">
          <h1>⚠️ Authentication Error</h1>
          <p>${safeErrorMessage}</p>
          <p><a href="${frontendUrl}/login">Return to Login</a></p>
        </body>
        </html>
      `);
    }
  });

  // ===== USER ROUTES =====
  /**
   * GET /users - List all users (authenticated)
   * Returns array of user profiles with public information
   */
  server.get('/users', {
    preHandler: authenticate,
  }, async () => {
    return await usersService.findAll();
  });

  /**
   * GET /users/me - Get current user's full profile
   * Returns authenticated user's complete profile data
   */
  server.get('/users/me', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.findOne((request as any).user.sub);
  });

  /**
   * GET /users/search - Search users by username or display name
   * Filters results to exclude current user and blocked users
   */
  server.get<{ Querystring: { q: string } }>('/users/search', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const { q } = (request.query as any);
    if (!q || q.length < 2) {
      return reply.code(400).send({ error: 'Search query must be at least 2 characters' });
    }
    return await usersService.searchUsers(q, (request as any).user.sub);
  });

  /**
   * GET /users/:id - Get user profile by ID
   * Returns public profile, checks for blocking relationship
   */
  server.get<{ Params: { id: string } }>('/users/:id', {
    preHandler: optionalAuthenticate,
  }, async (request: FastifyRequest, reply) => {
    const id = parseInt((request.params as any).id);
    const currentUserId = (request as any).user?.sub;

    if (currentUserId) {
      const isBlocked = await usersService.isUserBlocked(currentUserId, id);
      if (isBlocked) {
        return reply.code(403).send({ error: 'This user is not available' });
      }
    }

    return await usersService.findOne(id);
  });

  /**
   * PUT /users/:id - Update user profile
   * Allows user to update their own profile information
   */
  server.put<{ Params: { id: string }; Body: any }>('/users/:id', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const id = parseInt((request.params as any).id);
    if ((request as any).user.sub !== id) {
      return reply.code(403).send({ error: 'You can only update your own profile' });
    }
    try {
      return await usersService.update(id, request.body);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * DELETE /users/:id - Delete user account
   * Allows user to delete their own account only
   */
  server.delete<{ Params: { id: string } }>('/users/:id', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const id = parseInt((request.params as any).id);
    if ((request as any).user.sub !== id) {
      return reply.code(403).send({ error: 'You can only delete your own profile' });
    }
    await usersService.remove(id);
    return { message: 'User deleted successfully' };
  });

  // ===== FRIEND ROUTES =====
  /**
   * POST /users/friends/request - Send friend request
   * Creates pending friendship between requester and addressee
   */
  server.post<{ Body: { addresseeId: number } }>('/users/friends/request', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    try {
      const friendship = await usersService.sendFriendRequest(
        (request as any).user.sub,
        (request.body as any).addresseeId
      );
      return reply.code(201).send(friendship);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * PATCH /users/friends/requests/:requestId - Accept or reject friend request
   * Updates friendship status based on accept boolean in body
   */
  server.patch<{ Params: { requestId: string }; Body: { accept: boolean } }>('/users/friends/requests/:requestId', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const requestId = parseInt((request.params as any).requestId);
    try {
      if ((request.body as any).accept) {
        const friendship = await usersService.acceptFriendRequest(requestId, (request as any).user.sub);
        return friendship;
      } else {
        await usersService.rejectFriendRequest(requestId, (request as any).user.sub);
        return { message: 'Friend request rejected' };
      }
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /users/me/friends - Get current user's friends list
   * Returns array of accepted friend user objects
   */
  server.get('/users/me/friends', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.getFriends((request as any).user.sub);
  });

  /**
   * GET /users/:id/friends - Get public friends list for user
   * Returns array of user's friends (public endpoint)
   */
  server.get<{ Params: { id: string } }>('/users/:id/friends', async (request) => {
    const id = parseInt((request.params as any).id);
    return await usersService.getFriends(id);
  });

  /**
   * GET /users/me/friends/requests - Get pending friend requests
   * Returns requests where current user is addressee
   */
  server.get('/users/me/friends/requests', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.getPendingFriendRequests((request as any).user.sub);
  });

  /**
   * GET /users/me/friends/online - Get online friends
   * Returns friends currently marked as online
   */
  server.get('/users/me/friends/online', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.getOnlineFriends((request as any).user.sub);
  });

  /**
   * DELETE /users/friends/:friendId - Remove friend
   * Deletes accepted friendship between users
   */
  server.delete<{ Params: { friendId: string } }>('/users/friends/:friendId', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const friendId = parseInt((request.params as any).friendId);
    try {
      await usersService.removeFriend((request as any).user.sub, friendId);
      return { message: 'Friend removed successfully' };
    } catch (error: any) {
      return reply.code(404).send({ error: error.message });
    }
  });

  // ===== BLOCKING ROUTES =====
  /**
   * POST /users/friends/:userId/block - Block a user
   * Creates block relationship, prevents all interactions
   */
  server.post<{ Params: { userId: string } }>('/users/friends/:userId/block', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const userId = parseInt((request.params as any).userId);
    try {
      await usersService.blockUser((request as any).user.sub, userId);
      return reply.code(201).send({ message: 'User blocked successfully' });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * DELETE /users/friends/:userId/block - Unblock a user
   * Removes block relationship
   */
  server.delete<{ Params: { userId: string } }>('/users/friends/:userId/block', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    const userId = parseInt((request.params as any).userId);
    try {
      await usersService.unblockUser((request as any).user.sub, userId);
      return { message: 'User unblocked successfully' };
    } catch (error: any) {
      return reply.code(404).send({ error: error.message });
    }
  });

  /**
   * GET /users/me/blocked - Get list of blocked users
   * Returns users blocked by current user
   */
  server.get('/users/me/blocked', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.getBlockedUsers((request as any).user.sub);
  });

  // ===== USER STATS ROUTES =====
  /**
   * GET /users/me/stats - Get current user's game statistics
   * Returns wins, losses, win rate, and score totals
   */
  server.get('/users/me/stats', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.getUserStats((request as any).user.sub);
  });

  /**
   * GET /users/:id/stats - Get user's game statistics by ID
   * Public endpoint for viewing any user's stats
   */
  server.get<{ Params: { id: string } }>('/users/:id/stats', async (request) => {
    const id = parseInt((request.params as any).id);
    return await usersService.getUserStats(id);
  });

  /**
   * GET /users/me/matches - Get current user's match history
   * Returns recent matches with player and result details
   */
  server.get('/users/me/matches', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await usersService.getMatchHistory((request as any).user.sub);
  });

  /**
   * GET /users/:id/matches - Get user's match history by ID
   * Public endpoint for viewing match history
   */
  server.get<{ Params: { id: string } }>('/users/:id/matches', async (request) => {
    const id = parseInt((request.params as any).id);
    return await usersService.getMatchHistory(id);
  });

  // ===== CHAT ROUTES =====
  /**
   * GET /chat/conversations - Get all conversations for current user
   * Returns list with last message and unread count for each
   */
  server.get('/chat/conversations', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    return await chatService.getConversations((request as any).user.sub);
  });

  /**
   * GET /chat/conversations/:userId - Get conversation with specific user
   * Returns message history between current user and specified user
   */
  server.get<{ Params: { userId: string } }>('/chat/conversations/:userId', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const otherUserId = parseInt((request.params as any).userId);
    return await chatService.getConversation((request as any).user.sub, otherUserId);
  });

  /**
   * POST /chat/conversations/:userId/read - Mark conversation as read
   * Marks all messages from specified user as read
   */
  server.post<{ Params: { userId: string } }>('/chat/conversations/:userId/read', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const otherUserId = parseInt((request.params as any).userId);
    await chatService.markConversationAsRead((request as any).user.sub, otherUserId);
    return { message: 'Conversation marked as read' };
  });

  /**
   * POST /chat/test-notification - Send a test system notification (dev only)
   * For testing the system notification feature
   */
  server.post('/chat/test-notification', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const userId = (request as any).user.sub;
    await chatService.sendSystemNotification(
      userId,
      '🔔 Ceci est une notification de test du système. Bienvenue sur ft_transcendence !'
    );
    return { message: 'Test notification sent' };
  });

  // ===== GAME/MATCH ROUTES =====
  /**
   * GET /game/matches - Get all matches, optionally filtered by status
   * Returns match list with player information
   */
  server.get<{ Querystring: { status?: string } }>('/game/matches', async (request) => {
    return await gameService.findAllMatches((request.query as any).status);
  });

  /**
   * GET /game/matches/:id - Get specific match by ID
   * Returns match details with players and scores
   */
  server.get<{ Params: { id: string } }>('/game/matches/:id', async (request, reply) => {
    try {
      const id = parseInt((request.params as any).id);
      return await gameService.findOneMatch(id);
    } catch (error: any) {
      return reply.code(404).send({ error: error.message });
    }
  });

  /**
   * POST /game/matches - Create new match
   * Initializes match record for two players
   */
  server.post<{ Body: { player1Id: number; player2Id: number } }>('/game/matches', {
    preHandler: authenticate,
  }, async (request) => {
    return await gameService.createMatch(request.body);
  });

  /**
   * POST /game/matches/:id/finish - Complete a match with final scores
   * Updates match status, determines winner, updates player stats
   */
  server.post<{
    Params: { id: string };
    Body: { scorePlayer1: number; scorePlayer2: number; winnerId?: number; duration?: number };
  }>('/game/matches/:id/finish', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const id = parseInt((request.params as any).id);
      return await gameService.finishMatch(id, request.body);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /games/ai-match - Create a match against AI opponent
   * Returns a game ID for starting an AI match without database persistence
   */
  server.post<{ Body: { difficulty?: string } }>('/games/ai-match', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    try {
      const userId = (request as any).user.sub;
      const username = (request as any).user.username;
      const { difficulty = 'medium' } = request.body as any;

      // Generate a unique game ID for AI match (no database record needed initially)
      const gameId = `ai_${difficulty}_${userId}_${Date.now()}`;

      return reply.code(201).send({
        gameId,
        player1Id: userId,
        player1Name: username,
        aiOpponent: `AI_${difficulty.toUpperCase()}`,
        difficulty,
        message: 'AI match created successfully',
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  // ===== SNAKE GAME ROUTES =====
  /**
   * POST /games/snake-match - Create a new Snake game
   * Returns a game ID and creates a database record for the match
   */
  server.post('/games/snake-match', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    try {
      const userId = (request as any).user.sub;
      const username = (request as any).user.username;

      // Generate a unique game ID for Snake match
      const gameId = `snake_${userId}_${Date.now()}`;

      // Create match record in database
      const match = await snakeService.createSnakeMatch(userId, gameId);

      return reply.code(201).send({
        gameId,
        matchId: match.id,
        playerId: userId,
        playerName: username,
        message: 'Snake match created successfully',
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /games/snake-stats - Get user's Snake game statistics
   * Returns high score, games played, total score, and average score
   */
  server.get('/games/snake-stats', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    try {
      const userId = (request as any).user.sub;
      const stats = await snakeService.getUserSnakeStats(userId);
      return reply.send(stats);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /games/snake/:gameId/finish - Finish a Snake game and save score
   * Updates match with final score and duration
   */
  server.post<{
    Params: { gameId: string };
    Body: { score: number; duration: number };
  }>('/games/snake/:gameId/finish', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    try {
      const { gameId } = request.params as any;
      const { score, duration } = request.body as any;

      const match = await snakeService.finishSnakeMatch(gameId, score, duration);

      return reply.send({
        matchId: match.id,
        score: match.player1Score,
        duration: match.duration,
        message: 'Snake match finished successfully',
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /matches/by-gameid/:gameId - Get match details by gameId
   * Returns match with player information for quick matches
   */
  server.get<{ Params: { gameId: string } }>('/matches/by-gameid/:gameId', async (request, reply) => {
    try {
      const { gameId } = request.params as any;

      const matchRepo = AppDataSource.getRepository(Match);
      const match = await matchRepo.findOne({
        where: { gameId: gameId },
        relations: ['player1', 'player2'],
        select: {
          player1: { id: true, username: true, displayName: true, avatar: true },
          player2: { id: true, username: true, displayName: true, avatar: true },
        },
      });

      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }

      return reply.send(match);
    } catch (error: any) {
      return reply.code(500).send({ error: error.message });
    }
  });

  /**
   * GET /matches/:id - Get match by ID
   * Retrieves a match by its numeric ID (used for challenge matches)
   */
  server.get<{ Params: { id: string } }>('/matches/:id', async (request, reply) => {
    try {
      const matchId = parseInt(request.params.id);

      if (isNaN(matchId)) {
        return reply.code(400).send({ error: 'Invalid match ID' });
      }

      const matchRepo = AppDataSource.getRepository(Match);
      const match = await matchRepo.findOne({
        where: { id: matchId },
        relations: ['player1', 'player2'],
        select: {
          player1: { id: true, username: true, displayName: true, avatar: true },
          player2: { id: true, username: true, displayName: true, avatar: true },
        },
      });

      if (!match) {
        return reply.code(404).send({ error: 'Match not found' });
      }

      return reply.send(match);
    } catch (error: any) {
      server.log.error(error);
      return reply.code(500).send({ error: error.message });
    }
  });

  // ===== LOBBY ROUTES =====
  /**
   * POST /games/lobbys - Create a new game lobby for quick match
   * Creates a Match in database with waiting status and one player
   * Returns gameId to redirect user directly to game page
   * Body: { gameType?: 'pong' | 'snake' } - defaults to 'pong'
   */
  server.post('/games/lobbys', {
    preHandler: authenticate,
  }, async (request: FastifyRequest, reply) => {
    try {
      const userId = (request as any).user.sub;
      const username = (request as any).user.username;
      const body = request.body as any;
      const gameType = body?.gameType || 'pong'; // Default to pong

      // Validate gameType
      if (gameType !== 'pong' && gameType !== 'snake') {
        return reply.code(400).send({ error: 'Invalid game type. Must be "pong" or "snake"' });
      }

      // Generate unique game ID
      const gameId = `quick_${userId}_${Date.now()}`;

      // Create Match in database with only player1 (player2 will join later)
      const match = await gameService.createMatch({
        player1Id: userId,
        player2Id: null as any, // player2 will join later
      });

      // Store gameId and gameType in match for future reference
      await AppDataSource.getRepository(Match).update(match.id, {
        gameId: gameId,
        gameType: gameType,
        status: 'pending', // waiting for player2
      });

      // Also store in memory lobbies for backwards compatibility
      const lobby: Lobby = {
        id: gameId,
        lobbyId: gameId,
        creatorId: userId,
        creatorName: username,
        status: 'waiting',
        playersCount: 1,
        maxPlayers: 2,
        createdAt: new Date().toISOString(),
        host: {
          id: String(userId),
          username: username,
        },
      };
      lobbies.set(gameId, lobby);

      return reply.code(201).send({
        id: gameId,
        gameId: gameId,
        matchId: match.id,
        gameType: gameType,
        status: 'waiting',
        message: 'Game created, waiting for opponent',
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /games/lobbys - Get list of active lobbies
   * Returns available lobbies from database (matches with pending status and no player2)
   * Only shows matches created in the last 10 minutes
   * Filters out lobbies from blocked users
   */
  server.get('/games/lobbys', {
    preHandler: optionalAuthenticate,
  }, async (request, reply) => {
    try {
      const matchRepo = AppDataSource.getRepository(Match);

      // Get matches from database that are waiting for player2
      const waitingMatches = await matchRepo.find({
        where: { status: 'pending', player2: null as any },
        relations: ['player1'],
        select: {
          player1: { id: true, username: true, avatar: true },
        },
        order: { createdAt: 'DESC' },
      });

      // Filter matches created in the last 10 minutes AND exclude tournament matches
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      let recentMatches = waitingMatches.filter(match =>
        new Date(match.createdAt) > tenMinutesAgo &&
        match.gameId &&
        !match.gameId.startsWith('tournament_')
      );

      // Filter out matches from blocked users (if user is authenticated)
      const currentUserId = (request as any).user?.sub;
      if (currentUserId) {
        const blockedUsers = await usersService.getBlockedUsers(currentUserId);
        const blockedUserIds = blockedUsers.map((u: any) => u.id);

        // Also get users who blocked current user
        const usersWhoBlockedMe = await usersService.getUsersWhoBlockedMe(currentUserId);
        const usersWhoBlockedMeIds = usersWhoBlockedMe.map((u: any) => u.id);

        const allBlockedIds = [...blockedUserIds, ...usersWhoBlockedMeIds];

        recentMatches = recentMatches.filter(match =>
          !allBlockedIds.includes(match.player1.id)
        );
      }

      // Format as lobbies for frontend
      const activeLobbies = recentMatches.map(match => ({
        id: match.gameId,
        lobbyId: match.gameId,
        creatorId: match.player1.id,
        creatorName: match.player1.username,
        status: 'waiting' as const,
        playersCount: 1,
        maxPlayers: 2,
        gameType: match.gameType || 'pong',
        createdAt: match.createdAt.toISOString(),
        host: {
          id: String(match.player1.id),
          username: match.player1.username,
        },
      }));

      return reply.send(activeLobbies);
    } catch (error: any) {
      console.error('[LOBBYS] Error fetching lobbies:', error);
      return reply.code(500).send({ error: error.message });
    }
  });

  /**
   * POST /games/lobbys/:lobbyId/join - Join an existing lobby
   * Adds player2 to the Match in database and updates status to active
   */
  server.post<{ Params: { lobbyId: string } }>('/games/lobbys/:lobbyId/join', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const { lobbyId } = request.params as any;
      const gameId = lobbyId; // lobbyId IS the gameId now
      const userId = (request as any).user.sub;
      const username = (request as any).user.username;

      // Find the match in database by gameId
      const matchRepo = AppDataSource.getRepository(Match);
      const match = await matchRepo.findOne({
        where: { gameId: gameId },
        relations: ['player1', 'player2'], // Load both players to check properly
      });

      console.log('[MATCHMAKING JOIN] Found match:', {
        id: match?.id,
        gameId: match?.gameId,
        status: match?.status,
        player1: match?.player1?.username,
        player2: match?.player2?.username,
        hasPlayer2: match?.player2 !== null && match?.player2 !== undefined,
      });

      if (!match) {
        return reply.code(404).send({ error: 'Game not found' });
      }

      if (match.status !== 'pending') {
        return reply.code(400).send({ error: 'Game is not available' });
      }

      // Check if player2 exists
      if (match.player2 !== null && match.player2 !== undefined) {
        console.log('[MATCHMAKING JOIN] ERROR: player2 already exists:', match.player2);
        return reply.code(400).send({ error: 'Game is already full' });
      }

      if (match.player1.id === userId) {
        return reply.code(400).send({ error: 'Cannot join your own game' });
      }

      // Add player2 to the match
      await matchRepo.update(match.id, {
        player2: { id: userId } as any,
        status: 'active', // Now ready to start
      });

      // Update in-memory lobby for backwards compatibility
      const lobby = lobbies.get(gameId);
      if (lobby) {
        lobby.playersCount = 2;
        lobby.status = 'in_progress';
      }

      return reply.code(200).send({
        lobbyId: gameId,
        gameId: gameId,
        matchId: match.id,
        playerId: userId,
        playerName: username,
        message: 'Successfully joined game',
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  // ===== TOURNAMENT ROUTES =====
  /**
   * GET /tournaments - Get list of tournaments with optional filters
   * Returns public tournaments, can filter by status
   */
  server.get<{ Querystring: { status?: string; limit?: number; offset?: number } }>('/tournaments', {
    preHandler: optionalAuthenticate,
  }, async (request, reply) => {
    try {
      const { status, limit, offset } = request.query as any;
      const result = await tournamentService.findAll({
        status,
        isPublic: true,
        limit: limit ? parseInt(limit) : undefined,
        offset: offset ? parseInt(offset) : undefined,
      });
      return reply.send(result);
    } catch (error: any) {
      return reply.code(500).send({ error: error.message });
    }
  });

  /**
   * GET /tournaments/my-tournaments - Get tournaments where user is participant
   * Returns user's tournaments with optional status filter
   */
  server.get<{ Querystring: { status?: string; limit?: number } }>('/tournaments/my-tournaments', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const { status, limit } = request.query as any;
      const result = await tournamentService.findMyTournaments(userId, {
        status,
        limit: limit ? parseInt(limit) : undefined,
      });
      return reply.send(result);
    } catch (error: any) {
      return reply.code(500).send({ error: error.message });
    }
  });

  /**
   * GET /tournaments/:id - Get tournament by ID with full details
   * Returns tournament with participants, matches, and bracket info
   */
  server.get<{ Params: { id: string } }>('/tournaments/:id', {
    preHandler: optionalAuthenticate,
  }, async (request, reply) => {
    try {
      const id = parseInt((request.params as any).id);
      const tournament = await tournamentService.findOne(id);
      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(404).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments - Create new tournament
   * Creates a tournament with provided configuration
   */
  server.post<{
    Body: {
      name: string;
      description?: string;
      maxParticipants: number;
      startDate?: string;
      isPublic?: boolean;
    };
  }>('/tournaments', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const { name, description, maxParticipants, startDate, isPublic } = request.body;

      if (!name || !maxParticipants) {
        return reply.code(400).send({ error: 'Name and maxParticipants are required' });
      }

      const tournament = await tournamentService.create(userId, {
        name,
        description,
        maxParticipants,
        startDate: startDate ? new Date(startDate) : undefined,
        isPublic,
      });

      return reply.code(201).send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * PUT /tournaments/:id - Update tournament details
   * Allows creator to update tournament info before it starts
   */
  server.put<{
    Params: { id: string };
    Body: {
      name?: string;
      description?: string;
      startDate?: string;
    };
  }>('/tournaments/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const { name, description, startDate } = request.body;

      const tournament = await tournamentService.update(id, userId, {
        name,
        description,
        startDate: startDate ? new Date(startDate) : undefined,
      });

      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * PATCH /tournaments/:id - Update tournament details (alias for PUT)
   * Allows creator to update tournament info before it starts
   */
  server.patch<{
    Params: { id: string };
    Body: {
      name?: string;
      description?: string;
      startDate?: string;
    };
  }>('/tournaments/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const { name, description, startDate } = request.body;

      const tournament = await tournamentService.update(id, userId, {
        name,
        description,
        startDate: startDate ? new Date(startDate) : undefined,
      });

      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * DELETE /tournaments/:id - Delete tournament
   * Allows creator to delete tournament (only if not started)
   */
  server.delete<{ Params: { id: string } }>('/tournaments/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);

      await tournamentService.delete(id, userId);
      return reply.code(204).send();
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments/:id/join - Join a tournament
   * Adds authenticated user as participant
   */
  server.post<{ Params: { id: string } }>('/tournaments/:id/join', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const tournament = await tournamentService.addParticipant(id, userId);
      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * DELETE /tournaments/:id/leave - Leave a tournament
   * Removes authenticated user from participants
   */
  server.delete<{ Params: { id: string } }>('/tournaments/:id/leave', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const tournament = await tournamentService.removeParticipant(id, userId);
      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments/:id/start - Start the tournament
   * Generates bracket and begins tournament (creator only)
   */
  server.post<{ Params: { id: string } }>('/tournaments/:id/start', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const tournament = await tournamentService.start(id, userId);
      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments/:id/cancel - Cancel the tournament
   * Cancels tournament before completion (creator only)
   */
  server.post<{ Params: { id: string } }>('/tournaments/:id/cancel', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const tournament = await tournamentService.cancel(id, userId);
      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments/:id/regenerate-brackets - Regenerate tournament brackets
   * Deletes all existing matches and regenerates the bracket (creator only)
   */
  server.post<{ Params: { id: string } }>('/tournaments/:id/regenerate-brackets', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const id = parseInt((request.params as any).id);
      const tournament = await tournamentService.regenerateBrackets(id, userId);
      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments/:tournamentId/matches/:matchId/start - Start a tournament match
   * Initiates a game for a tournament match
   */
  server.post<{
    Params: { tournamentId: string; matchId: string };
  }>('/tournaments/:tournamentId/matches/:matchId/start', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const tournamentId = parseInt((request.params as any).tournamentId);
      const matchId = parseInt((request.params as any).matchId);

      const result = await tournamentService.startMatch(tournamentId, matchId, userId);
      return reply.send(result);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * POST /tournaments/:tournamentId/matches/:matchId/result - Update match result
   * Records winner and score for a tournament match
   */
  server.post<{
    Params: { tournamentId: string; matchId: string };
    Body: { winnerId: number; score1: number; score2: number };
  }>('/tournaments/:tournamentId/matches/:matchId/result', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const tournamentId = parseInt((request.params as any).tournamentId);
      const matchId = parseInt((request.params as any).matchId);
      const { winnerId, score1, score2 } = request.body;

      if (!winnerId || score1 === undefined || score2 === undefined) {
        return reply.code(400).send({ error: 'winnerId, score1, and score2 are required' });
      }

      const tournament = await tournamentService.updateMatchResult(tournamentId, matchId, {
        winnerId,
        score1,
        score2,
      });

      return reply.send(tournament);
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });

  // ===== CHALLENGE ROUTES =====
  /**
   * POST /challenges - Create a new challenge
   * Send a challenge to another user
   */
  server.post<{
    Body: { challengedId: number; message?: string };
  }>('/challenges', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const { challengedId, message } = request.body;
      const challengerId = (request as any).user.sub;

      console.log(`[CHALLENGE] Creating challenge: challengerId=${challengerId}, challengedId=${challengedId}`);

      const result = await challengeService.createChallenge(challengerId, challengedId, message);

      console.log(`[CHALLENGE] Challenge created successfully: challengeId=${result.challenge.id}, gameId=${result.gameId}`);

      return reply.code(201).send({
        message: 'Challenge sent successfully',
        challenge: result.challenge,
        gameId: result.gameId,
      });
    } catch (error: any) {
      console.error(`[CHALLENGE] Error creating challenge:`, error.message);
      server.log.error(error);
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /challenges/received - Get received challenges
   * Get all challenges received by the authenticated user
   */
  server.get<{
    Querystring: { status?: string };
  }>('/challenges/received', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const { status } = request.query;

      const challenges = await challengeService.getReceivedChallenges(
        userId,
        status as any
      );

      return reply.send(challenges);
    } catch (error: any) {
      server.log.error(error);
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /challenges/sent - Get sent challenges
   * Get all challenges sent by the authenticated user
   */
  server.get<{
    Querystring: { status?: string };
  }>('/challenges/sent', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;
      const { status } = request.query;

      const challenges = await challengeService.getSentChallenges(
        userId,
        status as any
      );

      return reply.send(challenges);
    } catch (error: any) {
      server.log.error(error);
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * GET /challenges/history - Get challenge history
   * Get complete challenge history for the authenticated user
   */
  server.get('/challenges/history', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const userId = (request as any).user.sub;

      const challenges = await challengeService.getChallengeHistory(userId);

      return reply.send(challenges);
    } catch (error: any) {
      server.log.error(error);
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * PATCH /challenges/:id/respond - Respond to a challenge
   * Accept or decline a challenge
   */
  server.patch<{
    Params: { id: string };
    Body: { accept: boolean };
  }>('/challenges/:id/respond', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const challengeId = parseInt(request.params.id);
      const userId = (request as any).user.sub;
      const { accept } = request.body;

      const result = await challengeService.respondToChallenge(challengeId, userId, accept);

      return reply.send({
        message: accept ? 'Challenge accepted' : 'Challenge declined',
        challenge: result.challenge,
        gameId: result.gameId,
      });
    } catch (error: any) {
      server.log.error(error);
      return reply.code(400).send({ error: error.message });
    }
  });

  /**
   * DELETE /challenges/:id - Cancel a challenge
   * Cancel a pending challenge (only by the challenger)
   */
  server.delete<{
    Params: { id: string };
  }>('/challenges/:id', {
    preHandler: authenticate,
  }, async (request, reply) => {
    try {
      const challengeId = parseInt(request.params.id);
      const userId = (request as any).user.sub;

      const challenge = await challengeService.cancelChallenge(challengeId, userId);

      return reply.send({
        message: 'Challenge cancelled successfully',
        challenge,
      });
    } catch (error: any) {
      server.log.error(error);
      return reply.code(400).send({ error: error.message });
    }
  }); // close server.delete()
} // End registerRoutes

/**
 * Initializes and starts the Fastify server
 * Connects to database, registers plugins/routes, and begins listening on configured port
 */
async function start() {
  try {
    // Initialize database
    await initializeDatabase();

    // Register plugins
    await registerPlugins();

    // Register routes
    await registerRoutes();

    // Setup WebSocket namespaces
    setupWebSockets();

    // Start server
    const port = parseInt(process.env.PORT || '3000', 10);
    await server.listen({ port, host: '0.0.0.0' });

    console.log(`🚀 Server running at http://localhost:${port}`);
    if (process.env.NODE_ENV !== 'production') {
      console.log(`📚 API Documentation: http://localhost:${port}/api-docs`);
    }
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

/**
 * Configures Socket.IO namespaces for real-time features
 * Sets up game and chat WebSocket handlers for client connections
 */
function setupWebSockets() {
  const io = (server as any).io;

  // Game namespace
  const gameNs = io.of('/game');

  // Stocker les parties actives
  const activeGames = new Map<string, {
    gameId: string;
    players: Map<string, { socketId: string; userId: number; username: string; role: 'player1' | 'player2' }>;
    spectators: Set<string>;
    gameState: any;
    tournamentId?: number;
    matchId?: number;
    gameLoopId?: NodeJS.Timeout;
  }>();

  // Game physics functions
  const updateGamePhysics = (game: any) => {
    const { ball, paddles, score } = game.gameState;
    const canvasWidth = 800;
    const canvasHeight = 400; // CORRECTION: était 600
    const paddleWidth = 16;
    const paddleHeight = 80;
    const ballSize = 16;

    // Update ball position
    ball.x += ball.dx;
    ball.y += ball.dy;

    // Collision with top and bottom
    if (ball.y <= 0 || ball.y >= canvasHeight - ballSize) {
      ball.dy = -ball.dy;
    }

    // Collision with paddles
    // Player 1 (left)
    if (
      ball.x <= paddleWidth &&
      ball.y + ballSize >= paddles.player1.y &&
      ball.y <= paddles.player1.y + paddleHeight
    ) {
      ball.dx = Math.abs(ball.dx);
      ball.x = paddleWidth;
    }

    // Player 2 (right)
    if (
      ball.x + ballSize >= canvasWidth - paddleWidth &&
      ball.y + ballSize >= paddles.player2.y &&
      ball.y <= paddles.player2.y + paddleHeight
    ) {
      ball.dx = -Math.abs(ball.dx);
      ball.x = canvasWidth - paddleWidth - ballSize;
    }

    // Scoring
    if (ball.x + ballSize < 0) {
      score.player2++;
      console.log(`[GAME WS] GOAL! Player2 scored. New score: ${score.player1} - ${score.player2}`);
      resetBall(ball, canvasWidth, canvasHeight);
    } else if (ball.x > canvasWidth) {
      score.player1++;
      console.log(`[GAME WS] GOAL! Player1 scored. New score: ${score.player1} - ${score.player2}`);
      resetBall(ball, canvasWidth, canvasHeight);
    }
  };

  const resetBall = (ball: any, canvasWidth: number, canvasHeight: number) => {
    ball.x = canvasWidth / 2;
    ball.y = canvasHeight / 2;
    ball.dx = -(ball.dx * 1.05);
    ball.dy = Math.random() > 0.5 ? 5 : -5;
  };

  const startGameLoop = (gameId: string) => {
    const game = activeGames.get(gameId);
    if (!game) return;

    if (game.gameLoopId) {
      clearInterval(game.gameLoopId);
    }

    console.log(`[GAME WS] Starting game loop for ${gameId}`);

    // Initialize ball velocity
    if (!game.gameState.ball.dx) {
      game.gameState.ball.dx = 5;
      game.gameState.ball.dy = 5;
    }

    const gameLoop = () => {
      const currentGame = activeGames.get(gameId);
      if (!currentGame || currentGame.gameState.status === 'finished') {
        if (currentGame?.gameLoopId) {
          clearInterval(currentGame.gameLoopId);
        }
        return;
      }

      if (currentGame.gameState.status === 'playing') {
        // AI movement logic (if player2 is AI)
        if (gameId.startsWith('ai_')) {
          const aiDifficulty = gameId.split('_')[1];
          const aiPaddle = currentGame.gameState.paddles.player2;
          const ball = currentGame.gameState.ball;
          const paddleHeight = 80;
          const canvasHeight = 400;

          // AI follows the ball with difficulty-based speed
          const aiSpeed = aiDifficulty === 'easy' ? 3 : aiDifficulty === 'medium' ? 5 : 7;
          const ballCenter = ball.y + 8; // ball size is 16
          const paddleCenter = aiPaddle.y + paddleHeight / 2;

          // Add some randomness for easy mode
          const shouldMove = aiDifficulty === 'easy' ? Math.random() > 0.3 : true;

          if (shouldMove && Math.abs(ballCenter - paddleCenter) > 10) {
            if (ballCenter < paddleCenter) {
              aiPaddle.y = Math.max(0, aiPaddle.y - aiSpeed);
            } else {
              aiPaddle.y = Math.min(canvasHeight - paddleHeight, aiPaddle.y + aiSpeed);
            }
          }
        }

        updateGamePhysics(currentGame);
        gameNs.to(gameId).emit('gameStateUpdate', currentGame.gameState);

        // Check win condition
        if (currentGame.gameState.score.player1 >= 5 || currentGame.gameState.score.player2 >= 5) {
          console.log(`[GAME WS] WIN CONDITION MET! Score: ${currentGame.gameState.score.player1} - ${currentGame.gameState.score.player2}`);
          endGame(gameId);
        }
      }
    };

    game.gameLoopId = setInterval(gameLoop, 1000 / 60); // 60 FPS
  };

  const endGame = async (gameId: string) => {
    const game = activeGames.get(gameId);
    if (!game) return;

    game.gameState.status = 'finished';

    if (game.gameLoopId) {
      clearInterval(game.gameLoopId);
    }

    const winner = game.gameState.score.player1 > game.gameState.score.player2 ? 'player1' : 'player2';
    const winnerId = Array.from(game.players.values()).find(p => p.role === winner)?.userId;
    const loserId = Array.from(game.players.values()).find(p => p.role !== winner)?.userId;

    console.log(`[GAME WS] Game ${gameId} ended - Winner: ${winner} (userId: ${winnerId}), Loser: ${loserId}`);
    console.log(`[GAME WS] Final score: ${game.gameState.score.player1} - ${game.gameState.score.player2}`);
    console.log(`[GAME WS] Players in game:`, Array.from(game.players.values()).map(p => ({ role: p.role, userId: p.userId, username: p.username })));
    console.log(`[GAME WS] Tournament info: tournamentId=${game.tournamentId}, matchId=${game.matchId}`);

    gameNs.to(gameId).emit('gameEnded', {
      winner,
      finalScore: game.gameState.score,
    });

    // Save game result to database
    try {
      const matchRepository = AppDataSource.getRepository(Match);
      const userRepository = AppDataSource.getRepository(User);

      // Find the match in database
      let match = null;

      // For tournament matches, use tournamentId and matchId directly
      if (game.tournamentId && game.matchId) {
        console.log(`[GAME WS] Looking for tournament match: tournamentId=${game.tournamentId}, matchId=${game.matchId}`);
        match = await matchRepository.findOne({
          where: {
            id: game.matchId,
            tournament: { id: game.tournamentId }
          },
          relations: ['player1', 'player2', 'tournament'],
        });
      } else {
        // For regular matches, use gameId
        match = await matchRepository.findOne({
          where: { gameId: gameId },
          relations: ['player1', 'player2'],
        });
      }

      if (match) {
        console.log(`[GAME WS] Updating match ${match.id} in database`);

        // Skip if match is already finished (avoid duplicate processing)
        if (match.status === 'finished') {
          console.log(`[GAME WS] Match ${match.id} is already finished, skipping update`);
          return;
        }

        // For tournament matches, skip saving here - updateMatchResult will handle it
        if (game.tournamentId && game.matchId) {
          console.log(`[GAME WS] Tournament match - will be saved by updateMatchResult`);
        } else {
          // For non-tournament matches, save normally
          // Update match result - Use player1Score/player2Score (the actual column names)
          match.player1Score = game.gameState.score.player1;
          match.player2Score = game.gameState.score.player2;
          match.status = 'finished'; // Use 'finished' not 'completed'
          match.finishedAt = new Date(); // Use finishedAt not completedAt

          // Set winner
          if (winnerId) {
            match.winner = { id: winnerId } as any;
          }

          await matchRepository.save(match);
          console.log(`[GAME WS] Match saved with scores: ${match.player1Score} - ${match.player2Score}, winner: ${winnerId}`);
        }

        // Update player statistics (for both tournament and non-tournament)
        if (winnerId && loserId) {
          const winnerUser = await userRepository.findOne({ where: { id: winnerId } });
          const loserUser = await userRepository.findOne({ where: { id: loserId } });

          if (winnerUser) {
            winnerUser.gamesWon = (winnerUser.gamesWon || 0) + 1;
            winnerUser.totalScore = (winnerUser.totalScore || 0) + game.gameState.score[winner === 'player1' ? 'player1' : 'player2'];
            await userRepository.save(winnerUser);
            console.log(`[GAME WS] Updated winner stats: ${winnerUser.username} - Wins: ${winnerUser.gamesWon}`);
          }

          if (loserUser) {
            loserUser.gamesLost = (loserUser.gamesLost || 0) + 1;
            loserUser.totalScore = (loserUser.totalScore || 0) + game.gameState.score[winner === 'player1' ? 'player2' : 'player1'];
            await userRepository.save(loserUser);
            console.log(`[GAME WS] Updated loser stats: ${loserUser.username} - Losses: ${loserUser.gamesLost}`);
          }
        }
      }
    } catch (error) {
      console.error(`[GAME WS] Error saving game result:`, error);
    }

    // If tournament match, also save to tournament system
    if (game.tournamentId && game.matchId && winnerId) {
      console.log(`[GAME WS] Tournament match ended - saving result to tournament system`);

      try {
        // Save match result to tournament database
        await tournamentService.updateMatchResult(game.tournamentId, game.matchId, {
          winnerId,
          score1: game.gameState.score.player1,
          score2: game.gameState.score.player2,
        });

        console.log(`[GAME WS] Tournament match result saved successfully`);

        // Get updated tournament data
        const tournament = await tournamentService.findOne(game.tournamentId);

        // Get player names from game.players
        const player1Data = Array.from(game.players.values()).find(p => p.role === 'player1');
        const player2Data = Array.from(game.players.values()).find(p => p.role === 'player2');
        const winnerName = winner === 'player1' ? (player1Data?.username || 'Joueur 1') : (player2Data?.username || 'Joueur 2');

        gameNs.to(gameId).emit('tournamentMatchEnded', {
          tournamentId: game.tournamentId,
          matchId: game.matchId,
          winnerId,
          winner,
          winnerName,
          player1Id: player1Data?.userId,
          player2Id: player2Data?.userId,
          player1Name: player1Data?.username || 'Joueur 1',
          player2Name: player2Data?.username || 'Joueur 2',
          finalScore: game.gameState.score,
          message: `Match terminé ! Gagnant: ${winnerName}`,
          redirectUrl: `/tournaments/${game.tournamentId}`,
        });
      } catch (error) {
        console.error(`[GAME WS] Error saving tournament match result:`, error);
      }
    }
  };

  gameNs.on('connection', (socket) => {
    console.log(`[GAME WS] Client connected: ${socket.id}`);

    socket.on('joinGame', async (data: { gameId: string; isSpectator?: boolean; playerName?: string; userId?: number }) => {
      const { gameId, isSpectator, userId } = data;
      console.log(`[GAME WS] ${socket.id} joining game ${gameId}, isSpectator=${isSpectator}, userId=${userId}`);

      try {
        let match: any = null;
        let tournamentId: number | undefined;
        let matchId: number | undefined;

        // Vérifier si c'est un match de tournoi
        if (gameId.startsWith('tournament_')) {
          // Extraire tournamentId et matchId
          const parts = gameId.split('_');
          tournamentId = parseInt(parts[1]);
          matchId = parseInt(parts[3]);

          console.log(`[GAME WS] Tournament match detected: tournamentId=${tournamentId}, matchId=${matchId}`);

          // Charger le match depuis la DB
          match = await AppDataSource.getRepository(Match).findOne({
            where: { id: matchId, tournament: { id: tournamentId } },
            relations: ['player1', 'player2', 'tournament'],
          });

          if (!match) {
            socket.emit('error', { message: 'Match de tournoi introuvable' });
            return;
          }

          console.log(`[GAME WS] Match loaded: ${match.player1?.username} vs ${match.player2?.username}`);
        } else if (gameId.startsWith('quick_')) {
          // C'est une partie rapide - charger depuis la DB par gameId
          console.log(`[GAME WS] Quick match detected: ${gameId}`);

          match = await AppDataSource.getRepository(Match).findOne({
            where: { gameId: gameId },
            relations: ['player1', 'player2'],
          });

          if (!match) {
            socket.emit('error', { message: 'Partie introuvable' });
            return;
          }

          console.log(`[GAME WS] Quick match loaded: ${match.player1?.username} vs ${match.player2?.username || 'En attente...'}`);
        } else if (!isNaN(Number(gameId))) {
          // C'est un match de défi (challenge) - gameId numérique pur
          console.log(`[GAME WS] Challenge match detected: ${gameId}`);

          match = await AppDataSource.getRepository(Match).findOne({
            where: { id: parseInt(gameId) },
            relations: ['player1', 'player2'],
          });

          if (!match) {
            socket.emit('error', { message: 'Match de défi introuvable' });
            return;
          }

          console.log(`[GAME WS] Challenge match loaded: ${match.player1?.username} vs ${match.player2?.username}`);
        } else if (gameId.startsWith('ai_')) {
          // C'est une partie contre l'IA
          console.log(`[GAME WS] AI match detected: ${gameId}`);

          // Créer un match virtuel pour l'IA
          const aiDifficulty = gameId.split('_')[1]; // easy, medium, hard
          match = {
            id: null,
            gameId: gameId,
            player1: userId ? { id: userId, username: data.playerName || 'Player' } : null,
            player2: { id: -1, username: `AI (${aiDifficulty})` }, // -1 pour l'IA
            status: 'active',
          };

          console.log(`[GAME WS] AI match created: ${match.player1?.username} vs ${match.player2?.username}`);
        } else if (gameId.startsWith('snake_')) {
          // C'est une partie Snake SOLO
          console.log(`[GAME WS] Snake game detected: ${gameId}`);

          // For Snake, join the game directly (handled separately below)
          socket.join(gameId);

          // Initialize Snake game if not exists
          if (!activeGames.has(gameId)) {
            const initialState = snakeService.createInitialGameState();
            activeGames.set(gameId, {
              gameId,
              players: new Map(),
              spectators: new Set(),
              gameState: {
                ...initialState,
                gameType: 'snake',
                playerId: userId,
                playerName: data.playerName || 'Player',
              },
            });
            console.log(`[GAME WS] Snake game initialized for ${gameId}`);
          }

          const game = activeGames.get(gameId)!;

          // Add player to snake game
          game.players.set(socket.id, {
            socketId: socket.id,
            userId: userId!,
            username: data.playerName || 'Player',
            role: 'player1' as any,
          });

          socket.emit('gameJoined', {
            role: 'player',
            gameState: game.gameState
          });

          console.log(`[GAME WS] ${socket.id} joined Snake game ${gameId}`);

          // Don't start game yet - wait for client to send 'startSnakeGame' event
          return;
        }

        // Si on a un match (tournoi ou quick ou AI), utiliser la même logique
        if (match) {

          // Check if this is a multiplayer snake game
          if (match.gameType === 'snake' && gameId.startsWith('quick_')) {
            console.log(`[GAME WS] Multiplayer Snake match detected: ${gameId}`);
            socket.join(gameId);

            // Initialize multiplayer Snake game if not exists
            if (!activeGames.has(gameId)) {
              const player1Name = match.player1?.username || 'Player 1';
              const player2Name = match.player2?.username || 'Player 2';
              const initialState = snakeService.createMultiplayerGameState(player1Name, player2Name);

              activeGames.set(gameId, {
                gameId,
                players: new Map(),
                spectators: new Set(),
                gameState: {
                  ...initialState,
                  gameType: 'snake-multiplayer',
                },
                matchId: match.id,
              });
              console.log(`[GAME WS] Multiplayer Snake game initialized for ${gameId}`);
            }

            const game = activeGames.get(gameId)!;

            if (isSpectator) {
              game.spectators.add(socket.id);
              socket.emit('gameJoined', { role: 'spectator', gameState: game.gameState });
              return;
            }

            // Assign player role
            let role: 'player1' | 'player2' | null = null;
            if (userId === match.player1?.id) {
              role = 'player1';
            } else if (userId === match.player2?.id) {
              role = 'player2';
            } else {
              socket.emit('error', { message: 'You are not a player in this match' });
              return;
            }

            // Check if role is already taken
            const existingPlayer = Array.from(game.players.values()).find(p => p.role === role);
            if (existingPlayer) {
              socket.emit('error', { message: 'This player is already connected' });
              return;
            }

            const playerUsername = role === 'player1' ? match.player1!.username : match.player2!.username;

            // Add player
            game.players.set(socket.id, {
              socketId: socket.id,
              userId: userId!,
              username: playerUsername,
              role,
            });

            socket.emit('gameJoined', {
              role,
              gameState: game.gameState,
            });

            console.log(`[GAME WS] ${socket.id} joined multiplayer Snake as ${role}`);

            // Notify other players
            gameNs.to(gameId).emit('playerJoined', {
              role,
              username: playerUsername,
            });

            // Check if both players are connected
            const hasPlayer1 = Array.from(game.players.values()).some(p => p.role === 'player1');
            const hasPlayer2 = Array.from(game.players.values()).some(p => p.role === 'player2');

            if (hasPlayer1 && hasPlayer2 && game.gameState.status === 'waiting') {
              console.log(`[GAME WS] Both players connected for Snake match ${gameId}`);
              // Don't auto-start - wait for both players to ready up
            }

            return;
          }

          // Initialiser la partie si elle n'existe pas (PONG)
          if (!activeGames.has(gameId)) {
            activeGames.set(gameId, {
              gameId,
              players: new Map(),
              spectators: new Set(),
              gameState: {
                players: {
                  player1: { name: match.player1?.username || 'Player 1', ready: false },
                  player2: { name: match.player2?.username || 'Player 2', ready: false },
                },
                paddles: {
                  player1: { y: 200 },
                  player2: { y: 200 },
                },
                ball: {
                  x: 400,
                  y: 300,
                  dx: 0,
                  dy: 0,
                },
                status: 'waiting',
                score: { player1: 0, player2: 0 },
              },
              tournamentId,
              matchId,
            });
          }

          const game = activeGames.get(gameId)!;

          if (isSpectator) {
            game.spectators.add(socket.id);
            socket.join(gameId);
            socket.emit('gameJoined', { role: 'spectator', gameState: game.gameState });
          } else {
            // Assigner le joueur au bon rôle
            let role: 'player1' | 'player2' | null = null;

            console.log(`[GAME WS] Checking player role for userId=${userId}, player1.id=${match.player1?.id}, player2.id=${match.player2?.id}`);

            // Pour les parties IA, le joueur est toujours player1
            if (gameId.startsWith('ai_')) {
              role = 'player1';
              console.log(`[GAME WS] AI game - user assigned to player1`);
            } else if (userId === match.player1?.id) {
              role = 'player1';
            } else if (userId === match.player2?.id) {
              role = 'player2';
            } else {
              console.log(`[GAME WS] User ${userId} is not a player in this match`);
              socket.emit('error', { message: 'Vous n\'êtes pas un joueur de ce match' });
              return;
            }

            console.log(`[GAME WS] Role assigned: ${role}`);

            // Vérifier que le rôle n'est pas déjà pris
            const existingPlayer = Array.from(game.players.values()).find(p => p.role === role);
            if (existingPlayer) {
              console.log(`[GAME WS] Role ${role} already taken by ${existingPlayer.socketId}`);
              socket.emit('error', { message: 'Ce joueur est déjà connecté' });
              return;
            }

            console.log(`[GAME WS] Adding player to game`);

            const playerUsername = role === 'player1' ? match.player1!.username : match.player2!.username;

            // Ajouter le joueur
            game.players.set(socket.id, {
              socketId: socket.id,
              userId: userId!,
              username: playerUsername,
              role,
            });

            // Mettre à jour le nom dans le gameState
            game.gameState.players[role].name = playerUsername;
            game.gameState.players[role].ready = true;

            socket.join(gameId);
            console.log(`[GAME WS] Socket joined room ${gameId}`);
            socket.emit('gameJoined', { role, gameState: game.gameState });
            console.log(`[GAME WS] Emitted gameJoined event`);

            console.log(`[GAME WS] ${socket.id} joined as ${role} with username ${playerUsername}`);

            // Notifier tous les clients de la mise à jour des joueurs
            const playersInfo = Array.from(game.players.values()).map(p => ({
              username: p.username,
              role: p.role,
            }));

            gameNs.to(gameId).emit('playersUpdate', {
              players: playersInfo,
              spectatorCount: game.spectators.size,
            });

            // Si les deux joueurs sont connectés OU si c'est une partie IA, démarrer le jeu
            const isAIGame = gameId.startsWith('ai_');
            if (game.players.size === 2 || (isAIGame && game.players.size === 1)) {
              console.log(`[GAME WS] ${isAIGame ? 'AI game' : 'Both players connected'}, starting game`);

              // Mettre à jour le status du jeu
              game.gameState.status = 'playing';

              // Envoyer le gameState complet à tous les joueurs
              gameNs.to(gameId).emit('gameStarted', game.gameState);
              console.log(`[GAME WS] Game started event sent with full gameState`);

              // Démarrer la game loop
              startGameLoop(gameId);
            }
          }
        }
      } catch (error) {
        console.error(`[GAME WS] Error joining game:`, error);
        socket.emit('error', { message: 'Erreur lors de la connexion au jeu' });
      }
    });

    // Handle paddle movement
    socket.on('movePaddle', (data: { direction: 'up' | 'down' }) => {
      const { direction } = data;

      // Trouver la partie du joueur
      let playerRole: 'player1' | 'player2' | null = null;
      let gameId: string | null = null;

      for (const [gId, game] of activeGames.entries()) {
        const player = game.players.get(socket.id);
        if (player) {
          playerRole = player.role;
          gameId = gId;
          break;
        }
      }

      if (!gameId || !playerRole) return;

      const game = activeGames.get(gameId);
      if (!game || !game.gameState.paddles) return;

      const paddleSpeed = 18;
      const paddleHeight = 80;
      const canvasHeight = 400; // CORRECTION: était 600
      const currentY = game.gameState.paddles[playerRole].y;
      let newY = currentY;

      if (direction === 'up') {
        newY = Math.max(0, currentY - paddleSpeed);
      } else {
        newY = Math.min(canvasHeight - paddleHeight, currentY + paddleSpeed);
      }

      game.gameState.paddles[playerRole].y = newY;
    });

    // ===== SNAKE GAME EVENTS =====

    // Start Snake game
    socket.on('startSnakeGame', (data: { gameId: string }) => {
      const { gameId } = data;
      const game = activeGames.get(gameId);

      if (!game || game.gameState.gameType !== 'snake') {
        socket.emit('error', { message: 'Snake game not found' });
        return;
      }

      console.log(`[SNAKE WS] Starting Snake game ${gameId}`);

      game.gameState.status = 'playing';
      game.gameState.gameStartTime = Date.now();
      gameNs.to(gameId).emit('gameStarted', game.gameState);

      // Start Snake game loop
      const snakeGameLoop = () => {
        const currentGame = activeGames.get(gameId);
        if (!currentGame || currentGame.gameState.status !== 'playing') {
          if (currentGame?.gameLoopId) {
            clearTimeout(currentGame.gameLoopId);
          }
          return;
        }

        // Move snake and check collisions
        const result = snakeService.moveSnake(currentGame.gameState);

        if (result.collision) {
          // Game over
          currentGame.gameState.status = 'finished';
          const duration = Math.floor((Date.now() - (currentGame.gameState.gameStartTime || 0)) / 1000);

          console.log(`[SNAKE WS] Game over! Final score: ${currentGame.gameState.score}, duration: ${duration}s`);

          gameNs.to(gameId).emit('gameEnded', {
            finalScore: currentGame.gameState.score,
            duration,
          });

          // Save to database
          snakeService.finishSnakeMatch(gameId, currentGame.gameState.score, duration)
            .then(() => {
              console.log(`[SNAKE WS] Match saved to database`);
            })
            .catch((error) => {
              console.error(`[SNAKE WS] Error saving match:`, error);
            });

          if (currentGame.gameLoopId) {
            clearTimeout(currentGame.gameLoopId);
          }
          return;
        }

        // Emit updated game state
        gameNs.to(gameId).emit('gameStateUpdate', currentGame.gameState);

        // Schedule next update with current speed
        currentGame.gameLoopId = setTimeout(snakeGameLoop, currentGame.gameState.speed);
      };

      // Start the loop
      game.gameLoopId = setTimeout(snakeGameLoop, game.gameState.speed);
    });

    // Handle snake direction change
    socket.on('changeSnakeDirection', (data: { gameId: string; direction: 'up' | 'down' | 'left' | 'right' }) => {
      const { gameId, direction } = data;
      const game = activeGames.get(gameId);

      if (!game || game.gameState.gameType !== 'snake') return;
      if (game.gameState.status !== 'playing') return;

      snakeService.updateDirection(game.gameState, direction);
    });

    // Pause/Resume Snake game
    socket.on('pauseSnakeGame', (data: { gameId: string }) => {
      const { gameId } = data;
      const game = activeGames.get(gameId);

      if (!game || game.gameState.gameType !== 'snake') return;

      if (game.gameState.status === 'playing') {
        game.gameState.status = 'paused';
        if (game.gameLoopId) {
          clearTimeout(game.gameLoopId);
        }
        gameNs.to(gameId).emit('gamePaused');
      } else if (game.gameState.status === 'paused') {
        game.gameState.status = 'playing';
        gameNs.to(gameId).emit('gameResumed');
        // Restart game loop (implement similar to startSnakeGame)
      }
    });

    // ===== MULTIPLAYER SNAKE GAME EVENTS =====

    // Player ready for multiplayer snake
    socket.on('readySnake', (data: { gameId: string }) => {
      const { gameId } = data;
      const game = activeGames.get(gameId);

      if (!game || game.gameState.gameType !== 'snake-multiplayer') {
        socket.emit('error', { message: 'Multiplayer Snake game not found' });
        return;
      }

      const player = game.players.get(socket.id);
      if (!player) return;

      const playerKey = player.role as 'player1' | 'player2';
      game.gameState.players[playerKey].ready = true;

      console.log(`[SNAKE MP] ${player.username} is ready`);

      // Notify all players
      gameNs.to(gameId).emit('playerReady', {
        role: playerKey,
        username: player.username,
      });

      // Check if both players are ready
      if (game.gameState.players.player1.ready && game.gameState.players.player2.ready) {
        console.log(`[SNAKE MP] Both players ready, starting countdown ${gameId}`);
        game.gameState.status = 'countdown';
        game.gameState.countdown = 3;
        gameNs.to(gameId).emit('gameCountdown', { countdown: 3 });

        // Countdown from 3 to 1
        const countdownInterval = setInterval(() => {
          const currentGame = activeGames.get(gameId);
          if (!currentGame) {
            clearInterval(countdownInterval);
            return;
          }

          currentGame.gameState.countdown = (currentGame.gameState.countdown || 3) - 1;

          if (currentGame.gameState.countdown > 0) {
            gameNs.to(gameId).emit('gameCountdown', { countdown: currentGame.gameState.countdown });
          } else {
            clearInterval(countdownInterval);
            currentGame.gameState.status = 'playing';
            currentGame.gameState.gameStartTime = Date.now();
            gameNs.to(gameId).emit('gameStarted', currentGame.gameState);

            // Start the game loop after countdown
            const multiSnakeGameLoop = () => {
          const currentGame = activeGames.get(gameId);
          if (!currentGame || currentGame.gameState.status !== 'playing') {
            if (currentGame?.gameLoopId) {
              clearTimeout(currentGame.gameLoopId);
            }
            return;
          }

          // Move both snakes
          const updatedState = snakeService.moveMultiplayerSnakes(currentGame.gameState);
          currentGame.gameState = updatedState;

          // Check for game over
          if (updatedState.status === 'finished') {
            const duration = Math.floor((Date.now() - (updatedState.gameStartTime || 0)) / 1000);
            const player1Score = updatedState.players.player1.score;
            const player2Score = updatedState.players.player2.score;
            const winner = updatedState.winner;

            console.log(`[SNAKE MP] Game over! Winner: ${winner}, P1: ${player1Score}, P2: ${player2Score}`);

            gameNs.to(gameId).emit('gameEnded', {
              winner,
              player1Score,
              player2Score,
              duration,
            });

            // Save to database
            if (currentGame.matchId) {
              console.log(`[SNAKE MP] Saving match to DB - matchId: ${currentGame.matchId}`);
              const match = AppDataSource.getRepository(Match).findOne({
                where: { id: currentGame.matchId },
                relations: ['player1', 'player2'],
              }).then(async (match) => {
                if (match) {
                  const winnerId = winner === 'player1' ? match.player1.id : winner === 'player2' ? match.player2.id : match.player1.id;
                  console.log(`[SNAKE MP] Calling finishMultiplayerSnakeMatch - P1:${player1Score} P2:${player2Score} Winner:${winnerId}`);
                  await snakeService.finishMultiplayerSnakeMatch(gameId, player1Score, player2Score, winnerId, duration);
                  console.log(`[SNAKE MP] Match saved to database successfully`);
                } else {
                  console.error(`[SNAKE MP] Match not found in DB with id ${currentGame.matchId}`);
                }
              }).catch((error) => {
                console.error(`[SNAKE MP] Error saving match:`, error);
              });
            } else {
              console.warn(`[SNAKE MP] No matchId found, cannot save to database`);
            }

            if (currentGame.gameLoopId) {
              clearTimeout(currentGame.gameLoopId);
            }
            return;
          }

          // Emit updated game state
          gameNs.to(gameId).emit('gameStateUpdate', currentGame.gameState);

          // Schedule next update
          currentGame.gameLoopId = setTimeout(multiSnakeGameLoop, currentGame.gameState.speed);
        };

            game.gameLoopId = setTimeout(multiSnakeGameLoop, game.gameState.speed);
          }
        }, 1000); // 1 second intervals for countdown
      }
    });

    // Handle multiplayer snake direction change
    socket.on('changeSnakeDirectionMultiplayer', (data: { gameId: string; direction: 'up' | 'down' | 'left' | 'right' }) => {
      const { gameId, direction } = data;
      const game = activeGames.get(gameId);

      if (!game || game.gameState.gameType !== 'snake-multiplayer') return;
      if (game.gameState.status !== 'playing') return;

      const player = game.players.get(socket.id);
      if (!player) return;

      const playerKey = player.role as 'player1' | 'player2';
      snakeService.updateMultiplayerDirection(game.gameState, playerKey, direction);
    });

    // Handle chat messages
    socket.on('sendChatMessage', (data: { message: string; username: string; userId: number }) => {
      console.log(`[GAME WS] Chat message from ${data.username}: ${data.message}`);

      // Trouver la partie du joueur
      let gameId: string | null = null;

      for (const [gId, game] of activeGames.entries()) {
        if (game.players.has(socket.id) || game.spectators.has(socket.id)) {
          gameId = gId;
          break;
        }
      }

      if (!gameId) {
        console.log(`[GAME WS] Player not in any game, cannot send chat message`);
        return;
      }

      // Diffuser le message à tous les joueurs et spectateurs de la partie
      gameNs.to(gameId).emit('chatMessage', {
        username: data.username,
        message: data.message,
        timestamp: new Date().toISOString(),
        senderId: data.userId.toString(),
      });
    });

    socket.on('disconnect', async () => {
      console.log(`[GAME WS] Client disconnected: ${socket.id}`);

      // Nettoyer le joueur des parties actives
      for (const [gameId, game] of activeGames.entries()) {
        if (game.players.has(socket.id)) {
          const player = game.players.get(socket.id)!;
          game.players.delete(socket.id);

          // Pour Snake, ne pas notifier - le jeu continue
          if (game.gameState.gameType !== 'snake' && game.gameState.gameType !== 'snake-multiplayer') {
            // Notifier les autres joueurs (uniquement pour Pong)
            gameNs.to(gameId).emit('playerDisconnected', {
              role: player.role,
              username: player.username,
            });
          } else {
            console.log(`[GAME WS] Snake player ${player.username} disconnected, game continues`);
          }
        }

        game.spectators.delete(socket.id);

        // Supprimer la partie si elle est vide
        if (game.players.size === 0 && game.spectators.size === 0) {
          console.log(`[GAME WS] Game ${gameId} is now empty, cleaning up...`);
          activeGames.delete(gameId);

          // Si c'est une partie rapide qui n'a jamais démarré (status pending), la supprimer de la BDD
          if (gameId.startsWith('quick_')) {
            try {
              const matchRepo = AppDataSource.getRepository(Match);
              const match = await matchRepo.findOne({
                where: { gameId: gameId, status: 'pending' }
              });

              if (match) {
                console.log(`[GAME WS] Deleting abandoned quick match ${gameId} from database`);
                await matchRepo.remove(match);
              }
            } catch (error) {
              console.error(`[GAME WS] Error deleting abandoned match:`, error);
            }
          }
        }
      }
    });

    // Game event handlers would go here
    // For full implementation, migrate game.gateway.ts logic
  });

  // Chat namespace
  const chatNs = io.of('/chat');
  chatNs.on('connection', (socket) => {
    console.log(`Chat client connected: ${socket.id}`);

    socket.on('authenticate', async (data: { userId: number }) => {
      (socket as any).userId = data.userId;

      // Set user online in database
      await usersService.setUserOnline(data.userId);

      // Broadcast to all clients INCLUDING this socket that this user is now online
      chatNs.emit('userStatusChanged', {
        userId: data.userId,
        isOnline: true,
      });

      // Also send directly to this socket to make sure it gets the event
      socket.emit('userStatusChanged', {
        userId: data.userId,
        isOnline: true,
      });

      socket.emit('authenticated', { success: true });
    });

    socket.on('sendPrivateMessage', async (data: { recipientId: number; content: string }) => {
      const userId = (socket as any).userId;
      console.log(`[CHAT] sendPrivateMessage received from userId=${userId}, to recipientId=${data.recipientId}`);

      if (!userId) {
        console.log('[CHAT] ERROR: Not authenticated');
        socket.emit('error', { message: 'Not authenticated' });
        return;
      }

      try {
        console.log(`[CHAT] Saving message to database...`);
        const message = await chatService.sendPrivateMessage(userId, data.recipientId, data.content);
        console.log(`[CHAT] Message saved with ID: ${message.id}`);

        // Send to recipient if online
        let recipientNotified = false;
        chatNs.sockets.forEach((s) => {
          if ((s as any).userId === data.recipientId) {
            console.log(`[CHAT] Sending to recipient socket ${s.id}`);
            s.emit('newPrivateMessage', {
              id: message.id,
              content: message.content,
              senderId: userId,
              sender: message.sender,
              sentAt: message.sentAt,
            });
            recipientNotified = true;
          }
        });

        if (!recipientNotified) {
          console.log(`[CHAT] Recipient ${data.recipientId} is not online`);
        }

        console.log(`[CHAT] Confirming message sent to sender`);
        socket.emit('messageSent', {
          id: message.id,
          content: message.content,
          recipientId: data.recipientId,
          sentAt: message.sentAt,
        });
      } catch (error: any) {
        console.error(`[CHAT] Error sending message:`, error);
        socket.emit('error', { message: error.message });
      }
    });

    socket.on('disconnect', async () => {
      const userId = (socket as any).userId;
      console.log(`Chat client disconnected: ${socket.id}, userId: ${userId}`);

      if (userId) {
        // Set user offline in database
        await usersService.setUserOffline(userId);

        // Broadcast to all clients that this user is now offline
        chatNs.emit('userStatusChanged', {
          userId: userId,
          isOnline: false,
        });
      }
    });
  });
} // End of setupWebSockets function

// Start the server
start();

export default server;

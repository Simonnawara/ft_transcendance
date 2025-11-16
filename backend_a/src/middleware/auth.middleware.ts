/**
 * JWT Authentication Middleware for Fastify
 * Provides request authentication by verifying JWT tokens from cookies or Authorization headers
 * Attaches decoded user information to request object for use in route handlers
 */

import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyToken } from '../utils/auth';

/**
 * Authentication middleware that validates JWT tokens
 * Checks for token in Authorization header or cookies, verifies it, and attaches user to request
 * Returns 401 if token is missing or invalid
 * @param request - Fastify request object
 * @param reply - Fastify reply object for sending responses
 */
export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Try to get token from Authorization header first
    let token: string | undefined;
    const authHeader = request.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else {
      // Fall back to cookie
      token = (request.cookies as any).access_token;
    }

    if (!token) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'No token provided' });
    }

    // Verify token
    const decoded = verifyToken(token);
    
    // Attach user to request
    (request as any).user = {
      sub: decoded.sub,
      id: decoded.sub,
      username: decoded.username,
      email: decoded.email,
    };
  } catch (error) {
    return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid token' });
  }
}

/**
 * Optional authentication middleware that allows requests without tokens
 * Similar to authenticate but does not reject unauthenticated requests
 * Useful for endpoints that show different data for authenticated vs public users
 * @param request - Fastify request object
 * @param reply - Fastify reply object
 */
export async function optionalAuthenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    let token: string | undefined;
    const authHeader = request.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else {
      token = (request.cookies as any).access_token;
    }

    if (token) {
      const decoded = verifyToken(token);
      (request as any).user = {
        sub: decoded.sub,
        id: decoded.sub,
        username: decoded.username,
        email: decoded.email,
      };
    }
  } catch (error) {
    // Silently ignore invalid tokens for optional auth
  }
}

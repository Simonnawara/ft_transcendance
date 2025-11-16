/**
 * Authentication utilities for JWT token generation, verification, and user validation
 * Provides core authentication functions used across auth routes and middleware
 */

import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';

interface CustomJwtPayload {
  sub: number;
  username: string;
  email?: string;
  need2fa?: boolean;
}

/**
 * Generates a JWT access token for authenticated user
 * Creates a token with user identification data that expires based on configuration
 * @param user - User object containing id, username, and email
 * @returns Signed JWT token string
 */
export function generateJwt(user: { id: number; username: string; email: string }): string {
  const payload: CustomJwtPayload = {
    sub: user.id,
    username: user.username,
    email: user.email,
  };
  
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'secret', {
    expiresIn: process.env.JWT_ACCESS_TTL || '7d',
  });
}

/**
 * Generates a temporary 2FA token for users with two-factor authentication enabled
 * This token allows access to the 2FA verification endpoint but not the full application
 * @param user - User object containing id and username
 * @returns Signed JWT token string with 2FA flag
 */
export function generateTwoFAToken(user: { id: number; username: string }): string {
  const payload: CustomJwtPayload = {
    sub: user.id,
    username: user.username,
    need2fa: true,
  };
  
  return jwt.sign(payload, process.env.JWT_2FA_SECRET || process.env.JWT_SECRET || 'secret', {
    expiresIn: process.env.JWT_2FA_TTL || '5m',
  });
}

/**
 * Verifies and decodes a JWT token
 * Validates token signature and expiration, returns payload if valid
 * @param token - JWT token string to verify
 * @param secret - Optional secret key (uses default if not provided)
 * @returns Decoded JWT payload
 * @throws Error if token is invalid or expired
 */
export function verifyToken(token: string, secret?: string): CustomJwtPayload {
  return jwt.verify(
    token,
    secret || process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'secret'
  ) as unknown as CustomJwtPayload;
}

/**
 * Verifies a 2FA-specific token
 * Uses the 2FA secret to validate temporary authentication tokens
 * @param token - 2FA JWT token to verify
 * @returns Decoded JWT payload with 2FA flag
 * @throws Error if token is invalid or expired
 */
export function verifyTwoFAToken(token: string): CustomJwtPayload {
  return jwt.verify(
    token,
    process.env.JWT_2FA_SECRET || process.env.JWT_SECRET || 'secret'
  ) as unknown as CustomJwtPayload;
}

/**
 * Hashes a plain text password using bcrypt
 * Uses 12 salt rounds for strong security while maintaining performance
 * @param password - Plain text password to hash
 * @returns Promise resolving to hashed password string
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Compares a plain text password with a hashed password
 * Uses bcrypt's constant-time comparison to prevent timing attacks
 * @param password - Plain text password to verify
 * @param hash - Hashed password to compare against
 * @returns Promise resolving to true if passwords match, false otherwise
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Cookie configuration for JWT authentication
 * Provides secure cookie settings for httpOnly JWT storage
 */
export const cookieName = 'access_token';
export const cookieOpts = {
  httpOnly: true,
  secure: false, // Allow cookies over HTTP for localhost development
  sameSite: 'lax' as const,
  maxAge: 604800000, // 7 days (7 * 24 * 60 * 60 * 1000)
  path: '/',
  // Don't set domain for localhost - let browser handle it
  domain: undefined,
};

/**
 * Input Sanitization Utilities for XSS Protection
 *
 * Provides functions to sanitize user input and prevent XSS attacks.
 * All user-controllable data should be sanitized before storage and escaped before rendering.
 */

/**
 * Escapes HTML special characters to prevent XSS attacks
 * Converts: < > & " ' to HTML entities
 *
 * @param text - The text to escape
 * @returns HTML-safe string
 */
export function escapeHtml(text: string): string {
  if (!text) return '';

  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;',
  };

  return text.replace(/[&<>"'/]/g, (char) => map[char]);
}

/**
 * Strips all HTML tags from a string
 * Removes any HTML/XML tags from user input
 *
 * @param text - The text to strip
 * @returns Text without HTML tags
 */
export function stripHtmlTags(text: string): string {
  if (!text) return '';

  // Remove all HTML tags
  return text.replace(/<[^>]*>/g, '');
}

/**
 * Sanitizes username input
 * - Strips HTML tags
 * - Limits length to 50 characters
 * - Allows only alphanumeric, underscore, hyphen, and dots
 *
 * @param username - The username to sanitize
 * @returns Sanitized username
 */
export function sanitizeUsername(username: string): string {
  if (!username) return '';

  // Strip HTML tags
  let sanitized = stripHtmlTags(username);

  // Remove any characters that aren't alphanumeric, underscore, hyphen, or dot
  sanitized = sanitized.replace(/[^a-zA-Z0-9_\-\.]/g, '');

  // Limit length to 50 characters
  return sanitized.substring(0, 50);
}

/**
 * Sanitizes display name input
 * - Strips HTML tags
 * - Limits length to 100 characters
 * - Preserves spaces and common punctuation
 *
 * @param displayName - The display name to sanitize
 * @returns Sanitized display name
 */
export function sanitizeDisplayName(displayName: string): string {
  if (!displayName) return '';

  // Strip HTML tags
  let sanitized = stripHtmlTags(displayName);

  // Remove script-like patterns
  sanitized = sanitized.replace(/(javascript:|data:|vbscript:|on\w+\s*=)/gi, '');

  // Limit length to 100 characters
  return sanitized.substring(0, 100).trim();
}

/**
 * Sanitizes chat message content
 * - Strips HTML tags
 * - Limits length to 2000 characters
 * - Preserves line breaks and basic punctuation
 *
 * @param content - The message content to sanitize
 * @returns Sanitized message content
 */
export function sanitizeChatMessage(content: string): string {
  if (!content) return '';

  // Strip HTML tags
  let sanitized = stripHtmlTags(content);

  // Remove script-like patterns
  sanitized = sanitized.replace(/(javascript:|data:|vbscript:|on\w+\s*=)/gi, '');

  // Limit length to 2000 characters
  return sanitized.substring(0, 2000).trim();
}

/**
 * Sanitizes tournament name
 * - Strips HTML tags
 * - Limits length to 100 characters
 *
 * @param name - The tournament name to sanitize
 * @returns Sanitized tournament name
 */
export function sanitizeTournamentName(name: string): string {
  if (!name) return '';

  // Strip HTML tags
  let sanitized = stripHtmlTags(name);

  // Remove script-like patterns
  sanitized = sanitized.replace(/(javascript:|data:|vbscript:|on\w+\s*=)/gi, '');

  // Limit length to 100 characters
  return sanitized.substring(0, 100).trim();
}

/**
 * Sanitizes tournament description
 * - Strips HTML tags
 * - Limits length to 500 characters
 *
 * @param description - The tournament description to sanitize
 * @returns Sanitized tournament description
 */
export function sanitizeTournamentDescription(description: string): string {
  if (!description) return '';

  // Strip HTML tags
  let sanitized = stripHtmlTags(description);

  // Remove script-like patterns
  sanitized = sanitized.replace(/(javascript:|data:|vbscript:|on\w+\s*=)/gi, '');

  // Limit length to 500 characters
  return sanitized.substring(0, 500).trim();
}

/**
 * Validates and sanitizes email address
 * Basic email validation and sanitization
 *
 * @param email - The email to sanitize
 * @returns Sanitized email or throws error if invalid
 */
export function sanitizeEmail(email: string): string {
  if (!email) throw new Error('Email is required');

  // Strip HTML tags
  let sanitized = stripHtmlTags(email).toLowerCase().trim();

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(sanitized)) {
    throw new Error('Invalid email format');
  }

  // Limit length to 255 characters
  return sanitized.substring(0, 255);
}

/**
 * Sanitizes URL to prevent javascript: and data: URIs
 *
 * @param url - The URL to sanitize
 * @returns Sanitized URL or empty string if dangerous
 */
export function sanitizeUrl(url: string): string {
  if (!url) return '';

  const sanitized = url.trim();

  // Block dangerous protocols
  const dangerousProtocols = /^(javascript|data|vbscript):/i;
  if (dangerousProtocols.test(sanitized)) {
    return '';
  }

  return sanitized;
}

/**
 * Sanitizes general text input
 * Use this for any user input that will be displayed
 *
 * @param text - The text to sanitize
 * @param maxLength - Maximum allowed length (default: 1000)
 * @returns Sanitized text
 */
export function sanitizeText(text: string, maxLength: number = 1000): string {
  if (!text) return '';

  // Strip HTML tags
  let sanitized = stripHtmlTags(text);

  // Remove script-like patterns
  sanitized = sanitized.replace(/(javascript:|data:|vbscript:|on\w+\s*=)/gi, '');

  // Limit length
  return sanitized.substring(0, maxLength).trim();
}

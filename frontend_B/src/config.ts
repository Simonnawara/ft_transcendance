export const API_CONFIG = {
  // Use /api prefix for all backend API calls
  // This ensures NGINX can distinguish between React routes and API routes
  BASE_URL: import.meta.env.VITE_API_URL || '/api',
  TIMEOUT: 10000,
  DEBUG: import.meta.env.DEV || false
};

export const APP_CONFIG = {
  NAME: 'Transcendence',
  VERSION: '1.0.0',
  DEBUG: import.meta.env.DEV || false
};

export const debugLog = (message: string, ...args: any[]) => {};

export const validateConfig = () => {
  // Empty BASE_URL is valid - it means use relative URLs (same origin)
  // This is the correct setup when using NGINX as reverse proxy
  if (API_CONFIG.BASE_URL === undefined || API_CONFIG.BASE_URL === null) {
    throw new Error('API_BASE_URL is not defined');
  }
};

validateConfig();
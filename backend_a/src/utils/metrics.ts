import client from 'prom-client';

// Create a Registry to register the metrics
export const register = new client.Registry();

// Add default metrics (CPU, memory, event loop lag, etc.)
// Note: Using standard metric names (no prefix) for compatibility with standard dashboards
client.collectDefaultMetrics({
  register,
});

// Custom metrics for the application

// HTTP request counter
export const httpRequestCounter = new client.Counter({
  name: 'transcendence_backend_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

// HTTP request duration histogram
export const httpRequestDuration = new client.Histogram({
  name: 'transcendence_backend_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.001, 0.005, 0.015, 0.05, 0.1, 0.5, 1, 5],
  registers: [register],
});

// WebSocket connections gauge
export const websocketConnections = new client.Gauge({
  name: 'transcendence_backend_websocket_connections',
  help: 'Number of active WebSocket connections',
  registers: [register],
});

// Active games gauge
export const activeGamesGauge = new client.Gauge({
  name: 'transcendence_backend_active_games',
  help: 'Number of currently active games',
  registers: [register],
});

// Database query duration histogram
export const dbQueryDuration = new client.Histogram({
  name: 'transcendence_backend_db_query_duration_seconds',
  help: 'Duration of database queries in seconds',
  labelNames: ['query_type'],
  buckets: [0.001, 0.005, 0.015, 0.05, 0.1, 0.5, 1],
  registers: [register],
});

// User registrations counter
export const userRegistrations = new client.Counter({
  name: 'transcendence_backend_user_registrations_total',
  help: 'Total number of user registrations',
  registers: [register],
});

// User logins counter
export const userLogins = new client.Counter({
  name: 'transcendence_backend_user_logins_total',
  help: 'Total number of user logins',
  labelNames: ['method'], // 'local', '42oauth', '2fa'
  registers: [register],
});

// Game sessions counter
export const gameSessionsCounter = new client.Counter({
  name: 'transcendence_backend_game_sessions_total',
  help: 'Total number of game sessions started',
  labelNames: ['game_type'], // 'pong', 'snake', etc.
  registers: [register],
});

// Chat messages counter
export const chatMessagesCounter = new client.Counter({
  name: 'transcendence_backend_chat_messages_total',
  help: 'Total number of chat messages sent',
  registers: [register],
});

// Authentication errors counter
export const authErrorsCounter = new client.Counter({
  name: 'transcendence_backend_auth_errors_total',
  help: 'Total number of authentication errors',
  labelNames: ['error_type'],
  registers: [register],
});

/**
 * Fastify hook to automatically track HTTP metrics
 */
export function createMetricsHook() {
  return {
    onRequest: async (request: any, reply: any) => {
      request.startTime = Date.now();
    },
    onResponse: async (request: any, reply: any) => {
      const duration = (Date.now() - request.startTime) / 1000;
      const route = request.routeOptions?.url || request.url;
      const method = request.method;
      const statusCode = reply.statusCode;

      // Record metrics
      httpRequestCounter.inc({
        method,
        route,
        status_code: statusCode,
      });

      httpRequestDuration.observe(
        {
          method,
          route,
          status_code: statusCode,
        },
        duration
      );
    },
  };
}

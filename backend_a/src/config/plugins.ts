import { FastifyInstance } from 'fastify';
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

export async function registerPlugins(server: FastifyInstance) {
  await server.register(fastifyCors, {
    origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:5173'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });

  await server.register(fastifyHelmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://cdn.intra.42.fr'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        connectSrc: [
          "'self'",
          process.env.CORS_ORIGIN || 'http://localhost:5173',
          'ws://localhost:3000',
          'wss://localhost:3000',
        ],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        ...(process.env.NODE_ENV === 'production' ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    xFrameOptions: { action: 'deny' },
    xContentTypeOptions: 'nosniff',
    xXssProtection: '1; mode=block',
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  await server.register(fastifyJwt, {
    secret: process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'secret',
  });

  await server.register(fastifyCookie);

  await server.register(fastifyMultipart, {
    limits: {
      fileSize: 5 * 1024 * 1024,
    },
  });

  await server.register(fastifyStatic, {
    root: join(__dirname, '..', '..', 'uploads'),
    prefix: '/uploads/',
  });

  await server.register(fastifyRateLimit, {
    max: 10000,
    timeWindow: '15 minutes',
  });

  await server.register(fastifySocketIO, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      credentials: true,
    },
  });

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

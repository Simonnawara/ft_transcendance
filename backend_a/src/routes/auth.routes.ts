import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { UsersService } from '../services/users.service';
import { authenticate } from '../middleware/auth.middleware';
import { generateJwt, generateTwoFAToken, comparePassword, cookieName, cookieOpts } from '../utils/auth';

const usersService = new UsersService();

export async function registerAuthRoutes(server: FastifyInstance) {
  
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

  server.get('/auth/me', {
    preHandler: authenticate,
  }, async (request: FastifyRequest) => {
    const userId = (request as any).user.sub;
    const user = await usersService.findOne(userId);
    return user || request.user;
  });

  server.post('/auth/logout', async (request, reply) => {
    reply.clearCookie(cookieName);
    return { message: 'Logged out' };
  });

  server.post('/auth/register', async (request: FastifyRequest<{
    Body: { username: string; email: string; password: string };
  }>, reply: FastifyReply) => {
    try {
      const { username, email, password } = request.body;
      
      if (!username || !email || !password) {
        return reply.code(400).send({ error: 'All fields are required' });
      }

      const user = await usersService.create({ username, email, password });
      const access_token = generateJwt({
        id: user.id,
        username: user.username,
        email: user.email,
      });

      reply.setCookie(cookieName, access_token, cookieOpts);
      return reply.code(201).send({
        message: 'User created',
        access_token,
        user,
      });
    } catch (error: any) {
      return reply.code(400).send({ error: error.message });
    }
  });
}

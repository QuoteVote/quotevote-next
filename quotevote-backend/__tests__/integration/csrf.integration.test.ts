/**
 * Integration tests for cross-site request protection (#107)
 *
 * A page on another origin can send "simple" requests (form posts, text/plain) with no
 * preflight. These tests pin that /graphql refuses them before any resolver runs, and that
 * the /auth routes, which only read JSON bodies, answer a non-JSON post with a 400.
 */

import http from 'http';
import request from 'supertest';
import express from 'express';
import type { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express5';
import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLContext } from '~/types/graphql';
import { createApolloServer } from '~/apolloServer';
import { createHttpContext } from '~/context';
import { prisma } from '~/lib/prisma';
import * as auth from '~/data/utils/authentication';

jest.mock('~/data/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), error: jest.fn(), warn: jest.fn() },
}));

jest.mock('~/lib/prisma', () => ({
  prisma: { user: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn() } },
}));

const MUTATION = 'mutation { addThing(value: "qvCSRF01") }';
const PUBLIC_QUERY = 'query { posts }';

describe('Cross-site request protection (#107)', () => {
  describe('POST/GET /graphql', () => {
    const posts = jest.fn(() => ['post1']);
    const addThing = jest.fn(() => 'done');
    let app: express.Application;
    let server: ApolloServer<GraphQLContext>;

    beforeEach(async () => {
      jest.clearAllMocks();
      app = express();
      app.use(express.json());
      const httpServer = http.createServer(app);

      const schema = makeExecutableSchema({
        typeDefs: `
          type Query { posts: [String] }
          type Mutation { addThing(value: String): String }
        `,
        resolvers: { Query: { posts }, Mutation: { addThing } },
      });
      server = createApolloServer(schema, httpServer);
      await server.start();
      app.use(
        '/graphql',
        expressMiddleware(server, {
          context: async ({ req, res }) => createHttpContext({ req, res }),
        })
      );
    });

    afterEach(async () => {
      await server.stop();
    });

    it('runs a JSON request, so the refusals below are not a broken harness', async () => {
      const res = await request(app).post('/graphql').send({ query: PUBLIC_QUERY });

      expect(res.status).toBe(200);
      expect(res.body.data.posts).toEqual(['post1']);
    });

    it.each([
      ['text/plain', MUTATION],
      ['application/x-www-form-urlencoded', `query=${encodeURIComponent(MUTATION)}`],
    ])('refuses a %s mutation without a preflight and does not run it', async (type, body) => {
      const res = await request(app).post('/graphql').set('Content-Type', type).send(body);

      expect(res.status).toBe(400);
      expect(res.text).toMatch(/CSRF/i);
      expect(addThing).not.toHaveBeenCalled();
    });

    it('refuses a GET without the preflight header and does not run the query', async () => {
      const res = await request(app).get('/graphql').query({ query: PUBLIC_QUERY });

      expect(res.status).toBe(400);
      expect(posts).not.toHaveBeenCalled();
    });
  });

  describe('POST /auth/*', () => {
    const app = express();
    app.use(express.json());
    app.post('/auth/login', auth.login);
    app.post('/auth/refresh', auth.refresh);

    beforeEach(() => jest.clearAllMocks());

    it.each([
      ['/auth/login', 'text/plain', 'username=qv&password=qv'],
      ['/auth/login', 'application/x-www-form-urlencoded', 'username=qv&password=qv'],
      ['/auth/refresh', 'text/plain', 'refreshToken=qv'],
      ['/auth/refresh', 'application/x-www-form-urlencoded', 'refreshToken=qv'],
    ])('%s answers a %s post with 400 and looks nobody up', async (path, type, body) => {
      const res = await request(app).post(path).set('Content-Type', type).send(body);

      expect(res.status).toBe(400);
      expect(prisma.user.findFirst).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });
});

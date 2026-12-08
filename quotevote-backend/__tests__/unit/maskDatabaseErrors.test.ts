import http from 'http';
import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';
import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLContext } from '~/types/graphql';
import { createApolloServer } from '~/apolloServer';
import { DATABASE_ERROR_MESSAGE } from '~/data/utils/maskDatabaseErrors';
import { logger } from '~/data/utils/logger';

const PRISMA_TEXT =
  'Invalid `prisma.post.count()` invocation: Error code 51111 Invalid Regex in $regexMatch';

const typeDefs = /* GraphQL */ `
  type Query {
    known: String
    unknown: String
    validation: String
    own: String
    plain: String
  }
`;

const resolvers = {
  Query: {
    known: () => {
      throw new Prisma.PrismaClientKnownRequestError(PRISMA_TEXT, {
        code: 'P2010',
        clientVersion: 'test',
      });
    },
    unknown: () => {
      throw new Prisma.PrismaClientUnknownRequestError(PRISMA_TEXT, { clientVersion: 'test' });
    },
    validation: () => {
      throw new Prisma.PrismaClientValidationError(PRISMA_TEXT, { clientVersion: 'test' });
    },
    own: () => {
      throw new GraphQLError('Post not found', { extensions: { code: 'NOT_FOUND' } });
    },
    plain: () => {
      throw new Error('Not authorized');
    },
  },
};

describe('database errors in GraphQL responses (#880)', () => {
  const server = createApolloServer(
    makeExecutableSchema({ typeDefs, resolvers }),
    http.createServer()
  );
  const context = { contextValue: {} as GraphQLContext };
  const firstError = async (field: string) => {
    const res = await server.executeOperation({ query: `{ ${field} }` }, context);
    return res.body.kind === 'single' ? res.body.singleResult.errors?.[0] : undefined;
  };

  beforeAll(() => server.start());
  afterAll(() => server.stop());
  beforeEach(() => jest.spyOn(logger, 'error').mockImplementation(() => logger));
  afterEach(() => jest.restoreAllMocks());

  it.each(['known', 'unknown', 'validation'])(
    'a Prisma %s error reaches the client as a plain message and is logged',
    async (field) => {
      const error = await firstError(field);

      expect(error).toEqual({
        message: DATABASE_ERROR_MESSAGE,
        locations: [{ line: 1, column: 3 }],
        path: [field],
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
      expect(JSON.stringify(error)).not.toContain('prisma');
      expect(logger.error).toHaveBeenCalledWith('Database error in a GraphQL operation', {
        path: [field],
        error: PRISMA_TEXT,
      });
    }
  );

  it("a resolver's own GraphQLError passes through unchanged", async () => {
    await expect(firstError('own')).resolves.toMatchObject({
      message: 'Post not found',
      extensions: { code: 'NOT_FOUND' },
    });
  });

  it('other errors pass through unchanged', async () => {
    await expect(firstError('plain')).resolves.toMatchObject({ message: 'Not authorized' });
  });
});

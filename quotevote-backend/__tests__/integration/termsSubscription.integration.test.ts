/**
 * No live updates for a member who still has to accept a material Terms change (#723).
 * Uses the real createSubscriptionServer and createWsContext.
 */
import http from 'http';
import { createClient, type Client } from 'graphql-ws';
import { makeExecutableSchema } from '@graphql-tools/schema';
import WebSocket from 'ws';
import { createSubscriptionServer, type SubscriptionServer } from '~/subscriptions';
import { prisma } from '~/lib/prisma';
import * as auth from '~/data/utils/authentication';

jest.mock('~/data/utils/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('~/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    termsAcceptance: { findFirst: jest.fn() },
  },
}));
jest.mock('~/data/utils/authentication', () => ({ verifyToken: jest.fn() }));
jest.mock('~/data/utils/wsSession', () => ({ watchSession: jest.fn() }));
jest.mock('~/data/utils/termsPolicy', () => ({
  ...jest.requireActual('~/data/utils/termsPolicy'),
  TERMS_REACCEPTANCE: { version: '2026-12-01', effectiveFrom: new Date('2026-01-01') },
}));

const notificationSubscribe = jest.fn(async function* () {
  yield { notification: 'new notification' };
});

const schema = makeExecutableSchema({
  typeDefs: `
    type Query { notifications: [String] }
    type Subscription { notification: String }
  `,
  resolvers: { Subscription: { notification: { subscribe: notificationSubscribe } } },
});

interface OperationResult {
  data?: Record<string, unknown> | null;
  errors?: ReadonlyArray<{ message: string; extensions?: Record<string, unknown> }>;
}

describe('Terms re-acceptance over WebSocket (#723)', () => {
  let httpServer: http.Server;
  let subscriptionServer: SubscriptionServer;
  let client: Client;

  const subscribe = (): Promise<OperationResult> =>
    new Promise((resolve, reject) => {
      const unsubscribe = client.subscribe<Record<string, unknown>>(
        { query: 'subscription { notification }' },
        {
          next: (value) => {
            unsubscribe();
            resolve(value as OperationResult);
          },
          error: (error) => (Array.isArray(error) ? resolve({ errors: error }) : reject(error)),
          complete: () => resolve({}),
        }
      );
    });

  beforeEach(async () => {
    jest.clearAllMocks();
    (auth.verifyToken as jest.Mock).mockResolvedValue({ userId: '507f1f77bcf86cd799439011' });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: '507f1f77bcf86cd799439011',
      username: 'member',
      email: 'member@example.com',
      accountStatus: 'active',
    });
    httpServer = http.createServer();
    subscriptionServer = createSubscriptionServer(httpServer, { schema });
    await new Promise<void>((resolve) => httpServer.listen(0, resolve));
    const address = httpServer.address();
    if (!address || typeof address === 'string') throw new Error('No test port');
    client = createClient({
      url: `ws://127.0.0.1:${address.port}/graphql`,
      webSocketImpl: WebSocket,
      connectionParams: { authToken: 'token' },
      retryAttempts: 0,
    });
  });

  afterEach(async () => {
    await client.dispose();
    await subscriptionServer.dispose();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('refuses a subscription until the member accepts', async () => {
    (prisma.termsAcceptance.findFirst as jest.Mock).mockResolvedValue(null);

    const result = await subscribe();

    expect(result.errors?.[0].extensions?.code).toBe('TERMS_ACCEPTANCE_REQUIRED');
    expect(notificationSubscribe).not.toHaveBeenCalled();
  });

  it('allows it once they have', async () => {
    (prisma.termsAcceptance.findFirst as jest.Mock).mockResolvedValue({ id: 'acc' });

    const result = await subscribe();

    expect(result.data).toEqual({ notification: 'new notification' });
  });
});

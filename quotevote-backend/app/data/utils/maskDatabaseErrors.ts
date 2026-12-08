import { Prisma } from '@prisma/client';
import type { GraphQLFormattedError } from 'graphql';
import { unwrapResolverError } from '@apollo/server/errors';
import { logger } from './logger';

/** What the client gets in place of a database error's own text. */
export const DATABASE_ERROR_MESSAGE = 'Something went wrong. Please try again.';

const isDatabaseError = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError ||
  error instanceof Prisma.PrismaClientUnknownRequestError ||
  error instanceof Prisma.PrismaClientValidationError ||
  error instanceof Prisma.PrismaClientRustPanicError ||
  error instanceof Prisma.PrismaClientInitializationError;

/**
 * Apollo `formatError`: a Prisma error thrown out of a resolver would otherwise reach the client
 * with Prisma's full text, query details included (#880). Replace it with a plain message and
 * log the original. Every other error, including resolvers' own GraphQLErrors, passes through.
 */
export function formatGraphQLError(
  formatted: GraphQLFormattedError,
  error: unknown
): GraphQLFormattedError {
  const original = unwrapResolverError(error);
  if (!isDatabaseError(original)) return formatted;

  logger.error('Database error in a GraphQL operation', {
    path: formatted.path,
    error: original instanceof Error ? original.message : String(original),
  });
  return {
    message: DATABASE_ERROR_MESSAGE,
    locations: formatted.locations,
    path: formatted.path,
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  };
}

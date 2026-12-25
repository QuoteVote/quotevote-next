/**
 * Terms re-acceptance (#723): where a member stands, and accepting the current Terms.
 */
import { GraphQLError } from 'graphql';
import { Prisma } from '@prisma/client';
import type { GraphQLContext } from '~/types/graphql';
import {
  activeTermsReacceptance,
  CURRENT_TERMS_HASH,
  CURRENT_TERMS_VERSION,
  isCurrentTermsVersion,
  TERMS_REACCEPTANCE,
  type TermsReacceptance,
} from '~/data/utils/termsPolicy';
import { hasAcceptedTerms } from '~/data/utils/termsAcceptance';

export interface TermsStatus {
  currentVersion: string;
  /** The version members must have accepted, once a re-acceptance is set. */
  requiredVersion: string | null;
  effectiveFrom: Date | null;
  /** False only while a re-acceptance is in force and this member hasn't accepted it. */
  accepted: boolean;
  /**
   * True while a re-acceptance is set and this member hasn't accepted it yet, before and
   * after it takes effect. The frontend shows the updated Terms notice at sign-in from it.
   */
  noticePending: boolean;
}

const signedInId = (context: GraphQLContext): string => {
  const userId = context.user?._id?.toString();
  if (!userId) {
    throw new GraphQLError('Authentication required', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  return userId;
};

export async function termsStatusFor(
  context: GraphQLContext,
  userId: string,
  policy: TermsReacceptance | null = TERMS_REACCEPTANCE,
  now: Date = new Date()
): Promise<TermsStatus> {
  const active = activeTermsReacceptance(policy, now);
  const acceptedRequired = policy ? await hasAcceptedTerms(context.prisma, userId, policy) : true;
  return {
    currentVersion: CURRENT_TERMS_VERSION,
    requiredVersion: policy?.version ?? null,
    effectiveFrom: policy?.effectiveFrom ?? null,
    accepted: active ? acceptedRequired : true,
    noticePending: !acceptedRequired,
  };
}

export const termsResolver = {
  Query: {
    termsStatus: async (
      _parent: unknown,
      _args: unknown,
      context: GraphQLContext
    ): Promise<TermsStatus> => termsStatusFor(context, signedInId(context)),
  },

  Mutation: {
    /**
     * Records that the member accepted the current Terms, with the server's version,
     * hash and time. Accepting the same version again keeps the one record, and
     * earlier versions' records stay as they are.
     */
    acceptTerms: async (
      _parent: unknown,
      args: { termsVersion: string },
      context: GraphQLContext
    ): Promise<TermsStatus> => {
      const userId = signedInId(context);
      if (!isCurrentTermsVersion(args.termsVersion)) {
        throw new GraphQLError('These Terms have changed. Please reload and review them again.', {
          extensions: { code: 'BAD_USER_INPUT' },
        });
      }

      try {
        await context.prisma.termsAcceptance.upsert({
          where: { userId_termsVersion: { userId, termsVersion: CURRENT_TERMS_VERSION } },
          create: {
            userId,
            termsVersion: CURRENT_TERMS_VERSION,
            termsHash: CURRENT_TERMS_HASH,
            source: 'reacceptance',
          },
          update: {},
        });
      } catch (err) {
        // Two accepts at once: the other one saved the record.
        if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) {
          throw err;
        }
      }

      return termsStatusFor(context, userId);
    },
  },
};

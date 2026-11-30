/**
 * Terms re-acceptance (#723): once a material change takes effect, a signed-in member
 * who hasn't accepted the required version can only read where they stand, accept the
 * Terms or sign out. Every other signed-in request is refused with
 * TERMS_ACCEPTANCE_REQUIRED, over HTTP and WebSocket alike.
 */
import { GraphQLError, parse } from 'graphql';
import type { GraphQLContext } from '~/types/graphql';
import { extractRootFieldNames } from '~/data/utils/requireAuth';
import {
  activeTermsReacceptance,
  TERMS_REACCEPTANCE,
  type TermsReacceptance,
} from '~/data/utils/termsPolicy';

export const TERMS_ACCEPTANCE_REQUIRED = 'TERMS_ACCEPTANCE_REQUIRED';

/** What a member who still has to accept may do. */
export const ALLOWED_BEFORE_ACCEPTANCE: readonly string[] = ['termsStatus', 'acceptTerms'];

type TermsPrisma = Pick<GraphQLContext['prisma'], 'termsAcceptance'>;

/**
 * True when the member has accepted the required version or a later one. Versions are
 * effective dates (YYYY-MM-DD), so they compare as strings.
 */
export async function hasAcceptedTerms(
  prisma: TermsPrisma,
  userId: string,
  policy: TermsReacceptance
): Promise<boolean> {
  const acceptance = await prisma.termsAcceptance.findFirst({
    where: { userId, termsVersion: { gte: policy.version } },
    select: { id: true },
  });
  return acceptance !== null;
}

/** True when every root field of the request is allowed before acceptance. */
function onlyAllowedFields(query: unknown): boolean {
  if (typeof query !== 'string') return false;
  try {
    const fields = extractRootFieldNames(parse(query));
    return (
      fields.length > 0 &&
      fields.every(
        (field) => field.startsWith('__') || ALLOWED_BEFORE_ACCEPTANCE.includes(field)
      )
    );
  } catch {
    return false;
  }
}

export const termsAcceptanceRequiredError = (): GraphQLError =>
  new GraphQLError('Please accept the updated Terms of Service to continue.', {
    extensions: { code: TERMS_ACCEPTANCE_REQUIRED },
  });

/**
 * Refuses a signed-in member's request when they still have to accept the Terms and it
 * asks for anything else. Costs one indexed lookup per request, and only while a
 * re-acceptance is in force.
 */
export async function enforceTermsAcceptance(
  prisma: TermsPrisma,
  userId: string | null | undefined,
  queries: readonly unknown[],
  policy: TermsReacceptance | null = TERMS_REACCEPTANCE,
  now: Date = new Date()
): Promise<void> {
  const active = activeTermsReacceptance(policy, now);
  if (!active || !userId) return;
  if (queries.length > 0 && queries.every(onlyAllowedFields)) return;
  if (await hasAcceptedTerms(prisma, userId, active)) return;
  throw termsAcceptanceRequiredError();
}

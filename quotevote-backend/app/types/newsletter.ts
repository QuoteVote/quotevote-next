import type { Prisma, PrismaClient } from '@prisma/client';

export type NewsletterPrisma = Pick<PrismaClient, 'newsletterSubscriber'>;

export interface NewsletterOptIn {
  /** Trimmed and lowercased. */
  email: string;
  consentVersion: string;
  source: string;
}

/** What the confirmation email needs. The raw token is never stored. */
export interface NewsletterConfirmation {
  confirmToken: string;
  unsubscribeToken: string;
}

export interface NewsletterConfirmEmailInput {
  confirmUrl: string;
  unsubscribeUrl: string;
  expiresInDays: number;
}

export interface NewsletterEmail {
  subject: string;
  html: string;
  text: string;
}

export type NewsletterRecipientWhere = Prisma.NewsletterSubscriberWhereInput;

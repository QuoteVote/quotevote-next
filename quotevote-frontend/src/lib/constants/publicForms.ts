/**
 * Version of the consent wording in `NewsletterForm` (#945). Changing that wording needs a
 * new version here, in the backend's `NEWSLETTER_CONSENT_VERSIONS` and in
 * docs/backend/newsletter.md, because each signup records the version it agreed to.
 */
export const NEWSLETTER_CONSENT_VERSION = "2026-12-24";
export const NEWSLETTER_SOURCE_ABOUT = "about_page";

/** Same limit as the backend. */
export const MAX_CONTACT_MESSAGE_LENGTH = 5000;

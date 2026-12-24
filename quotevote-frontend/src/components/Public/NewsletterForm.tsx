"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation } from "@apollo/client/react";
import { SUBSCRIBE_TO_NEWSLETTER_MUTATION } from "@/graphql/mutations";
import { NEWSLETTER_CONSENT_VERSION, NEWSLETTER_SOURCE_ABOUT } from "@/lib/constants/publicForms";
import { publicFormError } from "@/lib/utils/publicFormError";
import { parseRequestAccessEmail } from "@/lib/validation/requestAccessSchema";
import type { NewsletterFormProps } from "@/types/access";

/**
 * Newsletter signup (#945). It creates no account or invite. The message after submitting is
 * the same for every address, so it doesn't reveal who is already subscribed.
 */
export function NewsletterForm({ id, variant }: NewsletterFormProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [subscribe, { loading }] = useMutation(SUBSCRIBE_TO_NEWSLETTER_MUTATION);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    setError("");
    setDone(false);
    const parsed = parseRequestAccessEmail(email);
    if (!parsed.success) {
      setError(parsed.message);
      return;
    }
    try {
      await subscribe({
        variables: {
          email: parsed.email,
          consentVersion: NEWSLETTER_CONSENT_VERSION,
          source: NEWSLETTER_SOURCE_ABOUT,
        },
      });
      setDone(true);
      setEmail("");
    } catch (err) {
      setError(publicFormError(err, "Failed to submit. Please try again."));
    }
  };

  const messageId = `${id}-message`;
  const consentId = `${id}-consent`;
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Newsletter signup"
      className="flex flex-col gap-2"
    >
      <div className="flex gap-2">
        <label htmlFor={id} className="sr-only">
          Email address
        </label>
        <input
          id={id}
          type="email"
          autoComplete="email"
          placeholder="Your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || done ? `${consentId} ${messageId}` : consentId}
          className="qv-auth-input h-11! min-w-0 flex-1"
        />
        <button
          type="submit"
          disabled={loading}
          className={variant === "desktop" ? "qv-auth-btn qv-auth-btn-blue" : "qv-auth-btn"}
        >
          Subscribe
        </button>
      </div>
      {/* Consent wording: a change needs a new NEWSLETTER_CONSENT_VERSION. */}
      <p id={consentId} className="qv-auth-muted m-0 text-[12.5px] leading-[1.5]!">
        By subscribing, you agree to receive future Quote.Vote newsletters and occasional product
        updates by email. You can unsubscribe at any time. See our{" "}
        <Link href="/privacy" className="qv-auth-link font-bold">
          Privacy Notice
        </Link>
        .
      </p>
      {(error || done) && (
        <p
          id={messageId}
          role={error ? "alert" : "status"}
          className={
            error ? "qv-auth-err m-0" : "m-0 text-[13px] font-semibold text-[var(--pub-green)]"
          }
        >
          {error || "Thank you! Check your inbox for a link to confirm your signup."}
        </p>
      )}
    </form>
  );
}

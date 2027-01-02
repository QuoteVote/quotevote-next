"use client";

import { useState, useSyncExternalStore } from "react";
import { useMutation } from "@apollo/client/react";
import {
  CONFIRM_NEWSLETTER_SUBSCRIPTION_MUTATION,
  UNSUBSCRIBE_FROM_NEWSLETTER_MUTATION,
} from "@/graphql/mutations";
import { NoticePage } from "@/components/Public/Notice";
import { isRefusedInput, publicFormError } from "@/lib/utils/publicFormError";
import type { NewsletterLinkPageProps, NewsletterLinkCopy } from "@/types/access";

const COPY: Record<NewsletterLinkPageProps["action"], NewsletterLinkCopy> = {
  confirm: {
    ask: "newsletterConfirm",
    done: "newsletterConfirmed",
    button: "Confirm signup",
    mutation: CONFIRM_NEWSLETTER_SUBSCRIPTION_MUTATION,
  },
  unsubscribe: {
    ask: "newsletterUnsubscribe",
    done: "newsletterUnsubscribed",
    button: "Unsubscribe",
    mutation: UNSUBSCRIBE_FROM_NEWSLETTER_MUTATION,
  },
};

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const readToken = (): string =>
  new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";

/**
 * Where the newsletter emails' links open (#945). Opening the page changes nothing: mail
 * scanners open links too, so only pressing the button confirms or unsubscribes. The token
 * comes after `#` and is never part of a page request.
 */
export function NewsletterLinkPage({ action }: NewsletterLinkPageProps) {
  const copy = COPY[action];
  // Null while rendering on the server, which can't see the token.
  const token = useSyncExternalStore<string | null>(subscribeToHash, readToken, () => null);
  const [error, setError] = useState("");
  const [deadLink, setDeadLink] = useState(false);
  const [done, setDone] = useState(false);
  const [run, { loading }] = useMutation(copy.mutation);

  if (done) return <NoticePage kind={copy.done} />;
  if (deadLink) {
    return (
      <NoticePage
        kind="newsletterLinkIncomplete"
        message={`${error}.`}
        actions={[
          action === "confirm"
            ? { label: "Sign up again", href: "/about" }
            : { label: "Contact us", href: "/about#contact" },
        ]}
      />
    );
  }
  if (token === "") return <NoticePage kind="newsletterLinkIncomplete" />;

  const submit = async () => {
    if (!token || loading) return;
    setError("");
    try {
      await run({ variables: { token } });
      setDone(true);
    } catch (err) {
      setError(publicFormError(err, "Something went wrong. Please try again."));
      setDeadLink(isRefusedInput(err));
    }
  };

  return (
    <NoticePage
      kind={copy.ask}
      message={error || undefined}
      actions={[
        {
          label: loading ? "One moment…" : copy.button,
          onClick: () => void submit(),
          primary: true,
        },
      ]}
    />
  );
}

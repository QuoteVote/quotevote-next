# Newsletter signup and contact form (#945)

The About page has two independent forms. Neither one creates or changes an account, an invite or an access request.

## Contact form

`sendContactMessage(email, message)` emails the message to `admin@quote.vote` from `SENDGRID_SENDER_EMAIL`, with `Reply-To` set to the visitor's address. It stores nothing. If the email can't be sent, the visitor sees an error and keeps what they wrote.

## Newsletter

Records are in `newsletter_subscribers` (`prisma/schema/newsletter.prisma`), with no relation to `User`. No query returns them, so only people with database access can read them.

| Step        | Mutation                        | Result                                                         |
| ----------- | ------------------------------- | -------------------------------------------------------------- |
| Sign up     | `subscribeToNewsletter`         | `pending`, and a confirmation email is sent                    |
| Confirm     | `confirmNewsletterSubscription` | `subscribed`                                                   |
| Unsubscribe | `unsubscribeFromNewsletter`     | `unsubscribed`, and any open confirmation link stops working   |

- Signing up answers the same way for every valid address, so it doesn't reveal who is subscribed.
- An unsubscribed address stays unsubscribed when someone submits it again, until its owner opens a new confirmation link.
- Confirmation links work once and expire after 7 days. Only a SHA-256 digest of the token is stored.
- Opening a link changes nothing. The visitor presses a button, so mail scanners can't confirm or unsubscribe anyone.
- Tokens come after `#` in links, so they aren't sent in page requests. Open and click tracking is off for these emails.

### Consent record

`purpose`, `consentVersion`, `source`, `optedInAt`, `confirmedAt` and `unsubscribedAt` (all times UTC). `optedInAt` is the latest signup: when it is later than `confirmedAt`, that signup hasn't been confirmed.

| Version      | Wording                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `2026-12-24` | By subscribing, you agree to receive future Quote.Vote newsletters and occasional product updates by email. You can unsubscribe at any time. See our Privacy Notice. |

When the wording changes, add a version here, in `NEWSLETTER_CONSENT_VERSIONS` (backend) and in `NEWSLETTER_CONSENT_VERSION` (frontend).

### Sending

Sending campaigns isn't built. Whoever adds it must:

- choose recipients with `NEWSLETTER_RECIPIENT_WHERE` when the send happens, not from an earlier export;
- put the subscriber's `newsletterUnsubscribeUrl` in every email;
- pass `trackingSettings` with open and click tracking off.

### Addresses collected before this change

The form used to call `requestUserAccess`, which stored the address as an access request without recording which form it came from. Those records can't be told apart from real access requests, so none of them counts as a newsletter opt-in. Don't import them; those people need to sign up and confirm.

## Before deploying

1. The Privacy Notice at `/privacy` (#569) must be live, because the signup form links to it.
2. Run `pnpm db:unique-indexes --apply` and `pnpm db:model-indexes --apply`. Until the unique index on `email` exists, simultaneous signups can create duplicates.
3. Check that `SENDGRID_SENDER_EMAIL` is a verified sender, and that `CLIENT_URL` is the public site.
4. Set `TRUST_PROXY`, otherwise only the per-address limits apply.

## For the privacy owner (#566, #569)

- **Provider:** SendGrid receives the subscriber's address, or the contact message and its sender's address. MongoDB stores subscriber records.
- **Purposes:** sending the newsletters and product updates someone asked for, and answering contact messages.
- **Independence:** deleting an account doesn't remove a subscription, and unsubscribing doesn't affect an account.
- **To decide:** how long to keep unconfirmed signups, how long to keep unsubscribed records (they are what stops future sends), and how to handle erasure requests for both. Nothing is deleted automatically today.

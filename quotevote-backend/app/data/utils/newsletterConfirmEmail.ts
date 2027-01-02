/** The double opt-in email a newsletter signup gets (#945). No images, so nothing to track. */
import { escapeHtml } from '~/data/utils/memberInviteEmail';
import type { NewsletterConfirmEmailInput, NewsletterEmail } from '~/types/newsletter';

export function buildNewsletterConfirmEmail(input: NewsletterConfirmEmailInput): NewsletterEmail {
  const subject = 'Confirm your Quote.Vote newsletter signup';
  const days = `${input.expiresInDays} days`;
  const confirmUrl = escapeHtml(input.confirmUrl);
  const unsubscribeUrl = escapeHtml(input.unsubscribeUrl);

  const text = [
    'Please confirm that you want Quote.Vote newsletters and occasional product updates at this address:',
    input.confirmUrl,
    '',
    `The link works once and expires in ${days}. If you didn't sign up, ignore this email and we won't send you updates.`,
    '',
    'Changed your mind? Unsubscribe at any time:',
    input.unsubscribeUrl,
    '',
    'Team Quote.Vote',
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:32px 16px;background:#f6f8fb;">
<table role="presentation" align="center" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border:1px solid #e4e8f0;border-radius:16px;font-family:Helvetica,Arial,sans-serif;color:#0f172a;">
<tr><td style="padding:32px;">
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:800;">Confirm your signup</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#5a6478;">Please confirm that you want Quote.Vote newsletters and occasional product updates at this address.</p>
<a href="${confirmUrl}" style="display:inline-block;background:#0e8a5a;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:10px;">Review and confirm</a>
<p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#5a6478;">The link works once and expires in ${days}. If the button doesn't work, copy this link into your browser:<br><a href="${confirmUrl}" style="color:#2457e6;word-break:break-all;">${confirmUrl}</a></p>
<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#5a6478;">If you didn't sign up, ignore this email and we won't send you updates. Changed your mind? <a href="${unsubscribeUrl}" style="color:#2457e6;">Unsubscribe</a> at any time.<br>Team Quote.Vote</p>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}

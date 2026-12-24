import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata, pageTitle } from "@/lib/seo/metadata";
import { DocsLayout } from "@/components/Public/DocsLayout";

export const metadata: Metadata = buildPageMetadata({
  title: pageTitle("Privacy Notice"),
  description:
    "How Quote.Vote collects, uses, shares, stores, and responds to requests about personal information.",
  path: "/privacy",
});

/** Effective date of this text. */
export const EFFECTIVE_DATE = "December 25, 2026";

// Approved copy from #566 and #569. Section numbers come from DocsLayout, in this order.
export default function PrivacyPage() {
  return (
    <DocsLayout
      current="privacy"
      title="Privacy Notice"
      eyebrow={`Effective ${EFFECTIVE_DATE}`}
      intro={
        "This Privacy Notice explains how personal information is handled when you visit Quote.Vote, create an account, participate in discussions, communicate with other members, or contact us."
      }
      preface={
        <>
          <p className="m-0">
            {
              "For accounts created before December 25, 2026, this version takes effect on January 24, 2027. Until then, the previous version continues to apply."
            }
          </p>
          <p className="m-0">
            <strong>{"Privacy contact:"}</strong>{" "}
            <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
              {"admin@quote.vote"}
            </a>
          </p>
          <h2 className="qv-auth-display mt-3 mb-0 text-[24px]! lg:text-[28px]!">
            {"Our Commitment to Privacy"}
          </h2>
          <p className="m-0">
            {
              "Quote.Vote is an open-source platform designed to encourage thoughtful, evidence-informed discussion."
            }
          </p>
          <p className="m-0">
            {
              "We believe people should understand what information a platform collects, how it is used, who can access it, and what choices are available to them."
            }
          </p>
          <p className="m-0">
            {"Quote.Vote is operated by "}
            <strong>{"Quote Dot Vote, PBC"}</strong>
            {', a Delaware public benefit corporation ("Quote.Vote," "we," "us," or "our").'}
          </p>
          <p className="m-0">
            {
              "This Notice applies to the Quote.Vote service that we host and operate at quote.vote. It does not apply to copies of the open-source Quote.Vote software that other people or organizations run themselves; those operators are responsible for their own privacy practices. See Section 17."
            }
          </p>
          <p className="m-0">
            {"Questions or requests concerning privacy may be directed to "}
            <strong>
              <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                {"admin@quote.vote"}
              </a>
            </strong>
            {"."}
          </p>
        </>
      }
      sections={[
        {
          id: "information-we-collect",
          title: "Information We Collect",
          body: (
            <>
              <p className="m-0">
                {
                  "We collect and process information necessary to provide, maintain, secure, and improve Quote.Vote."
                }
              </p>
              <h3 className="m-0 mt-2 text-[19px] font-bold">
                {"Account and profile information"}
              </h3>
              <p className="m-0">{"When you register or manage an account, we may collect:"}</p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">{"Email address and username."}</li>
                <li className="pl-1">
                  {
                    "Name, biography, avatar, location, website, organization name, and other profile information you choose to provide."
                  }
                </li>
                <li className="pl-1">{"Password credentials and authentication information."}</li>
                <li className="pl-1">{"Account preferences and settings."}</li>
                <li className="pl-1">
                  {"Invitation requests, invitation status, and registration information."}
                </li>
                <li className="pl-1">
                  {
                    "A record of the version of our Terms of Service you accepted and when you accepted it."
                  }
                </li>
                <li className="pl-1">
                  {
                    "Communications you send to Quote.Vote, including messages sent through contact or access-request forms by people who do not have an account."
                  }
                </li>
              </ul>
              <p className="m-0">{"Passwords are stored in hashed form."}</p>
              <h3 className="m-0 mt-2 text-[19px] font-bold">
                {"Participation and discussion information"}
              </h3>
              <p className="m-0">{"When you use Quote.Vote, we may collect and store:"}</p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">{"Posts and other written contributions."}</li>
                <li className="pl-1">{"Selected passages and quotations."}</li>
                <li className="pl-1">{"Votes, reactions, comments, and discussion activity."}</li>
                <li className="pl-1">{"Messages and conversation participation."}</li>
                <li className="pl-1">
                  {"Follow relationships, connections, and blocked accounts."}
                </li>
                <li className="pl-1">{"Notifications and activity history."}</li>
                <li className="pl-1">
                  {
                    "Reports concerning accounts or content, including reports that an account may be automated."
                  }
                </li>
              </ul>
              <p className="m-0">
                {
                  "Certain communication features also process online presence, typing indicators, message delivery status, and read receipts."
                }
              </p>
              <h3 className="m-0 mt-2 text-[19px] font-bold">{"Account standing information"}</h3>
              <p className="m-0">
                {
                  "We calculate and store indicators about each account, such as participation, conduct, and invitation-network scores, and the number of reports other participants have made about the account. We use these indicators to help manage invitations, limit abuse, and identify automated accounts."
                }
              </p>
              <h3 className="m-0 mt-2 text-[19px] font-bold">
                {"Technical and operational information"}
              </h3>
              <p className="m-0">
                {
                  "When you access the service, Quote.Vote and its infrastructure providers may process:"
                }
              </p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">
                  {
                    "IP addresses and basic browser or device information. We store IP addresses temporarily to limit repeated requests, such as invitation and password-reset requests, and to protect the service from abuse."
                  }
                </li>
                <li className="pl-1">{"Authentication tokens and session information."}</li>
                <li className="pl-1">
                  {
                    "Request times, application errors, and operational logs. Logs may include email addresses to which we send account messages."
                  }
                </li>
                <li className="pl-1">{"Security-related events and diagnostic information."}</li>
                <li className="pl-1">
                  {"Browser storage used for account access and interface preferences."}
                </li>
              </ul>
              <p className="m-0">
                {
                  "We seek to limit collection and use to legitimate purposes connected with operating the service."
                }
              </p>
            </>
          ),
        },
        {
          id: "how-we-use-information",
          title: "How We Use Information",
          body: (
            <>
              <p className="m-0">{"We use information to:"}</p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">{"Register, authenticate, and maintain accounts."}</li>
                <li className="pl-1">{"Display profiles and enable user participation."}</li>
                <li className="pl-1">
                  {"Process quotations, votes, comments, messages, and other interactions."}
                </li>
                <li className="pl-1">
                  {"Manage invitations, notifications, and account communications."}
                </li>
                <li className="pl-1">{"Support real-time discussion features."}</li>
                <li className="pl-1">{"Respond to requests, complaints, and reports."}</li>
                <li className="pl-1">
                  {"Investigate potential violations of our "}
                  <Link href="/terms" className="underline underline-offset-2">
                    {"Terms of Service"}
                  </Link>
                  {" and any community guidelines we publish."}
                </li>
                <li className="pl-1">
                  {"Calculate account standing indicators and detect abuse and automated accounts."}
                </li>
                <li className="pl-1">{"Protect accounts, participants, and infrastructure."}</li>
                <li className="pl-1">
                  {"Diagnose technical problems and improve service reliability and accessibility."}
                </li>
                <li className="pl-1">
                  {"Comply with applicable laws and lawful legal processes."}
                </li>
              </ul>
              <p className="m-0">
                {
                  "We may evaluate aggregate patterns of service usage and technical performance to understand how well the platform operates. Such processing may involve personal information where necessary."
                }
              </p>
              <p className="m-0">
                {
                  "We do not sell personal information and do not use participant information to deliver behaviorally targeted advertising."
                }
              </p>
            </>
          ),
        },
        {
          id: "public-information-and-discussions",
          title: "Public Information and Discussions",
          body: (
            <>
              <p className="m-0">{"Quote.Vote is designed to facilitate public discourse."}</p>
              <p className="m-0">
                {
                  "Information you choose to publish through public-facing features—including profiles, posts, quotations, votes, and comments—may be visible to other participants and, where the feature permits, visitors without accounts."
                }
              </p>
              <p className="m-0">
                {
                  "Discussion rooms attached to public posts are open to all participants and are not private."
                }
              </p>
              <p className="m-0">
                {
                  "Other participants may respond to, quote, link to, or reference your public contributions."
                }
              </p>
              <p className="m-0">
                {
                  "Public information may also be copied or preserved by other people outside Quote.Vote."
                }
              </p>
              <p className="m-0">
                {
                  "Your votes and the positions you take in discussions may reveal your political, social, or other views. You should consider these possibilities before posting personal or sensitive information in public discussions."
                }
              </p>
            </>
          ),
        },
        {
          id: "direct-messages-and-private-communications",
          title: "Direct Messages and Private Communications",
          body: (
            <>
              <p className="m-0">
                {
                  "Direct messages are shown in the service only to the participants in a conversation."
                }
              </p>
              <p className="m-0">
                {
                  "Direct messages are not end-to-end encrypted. They are stored on our servers in a form that Quote.Vote personnel and service providers with access to our database could read. We limit that access to people who need it and who are bound by confidentiality obligations, and we access message content only to respond to reports, investigate abuse, resolve technical problems, or comply with legal requirements."
                }
              </p>
              <p className="m-0">
                {
                  "Direct messages are not treated as publicly published contributions merely because they are stored on Quote.Vote."
                }
              </p>
              <p className="m-0">
                {
                  "However, participants in a conversation may independently copy, record, or share messages they receive. Quote.Vote cannot control every subsequent use of information disclosed by another participant."
                }
              </p>
            </>
          ),
        },
        {
          id: "moderation-reports",
          title: "Moderation Reports",
          body: (
            <>
              <p className="m-0">
                {
                  "Reports about users, content, or potential violations of our community standards are intended to be accessible only to authorized administrators."
                }
              </p>
              <p className="m-0">
                {
                  "These reports may contain information about the reporting individual, the reported individual, the alleged conduct, supporting explanations, and administrative decisions."
                }
              </p>
              <p className="m-0">
                {
                  "We use this information to assess reports, maintain community safety, enforce applicable policies, and respond to legal obligations."
                }
              </p>
              <p className="m-0">
                {
                  "We do not publish moderation reports as ordinary public content, and we do not intentionally disclose a reporter's identity to the reported participant unless required by law."
                }
              </p>
              <p className="m-0">
                {
                  "Information may be disclosed when required by applicable law or lawful legal process, as described in Section 9."
                }
              </p>
            </>
          ),
        },
        {
          id: "cookies-browser-storage-and-do-not-track",
          title: "Cookies, Browser Storage, and Do Not Track",
          body: (
            <>
              <p className="m-0">
                {"Quote.Vote uses browser storage and cookies to provide essential functionality."}
              </p>
              <p className="m-0">{"These technologies may include:"}</p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">
                  {"Authentication tokens used to maintain account sessions."}
                </li>
                <li className="pl-1">
                  {"Session-related cookies used to recognize authenticated requests."}
                </li>
                <li className="pl-1">
                  {"Locally stored preferences for appearance and interface behavior."}
                </li>
                <li className="pl-1">
                  {"Temporary application information needed for navigation and functionality."}
                </li>
              </ul>
              <p className="m-0">
                {"These mechanisms help provide the features participants request."}
              </p>
              <p className="m-0">
                {
                  "You can clear or restrict browser storage through your browser settings. Doing so may sign you out or affect your saved preferences."
                }
              </p>
              <p className="m-0">
                {
                  "Quote.Vote does not currently display third-party advertising and does not use third-party analytics or advertising trackers. We do not track participants across other websites over time."
                }
              </p>
              <p className="m-0">
                <strong>{"Do Not Track:"}</strong>
                {
                  ' Some browsers send a "Do Not Track" signal. Because we do not track participants across third-party websites, we do not change our practices in response to that signal.'
                }
              </p>
            </>
          ),
        },
        {
          id: "third-party-service-providers",
          title: "Third-Party Service Providers",
          body: (
            <>
              <p className="m-0">
                {"We rely on external service providers to operate Quote.Vote."}
              </p>
              <p className="m-0">{"Our current infrastructure includes:"}</p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">
                  <strong>{"Netlify"}</strong>
                  {" — Frontend application hosting."}
                </li>
                <li className="pl-1">
                  <strong>{"Railway"}</strong>
                  {" — Backend application hosting."}
                </li>
                <li className="pl-1">
                  <strong>{"MongoDB"}</strong>
                  {" — Database storage and related services."}
                </li>
                <li className="pl-1">
                  <strong>{"SendGrid"}</strong>
                  {
                    " — Transactional email delivery, including invitations, account-related communications, and password resets."
                  }
                </li>
              </ul>
              <p className="m-0">
                {
                  "These providers may process personal or technical information as necessary to provide services to Quote.Vote."
                }
              </p>
              <p className="m-0">
                {
                  "Their processing may include infrastructure operations, application requests, database storage, email delivery, system diagnostics, and security-related functions."
                }
              </p>
              <p className="m-0">
                {
                  "We may change service providers as the platform evolves. We will update this Notice to reflect changes in the providers that process personal information."
                }
              </p>
            </>
          ),
        },
        {
          id: "sharing-and-disclosure",
          title: "Sharing and Disclosure",
          body: (
            <>
              <p className="m-0">
                {"We may share or disclose information in the following circumstances:"}
              </p>
              <p className="m-0">
                <strong>{"Public participation:"}</strong>
                {
                  " Information you choose to make public may be available to other participants and visitors."
                }
              </p>
              <p className="m-0">
                <strong>{"Service providers:"}</strong>
                {
                  " Providers may process information necessary to deliver hosting, storage, communications, security, and other operational services."
                }
              </p>
              <p className="m-0">
                <strong>{"Your instructions:"}</strong>
                {" We share information with another service when you ask us to."}
              </p>
              <p className="m-0">
                <strong>{"Legal obligations:"}</strong>
                {" We may respond to valid legal process, as described in Section 9."}
              </p>
              <p className="m-0">
                <strong>{"Security and enforcement:"}</strong>
                {
                  " Information may be used or disclosed where reasonably necessary to investigate abuse, protect participants, secure the service, or enforce applicable agreements."
                }
              </p>
              <p className="m-0">
                <strong>{"Organizational changes:"}</strong>
                {
                  " Information may be transferred as part of a merger, acquisition, restructuring, or transfer of responsibility for operating the service. Any successor will be required to honor this Notice for information collected under it, or to give you notice and a choice before materially changing how that information is used."
                }
              </p>
              <p className="m-0">
                {
                  "We do not authorize unrestricted use of personal information by service providers for unrelated purposes."
                }
              </p>
            </>
          ),
        },
        {
          id: "law-enforcement-and-legal-requests",
          title: "Law Enforcement and Legal Requests",
          body: (
            <>
              <p className="m-0">
                {
                  "We disclose information to government authorities or private parties only in response to valid legal process, such as a subpoena, court order, or search warrant, or where we believe in good faith that disclosure is necessary to prevent imminent death or serious physical harm."
                }
              </p>
              <p className="m-0">
                {
                  "We require a search warrant before disclosing the contents of direct messages or other private communications, unless the law permits disclosure without one, such as with the consent of a participant in the conversation or in an emergency."
                }
              </p>
              <p className="m-0">
                {
                  "We review each request and may object to requests that are overly broad or legally deficient."
                }
              </p>
              <p className="m-0">
                {
                  "Unless prohibited by law or court order, or where notice would create a risk of harm, we will try to notify affected participants before disclosing their information so that they have an opportunity to object."
                }
              </p>
            </>
          ),
        },
        {
          id: "data-retention",
          title: "Data Retention",
          body: (
            <>
              <p className="m-0">
                {
                  "We retain information for the purposes described here, taking account of the type of information, technical deletion capabilities, applicable legal duties, and any narrowly justified security or investigative need. Retention schedules for different systems and providers may vary. The categories below describe how retention is assessed:"
                }
              </p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">
                  <strong>{"Account and profile information:"}</strong>
                  {
                    " while your account is active, followed by verified account-closure processing and any separately justified limited legal or security retention."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Public contributions:"}</strong>
                  {
                    " published posts, discussions and existing quotations may continue to be available after account closure, with account attribution disassociated where supported and appropriate. You may request removal or deletion of eligible content, subject to applicable rights and exceptions."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Direct messages:"}</strong>
                  {
                    " shared one-to-one correspondence may remain accessible to the surviving recipient after another participant's account closes, subject to applicable privacy rights and lawful exceptions."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Content you delete:"}</strong>
                  {
                    " eligible content removed through available controls may be hidden from ordinary public views while the underlying record remains in active systems or backups pending verified deletion or a lawful retention requirement. A fixed technical purge period must be verified before one is promised."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"IP addresses used for rate limiting:"}</strong>
                  {
                    " processed as necessary to apply rate limits and protect against abuse; the actual storage and expiration schedule depends on the verified production configuration."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Operational and security logs:"}</strong>
                  {
                    " kept according to the applicable service-provider configurations and documented security purposes, with longer preservation requiring a specific justification."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Declined or expired invitation and access requests:"}</strong>
                  {
                    " retained as needed to administer invitations, resolve requests and prevent abuse, subject to a documented retention schedule."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Moderation reports and enforcement records:"}</strong>
                  {
                    " held for legitimate review, safety and legal purposes with access restrictions and retention periods appropriate to the particular record and applicable law. Any new incident-evidence retention or quarantine procedure will be reflected here when approved and operational."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Terms acceptance records:"}</strong>
                  {
                    " retained as necessary to document which terms were accepted and when, and to address applicable legal obligations or claims, subject to legal review of their retention period."
                  }
                </li>
                <li className="pl-1">
                  <strong>{"Backups:"}</strong>
                  {
                    " may retain information until the applicable provider-managed backup expires or is overwritten. Specific schedules and restoration safeguards are verified separately from active-system deletion."
                  }
                </li>
              </ul>
              <p className="m-0">
                {
                  "Certain records may need to be preserved longer for security, legal compliance, dispute resolution, or other lawful purposes."
                }
              </p>
            </>
          ),
        },
        {
          id: "account-closure-and-deletion",
          title: "Account Closure and Deletion",
          body: (
            <>
              <p className="m-0">
                {
                  "You may request permanent account closure or the deletion of eligible personal information by contacting "
                }
                <strong>
                  <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                    {"admin@quote.vote"}
                  </a>
                </strong>
                {
                  ". We may request information reasonably necessary to verify that you are authorized to make the request. We will assess applicable rights and exceptions and explain the processing steps that are available."
                }
              </p>
              <p className="m-0">
                {"We process account closure and deletion requests manually. Email "}
                <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                  {"admin@quote.vote"}
                </a>
                {
                  " from the address on your account. We will verify your request, close your account, and confirm by email what was deleted and what remains. We will respond within 30 days. If we need more time, we will tell you why and when we expect to finish."
                }
              </p>
              <p className="m-0">
                <strong>{"Deletion and surviving material:"}</strong>
                {
                  " The requested outcome depends on the information involved, independently authored material, our actual processing capabilities, and applicable legal rights. Our intended default treatment of account closure includes:"
                }
              </p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">
                  {
                    "Revoke access and remove or disassociate account credentials, profile information and related identifiers through verified deletion procedures, except where a narrowly justified lawful retention ground applies."
                  }
                </li>
                <li className="pl-1">
                  {
                    "Previously undeleted public posts or comments may survive with a generic attribution such as 'Deleted member'; independently authored quotations and responses may remain. One-to-one direct-message history may remain available to the surviving recipient. Any applicable erasure or other privacy request is evaluated individually."
                  }
                </li>
                <li className="pl-1">
                  {
                    "Disassociate voting history from the departing account where technically supported; unwithdrawn votes may continue to contribute to aggregate totals. These totals and surviving content can still reveal information in context."
                  }
                </li>
              </ul>
              <p className="m-0">
                {
                  "Where your original post or message has been deleted, an independently authored quotation or response by another participant may still survive. Requests involving those materials are reviewed against privacy, intellectual-property, expression and other applicable rights."
                }
              </p>
              <p className="m-0">
                {
                  "Some minimal records may be preserved where necessary and lawful for terms acceptance, legal obligations, security or specific credible moderation investigations. Existing backups may expire on a different schedule from active data. We will distinguish what was removed, what remains, and why when handling a verified request."
                }
              </p>
              <p className="m-0">
                {
                  "Information previously copied or shared outside Quote.Vote may remain beyond our control."
                }
              </p>
              <p className="m-0">
                {"We will tell you if any part of your request cannot be fulfilled and why."}
              </p>
            </>
          ),
        },
        {
          id: "your-privacy-rights-and-choices",
          title: "Your Privacy Rights and Choices",
          body: (
            <>
              <p className="m-0">
                {"You may contact "}
                <strong>
                  <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                    {"admin@quote.vote"}
                  </a>
                </strong>
                {" to request:"}
              </p>
              <ul className="m-0 flex list-disc flex-col gap-2 pl-6">
                <li className="pl-1">
                  {"Access to personal information associated with your account."}
                </li>
                <li className="pl-1">
                  {"A copy of personal information you provided, in a portable format."}
                </li>
                <li className="pl-1">{"Correction of inaccurate personal information."}</li>
                <li className="pl-1">{"Closure or deletion of your account."}</li>
                <li className="pl-1">
                  {"Deletion of information you authored, where applicable."}
                </li>
                <li className="pl-1">
                  {"Information about our processing and disclosure practices."}
                </li>
                <li className="pl-1">{"Assistance with a privacy complaint or concern."}</li>
              </ul>
              <p className="m-0">
                {
                  "Depending on applicable law and your location, additional rights may include objecting to or restricting particular processing and withdrawing consent where processing relies on consent."
                }
              </p>
              <p className="m-0">
                {
                  "We may request information reasonably necessary to verify your identity before processing certain requests. We will respond within timeframes required by applicable law and explain any lawful extension and any information we are required or permitted to retain."
                }
              </p>
              <p className="m-0">
                {
                  "Requests will be evaluated and handled in accordance with applicable law. Some information may be subject to lawful exceptions."
                }
              </p>
              <p className="m-0">
                {"We do not discriminate against participants for exercising privacy rights."}
              </p>
            </>
          ),
        },
        {
          id: "information-security",
          title: "Information Security",
          body: (
            <>
              <p className="m-0">
                {
                  "We use technical and organizational practices intended to protect information against unauthorized access, alteration, disclosure, and loss."
                }
              </p>
              <p className="m-0">
                {
                  "These practices include account authentication, password hashing, and access restrictions."
                }
              </p>
              <p className="m-0">
                {"We continue to evaluate and improve security as the platform develops."}
              </p>
              <p className="m-0">{"No internet-based service can guarantee absolute security."}</p>
              <p className="m-0">
                {
                  "If we learn of a security incident affecting your personal information, we will notify you and any applicable authorities as required by law."
                }
              </p>
              <p className="m-0">
                {
                  "If you believe your account has been compromised or discover a security concern, contact "
                }
                <strong>
                  <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                    {"admin@quote.vote"}
                  </a>
                </strong>
                {"."}
              </p>
            </>
          ),
        },
        {
          id: "children-s-privacy",
          title: "Children's Privacy",
          body: (
            <>
              <p className="m-0">
                {
                  "Quote.Vote is not directed to children under 13, and participants must meet the eligibility requirements described in our "
                }
                <Link href="/terms" className="underline underline-offset-2">
                  {"Terms of Service"}
                </Link>
                {"."}
              </p>
              <p className="m-0">
                {"We do not knowingly collect personal information from children under 13."}
              </p>
              <p className="m-0">
                {
                  "If we learn that we have collected personal information from a child under 13, we will promptly delete it and close the account."
                }
              </p>
              <p className="m-0">
                {
                  "Parents or guardians who believe a child under 13 has provided information to Quote.Vote may contact "
                }
                <strong>
                  <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                    {"admin@quote.vote"}
                  </a>
                </strong>
                {"."}
              </p>
            </>
          ),
        },
        {
          id: "international-participation",
          title: "International Participation",
          body: (
            <>
              <p className="m-0">
                {
                  "Quote.Vote is operated from the United States and may be accessible to people located outside the United States."
                }
              </p>
              <p className="m-0">
                {
                  "Information is processed and stored in the United States and in other jurisdictions where our service providers maintain infrastructure."
                }
              </p>
              <p className="m-0">
                {"Privacy protections and legal requirements vary by jurisdiction."}
              </p>
              <p className="m-0">
                {
                  "Where applicable law imposes additional obligations concerning international data processing or transfers, we will seek to comply with those requirements."
                }
              </p>
            </>
          ),
        },
        {
          id: "open-source-solid-pods-and-data-portability",
          title: "Open Source, Solid Pods, and Data Portability",
          body: (
            <>
              <p className="m-0">{"Quote.Vote is developed as an open-source project."}</p>
              <p className="m-0">
                {
                  "The availability of our source code does not make private account records, personal information, or restricted communications publicly available."
                }
              </p>
              <p className="m-0">
                {"An optional Solid Pod integration is planned for a future release."}
              </p>
              <p className="m-0">
                {
                  "We will update this Notice to describe the integration's data handling practices when it becomes operational."
                }
              </p>
            </>
          ),
        },
        {
          id: "other-quote-vote-deployments",
          title: "Other Quote.Vote Deployments",
          body: (
            <>
              <p className="m-0">
                {
                  "Because Quote.Vote is open-source software, other people and organizations may run their own copies of it. This Notice does not apply to those deployments. The operator of each deployment decides how it collects and uses personal information and is responsible for its own privacy practices."
                }
              </p>
              <p className="m-0">
                {
                  "Where Quote Dot Vote, PBC hosts a deployment for a customer organization, we process personal information in that deployment on the customer's behalf and according to its instructions and our agreement with it. Questions about such a deployment should first be directed to the organization that operates it."
                }
              </p>
            </>
          ),
        },
        {
          id: "changes-to-this-privacy-notice",
          title: "Changes to This Privacy Notice",
          body: (
            <>
              <p className="m-0">
                {
                  "We may revise this Notice when our services, infrastructure, information practices, or legal obligations change."
                }
              </p>
              <p className="m-0">
                {
                  "We will post the revised Notice on this page and update the effective date at the top. We will keep prior versions available on request."
                }
              </p>
              <p className="m-0">
                {
                  "If we make material changes, we will notify account holders by email or by a prominent notice in the service before the changes take effect. An in-service notice may appear when you sign in."
                }
              </p>
              <p className="m-0">
                {
                  "If we require you to accept revised Terms of Service, we may ask you to review and accept those Terms the next time you sign in. Where applicable law requires consent before we materially change how we process previously collected personal information, we will ask for that consent separately before making the change."
                }
              </p>
            </>
          ),
        },
        {
          id: "contact",
          title: "Contact",
          body: (
            <>
              <p className="m-0">
                {
                  "Questions, concerns, complaints, and requests concerning privacy may be directed to:"
                }
              </p>
              <p className="m-0">
                <strong>{"Quote.Vote"}</strong>
                <br />
                {"Operated by Quote Dot Vote, PBC"}
                <br />
                {"Email: "}
                <a href="mailto:admin@quote.vote" className="underline underline-offset-2">
                  {"admin@quote.vote"}
                </a>
                <br />
                {"Website: "}
                <a href="https://quote.vote" className="underline underline-offset-2">
                  {"https://quote.vote"}
                </a>
              </p>
              <p className="m-0">
                {
                  "We welcome good-faith questions about our privacy practices and opportunities to make them clearer."
                }
              </p>
              <p className="m-0">
                {
                  "Our objective is to provide a space for thoughtful participation while respecting the privacy, autonomy, and legitimate interests of the people who use it."
                }
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

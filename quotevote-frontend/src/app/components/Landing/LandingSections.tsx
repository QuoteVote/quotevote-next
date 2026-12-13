import Image from "next/image";
import Link from "next/link";
import { LandingIcon } from "@/app/components/Landing/LandingIcon";
import { LandingVoteDemo } from "@/app/components/Landing/LandingVoteDemo";

/* The landing page's sections, from the approved landing design (#914). Sizes and breakpoints
   follow the design; the styles live under `.ql` in globals.css. */

const ART = "/assets/landing";
const DONATE_URL = "https://opencollective.com/quotevote/donate";
const DONATIONS_URL = "https://opencollective.com/quotevote";
const GITHUB_URL = "https://github.com/QuoteVote/quotevote-next";

export function LandingHero() {
  return (
    <section className="ql ql-hero ql-wrap" aria-labelledby="hero-title">
      <div className="ql-hero-copy">
        <h1 id="hero-title">
          Find common <span>ground</span>
        </h1>
        <p>
          Quote.Vote is an open-source, ad-free civic platform where you can highlight a passage,
          quote it, vote on the statement, and talk it through.
        </p>
        <div className="ql-actions">
          <Link className="ql-button ql-primary" href="/auths/request-access">
            Request an invitation
          </Link>
          <a className="ql-button ql-outline" href="#feed">
            Explore discussions
          </a>
        </div>
      </div>
      <div className="ql-hero-art">
        <Image
          src={`${ART}/roundtable.webp`}
          width={1448}
          height={1086}
          priority
          sizes="(max-width: 752px) 100vw, 60vw"
          alt="Six people in conversation around a table, with hand-drawn versions of themselves gathered in front."
        />
        <div className="ql-hero-note">
          <span className="ql-hero-note-icon">
            <LandingIcon name="quote" />
          </span>
          <span>
            <strong>Quote. Vote. Discuss.</strong>
            <small>A place to think together.</small>
          </span>
        </div>
      </div>
    </section>
  );
}

export function LandingValues() {
  return (
    <ul className="ql ql-values ql-wrap" aria-label="What to expect">
      <li>
        <LandingIcon name="shield" />
        Ad-free
      </li>
      <li>
        <LandingIcon name="clock" />
        Chronological feed
      </li>
      <li>
        <LandingIcon name="code" />
        Open source
      </li>
      <li>
        <LandingIcon name="people" />
        Public discussions
      </li>
    </ul>
  );
}

export function LandingSpotlight() {
  return (
    <section className="ql ql-wrap ql-spotlight" aria-labelledby="voting-title">
      <div className="ql-voting-copy">
        <h2 id="voting-title">
          Vote on the <span className="ql-blue">exact words</span>
        </h2>
        <p>Highlight a passage, vote on the statement, and see how others responded.</p>
        <ul className="ql-checklist">
          <li>
            <LandingIcon name="check" />
            Keep the original passage in view
          </li>
          <li>
            <LandingIcon name="check" />
            See where participants agree and disagree
          </li>
          <li>
            <LandingIcon name="check" />
            Read the reasons behind different views
          </li>
        </ul>
        <a className="ql-button ql-blue-outline" href="#how-it-works">
          See an example
        </a>
      </div>
      <LandingVoteDemo />
    </section>
  );
}

export function LandingDiscussions() {
  return (
    <section className="ql ql-wash ql-feed" id="discussions" aria-labelledby="feed-title">
      <div className="ql-wrap ql-feed-grid">
        <div className="ql-feed-copy">
          <h2 id="feed-title">
            See what people <span className="ql-green">are discussing</span>
          </h2>
          <p>Read a public post and see how people respond to specific passages.</p>
          <a className="ql-button ql-primary" href="#feed">
            Explore discussions
          </a>
        </div>
        <div className="ql-feed-art">
          <Image
            src={`${ART}/night-reader-reframed.webp`}
            width={1480}
            height={800}
            sizes="(max-width: 752px) 100vw, 55vw"
            alt="A man in a blue turban and sunglasses uses a laptop on a purple beanbag beside his matching cartoon avatar, with a moonlit city outside."
          />
          <div className="ql-feed-post">
            <span className="ql-tag">Example passage</span>
            <p>“Students may use AI for feedback after writing their own first draft.”</p>
            <span className="ql-feed-discussion">
              <LandingIcon name="chat" />
              “I could get feedback at home before the deadline.”
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingHowItWorks() {
  return (
    <section className="ql ql-section ql-wrap" id="how-it-works" aria-labelledby="steps-title">
      <div className="ql-heading">
        <h2 id="steps-title">
          How <span className="ql-green">Quote.Vote</span> works
        </h2>
        <p>Start with a passage. See where you agree. Talk through where you differ.</p>
      </div>
      <div className="ql-steps">
        <article className="ql-step ql-step-quote">
          <div className="ql-step-copy">
            <h3>
              <LandingIcon name="quote" /> Quote
            </h3>
            <p>Highlight the words you want to discuss and share them with your perspective.</p>
          </div>
          <Image
            className="ql-step-art"
            src={`${ART}/walkthrough-quote.webp`}
            width={1080}
            height={720}
            sizes="(max-width: 752px) 100vw, 33vw"
            alt="A student and her cartoon avatar highlight the same line on their laptops."
          />
          <blockquote className="ql-step-example">
            <mark>“Students may use AI for feedback after writing their own first draft.”</mark>
          </blockquote>
        </article>
        <article className="ql-step ql-step-vote">
          <div className="ql-step-copy">
            <h3>
              <LandingIcon name="vote" /> Vote
            </h3>
            <p>Respond to a specific statement so others can see where you stand.</p>
          </div>
          <Image
            className="ql-step-art"
            src={`${ART}/walkthrough-vote.webp`}
            width={1080}
            height={720}
            sizes="(max-width: 752px) 100vw, 33vw"
            alt="Two students and their matching avatars consider the highlighted passage and the voting options on a tablet."
          />
          <div className="ql-step-example">
            <strong className="ql-step-label">AI for student feedback</strong>
            <div className="ql-counts">
              <span className="ql-tally ql-agree">
                <LandingIcon name="thumb-up" /> Agree <strong>16</strong>
              </span>
              <span className="ql-tally ql-disagree">
                <LandingIcon name="thumb-down" /> Disagree <strong>12</strong>
              </span>
            </div>
          </div>
        </article>
        <article className="ql-step ql-step-discuss">
          <div className="ql-step-copy">
            <h3>
              <LandingIcon name="chat" /> Discuss
            </h3>
            <p>Read other perspectives and explain the reasons behind yours.</p>
          </div>
          <Image
            className="ql-step-art"
            src={`${ART}/walkthrough-discuss.webp`}
            width={1080}
            height={720}
            sizes="(max-width: 752px) 100vw, 33vw"
            alt="A student and teacher discuss a marked-up draft while their cartoon avatars mirror the conversation."
          />
          <div className="ql-step-example ql-step-replies">
            <blockquote>
              <strong className="ql-step-label">Student</strong> “I could get feedback at home
              before the deadline.”
            </blockquote>
            <blockquote>
              <strong className="ql-step-label">Teacher</strong> “I’d want to see what they wrote
              before they got that feedback.”
            </blockquote>
          </div>
        </article>
      </div>
    </section>
  );
}

export function LandingStory() {
  return (
    <section className="ql ql-wash ql-story ql-section" aria-labelledby="story-title">
      <div className="ql-wrap">
        <div className="ql-heading">
          <span className="ql-tag ql-story-label">EXAMPLE</span>
          <h2 id="story-title">
            A classroom talks through <span className="ql-blue">AI and schoolwork</span>
          </h2>
          <p>
            Students and a teacher discuss when AI feedback could help and what they’d need to try
            it.
          </p>
        </div>
        <div className="ql-story-layout">
          <Image
            className="ql-story-art"
            src={`${ART}/schoolwork-discussion.webp`}
            width={1536}
            height={1024}
            sizes="(max-width: 992px) 100vw, 55vw"
            alt="Two students and a teacher discuss a marked-up draft and laptop feedback, with their matching cartoon avatars in front."
          />
          <ol className="ql-story-panels">
            <li className="ql-story-panel ql-sunny">
              <h3>Read the proposal</h3>
              <blockquote>
                “Our school is drafting an AI policy. Where should we draw the line?”
              </blockquote>
            </li>
            <li className="ql-story-panel ql-lavender">
              <h3>Quote a passage</h3>
              <blockquote>
                <mark>“Students may use AI for feedback after writing their own first draft.”</mark>
              </blockquote>
            </li>
            <li className="ql-story-panel ql-mint">
              <h3>Compare priorities</h3>
              <blockquote>
                <strong>Student</strong> “I could get feedback at home before the deadline.”
              </blockquote>
              <blockquote>
                <strong>Teacher</strong> “I’d want to see what they wrote before they got that
                feedback.”
              </blockquote>
            </li>
            <li className="ql-story-panel ql-peach">
              <h3>Share the feedback</h3>
              <blockquote>
                “Let’s try it on one assignment. Students submit their first draft and explain which
                suggestions they used.”
              </blockquote>
            </li>
          </ol>
        </div>
        <div className="ql-actions">
          <a className="ql-button ql-blue-outline" href="#feed">
            Explore discussions
          </a>
        </div>
      </div>
    </section>
  );
}

const COMMUNITIES = [
  {
    id: "schools-and-universities",
    title: "Schools and universities",
    text: "Invite students to weigh in on campus policies, student fees, and shared spaces.",
    image: "campus-courtyard-revised.webp",
    alt: "Three students and their cartoon avatars compare campus courtyard designs. On the left, a man in a blue turban holds a sketch of a shaded study area.",
  },
  {
    id: "teams-and-workplaces",
    title: "Teams and workplaces",
    text: "Discuss proposals and see where colleagues stand on specific priorities.",
    image: "workplace-priorities.webp",
    alt: "Three coworkers and their matching cartoon avatars compare two product mockups.",
  },
  {
    id: "government",
    title: "Government",
    text: "Invite residents to respond to specific proposals on budgets, transportation, and public spaces.",
    image: "government-budget-discussion.webp",
    alt: "Three residents and their cartoon counterparts compare a safer school crossing with park improvements on a neighborhood plan.",
  },
];

export function LandingCommunities() {
  return (
    <section className="ql ql-section ql-wrap" id="communities" aria-labelledby="communities-title">
      <div className="ql-heading">
        <h2 id="communities-title">
          Discuss what matters <span className="ql-green">to your community</span>
        </h2>
        <p>
          From classrooms to city halls, give people a way to respond to specific ideas before a
          decision is made.
        </p>
      </div>
      <div className="ql-community-grid">
        {COMMUNITIES.map((c) => (
          <article key={c.id} className="ql-community-card" id={c.id}>
            <div className="ql-community-art">
              <Image
                src={`${ART}/${c.image}`}
                width={1440}
                height={720}
                sizes="(max-width: 752px) 100vw, 33vw"
                alt={c.alt}
              />
            </div>
            <div className="ql-community-copy">
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </div>
          </article>
        ))}
        <article className="ql-compact ql-sunny">
          <LandingIcon name="people" />
          <div>
            <h3>Parent groups</h3>
            <p>Compare ideas for school events, schedules, and shared priorities.</p>
          </div>
        </article>
        <article className="ql-compact ql-lavender">
          <LandingIcon name="chat" />
          <div>
            <h3>Unions and organizations</h3>
            <p>Hear members’ views on proposals before taking a position.</p>
          </div>
        </article>
        <article className="ql-compact ql-mint">
          <LandingIcon name="heart" />
          <div>
            <h3>Nonprofits and advocacy groups</h3>
            <p>Invite the people affected by a proposal to help shape it.</p>
          </div>
        </article>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "Why do I need an invitation?",
    a: "We’re welcoming new members as the community grows. Request an invitation to join the discussion.",
  },
  {
    q: "Can I read without an account?",
    a: "Yes. Anyone can read public posts and discussions. Members can quote, vote, and join discussions.",
  },
  {
    q: "Is Quote.Vote free to use?",
    a: "Yes. Public access is free and supported by donations. Organizations can pay for a private instance.",
  },
  {
    q: "Is the code public?",
    a: (
      <>
        Yes. View the source code and learn how to contribute on{" "}
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
        .
      </>
    ),
  },
];

export function LandingSupport() {
  return (
    <div className="ql ql-support ql-wrap ql-section">
      <section className="ql-donate" id="donate" aria-labelledby="donate-title">
        <Image
          className="ql-donate-art"
          src={`${ART}/library-celebration-grouped.webp`}
          width={1100}
          height={810}
          sizes="(max-width: 752px) 100vw, 352px"
          alt="A man in a pink sweater and two women celebrate outside a public library with their matching cartoon avatars."
        />
        <h2 id="donate-title">Help keep public access free</h2>
        <a
          className="ql-button ql-white-button"
          href={DONATE_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Donate
        </a>
        <a className="ql-text-link" href={DONATIONS_URL} target="_blank" rel="noopener noreferrer">
          About donations
        </a>
      </section>
      <div className="ql-support-details">
        <section id="faq" aria-labelledby="faq-title">
          <div className="ql-faq-heading">
            <div>
              <h2 id="faq-title">Frequently asked questions</h2>
              <p>Answers about invitations, access, and open source.</p>
            </div>
            <Link className="ql-button ql-blue-outline" href="/about">
              Read our mission
            </Link>
          </div>
          <div className="ql-faq-grid">
            {FAQ.map((item) => (
              <details key={item.q}>
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="ql-newsletter" aria-labelledby="newsletter-title">
          <div>
            <h2 id="newsletter-title">Stay in touch</h2>
            <p>Get updates on Quote.Vote and the people building it.</p>
          </div>
          <Link className="ql-button ql-blue-button" href="/about#about-newsletter">
            Subscribe
          </Link>
        </section>
      </div>
    </div>
  );
}

export function LandingClosing() {
  return (
    <section className="ql ql-closing ql-band" aria-labelledby="join-title">
      <div className="ql-wrap ql-closing-inner">
        <div>
          <h2 id="join-title">Join the discussion</h2>
          <p>Read public discussions or request an invitation to share your perspective.</p>
        </div>
        <div className="ql-actions">
          <Link className="ql-button ql-primary" href="/auths/request-access">
            Request an invitation
          </Link>
          <a className="ql-button ql-outline" href="#feed">
            Explore discussions
          </a>
        </div>
      </div>
    </section>
  );
}

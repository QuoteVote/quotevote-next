import Link from "next/link";
import { Mail } from "lucide-react";
import { Wordmark } from "@/components/AppShell/Wordmark";
import type { PublicFooterProps } from "@/types/access";

const DONATE_URL = "https://opencollective.com/quotevote/donate";
const GITHUB_URL = "https://github.com/QuoteVote/quotevote-next";

/** The dark footer of the landing page: brand, links, support and policies. */
export function PublicFooter({ exploreHref = "#feed" }: PublicFooterProps) {
  return (
    <footer aria-label="Site footer" className="ql ql-footer ql-band">
      <div className="ql-wrap">
        <div className="ql-footer-main">
          <div className="ql-footer-brand">
            <Wordmark className="ql-wordmark" />
            <p>An open-source, ad-free civic platform for thoughtful public discussion.</p>
            <div className="ql-footer-social">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Quote.Vote on GitHub"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.4 1.1 2.9.8.1-.7.4-1.1.7-1.3-2.2-.3-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2z" />
                </svg>
              </a>
              <a href="mailto:admin@quote.vote" aria-label="Contact us">
                <Mail size={19} aria-hidden="true" />
              </a>
            </div>
          </div>
          <nav aria-label="Platform">
            <h2>Platform</h2>
            <a href={exploreHref}>Explore discussions</a>
            <a href="#how-it-works">How it works</a>
            <a href="#communities">Communities</a>
            <Link href="/auths/login">Sign in</Link>
          </nav>
          <nav aria-label="About">
            <h2>About</h2>
            <Link href="/about">Our mission</Link>
            <a href={DONATE_URL} target="_blank" rel="noopener noreferrer">
              Donate
            </a>
          </nav>
          <nav aria-label="Resources">
            <h2>Resources</h2>
            <Link href="/contributing">Contributing</Link>
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            <Link href="/code-of-conduct">Code of Conduct</Link>
          </nav>
          <div className="ql-footer-support">
            <h2>Support us</h2>
            <p>Donations help keep public access free.</p>
            <a
              className="ql-button ql-white-button"
              href={DONATE_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Donate
            </a>
          </div>
        </div>
        <div className="ql-footer-base">
          <span>© {new Date().getFullYear()} Quote.Vote</span>
          <nav aria-label="Policies">
            <Link href="/terms">Terms of Service</Link>
            <Link href="/code-of-conduct">Code of Conduct</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

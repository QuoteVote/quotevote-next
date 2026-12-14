"use client";

import { useState } from "react";
import { LandingIcon } from "@/app/components/Landing/LandingIcon";
import type { LandingVoteOption } from "@/types/access";

const OPTIONS: LandingVoteOption[] = [
  { vote: "Agree", pair: "position", tone: "agree", icon: "thumb-up" },
  { vote: "Disagree", pair: "position", tone: "disagree", icon: "thumb-down" },
  { vote: "True", pair: "claim", tone: "agree", icon: "check" },
  { vote: "False", pair: "claim", tone: "disagree", icon: "cross" },
  { vote: "Like", pair: "reaction", tone: "agree", icon: "heart" },
  { vote: "Dislike", pair: "reaction", tone: "disagree", icon: "heart-break" },
];

const AGREE_TOTAL = 21;
const DISAGREE_TOTAL = 7;

/**
 * The example discussion on the landing page. Visitors can try the vote buttons: one choice per
 * pair, a second click clears it, and Agree or Disagree moves the first passage's count.
 * Nothing is sent anywhere.
 */
export function LandingVoteDemo() {
  const [picked, setPicked] = useState<Partial<Record<LandingVoteOption["pair"], string>>>({});
  const [feedback, setFeedback] = useState("");

  const choose = ({ vote, pair }: LandingVoteOption) => {
    const clearing = picked[pair] === vote;
    setPicked((cur) => ({ ...cur, [pair]: clearing ? undefined : vote }));
    setFeedback(clearing ? "Example vote cleared." : `Your example vote: ${vote}.`);
  };

  const agree = AGREE_TOTAL + (picked.position === "Agree" ? 1 : 0);
  const disagree = DISAGREE_TOTAL + (picked.position === "Disagree" ? 1 : 0);

  return (
    <article className="ql-vote-demo" id="example" aria-labelledby="example-title">
      <div className="ql-vote-card">
        <span className="ql-tag">Example discussion</span>
        <h3 id="example-title">How should the city spend this year&apos;s parks budget?</h3>
        <ul className="ql-passages">
          <li>
            <p>
              <mark>“Fix the playgrounds we have before building new ones.”</mark>
            </p>
            <div className="ql-counts">
              <span className="ql-tally ql-agree">
                Agree <strong data-testid="example-agree-total">{agree}</strong>
              </span>
              <span className="ql-tally ql-disagree">
                Disagree <strong data-testid="example-disagree-total">{disagree}</strong>
              </span>
            </div>
          </li>
          <li>
            <p>“Keep libraries open on Sundays, even if it means planting fewer trees.”</p>
            <div className="ql-counts">
              <span className="ql-tally ql-agree">
                Agree <strong>14</strong>
              </span>
              <span className="ql-tally ql-disagree">
                Disagree <strong>14</strong>
              </span>
            </div>
          </li>
          <li>
            <p>“Put any project over $1 million to a public vote.”</p>
            <div className="ql-counts">
              <span className="ql-tally ql-agree">
                Agree <strong>25</strong>
              </span>
              <span className="ql-tally ql-disagree">
                Disagree <strong>3</strong>
              </span>
            </div>
          </li>
        </ul>
        <details className="ql-replies">
          <summary>Read two responses</summary>
          <figure>
            <blockquote>
              “Half the swings at Lincoln Park have been broken since spring.”
            </blockquote>
            <figcaption>Resident</figcaption>
          </figure>
          <figure>
            <blockquote>
              “Repairs now cost less than replacing the equipment in two years.”
            </blockquote>
            <figcaption>Parks staff</figcaption>
          </figure>
        </details>
      </div>
      <div className="ql-vote-controls">
        <p id="vote-label">Try voting on the highlighted passage</p>
        <div className="ql-poll" role="group" aria-labelledby="vote-label">
          {OPTIONS.map((option) => (
            <button
              key={option.vote}
              type="button"
              className={option.tone === "agree" ? "ql-agree" : "ql-disagree"}
              aria-pressed={picked[option.pair] === option.vote}
              onClick={() => choose(option)}
            >
              <LandingIcon name={option.icon} /> {option.vote}
            </button>
          ))}
        </div>
        <div className="ql-vote-feedback" role="status">
          {feedback}
        </div>
      </div>
    </article>
  );
}

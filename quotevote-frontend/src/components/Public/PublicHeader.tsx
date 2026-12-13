"use client";

import { useState } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/AppShell/Wordmark";
import { LandingIcon } from "@/app/components/Landing/LandingIcon";
import type { PublicHeaderProps } from "@/types/access";

const DEFAULT_LINKS = [
  { href: "#feed", label: "Explore discussions" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#communities", label: "Communities" },
  { href: "/about", label: "About" },
];

/**
 * The top bar of the landing page: wordmark, section links, Request an invitation and Sign in.
 * Below 992px wide the links fold behind a Menu button.
 */
export function PublicHeader({ links = DEFAULT_LINKS }: PublicHeaderProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="ql ql-header">
      <div className="ql-header-inner ql-wrap">
        <Wordmark className="ql-wordmark" />
        <button
          type="button"
          className="ql-button ql-outline ql-menu-toggle"
          aria-expanded={open}
          aria-controls="main-navigation"
          onClick={() => setOpen((v) => !v)}
        >
          <LandingIcon name="menu" />
          <span>Menu</span>
        </button>
        <nav id="main-navigation" aria-label="Main navigation" className="ql-nav" data-open={open}>
          {links.map((link) =>
            link.href.startsWith("/") ? (
              <Link key={link.href} href={link.href} onClick={close}>
                {link.label}
              </Link>
            ) : (
              <a key={link.href} href={link.href} onClick={close}>
                {link.label}
              </a>
            )
          )}
          <div className="ql-nav-actions">
            <Link href="/auths/request-access" className="ql-button ql-outline ql-blue-outline">
              Request an invitation
            </Link>
            <Link href="/auths/login" className="ql-button ql-outline">
              Sign in
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}

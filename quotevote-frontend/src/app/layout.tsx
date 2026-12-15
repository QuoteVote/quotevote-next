import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { ApolloProviderWrapper } from "@/lib/apollo";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AuthModalProvider } from "@/context/AuthModalContext";
import { AuthGateDialog } from "@/components/AuthGateDialog";
import { TermsReacceptanceDialog } from "@/components/TermsReacceptanceDialog";
import { SessionKeeper } from "@/components/SessionKeeper";
import { ThemeContextProvider } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";
import {
  quoteFont,
  redesignFont,
  redesignItalicFont,
  wordmarkFont,
  feedFont,
} from "@/lib/fonts/redesignFont";
import { DEFAULT_DESCRIPTION, SITE_NAME, getSiteUrl } from "@/lib/seo/metadata";
import "./globals.css";

/**
 * Global Providers Setup:
 * 
 * - ApolloProviderWrapper: Provides Apollo Client context for GraphQL queries/mutations
 *   All client components can use useQuery, useMutation, etc.
 * 
 * - AuthModalProvider: Provides auth modal context for request invite dialog
 *   Used by auth pages and other components that need to show the invite dialog
 * 
 * - Zustand Store: No provider needed - the store is available globally via useAppStore hook
 *   Import and use: import { useAppStore } from '@/store'
 * 
 * Provider order: ErrorBoundary > ApolloProvider > AuthModalProvider > children
 * This ensures error handling wraps all providers and Apollo/AuthModal are available to all children.
 */

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: "Quote.Vote - Text-First Platform for Thoughtful Dialogue",
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ["quote", "vote", "dialogue", "civic engagement", "open source", "democracy", "discussion"],
  authors: [{ name: "Quote.Vote Team" }],
  openGraph: {
    title: SITE_NAME,
    description: "A text-first platform for thoughtful public dialogue",
    siteName: SITE_NAME,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: "A text-first platform for thoughtful public dialogue",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>): ReactNode {
  return (
    <html lang="en" suppressHydrationWarning>
      {/* Inline script runs before paint to prevent dark-mode flash */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=localStorage.getItem('themeMode');if(m==='dark')document.documentElement.classList.add('dark');var n=localStorage.getItem('neoBrutalism');if(n==='on')document.documentElement.classList.add('neo-brutalism');}catch(e){}})()`,
          }}
        />
      </head>
      <body
        className={cn(
          inter.variable,
          redesignFont.variable,
          wordmarkFont.variable,
          feedFont.variable,
          redesignItalicFont.variable,
          quoteFont.variable,
          "font-sans antialiased"
        )}
      >
        <ErrorBoundary>
          <ApolloProviderWrapper>
            <ThemeContextProvider>
              <AuthModalProvider>
                {children}
                <AuthGateDialog />
                <TermsReacceptanceDialog />
                <SessionKeeper />
                <Toaster position="top-right" richColors closeButton />
              </AuthModalProvider>
            </ThemeContextProvider>
          </ApolloProviderWrapper>
        </ErrorBoundary>
      </body>
    </html>
  );
}

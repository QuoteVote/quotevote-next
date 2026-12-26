'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useApolloClient, useMutation, useQuery } from '@apollo/client/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ACCEPT_TERMS } from '@/graphql/mutations'
import { GET_TERMS_STATUS } from '@/graphql/queries'
import { CURRENT_TERMS_VERSION } from '@/lib/constants/terms'
import { removeToken } from '@/lib/auth'
import { registerTermsGateHandler } from '@/lib/terms-gate'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store/useAppStore'
import type { AcceptTermsData, AcceptTermsVariables, TermsStatusData } from '@/types/terms'

const ACCEPT_FAILED = 'We couldn’t save your acceptance. Please try again.'

/** "Not now" on the notice lasts for this browser session, per member and Terms version. */
const noticeDismissKey = (userId: string, version: string): string =>
  `qv-terms-notice-dismissed:${userId}:${version}`

function readDismissed(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function formatEffectiveDate(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * Tells a signed-in member about updated Terms of Service and Privacy Notice (#723).
 *
 * Before the new Terms take effect it's a notice: shown at sign-in to members who haven't
 * accepted them yet, with Accept or Not now (asked again next session). New members accept
 * the current Terms when they sign up, so they never see it. Once the Terms are in force,
 * the server refuses a member's other requests until they accept, so the prompt stays
 * open: they can read the Terms, accept them, or sign out. Accepting reloads what the page
 * was showing, so they carry on where they were.
 */
export function TermsReacceptanceDialog() {
  const [gated, setGated] = useState(false)
  // Kept per member, so a different member signing in on this browser is still asked.
  const [acceptedBy, setAcceptedBy] = useState<string | null>(null)
  const [dismissedKey, setDismissedKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const user = useAppStore((s) => s.user.data)
  const userId = String(user?._id ?? user?.id ?? '')
  const { data } = useQuery<TermsStatusData>(GET_TERMS_STATUS, {
    skip: !userId,
    fetchPolicy: 'network-only',
  })
  const status = userId ? data?.termsStatus : null
  const dismissKey = status?.requiredVersion
    ? noticeDismissKey(userId, status.requiredVersion)
    : null
  const acceptRef = useRef<HTMLButtonElement>(null)
  const client = useApolloClient()
  const router = useRouter()
  const logout = useAppStore((s) => s.logout)
  const [acceptTerms, { loading }] = useMutation<AcceptTermsData, AcceptTermsVariables>(
    ACCEPT_TERMS
  )

  useEffect(() => {
    registerTermsGateHandler(() => {
      setAcceptedBy(null)
      setGated(true)
    })
    return () => registerTermsGateHandler(null)
  }, [])

  const required = gated || (status ? !status.accepted : false)
  // The status only arrives in the browser, so sessionStorage is there to read.
  const dismissed = !!dismissKey && (dismissedKey === dismissKey || readDismissed(dismissKey))
  const notice = !required && !!status?.noticePending && !dismissed
  const open = acceptedBy !== userId && (required || notice)
  const effectiveDate = formatEffectiveDate(status?.effectiveFrom ?? null)

  const handleNotNow = () => {
    if (dismissKey) {
      try {
        window.sessionStorage.setItem(dismissKey, '1')
      } catch {
        // Private mode: it closes for now and comes back on the next page load.
      }
    }
    setDismissedKey(dismissKey)
  }

  const handleAccept = async () => {
    setError('')
    try {
      const { data } = await acceptTerms({ variables: { termsVersion: CURRENT_TERMS_VERSION } })
      if (!data?.acceptTerms?.accepted) {
        setError(ACCEPT_FAILED)
        return
      }
      setAcceptedBy(userId)
      setGated(false)
      await client.refetchQueries({ include: 'active' })
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : ACCEPT_FAILED)
    }
  }

  const handleSignOut = () => {
    removeToken()
    client.stop()
    void client.clearStore()
    logout()
    setGated(false)
    router.push('/auths/login')
  }

  return (
    // Once the Terms are in force, closing without a choice isn't offered: the rest of the
    // app is refused until then. The notice before that closes like Not now.
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !required) handleNotNow()
      }}
    >
      <DialogContent
        showCloseButton={false}
        // Start on the main action rather than the first control.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          acceptRef.current?.focus()
        }}
        onEscapeKeyDown={(e) => {
          if (required) e.preventDefault()
        }}
        onPointerDownOutside={(e) => {
          if (required) e.preventDefault()
        }}
        onInteractOutside={(e) => {
          if (required) e.preventDefault()
        }}
        data-testid={required ? 'terms-reacceptance-dialog' : 'terms-notice-dialog'}
        className={cn(
          'qv-auth gap-0 rounded-[24px] border-0 bg-[var(--auth-surface)] p-6 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.6)] sm:max-w-[520px] sm:p-8',
          '[.neo-brutalism_&]:rounded-[4px] [.neo-brutalism_&]:border-2 [.neo-brutalism_&]:border-[var(--auth-line)] [.neo-brutalism_&]:shadow-[6px_6px_0_var(--auth-line)]'
        )}
      >
        <div className="flex flex-col gap-[18px]">
          <DialogHeader className="gap-3 text-left">
            <DialogTitle className="qv-auth-display text-[26px]! leading-[1.08]! font-extrabold! sm:text-[30px]!">
              {required
                ? 'We’ve updated our Terms of Service'
                : 'We’ve updated our Terms and Privacy Notice'}
            </DialogTitle>
            <DialogDescription className="qv-auth-muted m-0 text-[15px]! leading-[1.55]!">
              {required
                ? 'Please read the updated Terms and accept them to keep using Quote.Vote. If you’d rather not, you can sign out.'
                : `Please take a moment to read them. The updated Terms apply to existing accounts from ${
                    effectiveDate ?? 'their effective date'
                  }, and you’ll need to accept them to keep using Quote.Vote after that.`}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Link
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="qv-auth-link self-start text-[15px] font-semibold"
            >
              Read the Terms of Service
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
            <Link
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="qv-auth-link self-start text-[15px] font-semibold"
            >
              Read the Privacy Notice
              <span className="sr-only"> (opens in a new tab)</span>
            </Link>
          </div>

          {error ? (
            <p role="alert" className="qv-auth-err m-0 text-sm!">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={required ? handleSignOut : handleNotNow}
              disabled={loading}
              className="qv-auth-btn qv-auth-btn-lg qv-auth-btn-ghost"
            >
              {required ? 'Sign out' : 'Not now'}
            </button>
            <button
              ref={acceptRef}
              type="button"
              onClick={() => void handleAccept()}
              disabled={loading}
              className="qv-auth-btn qv-auth-btn-primary qv-auth-btn-lg"
            >
              {loading ? 'Saving...' : required ? 'Accept and continue' : 'Accept'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

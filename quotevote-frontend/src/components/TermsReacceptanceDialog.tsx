'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useApolloClient, useMutation } from '@apollo/client/react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ACCEPT_TERMS } from '@/graphql/mutations'
import { CURRENT_TERMS_VERSION } from '@/lib/constants/terms'
import { removeToken } from '@/lib/auth'
import { registerTermsGateHandler } from '@/lib/terms-gate'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store/useAppStore'
import type { AcceptTermsData, AcceptTermsVariables } from '@/types/terms'

const ACCEPT_FAILED = 'We couldn’t save your acceptance. Please try again.'

/**
 * Asks a signed-in member to accept a material change to the Terms of Service (#723).
 * The server refuses their other requests until they do, so the prompt stays open: they
 * can read the Terms, accept them, or sign out. Accepting reloads what the page was
 * showing, so they carry on where they were.
 */
export function TermsReacceptanceDialog() {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const acceptRef = useRef<HTMLButtonElement>(null)
  const client = useApolloClient()
  const router = useRouter()
  const logout = useAppStore((s) => s.logout)
  const [acceptTerms, { loading }] = useMutation<AcceptTermsData, AcceptTermsVariables>(
    ACCEPT_TERMS
  )

  useEffect(() => {
    registerTermsGateHandler(() => setOpen(true))
    return () => registerTermsGateHandler(null)
  }, [])

  const handleAccept = async () => {
    setError('')
    try {
      const { data } = await acceptTerms({ variables: { termsVersion: CURRENT_TERMS_VERSION } })
      if (!data?.acceptTerms?.accepted) {
        setError(ACCEPT_FAILED)
        return
      }
      setOpen(false)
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
    setOpen(false)
    router.push('/auths/login')
  }

  return (
    // Closing without a choice isn't offered: the rest of the app is refused until then.
    <Dialog open={open} onOpenChange={() => undefined}>
      <DialogContent
        showCloseButton={false}
        // Start on the main action rather than the first control, Sign out.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          acceptRef.current?.focus()
        }}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        data-testid="terms-reacceptance-dialog"
        className={cn(
          'qv-auth gap-0 rounded-[24px] border-0 bg-[var(--auth-surface)] p-6 shadow-[0_40px_90px_-30px_rgba(0,0,0,0.6)] sm:max-w-[520px] sm:p-8',
          '[.neo-brutalism_&]:rounded-[4px] [.neo-brutalism_&]:border-2 [.neo-brutalism_&]:border-[var(--auth-line)] [.neo-brutalism_&]:shadow-[6px_6px_0_var(--auth-line)]'
        )}
      >
        <div className="flex flex-col gap-[18px]">
          <DialogHeader className="gap-3 text-left">
            <DialogTitle className="qv-auth-display text-[26px]! leading-[1.08]! font-extrabold! sm:text-[30px]!">
              We’ve updated our Terms of Service
            </DialogTitle>
            <DialogDescription className="qv-auth-muted m-0 text-[15px]! leading-[1.55]!">
              Please read the updated Terms and accept them to keep using Quote.Vote. If you’d
              rather not, you can sign out.
            </DialogDescription>
          </DialogHeader>

          <Link
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="qv-auth-link self-start text-[15px] font-semibold"
          >
            Read the Terms of Service
            <span className="sr-only"> (opens in a new tab)</span>
          </Link>

          {error ? (
            <p role="alert" className="qv-auth-err m-0 text-sm!">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleSignOut}
              disabled={loading}
              className="qv-auth-btn qv-auth-btn-lg qv-auth-btn-ghost"
            >
              Sign out
            </button>
            <button
              ref={acceptRef}
              type="button"
              onClick={() => void handleAccept()}
              disabled={loading}
              className="qv-auth-btn qv-auth-btn-primary qv-auth-btn-lg"
            >
              {loading ? 'Saving...' : 'Accept and continue'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

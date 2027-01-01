'use client'

import { useState } from 'react'
import { useQuery, useMutation } from '@apollo/client/react'
import { AlertCircle, Users, Award, Search, UserX } from 'lucide-react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { GET_USERS } from '@/graphql/queries'
import { DISABLE_USER, ENABLE_USER, UPDATE_USER } from '@/graphql/mutations'
import { useDebounce } from '@/hooks/useDebounce'
import { replaceGqlError } from '@/lib/utils/replaceGqlError'
import type { AdminUser, GetUsersResponse } from '@/types/admin'

/** How many members the list shows at once; search finds the rest. */
const USER_LIST_LIMIT = 100

/** A closed account is one an admin or moderator disabled. */
const isClosed = (user: AdminUser): boolean => user.accountStatus === 'disabled'

type AccountAction = { user: AdminUser; close: boolean }

function StatusBadge({ user }: { user: AdminUser }) {
  if (isClosed(user)) {
    return (
      <Badge variant="outline" className="border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-400 text-xs">
        Closed
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="border-[#52b274]/30 bg-[#52b274]/10 text-[#2f7d4c] dark:text-[#7fd39d] text-xs">
      Active
    </Badge>
  )
}

export default function UserManagementTab() {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounce(search.trim(), 300)
  const [pending, setPending] = useState<AccountAction | null>(null)

  const { data, previousData, loading, error, refetch } = useQuery<GetUsersResponse>(GET_USERS, {
    variables: { limit: USER_LIST_LIMIT, offset: 0, ...(debouncedSearch ? { search: debouncedSearch } : {}) },
    errorPolicy: 'all',
    fetchPolicy: 'cache-and-network',
  })

  const [updateUser] = useMutation(UPDATE_USER)
  const [disableUser, { loading: closing }] = useMutation(DISABLE_USER)
  const [enableUser, { loading: reopening }] = useMutation(ENABLE_USER)
  const working = closing || reopening

  const handleToggle = async (user: AdminUser) => {
    try {
      await updateUser({ variables: { user: { _id: user._id, contributorBadge: !user.contributorBadge } } })
      toast.success(
        `Contributor badge ${user.contributorBadge ? 'removed from' : 'added to'} @${user.username}`
      )
      refetch()
    } catch (err) {
      toast.error(replaceGqlError(err instanceof Error ? err.message : 'Failed to update user'))
    }
  }

  const handleAccountAction = async () => {
    if (!pending) return
    const { user, close } = pending
    try {
      if (close) {
        await disableUser({ variables: { userId: user._id } })
        toast.success(`@${user.username}'s account is closed`)
      } else {
        await enableUser({ variables: { userId: user._id } })
        toast.success(`@${user.username}'s account is reopened`)
      }
      setPending(null)
      refetch()
    } catch (err) {
      toast.error(
        replaceGqlError(
          err instanceof Error ? err.message : close ? 'Failed to close the account' : 'Failed to reopen the account'
        )
      )
    }
  }

  const users = (data ?? previousData)?.users ?? []
  const contributorCount = users.filter((u) => u.contributorBadge).length
  const closedCount = users.filter(isClosed).length
  const firstLoad = loading && !data && !previousData

  if (error && !data && !previousData) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/50 dark:bg-red-950/20 p-5">
        <div className="flex items-center gap-2 text-red-600">
          <AlertCircle className="size-4" />
          <p className="text-sm font-semibold">Error loading users</p>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          {error.message?.includes('Authentication') ? 'Please log in to manage users.' : error.message}
        </p>
      </div>
    )
  }

  const accountButton = (user: AdminUser) => {
    if (user.admin) {
      return <span className="text-xs text-muted-foreground">Admin</span>
    }
    const closed = isClosed(user)
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={working}
        onClick={() => setPending({ user, close: !closed })}
        aria-label={`${closed ? 'Reopen' : 'Close'} @${user.username}'s account`}
        className={closed ? '' : 'text-red-700 hover:text-red-700 dark:text-red-400 dark:hover:text-red-400'}
      >
        {closed ? 'Reopen' : 'Close account'}
      </Button>
    )
  }

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="rounded-xl border border-border/60 bg-card p-3 sm:p-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-lg hidden sm:flex bg-[#52b274]/10 items-center justify-center">
              <Users className="size-4 text-[#52b274]" />
            </div>
            <div>
              <p className="text-xl font-bold tabular-nums">{users.length}</p>
              <p className="text-xs text-muted-foreground">{debouncedSearch ? 'Matching Users' : 'Total Users'}</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-3 sm:p-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-lg hidden sm:flex bg-amber-500/10 items-center justify-center">
              <Award className="size-4 text-amber-500" />
            </div>
            <div>
              <p className="text-xl font-bold tabular-nums">{contributorCount}</p>
              <p className="text-xs text-muted-foreground">Contributors</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-3 sm:p-4">
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-lg hidden sm:flex bg-red-500/10 items-center justify-center">
              <UserX className="size-4 text-red-500" />
            </div>
            <div>
              <p className="text-xl font-bold tabular-nums">{closedCount}</p>
              <p className="text-xs text-muted-foreground">Closed</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <label htmlFor="user-management-search" className="sr-only">
          Search users by username, name or email
        </label>
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" aria-hidden="true" />
        <Input
          id="user-management-search"
          type="search"
          placeholder="Search by username, name or email…"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-8 h-9 text-base md:text-sm"
        />
      </div>

      {firstLoad ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-xl border border-border/60 bg-card flex flex-col items-center justify-center py-16 gap-3">
          <div className="size-12 rounded-full bg-muted flex items-center justify-center">
            <Users className="size-5 text-muted-foreground" />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium">{debouncedSearch ? 'No users match this search' : 'No users found'}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {debouncedSearch ? 'Try part of the username, name or email address' : 'Users will appear once they join'}
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border/60 bg-card overflow-hidden" aria-busy={loading}>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">User</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Name</th>
                  <th className="text-left px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                  <th className="text-center px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Contributor Badge</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider">Account</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {users.map((user) => (
                  <tr key={user._id} className="hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="size-7 rounded-full bg-[#52b274]/10 flex items-center justify-center text-xs font-bold text-[#52b274]">
                          {(user.username || 'U').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">@{user.username}</p>
                          {user.email && <p className="text-xs text-muted-foreground truncate">{user.email}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-muted-foreground">{user.name || '—'}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge user={user} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-center gap-3">
                        <Switch
                          checked={!!user.contributorBadge}
                          onCheckedChange={() => handleToggle(user)}
                          aria-label="Toggle contributor badge"
                        />
                        {user.contributorBadge && (
                          <Badge className="bg-amber-500/10 text-amber-600 border border-amber-200 dark:border-amber-800 hover:bg-amber-500/20 gap-1 text-xs">
                            <Award className="size-3" />
                            Active
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">{accountButton(user)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-border/40">
            {users.map((user) => (
              <div key={user._id} className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="size-8 rounded-full bg-[#52b274]/10 flex items-center justify-center text-xs font-bold text-[#52b274] shrink-0">
                      {(user.username || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">@{user.username}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email || user.name || '—'}</p>
                    </div>
                  </div>
                  <StatusBadge user={user} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Contributor</span>
                    <Switch
                      checked={!!user.contributorBadge}
                      onCheckedChange={() => handleToggle(user)}
                      aria-label="Toggle contributor badge"
                    />
                  </div>
                  {accountButton(user)}
                </div>
              </div>
            ))}
          </div>

          {users.length >= USER_LIST_LIMIT && (
            <p className="border-t border-border/60 px-5 py-3 text-xs text-muted-foreground">
              Showing the newest {USER_LIST_LIMIT}. Search to find other users.
            </p>
          )}
        </div>
      )}

      <AlertDialog open={!!pending} onOpenChange={(open) => { if (!open && !working) setPending(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending?.close ? 'Close' : 'Reopen'} @{pending?.user.username}&apos;s account?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.close
                ? 'They won’t be able to sign in, any open sessions end, and their profile is hidden from search. Their posts, comments and messages stay. You can reopen the account later.'
                : 'They’ll be able to sign in again, and their profile shows in search again.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={working}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={working}
              onClick={(e) => {
                e.preventDefault()
                void handleAccountAction()
              }}
              variant={pending?.close ? 'destructive' : 'default'}
            >
              {pending?.close ? 'Close account' : 'Reopen account'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

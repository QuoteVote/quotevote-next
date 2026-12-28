'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@apollo/client/react'
import { useAppStore } from '@/store'
import { GET_POST } from '@/graphql/queries'
import Post from './Post'
import PostSkeleton from './PostSkeleton'
import PostUnavailable from './PostUnavailable'
import type { PostControllerProps, PostQueryData } from '@/types/post'

/**
 * PostController Component
 *
 * Controller component for individual post pages.
 * Fetches post data by ID and renders the Post component.
 */
export default function PostController({
  postId,
  onOpenDiscussion,
  onActivateLinkedComment,
}: PostControllerProps) {
  const router = useRouter()
  const userData = useAppStore((state) => state.user.data)
  const setSelectedPage = useAppStore((state) => state.setSelectedPage)

  // Shows the post already in the cache (the server's copy on a first visit, #87) and
  // refreshes it from the network, so votes and quotes are current.
  const { loading, error, data, refetch } = useQuery<PostQueryData>(GET_POST, {
    variables: { postId },
    fetchPolicy: 'cache-and-network',
    skip: !postId,
  })

  useEffect(() => {
    setSelectedPage('')
  }, [setSelectedPage])

  if (!postId) {
    return (
      <PostUnavailable />
    )
  }

  // Only the first load shows the skeleton; refetches after a vote keep the post (and the
  // open selection popup) on screen.
  if (loading && !data) return <PostSkeleton />

  if (error) {
    router.push('/error')
    return null
  }

  if (!data?.post) {
    return (
      <PostUnavailable />
    )
  }

  const post = data.post

  // Normalize user data to match PostProps.user shape
  const user = {
    _id: (userData._id as string | undefined) || userData.id,
    admin: userData.admin,
    _followingId: Array.isArray(userData._followingId)
      ? (userData._followingId as string[])
      : userData._followingId
        ? [userData._followingId as string]
        : [],
  }

  const postActions = [
    ...(post.comments || []).map((c) => ({ ...c, __typename: 'Comment' })),
    ...(post.votes || []).map((v) => ({ ...v, __typename: 'Vote' })),
    ...(post.quotes || []).map((q) => ({ ...q, __typename: 'Quote' })),
  ]

  return (
    <Post
      post={post}
      user={user}
      postActions={postActions}
      refetchPost={refetch}
      onOpenDiscussion={onOpenDiscussion}
      onActivateLinkedComment={onActivateLinkedComment}
    />
  )
}

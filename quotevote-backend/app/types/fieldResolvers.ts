import type * as Common from '~/types/common';

/** A post as its field resolvers receive it: the root resolvers may have loaded relations. */
export interface PostFieldParent {
  _id: string;
  userId: string;
  creator?: Common.User | null;
  votes?: Common.Vote[] | null;
  messageRoom?: { _id: string; postId: string } | null;
}

/** An activity as `hydrateActivities` returns it, or as stored when it didn't. */
export interface ActivityFieldParent {
  userId: string;
  postId?: string | null;
  voteId?: string | null;
  user?: Common.User | null;
  post?: Common.Post | null;
  vote?: Common.Vote | null;
}

/** Any record that names its author by `userId` and may carry the author already. */
export interface AuthoredFieldParent {
  userId: string;
  user?: Common.User | null;
}

/** A user as the `User` field resolvers receive it. */
export interface UserFieldParent {
  _id: string;
}

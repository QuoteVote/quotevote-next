import {
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLString,
  type GraphQLFieldConfigMap,
} from 'graphql';
import type { GraphQLContext } from '~/types/graphql';
import type * as Common from '~/types/common';
import { UserType } from './User';
import { TagPrivacyEnum } from './enums';


interface TagShape extends Common.Tag {
  pendingUsers?: Common.User[];
}

export const TagType: GraphQLObjectType<TagShape, GraphQLContext> = new GraphQLObjectType<
  TagShape,
  GraphQLContext
>({
  name: 'Tag',
  description: 'Tag / community, aligned with Prisma Tag.',
  fields: (): GraphQLFieldConfigMap<TagShape, GraphQLContext> => ({
    _id: { type: new GraphQLNonNull(GraphQLString) },
    creatorId: { type: new GraphQLNonNull(GraphQLString) },
    created: {
      type: new GraphQLNonNull(GraphQLString),
      resolve: (g) => (g.created instanceof Date ? g.created.toISOString() : String(g.created)),
    },
    title: { type: new GraphQLNonNull(GraphQLString) },
    description: {
      type: new GraphQLNonNull(GraphQLString),
      resolve: (g) => g.description ?? '',
    },
    url: { type: new GraphQLNonNull(GraphQLString), resolve: (g) => g.url ?? '' },
    privacy: { type: new GraphQLNonNull(TagPrivacyEnum) },
    allowedUserIds: {
      type: new GraphQLList(new GraphQLNonNull(GraphQLString)),
      resolve: (g) => g.allowedUserIds ?? [],
    },
    adminIds: {
      type: new GraphQLList(new GraphQLNonNull(GraphQLString)),
      resolve: (g) => g.adminIds ?? [],
    },
    pendingUsers: {
      type: new GraphQLList(UserType),
      resolve: (g) => g.pendingUsers ?? [],
    },
  }),
});

export const Tag = TagType;

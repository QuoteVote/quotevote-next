import { makeExecutableSchema } from '@graphql-tools/schema';
import { typeDefs } from './type_definition';
import { JSONScalar, DateScalar, DateTimeScalar, ObjectIdScalar } from './types';

// Import all resolvers
import { postsResolver } from './resolvers/postsResolver';
import { termsResolver } from './resolvers/termsResolver';
import { featuredPostsResolver } from './resolvers/featuredPostsResolver';
import { userResolver } from './resolvers/userResolver';
import { userInviteResolver } from './resolvers/userInviteResolver';
import { publicFormsResolver } from './resolvers/publicFormsResolver';
import { staffResolver } from './resolvers/staffResolver';
import { tagResolver } from './resolvers/tagResolver';
import { chatResolver } from './resolvers/chatResolver';
import { buddyResolver } from './resolvers/buddyResolver';
import { quoteResolver } from './resolvers/quoteResolver';
import { voteResolver } from './resolvers/voteResolver';
import { commentResolver } from './resolvers/commentResolver';
import { notificationResolver } from './resolvers/notificationResolver';
import { activityResolver } from './resolvers/activityResolver';
import { heartbeatResolver } from './resolvers/heartbeatResolver';
import { userBlockResolver } from './resolvers/userBlockResolver';
import { typingResolver } from './resolvers/typingResolver';
import { reactionResolver } from './resolvers/reactionResolver';
import { subscriptionResolver } from './resolvers/subscriptionResolver';
import { fieldResolvers } from './resolvers/fieldResolvers';

export const schema = makeExecutableSchema({
  typeDefs,
  resolvers: [
    // Field resolvers for the domain types first, so the root resolver files can override (#842).
    ...fieldResolvers,
    {
      JSON: JSONScalar,
      Date: DateScalar,
      DateTime: DateTimeScalar,
      ObjectId: ObjectIdScalar,
      Query: {
        hello: () => 'Hello from TypeScript Backend! 🚀',
        status: () => 'Active',
      },
    },
    postsResolver,
    termsResolver,
    featuredPostsResolver,
    userResolver,
    userInviteResolver,
    publicFormsResolver,
    staffResolver,
    tagResolver,
    chatResolver,
    buddyResolver,
    quoteResolver,
    voteResolver,
    commentResolver,
    notificationResolver,
    activityResolver,
    heartbeatResolver,
    typingResolver,
    userBlockResolver,
    reactionResolver,
    subscriptionResolver,
  ],
});

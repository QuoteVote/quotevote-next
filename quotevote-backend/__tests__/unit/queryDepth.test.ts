import http from 'http';
import { buildSchema, parse, validate, getIntrospectionQuery } from 'graphql';
import { makeExecutableSchema } from '@graphql-tools/schema';
import type { GraphQLContext } from '~/types/graphql';
import { createApolloServer } from '~/apolloServer';
import { MAX_QUERY_DEPTH, VALIDATION_RULES, queryDepthLimit } from '~/data/utils/queryDepth';

jest.mock('~/lib/errorTracking', () => ({
  createErrorTrackingPlugin: () => ({}),
}));

// #838: a query nested deeper than the limit is refused before it runs.

const typeDefs = `
  type Node { id: ID, child: Node }
  type Query { node: Node }
`;
const schema = buildSchema(typeDefs);

/** `{ node { child { child ... { id } } } }` with `depth` levels of fields. */
function nestedQuery(depth: number): string {
  let selection = 'id';
  for (let level = depth - 1; level > 1; level -= 1) selection = `child { ${selection} }`;
  return `query Deep { node { ${selection} } }`;
}

function errorsFor(source: string, maxDepth = 3): string[] {
  return validate(schema, parse(source), [queryDepthLimit(maxDepth)]).map((e) => e.message);
}

describe('queryDepthLimit', () => {
  it('accepts a query at the limit and refuses one deeper', () => {
    expect(errorsFor(nestedQuery(3))).toEqual([]);
    expect(errorsFor(nestedQuery(4))).toEqual([
      'Operation "Deep" is nested 4 levels deep; the limit is 3',
    ]);
  });

  it('counts fields inside fragments where they are spread', () => {
    const source = `
      query Deep { node { ...Inner } }
      fragment Inner on Node { child { ... on Node { child { id } } } }
    `;
    expect(errorsFor(source)).toHaveLength(1);
    expect(errorsFor(source, 4)).toEqual([]);
  });

  it('does not loop on a fragment that spreads itself', () => {
    const source = `
      query Loop { node { ...Self } }
      fragment Self on Node { child { ...Self } }
    `;
    expect(errorsFor(source)).toEqual([]);
  });

  it('leaves introspection out, so schema tools keep working', () => {
    expect(
      validate(schema, parse(getIntrospectionQuery()), [...VALIDATION_RULES]).map((e) => e.message)
    ).toEqual([]);
  });

  it('is applied to HTTP requests by the Apollo server', async () => {
    const server = createApolloServer(
      makeExecutableSchema({
        typeDefs,
        resolvers: { Query: { node: () => ({ id: '1' }) } },
      }),
      http.createServer()
    );
    await server.start();
    try {
      const context = { contextValue: {} as GraphQLContext };
      const ok = await server.executeOperation({ query: nestedQuery(MAX_QUERY_DEPTH) }, context);
      const deep = await server.executeOperation(
        { query: nestedQuery(MAX_QUERY_DEPTH + 1) },
        context
      );

      expect(ok.body.kind === 'single' && ok.body.singleResult.errors).toBeUndefined();
      expect(deep.body.kind === 'single' && deep.body.singleResult.errors?.[0]).toMatchObject({
        message: `Operation "Deep" is nested ${MAX_QUERY_DEPTH + 1} levels deep; the limit is ${MAX_QUERY_DEPTH}`,
        extensions: { code: 'GRAPHQL_VALIDATION_FAILED' },
      });
    } finally {
      await server.stop();
    }
  });
});

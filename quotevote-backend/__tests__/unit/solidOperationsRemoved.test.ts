/**
 * The Solid connection is unfinished, so its operations stay out of the 2.0 API
 * until #511 lands with a safe design (#748). A request for them fails validation
 * before any resolver runs, so the server never fetches an address from the request.
 */
import { graphql } from 'graphql';
import { schema } from '~/data/schema';

const SOLID_OPERATIONS = [
  'solidConnectionStatus',
  'solidStartConnect',
  'solidFinishConnect',
  'solidDisconnect',
  'solidPullPortableState',
  'solidPushPortableState',
  'solidAppendActivityEvent',
];

describe('Solid operations are not in the API (#748)', () => {
  it('has no Solid query or mutation', () => {
    const fields = [
      ...Object.keys(schema.getQueryType()?.getFields() ?? {}),
      ...Object.keys(schema.getMutationType()?.getFields() ?? {}),
    ];
    for (const name of SOLID_OPERATIONS) expect(fields).not.toContain(name);
  });

  it('refuses a request to start a connection without fetching anything', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch');

    const result = await graphql({
      schema,
      source: 'mutation { solidStartConnect(issuer: "http://127.0.0.1:27017/profile") { authorizationUrl } }',
      contextValue: { userId: '507f1f77bcf86cd799439011' },
    });

    expect(result.data).toBeUndefined();
    expect(result.errors?.[0]?.message).toMatch(/Cannot query field "solidStartConnect"/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

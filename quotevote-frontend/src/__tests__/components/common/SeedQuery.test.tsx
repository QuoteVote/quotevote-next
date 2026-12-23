/**
 * The post page renders on the server from the post the server fetched (#87): `SeedQuery`
 * puts it in Apollo's cache before the page renders, so `PostController` has it in the HTML
 * and on the browser's first render (no mismatch while hydrating), then refreshes it.
 */

import { renderToString } from "react-dom/server.node";
import { hydrateRoot, type Root } from "react-dom/client";
import { act, render, screen } from "@testing-library/react";
import { ApolloClient, ApolloLink, InMemoryCache } from "@apollo/client";
import { ApolloProvider } from "@apollo/client/react";
import { Observable } from "rxjs";
import { SeedQuery } from "@/components/common/SeedQuery";
import PostController from "@/components/Post/PostController";
import { GET_POST } from "@/graphql/queries";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/components/Post/Post", () => ({
  __esModule: true,
  default: ({ post }: { post: { title?: string } }) => <h1>{post.title}</h1>,
}));

const USER = {
  __typename: "User",
  _id: "u1",
  name: "Jane",
  avatar: null,
  username: "jane",
  contributorBadge: false,
};

/** `GET_POST`'s result for post p1, as the API returns it (every field, with `__typename`s). */
function postResult(title: string) {
  return {
    post: {
      __typename: "Post",
      _id: "p1",
      userId: "u1",
      created: "2026-12-01T00:00:00.000Z",
      tagId: null,
      title,
      text: "The post's text.",
      url: "/post/general/hello/p1",
      citationUrl: null,
      upvotes: 1,
      downvotes: 0,
      approvedBy: [],
      rejectedBy: [],
      discussionCount: 0,
      reportedBy: [],
      bookmarkedBy: [],
      enable_voting: true,
      creator: USER,
      comments: [],
      votes: [],
      quotes: [],
      messageRoom: null,
    },
  };
}

const SERVER_POST = postResult("Title from the server");
const VARIABLES = { postId: "p1" };

/** A client whose API answers `GET_POST` with `title`, counting the requests. */
function makeClient({ ssrMode = false, title = "Title from the API" } = {}) {
  const requests = jest.fn();
  const link = new ApolloLink(
    () =>
      new Observable((observer) => {
        requests();
        observer.next({ data: postResult(title) });
        observer.complete();
      })
  );
  const client = new ApolloClient({
    link,
    ssrMode,
    cache: new InMemoryCache({ typePolicies: { Post: { keyFields: ["_id"] } } }),
  });
  return { client, requests };
}

function PostPage({
  client,
  data,
}: {
  client: ApolloClient;
  data: typeof SERVER_POST | undefined;
}) {
  return (
    <ApolloProvider client={client}>
      <SeedQuery query={GET_POST} variables={VARIABLES} data={data}>
        <PostController postId="p1" />
      </SeedQuery>
    </ApolloProvider>
  );
}

const heading = () => screen.queryByRole("heading", { level: 1 })?.textContent;

describe("SeedQuery on the post page (#87)", () => {
  let hydrated: { root: Root; container: HTMLElement } | null = null;

  afterEach(() => {
    if (!hydrated) return;
    const { root, container } = hydrated;
    act(() => root.unmount());
    container.remove();
    hydrated = null;
  });

  it("puts the server's post in the server HTML, without asking the API again", () => {
    const { client, requests } = makeClient({ ssrMode: true });

    const html = renderToString(<PostPage client={client} data={SERVER_POST} />);

    expect(html).toContain("Title from the server");
    expect(html).not.toContain("post-skeleton-list");
    expect(requests).not.toHaveBeenCalled();
  });

  it("hydrates that HTML without a mismatch, then refreshes the post", async () => {
    const server = makeClient({ ssrMode: true });
    const container = document.createElement("div");
    container.innerHTML = renderToString(<PostPage client={server.client} data={SERVER_POST} />);
    document.body.appendChild(container);

    const browser = makeClient({ title: "Title with new votes" });
    const onRecoverableError = jest.fn();
    let firstRender: string | null | undefined;
    await act(async () => {
      const root = hydrateRoot(container, <PostPage client={browser.client} data={SERVER_POST} />, {
        onRecoverableError,
      });
      hydrated = { root, container };
      firstRender = heading();
    });

    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(firstRender).toBe("Title from the server");
    expect(browser.requests).toHaveBeenCalledTimes(1);
    expect(heading()).toBe("Title with new votes");
  });

  it("keeps a post already in the browser's cache, which is at least as new", () => {
    const { client } = makeClient();
    client.writeQuery({
      query: GET_POST,
      variables: VARIABLES,
      data: postResult("Title after my vote"),
    });

    render(<PostPage client={client} data={SERVER_POST} />);

    expect(heading()).toBe("Title after my vote");
  });

  it("loads the post in the browser, as before, when the server had none", async () => {
    const { client, requests } = makeClient();

    render(<PostPage client={client} data={undefined} />);
    expect(screen.getByTestId("post-skeleton-list")).toBeInTheDocument();

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      "Title from the API"
    );
    expect(requests).toHaveBeenCalledTimes(1);
  });
});

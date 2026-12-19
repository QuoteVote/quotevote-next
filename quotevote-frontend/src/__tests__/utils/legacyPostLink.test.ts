import { isLegacyPostAddress, isPostLink, restoreLegacyQuery } from "@/lib/legacyPostLink";

const id = "687876a4b049060026d0256b";

describe("isLegacyPostAddress (#927)", () => {
  it.each([
    ["/post/hot-takes/not-a-fan/WA9t4_", ""],
    ["/post/hot-takes/not-a-fan/a-B_9z", ""],
    ["/post/neighborhood/worth-living-in", `?/${id}`],
    ["/post/singularity/https:/www.goodfire.ai//" + id, ""],
    ["/post/tech//" + id, ""],
    [`/post/a/b/${id}/`, ""],
    [`/post/a/b/${id}/extra`, ""],
  ])("treats %s%s as an old link", (pathname, search) => {
    expect(isLegacyPostAddress(pathname, search)).toBe(true);
  });

  it.each([
    [`/post/hot-takes/title/${id}`, ""],
    [`/post/hot-takes/title/${id}`, "?comment=abc"],
    ["/post/hot-takes", ""],
    ["/post/hot-takes/title", ""],
    ["/post/x/y/not-a-code", ""],
    ["/post/x/y/WA9t4", ""],
    ["/post/x/y/WA9t4_7", ""],
    ["/post", ""],
    ["/profile/someone", `?/${id}`],
  ])("leaves %s%s alone", (pathname, search) => {
    expect(isLegacyPostAddress(pathname, search)).toBe(false);
  });
});

describe("isPostLink (#927)", () => {
  it("accepts a plain post link", () => {
    expect(isPostLink(`/post/hot-takes/title/${id}`)).toBe(true);
    expect(isPostLink(`/post/топик/привет-мир/${id}`)).toBe(true);
  });

  it.each([
    `https://evil.com/post/a/b/${id}`,
    `//evil.com/post/a/b/${id}`,
    `/post/a//${id}`,
    `/post/a/b/${id}?x=1`,
    `/post/a/b/${id}#x`,
    `/post/a\\b/c/${id}`,
    `/post/a/b c/${id}`,
    "/post/a/b/WA9t4_",
    "/profile/someone",
    "",
    null,
    42,
    { url: `/post/a/b/${id}` },
  ])("rejects %p", (value) => {
    expect(isPostLink(value)).toBe(false);
  });
});

describe("restoreLegacyQuery (#927)", () => {
  it("undoes the encoding Next.js adds to ?/<id>", () => {
    expect(restoreLegacyQuery(`?%2F${id}=`)).toBe(`?/${id}`);
  });

  it("keeps ordinary queries and empty ones as they are", () => {
    expect(restoreLegacyQuery("")).toBe("");
    expect(restoreLegacyQuery("?comment=abc")).toBe("?comment=abc");
    expect(restoreLegacyQuery("?a=1&b=")).toBe("?a=1&b=");
  });

  it("returns a malformed escape unchanged", () => {
    expect(restoreLegacyQuery("?%E0%A4%A=")).toBe("?%E0%A4%A=");
  });
});

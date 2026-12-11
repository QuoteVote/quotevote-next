import { PHASE_TEST } from "next/constants";
import createNextConfig from "../../../next.config";

const nextConfig = createNextConfig(PHASE_TEST);

const headerValue = async (key: string): Promise<string | undefined> => {
  const rules = await nextConfig.headers!();
  const all = rules.find((rule) => rule.source === "/:path*");
  return all?.headers.find((header) => header.key === key)?.value;
};

describe("next.config security headers", () => {
  it("does not advertise the framework", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("turns the legacy XSS auditor off", async () => {
    expect(await headerValue("X-XSS-Protection")).toBe("0");
  });

  it("keeps framing, sniffing and transport protections", async () => {
    expect(await headerValue("X-Frame-Options")).toBe("DENY");
    expect(await headerValue("X-Content-Type-Options")).toBe("nosniff");
    expect(await headerValue("Strict-Transport-Security")).toContain("max-age=31536000");
  });

  it("sends a Content-Security-Policy with base-uri and form-action", async () => {
    const csp = await headerValue("Content-Security-Policy");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
  });
});

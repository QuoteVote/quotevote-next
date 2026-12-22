import { createHash } from "crypto";
import { readFileSync } from "fs";
import path from "path";
import { CURRENT_TERMS_HASH, CURRENT_TERMS_VERSION } from "@/lib/constants/terms";
import { EFFECTIVE_DATE } from "@/app/terms/page";

const FRONTEND = path.resolve(__dirname, "../../..");
const termsSource = readFileSync(path.join(FRONTEND, "src/app/terms/page.tsx"));
const backendPolicy = readFileSync(
  path.join(FRONTEND, "../quotevote-backend/app/data/utils/termsPolicy.ts"),
  "utf8"
);

describe("Terms version (#568, #573)", () => {
  it("matches the published Terms: change the page, and the version and hash change with it", () => {
    expect(createHash("sha256").update(termsSource).digest("hex")).toBe(CURRENT_TERMS_HASH);
  });

  it("is the page's effective date", () => {
    const effective = new Date(`${EFFECTIVE_DATE} 00:00:00 UTC`).toISOString().slice(0, 10);
    expect(CURRENT_TERMS_VERSION).toBe(effective);
  });

  it("is the same in the backend, which rejects any other version at signup", () => {
    expect(backendPolicy).toContain(`CURRENT_TERMS_VERSION = '${CURRENT_TERMS_VERSION}'`);
    expect(backendPolicy).toContain(`'${CURRENT_TERMS_HASH}'`);
  });
});

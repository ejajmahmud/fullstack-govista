import { describe, expect, it } from "vitest";
import { PORTAL_URL, clientRegisterUrl, agentRegisterUrl } from "../lib/referralLinks";

describe("referral link builders", () => {
  it("targets the production portal domain", () => {
    expect(PORTAL_URL).toBe("https://registrasi.govista.co.id");
  });

  it("builds a client registration URL with the ?ref= param", () => {
    expect(clientRegisterUrl("ABCD2345")).toBe(`${PORTAL_URL}/register?ref=ABCD2345`);
  });

  it("builds an agent registration URL under /register/agent", () => {
    expect(agentRegisterUrl("ABCD2345")).toBe(`${PORTAL_URL}/register/agent?ref=ABCD2345`);
  });

  it("url-encodes the referral code", () => {
    expect(clientRegisterUrl("A B")).toBe(`${PORTAL_URL}/register?ref=A%20B`);
  });
});

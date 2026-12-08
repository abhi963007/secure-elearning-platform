import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  Object.assign(process.env, {
    APP_URL: "http://localhost:3000",
    DATABASE_URL: "postgres://x",
    AUTH_SECRET: "a".repeat(48),
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
  });
});

describe("signed payloads", () => {
  it("round-trips and rejects tampering, wrong purpose and expiry", async () => {
    const { signPayload, verifyPayload } = await import("@/server/security/crypto");
    const t = signPayload("p", { uid: "u1" }, 60);
    expect(verifyPayload<{ uid: string }>("p", t)?.uid).toBe("u1");
    expect(verifyPayload("other", t)).toBeNull();
    const [body, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ uid: "admin", exp: 9e9 })).toString("base64url");
    expect(verifyPayload("p", `${forged}.${sig}`)).toBeNull();
    expect(verifyPayload("p", `${body}.x${sig}`)).toBeNull();
    expect(verifyPayload("p", signPayload("p", { uid: "u" }, -1))).toBeNull();
  });

  it("device hash rejects malformed cookies", async () => {
    const { deviceHashFromCookie } = await import("@/server/auth/device");
    expect(deviceHashFromCookie(undefined)).toBeNull();
    expect(deviceHashFromCookie("short")).toBeNull();
    expect(deviceHashFromCookie("a".repeat(43))).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "../../app/api/seat/route";
import { issue, life } from "../../lib/admission";
import { RoomServiceClient } from "livekit-server-sdk";

const origin = "https://booth.example.org";
const key = "r".repeat(64);
const store = vi.fn();
function request(body: object) {
  return POST(
    new Request(origin + "/api/seat", {
      method: "POST",
      headers: {
        Origin: origin,
        Host: new URL(origin).host,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }),
  );
}
beforeEach(() => {
  for (const [k, v] of Object.entries({
    VERCEL: "1",
    VERCEL_ENV: "production",
    ROOM_SIGNING_SECRET: key,
    LIVEKIT_URL: "wss://example.livekit.cloud",
    LIVEKIT_API_KEY: "test",
    LIVEKIT_API_SECRET: "test-secret",
    UPSTASH_REDIS_REST_URL: "https://test.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "test-only",
  }))
    vi.stubEnv(k, v);
  store
    .mockReset()
    .mockImplementation(async () => Response.json({ result: 1 }));
  vi.stubGlobal("fetch", store);
  vi.spyOn(RoomServiceClient.prototype, "createRoom").mockRejectedValue(
    new Error("service error in isolated test"),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
test("expired guest entry is refused at the HTTP boundary before opening media", async () => {
  const { invite } = issue(key, Math.floor(Date.now() / 1000) - life - 1);
  const response = await request({
    action: "enter",
    pass: invite,
    proof: "a".repeat(64),
  });
  expect(response.status).toBe(410);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(RoomServiceClient.prototype.createRoom).not.toHaveBeenCalled();
});
test("a preview and a missing cloud setting make no service requests", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await request({ action: "create" })).status).toBe(503);
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", undefined);
  expect((await request({ action: "create" })).status).toBe(503);
  expect(store).not.toHaveBeenCalled();
});
test("malformed storage replies return service unavailable instead of a bad invitation", async () => {
  store.mockResolvedValueOnce(new Response("unavailable"));
  const response = await request({ action: "create" });
  expect(response.status).toBe(503);
  expect(RoomServiceClient.prototype.createRoom).not.toHaveBeenCalled();
});
test("a media outage returns a retryable message without provider details", async () => {
  const response = await request({ action: "create" });
  expect(store).toHaveBeenCalledTimes(2);
  expect(RoomServiceClient.prototype.createRoom).toHaveBeenCalledWith(
    expect.objectContaining({ maxParticipants: 2 }),
  );
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    error: "The booth is offline. Try again shortly or contact the host.",
  });
});

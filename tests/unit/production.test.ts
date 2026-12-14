import { expect, test } from "vitest";
import { boothConfig } from "../../lib/server-config";
import { admit, localStore, type Entry } from "../../lib/admission";

const key = "1".repeat(64);
const app = new URL("https://booth.example.org");
const vars = {
  VERCEL: "1",
  VERCEL_ENV: "production",
  LIVEKIT_API_KEY: "test",
  LIVEKIT_API_SECRET: "unit",
  LIVEKIT_URL: "wss://example.livekit.cloud",
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "example",
  ROOM_SIGNING_SECRET: key,
};
test("only a configured production function can issue cloud tickets", () => {
  expect(boothConfig(vars, app).mode).toBe("cloud");
  for (const change of [
    { VERCEL_ENV: "preview" },
    { LIVEKIT_URL: "ws://127.0.0.1:7880", HALF_LOCAL: "1" },
    { UPSTASH_REDIS_REST_TOKEN: undefined },
    { UPSTASH_REDIS_REST_URL: "http://localhost" },
    { ROOM_SIGNING_SECRET: "short" },
  ])
    expect(() => boothConfig({ ...vars, ...change }, app)).toThrow();
  expect(() => boothConfig(vars, new URL("https://192.168.1.2"))).toThrow();
  expect(
    boothConfig(
      {
        ...vars,
        VERCEL: undefined,
        VERCEL_ENV: undefined,
        HALF_LOCAL: "1",
        LIVEKIT_URL: "ws://127.0.0.1:7880",
      },
      new URL("http://localhost:3000"),
    ).mode,
  ).toBe("local");
});
test("a missing reservation closes both seats without extending the lifetime", async () => {
  const records = new Map<string, Entry>();
  const store = localStore(records);
  const now = Math.floor(Date.now() / 1000);
  const h = await admit({ action: "create" }, store, key, "owner", now);
  const resume = (pass: string) =>
    admit(
      { action: "enter", pass, proof: "3".repeat(64) },
      store,
      key,
      "other",
      now + 10,
    );
  const row = "room:" + h.room;
  const expires = records.get(row)?.until;
  await resume(h.invite!);
  expect(records.get(row)?.until).toBe(expires);
  records.delete(row);
  for (const pass of [h.invite!, h.host!])
    await expect(resume(pass)).rejects.toMatchObject({ status: 410 });
});

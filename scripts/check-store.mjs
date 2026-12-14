// Explicit opt-in smoke test. Uses its own random short-lived key.
import { randomUUID } from "node:crypto";
import { strict as assert } from "node:assert";
import { regionalStore } from "../lib/admission.ts";
const url = process.env.UPSTASH_REDIS_REST_URL,
  token = process.env.UPSTASH_REDIS_REST_TOKEN;
if (!/^https:\/\/[\w-]+\.upstash\.io\/?$/.test(url ?? "") || !token)
  throw Error("Redis configuration required");
const a = regionalStore(url, token),
  b = regionalStore(url, token);
const room = "check:" + randomUUID();
try {
  assert.equal(await a.room(room, "create", "", 6), 1);
  const claims = await Promise.all([
    a.room(room, "B", "a", 6),
    b.room(room, "B", "b", 6),
  ]);
  assert.equal(claims[0] + claims[1], 1);
  assert.equal(await b.room(room, "B", claims[0] ? "a" : "b", 60), 1);
  assert.equal(await a.room(room, "A", "", 60), 1);
  await new Promise((resolve) => setTimeout(resolve, 6500));
  assert.equal(await b.room(room, "B", "a", 60), -1);
  console.log("Redis reservation, competing claims, resume and expiry passed");
} catch {
  console.error("Redis reservation check failed");
  process.exitCode = 1;
}

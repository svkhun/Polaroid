import { z } from "zod";
import { GateError } from "./admission";

const credentials = z.object({
  LIVEKIT_API_KEY: z.string().trim().min(1),
  LIVEKIT_API_SECRET: z.string().trim().min(1),
  ROOM_SIGNING_SECRET: z.string().min(32),
});
const cloud = credentials.extend({
  LIVEKIT_URL: z.string().regex(/^wss:\/\/[a-z\d-]+\.livekit\.cloud\/?$/i),
  UPSTASH_REDIS_REST_URL: z
    .string()
    .regex(/^https:\/\/[a-z\d-]+\.upstash\.io\/?$/i),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().min(1),
});
const local = credentials.extend({
  LIVEKIT_URL: z.string().regex(/^wss?:\/\/(127\.0\.0\.1|localhost):\d+$/),
});

export function boothConfig(
  env: Record<string, string | undefined>,
  origin: URL,
) {
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production")
    throw new GateError(
      503,
      "The camera booth is available on the production site only.",
    );
  if (
    env.HALF_LOCAL === "1" &&
    !env.VERCEL &&
    !env.VERCEL_ENV &&
    /^(localhost|127\.0\.0\.1)$/.test(origin.hostname)
  )
    return { ...local.parse(env), mode: "local" as const };
  if (
    origin.protocol !== "https:" ||
    (env.VERCEL && !/^[a-z\d.-]+\.[a-z]{2,}$/i.test(origin.hostname))
  )
    throw new GateError(403, "Open the secure https link for this booth.");
  const config = cloud.parse(env);
  if (
    config.ROOM_SIGNING_SECRET === config.LIVEKIT_API_SECRET ||
    config.ROOM_SIGNING_SECRET === config.UPSTASH_REDIS_REST_TOKEN
  )
    throw new Error("Use separate signing credentials");
  return { ...config, mode: "cloud" as const };
}

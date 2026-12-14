import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
} from "livekit-server-sdk";
import { boothConfig } from "@/lib/server-config";
import {
  admit,
  badInvite,
  Entry,
  GateError,
  localStore,
  regionalStore,
  requestSchema,
} from "@/lib/admission";

export const runtime = "nodejs";
const local = new Map<string, Entry>();
function respond(obj: object, status = 200) {
  return Response.json(obj, {
    status,
    headers: { "Cache-Control": "no-store, private" },
  });
}
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (
      !origin ||
      !URL.canParse(origin) ||
      new URL(origin).host !== host ||
      req.headers.get("content-type")?.split(";")[0].trim() !==
        "application/json" ||
      Number(req.headers.get("content-length")) > 1024 ||
      !req.body
    )
      throw badInvite();
    const reader = req.body.getReader();
    const bytes = new Uint8Array(1024);
    let offset = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > bytes.length) {
        void reader.cancel().catch(() => {});
        throw badInvite();
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
    let input: unknown;
    try {
      input = JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset)));
    } catch {
      throw badInvite();
    }
    const body = requestSchema.safeParse(input);
    if (!body.success) throw badInvite();
    const e = boothConfig(process.env, new URL(origin));
    const store =
      e.mode === "cloud"
        ? regionalStore(e.UPSTASH_REDIS_REST_URL, e.UPSTASH_REDIS_REST_TOKEN)
        : localStore(local);
    const ip = process.env.VERCEL
      ? (req.headers.get("x-vercel-forwarded-for")?.split(",")[0] ??
        req.headers.get("x-forwarded-for")?.split(",")[0] ??
        "unknown")
      : "local";
    const seat = await admit(
      body.data,
      store,
      e.ROOM_SIGNING_SECRET,
      ip,
      Math.floor(Date.now() / 1000),
    );
    const service = new RoomServiceClient(
      e.LIVEKIT_URL.replace(/^ws/, "http"),
      e.LIVEKIT_API_KEY,
      e.LIVEKIT_API_SECRET,
    );
    await service.createRoom({
      name: seat.room,
      maxParticipants: 2,
      emptyTimeout: 120,
      departureTimeout: 60,
    });
    const token = new AccessToken(e.LIVEKIT_API_KEY, e.LIVEKIT_API_SECRET, {
      identity: seat.seat,
      ttl: Math.min(seat.ttl, 300),
    });
    token.addGrant({
      room: seat.room,
      roomJoin: true,
      canPublish: true,
      canPublishSources: [TrackSource.CAMERA],
      canSubscribe: true,
      canPublishData: true,
      canUpdateOwnMetadata: false,
    });
    return respond({ ...seat, url: e.LIVEKIT_URL, token: await token.toJwt() });
  } catch (err) {
    if (err instanceof GateError)
      return respond({ error: err.message }, err.status);
    return respond(
      { error: "The booth is offline. Try again shortly or contact the host." },
      503,
    );
  }
}

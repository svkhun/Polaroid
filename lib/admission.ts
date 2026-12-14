import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
export const life = 7200;
export class GateError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const badInvite = () =>
  new GateError(400, "This invitation is incomplete. Ask for a fresh link.");
export const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create") }).strict(),
  z
    .object({
      action: z.literal("enter"),
      pass: z.string().max(180),
      proof: z.string().regex(/^[a-f0-9]{64}$/),
    })
    .strict(),
]);
export function mac(text: string, key: string) {
  return createHmac("sha256", key).update(text).digest("base64url");
}
export function issue(key: string, now: number) {
  const room = randomBytes(20).toString("hex");
  function pass(seat: string) {
    const body = [seat, room, now + life].join(".");
    return body + "." + mac(body, key);
  }
  return { room, host: pass("A"), invite: pass("B") };
}
export function check(pass: string, key: string, now: number) {
  if (!/^[AB]\.[0-9a-f]{40}\.\d{10}\.[\w-]{43}$/.test(pass)) throw badInvite();
  const [seat, room, stamp, sign] = pass.split(".");
  if (
    !timingSafeEqual(
      Buffer.from(sign),
      Buffer.from(mac(pass.slice(0, -44), key)),
    )
  )
    throw badInvite();
  const ttl = Number(stamp) - now;
  if (ttl <= 0)
    throw new GateError(410, "This invitation has expired. Start a new booth.");
  return { seat, room, ttl };
}
export type Entry = { count: number; until: number; value: string };
export type Store = {
  increment: (key: string) => Promise<number>;
  room: (
    key: string,
    action: "create" | "A" | "B",
    proof: string,
    ttl: number,
  ) => Promise<number>;
};
export function localStore(map: Map<string, Entry>): Store {
  function get(key: string, ttl: number, value = "") {
    const now = Date.now();
    for (const [k, v] of map) if (v.until <= now) map.delete(k);
    const row = map.get(key) ?? { count: 0, until: now + ttl * 1000, value };
    map.set(key, row);
    return row;
  }
  return {
    async increment(k) {
      return ++get(k, 60).count;
    },
    async room(k, action, proof, ttl) {
      if (action === "create") {
        get(k, ttl);
        return 1;
      }
      const entry = map.get(k);
      if (!entry || entry.until <= Date.now()) return -1;
      if (action === "A") return 1;
      if (!entry.value) entry.value = proof;
      return Number(entry.value === proof);
    },
  };
}
export function regionalStore(url: string, token: string): Store {
  async function evaluate(script: string, key: string, ...args: string[]) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["EVAL", script, 1, "hh:" + key, ...args]),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Store unavailable");
    const { result } = await response.json();
    if (!Number.isSafeInteger(result)) throw new Error("Store unavailable");
    return result as number;
  }
  return {
    increment: (key) =>
      evaluate(
        "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
        key,
      ),
    room: (key, action, proof, ttl) =>
      evaluate(
        `local key=KEYS[1]
       if ARGV[1]=='create' then
         if redis.call('SET',key,'pending','NX','EX',ARGV[3]) then return 1 end
         return -1
       end
       local owner=redis.call('GET',key)
       if not owner then return -1 end
       if ARGV[1]=='A' or owner==ARGV[2] then return 1 end
       if owner~='pending' then return 0 end
       redis.call('SET',key,ARGV[2],'XX','KEEPTTL')
       return 1`,
        key,
        action,
        proof,
        String(ttl),
      ),
  };
}
export async function admit(
  input: z.infer<typeof requestSchema>,
  store: Store,
  key: string,
  ip: string,
  now: number,
) {
  const creating = input.action === "create";
  if (
    (await store.increment("rate:" + input.action + ":" + mac(ip, key))) >
    (creating ? 12 : 45)
  )
    throw new GateError(
      429,
      "Too many requests. Wait a minute, then try again.",
    );
  const fresh = creating ? issue(key, now) : null;
  const { room, seat, ttl } = check(
    input.action === "enter" ? input.pass : fresh!.host,
    key,
    now,
  );
  const reservation = await store.room(
    "room:" + room,
    creating ? "create" : seat === "A" ? "A" : "B",
    input.action === "enter" ? mac(room + input.proof, key) : "",
    ttl,
  );
  if (reservation === -1)
    throw new GateError(
      410,
      "This booth has closed. Ask for a new invitation.",
    );
  if (reservation !== 1)
    throw new GateError(
      409,
      "Both seats are taken. This link has already been used.",
    );
  return { room, seat, ttl, ...fresh };
}

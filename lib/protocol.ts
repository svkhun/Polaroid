import { z } from "zod";
import { films } from "./film";
export type Seat = "A" | "B";
export const poses = [
  "Make a heart at the seam",
  "High five in the middle",
  "Look toward each other",
  "Touch pinkies across the line",
  "Lean in, cheek to cheek",
  "Raise a toast together",
];
const flag = z.boolean(),
  num = z.number().int().nonnegative().safe();
const pose = z
  .number()
  .int()
  .min(-1)
  .max(poses.length - 1);
const seat = z.object({
  ready: flag,
  camera: flag,
  mirror: flag,
  editing: flag,
});
export const shotSchema = z.object({
  id: z.uuid(),
  at: num,
  n: z.number().int().min(1).max(4),
  stage: z.enum(["prepare", "count", "send", "done"]),
});
const shared = z.object({
  A: seat,
  B: seat,
  pose,
  strip: flag,
  film: z.enum(films),
  shot: shotSchema.nullable(),
  message: z.string().max(160),
});
const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ready"), value: flag }),
  z.object({ kind: z.literal("strip"), value: flag }),
  z.object({ kind: z.literal("film"), value: z.enum(films) }),
  z.object({ kind: z.literal("pose"), value: pose }),
  z.object({ kind: z.literal("fire") }),
  z.object({ kind: z.literal("cancel") }),
]);
const id = z.uuid();
export const packet = z.discriminatedUnion("t", [
  z.object({ t: z.literal("sync"), state: shared, v: num }),
  z.object({
    t: z.literal("ping"),
    sent: num,
    camera: flag,
    mirror: flag,
    editing: flag,
    synced: flag,
  }),
  z.object({ t: z.literal("pong"), sent: num, at: num }),
  z.object({ t: z.literal("act"), action, seq: num }),
  z.object({
    t: z.literal("ack"),
    id,
    stage: z.enum(["prepare", "count", "photo", "complete", "done", "fail"]),
  }),
]);
export type Shared = z.infer<typeof shared>;
export type Shot = z.infer<typeof shotSchema>;
export type Action = z.infer<typeof action>;
export type Packet = z.infer<typeof packet>;
export function freshSeat() {
  return { ready: false, mirror: true, camera: false, editing: false };
}
export function initial(): Shared {
  return {
    A: freshSeat(),
    B: freshSeat(),
    pose: -1,
    strip: false,
    film: "Original",
    shot: null,
    message: "",
  };
}
export function applyAction(s: Shared, who: Seat, a: Action) {
  if (s.shot) return false;
  s.message = "";
  if (a.kind === "ready") s[who].ready = a.value && s.A.camera && s.B.camera;
  if (a.kind === "strip") {
    s.strip = a.value;
    s.A.ready = s.B.ready = false;
  }
  if (a.kind === "pose") s.pose = a.value;
  if (a.kind === "film") s.film = a.value;
  return (
    a.kind === "fire" && s.A.ready && s.B.ready && s.A.camera && s.B.camera
  );
}
export const now = () => Math.round(performance.timeOrigin + performance.now());
export class Clock {
  samples: { rtt: number; offset: number; time: number }[] = [];
  best(time = now()) {
    return this.samples
      .filter((s) => time - s.time < 12000)
      .sort((a, b) => a.rtt - b.rtt)[0];
  }
  add(sent: number, at: number, time: number) {
    const rtt = time - sent;
    if (rtt >= 0 && rtt < 850)
      this.samples = [
        ...this.samples.slice(-7),
        { rtt, offset: at - (sent + time) / 2, time },
      ];
  }
}

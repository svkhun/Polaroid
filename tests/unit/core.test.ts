import { test, expect, describe } from "vitest";
import {
  admit,
  check,
  issue,
  localStore,
  life,
  requestSchema,
} from "../../lib/admission";
import { initial, packet, Clock, applyAction } from "../../lib/protocol";
import { fit, days, bounds } from "../../lib/film";
import { jpegSize, maxBytes } from "../../lib/camera";
import sharp from "sharp";
const key = "a".repeat(40),
  time = 1797250000;
describe("admission", () => {
  test("separate capabilities with a stable room and a hard admission expiry", () => {
    const room = issue(key, time);
    expect(check(room.host, key, time)).toEqual({
      seat: "A",
      ttl: life,
      room: room.room,
    });
    expect(check(room.invite, key, time + 4).seat).toBe("B");
    expect(() => check(room.host, key, time + life)).toThrow(/expired/);
    expect(() => check("A" + room.invite.slice(1), key, time)).toThrow(
      /incomplete/,
    );
    expect(() => check(room.host, "other", time)).toThrow();
    expect(
      requestSchema.safeParse({ action: "create", seat: "B" }).success,
    ).toBe(false);
  });
  test("the same guest can return and a competing reservation cannot replace them", async () => {
    const store = localStore(new Map());
    const h = await admit({ action: "create" }, store, key, "host", time);
    const enter = (proof: string) =>
      admit(
        { action: "enter", pass: h.invite!, proof: proof.repeat(64) },
        store,
        key,
        "guest",
        time,
      );
    const results = await Promise.allSettled([enter("1"), enter("2")]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
    expect((await enter("1")).seat).toBe("B");
    await expect(enter("2")).rejects.toMatchObject({ status: 409 });
  });
  test("short burst has a ceiling", async () => {
    const store = localStore(new Map());
    for (let i = 0; i < 12; i++)
      await admit({ action: "create" }, store, key, "host", time);
    await expect(
      admit({ action: "create" }, store, key, "host", time),
    ).rejects.toMatchObject({ status: 429 });
  });
});
describe("session", () => {
  test("readiness is reversible and changing layout resets both", () => {
    const s = initial();
    applyAction(s, "B", { kind: "ready", value: true });
    expect(s.B.ready).toBe(false);
    s.A.camera = s.B.camera = true;
    applyAction(s, "A", { kind: "ready", value: true });
    applyAction(s, "B", { kind: "ready", value: true });
    expect(applyAction(s, "A", { kind: "fire" })).toBe(true);
    applyAction(s, "A", { kind: "ready", value: false });
    expect(applyAction(s, "B", { kind: "fire" })).toBe(false);
    applyAction(s, "B", { kind: "strip", value: true });
    expect(s.B.ready).toBe(false);
  });
  test("active shot locks further starts and editing", () => {
    const s = initial();
    s.A.camera = s.B.camera = s.A.ready = s.B.ready = true;
    s.shot = { stage: "count", id: crypto.randomUUID(), at: time, n: 1 };
    expect(applyAction(s, "B", { kind: "fire" })).toBe(false);
    applyAction(s, "A", { kind: "pose", value: 2 });
    expect(s.pose).toBe(-1);
    expect(packet.safeParse({ t: "sync", v: 1, state: s }).success).toBe(true);
    expect(
      packet.safeParse({ t: "ack", id: "wrong", stage: "photo" }).success,
    ).toBe(false);
  });
  test("minimum latency sample corrects a clock ahead by 500ms and expires", () => {
    const clock = new Clock();
    clock.add(500, 1200, 800);
    clock.add(910, 1420, 930);
    clock.add(1000, 2100, 2000);
    expect(clock.best(2100)).toMatchObject({ offset: 500, rtt: 20 });
    expect(clock.best(14000)).toBeUndefined();
  });
});
describe("print", () => {
  test("center crops without stretching", () => {
    expect(fit(1920, 1080, 0.5)).toEqual([690, 0, 540, 1080]);
    expect(fit(400, 1200, 0.5)).toEqual([0, 200, 400, 800]);
    expect(bounds(1200, 1, "bare", false)).toMatchObject({
      width: 1200,
      height: 1200,
    });
    expect(bounds(800, 4, "seoul", true).height).toBe(3562);
  });
  test("first day inclusive across leap and DST boundaries", () => {
    expect(days("2024-02-29", "2024-02-29")).toBe(1);
    expect(days("2024-02-28", "2024-03-01")).toBe(3);
    expect(days("2024-03-09", "2024-03-11")).toBe(3);
    expect(days("2026-02-29", "2026-04-01")).toBeNull();
    expect(days("2026-03-02", "2026-03-01")).toBeNull();
  });
  test("rejects wrong types, dimensions and oversized transfers", async () => {
    const photo = sharp({
      create: { width: 50, height: 100, channels: 3, background: "#fff" },
    });
    expect(jpegSize(await photo.clone().jpeg().toBuffer())).toBe(100);
    const wrong = await photo.clone().resize(55, 100).jpeg().toBuffer();
    expect(() => jpegSize(wrong)).toThrow();
    const png = await photo.png().toBuffer();
    expect(() => jpegSize(png)).toThrow();
    expect(() => jpegSize(new Uint8Array(maxBytes + 1))).toThrow();
  });
});

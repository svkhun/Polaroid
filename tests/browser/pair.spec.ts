import { expect, test, firefox, webkit, type Page } from "@playwright/test";
import sharp from "sharp";
import { mkdirSync, readFileSync } from "node:fs";
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const snap = async (p: Page, name: string) =>
  p.screenshot({ path: "docs/screens/" + name + ".png", fullPage: true });
async function simulate(p: Page, side: 0 | 1) {
  await p.addInitScript((seat) => {
    const streams: MediaStreamTrack[] = [];
    const exposures: number[] = [];
    Object.assign(window, { streams, exposures });
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      ...args: Parameters<typeof drawImage>
    ) {
      if (args[0] instanceof HTMLVideoElement) exposures.push(Date.now());
      return drawImage.apply(this, args);
    } as typeof drawImage;
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async (c: MediaStreamConstraints) => {
        if (c.audio) throw Error("Unexpected audio");
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d")!;
        canvas.width = 800;
        canvas.height = 1200;
        const img = new Image();
        img.src = "/meet.webp";
        await img.decode();
        const draw = () => {
          ctx.save();
          ctx.translate(800, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(img, seat * 627, 0, 627, 1254, 100, 0, 600, 1200);
          ctx.restore();
        };
        draw();
        const stream = canvas.captureStream(15);
        const track = stream.getVideoTracks()[0];
        streams.push(track);
        const loop = setInterval(() => {
          if (track.readyState === "ended") clearInterval(loop);
          else draw();
        }, 80);
        Object.assign(track, {
          getSettings: () => ({
            width: 800,
            height: 1200,
            frameRate: 15,
            deviceId:
              typeof c.video === "object" && c.video.deviceId
                ? "second"
                : "first",
            facingMode: "user",
          }),
        });
        return stream;
      },
    });
    Object.defineProperty(navigator.mediaDevices, "enumerateDevices", {
      value: async () =>
        ["first", "second"].map((deviceId) => ({
          kind: "videoinput",
          deviceId,
          label: deviceId + " camera",
        })),
    });
  }, side);
}
async function ready(a: Page, b: Page) {
  await expect(btn(a, "I’m ready")).toBeEnabled();
  await btn(a, "I’m ready").click();
  await btn(b, "I’m ready").click();
  await expect(btn(a, "Take photo")).toBeEnabled();
  await expect(btn(b, "Take photo")).toBeEnabled();
}
async function save(page: Page, fmt: string, name: string) {
  const download = page.waitForEvent("download");
  await btn(page, fmt).click();
  const path = "docs/screens/" + name + "." + (fmt === "JPEG" ? "jpg" : "png");
  await (await download).saveAs(path);
  const data = await sharp(path).metadata();
  expect(data.format).toBe(fmt.toLowerCase());
  return { path, data };
}
test("private pair, WebRTC, cancellation, capture, editing, export, retake and strip", async ({
  browser,
  baseURL,
}) => {
  mkdirSync("docs/screens", { recursive: true });
  const a = await browser.newPage({
    baseURL,
    viewport: { width: 1440, height: 900 },
  });
  const b = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  const c = await browser.newPage({ baseURL });
  const errors: string[] = [];
  for (const page of [a, b, c]) {
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 95)));
  }
  try {
    await simulate(a, 0);
    await simulate(b, 1);
    await a.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (url: string) => {
            Reflect.set(window, "copiedInvite", url);
          },
        },
      });
      Object.defineProperty(navigator, "canShare", {
        value: (data: ShareData) => data.files?.[0]?.type === "image/png",
      });
      Object.defineProperty(navigator, "share", {
        value: async (data: ShareData) => {
          Reflect.set(window, "shared", data.files?.[0]?.size ?? 0);
        },
      });
    });
    await a.goto("/");
    await btn(a, "Enter the booth").click();
    await btn(a, "Turn on camera").click();
    await expect(a.locator(".on")).toHaveCount(1);
    await a.waitForTimeout(650);
    const waiting = await a.locator(".finder").boundingBox();
    expect(waiting?.width).toBeGreaterThanOrEqual(650);
    await snap(a, "waiting");
    await btn(a, "Invite your person").click();
    const link = await a.getByLabel("Invitation link").inputValue();
    expect(new URL(link).origin).toBe(new URL(baseURL!).origin);
    expect(new URL(link).hash.startsWith("#invite=B.")).toBeTruthy();
    await btn(a, "Copy invitation link").click();
    await expect(btn(a, "Copied")).toBeVisible();
    expect(
      await a.evaluate(
        (link) => Reflect.get(window, "copiedInvite") === link,
        link,
      ),
    ).toBe(true);
    await btn(a, "Close").click();
    await b.goto(link);
    await btn(b, "Turn on camera").click();
    await expect(btn(a, "I’m ready")).toBeEnabled();
    await expect(b.locator(".on")).toHaveCount(2);
    await c.goto(link);
    await expect(c.locator("dialog [role=alert]")).toContainText("Both seats");
    await snap(c, "full");
    await btn(a, "Switch").click();
    await expect(btn(a, "I’m ready")).toBeEnabled();
    await btn(a, "Settings").click();
    await expect(a.getByRole("combobox")).toHaveValue("second");
    await btn(a, "Mirror on").click();
    await btn(a, "Mirror off").click();
    await btn(a, "Close").click();
    await btn(b, "Shutter sound").click();
    await btn(b, "Shutter sound").click();
    await btn(b, "Pose guides").click();
    await btn(b, "Make a heart at the seam").click();
    await expect(a.locator(".guide")).toBeVisible();
    expect((await a.locator(".finder").boundingBox())?.width).toBe(
      waiting?.width,
    );
    await snap(a, "live");
    await snap(b, "live-mobile");
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [430, 932],
      [768, 1024],
      [1024, 768],
      [1366, 768],
      [1920, 1080],
      [568, 320],
      [844, 390],
      [390, 844],
    ]) {
      await b.setViewportSize({ width, height });
      const finder = await b.locator(".finder").boundingBox();
      expect(finder?.width).toBe(finder?.height);
      if (width === 390) expect(finder?.width).toBeGreaterThanOrEqual(360);
      expect(
        await b.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await expect(btn(b, "Take photo")).toBeInViewport({ ratio: 1 });
      await expect(btn(b, "Settings")).toBeInViewport({ ratio: 1 });
      if (width === 844) await snap(b, "landscape");
    }
    await btn(a, "Roulette").click();
    await btn(a, "Pose guides").click();
    await btn(a, "Hide guide").click();
    await expect(b.locator(".guide")).toHaveCount(0);
    await btn(a, "I’m ready").click();
    await btn(a, "Undo ready").click();
    await ready(a, b);
    await btn(b, "Take photo").click();
    await expect(a.locator(".number")).toBeVisible();
    await btn(a, "Cancel shot").click();
    await expect(btn(b, "I’m ready")).toBeVisible();
    await b.reload();
    await btn(b, "Turn on camera").click();
    await expect(btn(a, "I’m ready")).toBeEnabled();
    await ready(a, b);
    await Promise.all(
      [a, b].map((p) =>
        p.evaluate(() =>
          document.querySelector<HTMLButtonElement>(".shutter")?.click(),
        ),
      ),
    );
    await expect(b.locator(".number")).toBeVisible();
    await snap(b, "countdown");
    await expect(a.locator(".preview canvas")).toBeVisible({ timeout: 30000 });
    await snap(a, "developing");
    await expect(b.locator(".preview canvas")).toBeVisible();
    await a.waitForTimeout(1450);
    await snap(a, "studio");
    await snap(b, "studio-mobile");
    const original = await save(a, "PNG", "original");
    const twin = await save(b, "PNG", "twin");
    expect(readFileSync(original.path).equals(readFileSync(twin.path))).toBe(
      true,
    );
    await btn(a, "Share print").click();
    expect(
      await a.evaluate(() => Reflect.get(window, "shared")),
    ).toBeGreaterThan(10000);
    expect(original.data.width).toBe(1308);
    expect(original.data.height).toBe(1535);
    expect(
      (await sharp(original.path).raw().toBuffer()).equals(
        await sharp(twin.path).raw().toBuffer(),
      ),
    ).toBe(true);
    const err = await a.evaluate(async () => {
      const print = document.querySelector(
        ".preview canvas",
      ) as HTMLCanvasElement;
      const ctx = print.getContext("2d")!;
      const original = new Image();
      original.src = "/meet.webp";
      await original.decode();
      const ref = document.createElement("canvas");
      ref.width = ref.height = 1200;
      const r = ref.getContext("2d")!;
      r.drawImage(original, 0, 0, 1200, 1200);
      const p = ctx.getImageData(54, 54, 1200, 1200).data,
        q = r.getImageData(0, 0, 1200, 1200).data;
      let total = 0;
      for (let i = 0; i < p.length; i += 37) total += Math.abs(p[i] - q[i]);
      return (total * 37) / p.length;
    });
    expect(err).toBeLessThan(6);
    for (const frame of [
      "Midnight",
      "35mm Memories",
      "Postcard to You",
      "Just Us",
      "Day of Us",
    ]) {
      await btn(a, frame).click();
      await expect(btn(a, "PNG")).toBeEnabled();
      await expect(btn(a, frame)).toHaveAttribute("aria-pressed", "true");
    }
    await btn(a, "Love Letter").click();
    await btn(a, "Film").click();
    for (const look of ["Sakura", "Dusk", "Faded"]) {
      await btn(a, look).click();
      await expect(btn(a, "PNG")).toBeEnabled();
    }
    await btn(a, "Silver").click();
    await expect(btn(a, "PNG")).toBeEnabled();
    await btn(a, "Original").click();
    await expect(btn(a, "PNG")).toBeEnabled();
    await btn(a, "Honey").click();
    await btn(a, "Caption").click();
    const caption = a.getByLabel("Handwritten caption");
    await caption.fill("A first draft");
    await caption.clear();
    await expect(caption).toHaveValue("");
    await caption.fill("You & me  ·  คิดถึงนะ");
    await a.getByLabel("Names").fill("Kai + Emi");
    await btn(a, "Details").click();
    await a.getByLabel("Our first day").fill("2024-02-29");
    await a.getByLabel("Left city").fill("Bangkok");
    await a.getByLabel("Time zone").first().selectOption("Asia/Bangkok");
    await btn(a, "Frame").click();
    await expect(btn(a, "JPEG")).toBeEnabled();
    await snap(a, "frames");
    const jpeg = await save(a, "JPEG", "edited");
    expect(jpeg.data.width).toBe(1308);
    await expect(
      b.getByRole("button", { name: "The Original" }),
    ).toHaveAttribute("aria-pressed", "true");
    await btn(a, "Flip print").click();
    await a
      .getByRole("textbox", { name: /Note on the back/ })
      .fill("Until we meet again.");
    await save(a, "JPEG", "note");
    await btn(a, "Show front").click();
    await btn(a, "Reset").click();
    await btn(a, "Retake").click();
    await btn(a, "Return to booth").click();
    await expect(b.locator(".preview canvas")).toBeVisible();
    await btn(a, "Settings").click();
    await expect(a.getByRole("combobox")).toHaveValue("second");
    await btn(a, "Close").click();
    await btn(b, "Retake").click();
    await btn(b, "Return to booth").click();
    await expect(btn(a, "I’m ready")).toBeEnabled();
    await btn(b, "Settings").click();
    await btn(b, "Four-cut strip").click();
    await btn(b, "Close").click();
    await expect(a.locator(".feedback")).toContainText("Four poses");
    await ready(a, b);
    await btn(a, "Take photo").click();
    await expect(a.locator(".preview canvas")).toBeVisible({ timeout: 55000 });
    const strip = await save(a, "PNG", "strip");
    expect(strip.data.height).toBe(3562);
    const times: number[][] = await Promise.all(
      [a, b].map((p) => p.evaluate(() => Reflect.get(window, "exposures"))),
    );
    expect(times[0]).toHaveLength(5);
    expect(times[1]).toHaveLength(5);
    const deltas = times[0].map((at, i) => Math.abs(at - times[1][i]));
    console.log("Simulated drawImage start offsets in ms", deltas);
    expect(Math.max(...deltas)).toBeLessThan(300);
    await expect(b.locator(".preview canvas")).toBeVisible();
    await btn(b, "Leave").click();
    await btn(b, "Leave booth").click();
    await expect(btn(b, "Enter the booth")).toBeVisible();
    expect(
      await b.evaluate(() =>
        Reflect.get(window, "streams").every(
          (t: MediaStreamTrack) => t.readyState === "ended",
        ),
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  } catch (err) {
    for (const [i, p] of [a, b].entries()) {
      await p.screenshot({ path: ".local/fail" + i + ".png" });
      console.log((await p.locator("body").innerText()).slice(0, 380));
    }
    console.log(errors);
    throw err;
  } finally {
    await Promise.all([a, b, c].map((p) => p.context().close()));
  }
});
for (const engine of [firefox, webkit]) {
  test(
    "browser compatibility " + engine.name(),
    async ({ browser, baseURL }) => {
      const alternate = await engine.launch(
        engine === firefox
          ? { firefoxUserPrefs: { "media.peerconnection.ice.loopback": true } }
          : {},
      );
      const a = await browser.newPage({ baseURL }),
        b = await alternate.newPage({
          baseURL,
          viewport: { width: 390, height: 844 },
        });
      try {
        await b.goto("/");
        await expect(btn(b, "Enter the booth")).toBeVisible();
        expect(
          await b.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(390);
        await snap(b, engine.name() + "-entrance");
        await expect(b.locator(".reverse")).toBeHidden();
        await btn(b, "Flip sample print").click();
        await expect(b.locator(".reverse")).toBeVisible();
        if (
          !(await b.evaluate(() =>
            Boolean(window.RTCPeerConnection && navigator.mediaDevices),
          ))
        ) {
          await btn(b, "Enter the booth").click();
          await expect(b.locator("dialog [role=alert]")).toContainText(
            "browser",
          );
          test.info().annotations.push({
            type: "coverage",
            description:
              "Entrance and unsupported browser message only. No WebRTC APIs in this browser build.",
          });
          return;
        }
        await simulate(a, 0);
        await simulate(b, 1);
        await a.goto("/");
        await btn(a, "Enter the booth").click();
        await btn(a, "Turn on camera").click();
        await btn(a, "Invite your person").click();
        const link = await a.getByLabel("Invitation link").inputValue();
        await btn(a, "Close").click();
        await b.goto("about:blank");
        await b.goto(link);
        await btn(b, "Turn on camera").click({ timeout: 27000 });
        await expect(btn(b, "I’m ready")).toBeVisible({ timeout: 18000 });
        await ready(a, b);
        await btn(a, "Take photo").click();
        await expect(b.locator(".preview canvas")).toBeVisible({
          timeout: 25000,
        });
        await expect(a.locator(".preview canvas")).toBeVisible();
        await b.waitForTimeout(1500);
        await snap(b, engine.name() + "-studio");
      } catch (e) {
        for (const page of [a, b])
          console.log((await page.locator("body").innerText()).slice(0, 300));
        throw e;
      } finally {
        await Promise.all([a.context().close(), alternate.close()]);
      }
    },
  );
}
test("signalling interruption, photo retry and camera cleanup", async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL });
  try {
    await simulate(a, 0);
    await simulate(b, 1);
    await b.addInitScript(() => {
      const send = File.prototype.stream;
      let dropped = false;
      File.prototype.stream = function () {
        if (!dropped && this.type === "image/jpeg") {
          dropped = true;
          Reflect.set(window, "transferInterrupted", true);
          throw new Error("Simulated interrupted file stream");
        }
        return send.call(this);
      };
    });
    let drop = () => {},
      hold = false;
    await b.routeWebSocket(/\/rtc(?:\/|\?)/, async (socket) => {
      if (hold) await new Promise((r) => setTimeout(r, 1800));
      socket.connectToServer();
      drop = () => {
        void socket.close({ code: 1012, reason: "Simulated interruption" });
      };
    });
    await a.goto("/");
    await btn(a, "Enter the booth").click();
    await btn(a, "Turn on camera").click();
    await btn(a, "Invite your person").click();
    const link = await a.getByLabel("Invitation link").inputValue();
    await btn(a, "Close").click();
    await b.goto(link);
    await btn(b, "Turn on camera").click();
    await ready(a, b);
    await btn(a, "Take photo").click();
    await expect(b.locator(".number")).toBeVisible();
    hold = true;
    drop();
    await expect(btn(b, "Reconnect")).toBeVisible();
    await snap(b, "reconnecting");
    hold = false;
    await expect(btn(b, "Reconnect")).toBeHidden({ timeout: 18000 });
    await expect(a.locator(".number")).toHaveCount(0);
    await ready(a, b);
    await btn(b, "Take photo").click();
    await expect(b.locator(".preview canvas")).toBeVisible({ timeout: 27000 });
    expect(
      await b.evaluate(() => Reflect.get(window, "transferInterrupted")),
    ).toBe(true);
    await expect(a.locator(".preview canvas")).toBeVisible();
    await btn(b, "Retake").click();
    await btn(b, "Return to booth").click();
    await expect(b.locator(".on")).toHaveCount(1);
    await btn(b, "Leave").click();
    await btn(b, "Leave booth").click();
    await expect(btn(b, "Enter the booth")).toBeVisible();
    expect(
      await b.evaluate(() =>
        Reflect.get(window, "streams").every(
          (t: MediaStreamTrack) => t.readyState === "ended",
        ),
      ),
    ).toBe(true);
  } finally {
    await Promise.all([a.context().close(), b.context().close()]);
  }
});
test("camera denial and retry with Chromium simulated device", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    let block = true;
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (block) {
        block = false;
        throw new DOMException("blocked", "NotAllowedError");
      }
      return real(c);
    };
  });
  await page.goto("/");
  await btn(page, "Enter the booth").click();
  await btn(page, "Turn on camera").click();
  await expect(page.locator(".feedback")).toContainText("Camera blocked");
  await snap(page, "denied");
  await btn(page, "Retry camera").click();
  await expect(page.locator(".on")).toHaveCount(1);
  await btn(page, "Settings").click();
  await btn(page, "Camera off").click();
  await btn(page, "Leave").click();
  await btn(page, "Leave booth").click();
  await expect(btn(page, "Enter the booth")).toBeVisible();
});

test("background, device interruption, delayed signaling and departure during countdown", async ({
  browser,
  baseURL,
}) => {
  const a = await browser.newPage({ baseURL }),
    b = await browser.newPage({ baseURL });
  try {
    await simulate(a, 0);
    await simulate(b, 1);
    await b.addInitScript(() => {
      // Delay ordered control messages on one side of the connection.
      const send = RTCDataChannel.prototype.send;
      RTCDataChannel.prototype.send = function (
        this: RTCDataChannel,
        data: unknown,
      ) {
        if (!this.ordered) return Reflect.apply(send, this, [data]);
        setTimeout(() => {
          if (this.readyState === "open") Reflect.apply(send, this, [data]);
        }, 90);
      };
    });
    await a.goto("/");
    await btn(a, "Enter the booth").click();
    await btn(a, "Turn on camera").click();
    await btn(a, "Invite your person").click();
    const link = await a.getByLabel("Invitation link").inputValue();
    await btn(a, "Close").click();
    await b.goto(link);
    await btn(b, "Turn on camera").click();
    await ready(a, b);
    await btn(a, "Take photo").click();
    await expect(b.locator(".number")).toBeVisible();
    const visibility = (hidden: boolean) =>
      b.evaluate((v) => {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value: v,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await visibility(true);
    await expect(a.locator(".number")).toHaveCount(0);
    await expect(btn(a, "I’m ready")).toBeDisabled();
    await visibility(false);
    await ready(a, b);
    await btn(b, "Take photo").click();
    await expect(a.locator(".number")).toBeVisible();
    await b.evaluate(() =>
      Reflect.get(window, "streams").at(-1).dispatchEvent(new Event("ended")),
    );
    await expect(btn(b, "Retry camera")).toBeVisible();
    await expect(a.locator(".number")).toHaveCount(0);
    await btn(b, "Retry camera").click();
    await ready(a, b);
    await btn(a, "Take photo").click();
    await expect(b.locator(".number")).toBeVisible();
    await btn(b, "Leave").click();
    await btn(b, "Leave booth").click();
    await expect(a.locator(".number")).toHaveCount(0);
    await expect(a.locator(".on")).toHaveCount(1);
    await expect(a.locator(".preview")).toHaveCount(0);
    expect(
      await a.evaluate(() => Reflect.get(window, "exposures").length),
    ).toBe(0);
    await btn(a, "Leave").click();
    await btn(a, "Leave booth").click();
    await expect(btn(a, "Enter the booth")).toBeVisible();
  } finally {
    await Promise.all([a.context().close(), b.context().close()]);
  }
});

test("temporary API outage offers retry and blocked storage is explained", async ({
  page,
}) => {
  await page.route(
    "**/api/seat",
    (route) =>
      route.fulfill({ status: 503, json: { error: "Booth unavailable." } }),
    { times: 1 },
  );
  await page.goto("/");
  await btn(page, "Enter the booth").click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Booth unavailable" }),
  ).toBeVisible();
  await btn(page, "Try again").click();
  await expect(btn(page, "Turn on camera")).toBeEnabled();
  await btn(page, "Leave").click();
  await btn(page, "Leave booth").click();
  await page.evaluate(() =>
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw Error("denied");
      },
    }),
  );
  await btn(page, "Enter the booth").click();
  await expect(page.locator("dialog [role=alert]")).toContainText(
    "Allow site storage",
  );
});

import {
  frames,
  looks,
  days,
  bounds,
  today,
  type PrintOptions,
  type Roll,
  type Film,
} from "./film";
import { jpegSize } from "./camera";

type Ctx = CanvasRenderingContext2D;
function wrap(ctx: Ctx, text: string, width: number, lines: number) {
  const segments = new Intl.Segmenter(undefined, {
    granularity: "grapheme",
  }).segment(text.trim());
  const rows: string[] = [];
  let line = "";
  for (const { segment } of segments) {
    if (segment === "\n" || ctx.measureText(line + segment).width > width) {
      rows.push(line);
      line = "";
      if (rows.length === lines) {
        rows[lines - 1] =
          Array.from(rows[lines - 1])
            .slice(0, -2)
            .join("") + "…";
        return rows;
      }
    }
    if (segment !== "\n") line += segment;
  }
  return [...rows, line].filter(Boolean);
}
function fallback(ctx: Ctx, x: number, y: number, size: number, film: Film) {
  const pixels = ctx.getImageData(x, y, size, size),
    p = pixels.data;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i],
      g = p[i + 1],
      b = p[i + 2],
      light = 0.213 * r + 0.715 * g + 0.072 * b;
    const next =
      film === "Silver"
        ? [
            (light - 128) * 1.18 + 128,
            (light - 128) * 1.18 + 128,
            (light - 128) * 1.18 + 128,
          ]
        : film === "Honey"
          ? [r * 1.14 + 6, g * 1.035, b * 0.89]
          : film === "Sakura"
            ? [r * 1.12 + 10, g * 1.01, b * 1.04 + 4]
            : film === "Dusk"
              ? [
                  r * 0.8 + light * 0.24 - 12,
                  g * 0.85 + light * 0.27 - 12,
                  b * 0.93 + light * 0.25 - 7,
                ]
              : [
                  r * 0.69 + light * 0.17 + 31,
                  g * 0.69 + light * 0.17 + 31,
                  b * 0.69 + light * 0.17 + 31,
                ];
    p[i] = next[0];
    p[i + 1] = next[1];
    p[i + 2] = next[2];
  }
  ctx.putImageData(pixels, x, y);
}
const handwriting = 'Caveat, "Noto Sans Thai", cursive';
const mono = '"IBM Plex Mono","Noto Sans Thai",monospace';
export async function render(roll: Roll, o: PrintOptions, signal: AbortSignal) {
  const sizes = await Promise.all(
    roll.photos
      .flat()
      .map(async (b) => jpegSize(new Uint8Array(await b.arrayBuffer()))),
  );
  const count = roll.photos.length,
    side = Math.min(count === 4 ? 800 : 2048, ...sizes);
  const { kind, paper, ink } = frames[o.frame];
  const local = today(roll.stamp);
  const day = days(o.anniversary, local);
  const date = new Date(roll.stamp);
  const stamp = [
    o.date
      ? (o.time ? local : date.toISOString().slice(0, 10)).replaceAll("-", ".")
      : null,
    o.time ? date.toTimeString().slice(0, 5) : null,
  ]
    .filter(Boolean)
    .join("  ");
  const cities = o.cities
    .map((city, i) =>
      city.trim()
        ? city.trim() +
          " " +
          new Intl.DateTimeFormat("en-GB", {
            timeZone: o.zones[i],
            hour: "2-digit",
            minute: "2-digit",
          }).format(date)
        : "",
    )
    .filter(Boolean)
    .join("   /   ");
  const meta = [o.names.trim(), day ? "Day " + day + " of us" : "", stamp]
    .filter(Boolean)
    .join("   ·   ");
  const caption = o.caption.trim();
  const { edge, gap, width, height, foot } = bounds(
    side,
    count,
    kind,
    !!(caption || meta || cities),
  );
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d")!;
  canvas.width = width;
  canvas.height = height;
  canvas.dataset.photoSide = String(side);
  canvas.dataset.photoEdge = String(edge);
  try {
    await Promise.all([
      document.fonts.load("400 24px Caveat"),
      document.fonts.load('400 20px "IBM Plex Mono"'),
      document.fonts.load('400 24px "Noto Sans Thai"', "วันที่"),
    ]);
    signal.throwIfAborted();
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const text = (
      s: string,
      y: number,
      sz: number,
      font = mono,
      x = width / 2,
      max = side * 0.94,
    ) => {
      ctx.font = sz + "px " + font;
      ctx.fillText(s, x, y, max);
    };
    if (o.back) {
      const sz = width * 0.052;
      text("half / half.", width * 0.09, width * 0.038);
      ctx.lineWidth = width * 0.0015;
      ctx.globalAlpha = 0.23;
      for (let y = height * 0.29; y < height * 0.89; y += sz * 1.55)
        ctx.fillRect(width * 0.1, y, width * 0.8, 1.6);
      ctx.globalAlpha = 1;
      ctx.font = sz + "px " + handwriting;
      wrap(
        ctx,
        o.note,
        width * 0.78,
        Math.floor((height * 0.6) / (sz * 1.55)),
      ).forEach((row, i) =>
        text(row, height * 0.29 - sz * 0.35 + sz * 1.55 * i, sz, handwriting),
      );
      text(meta, height - width * 0.08, width * 0.022);
      return canvas;
    }
    for (let i = 0; i < count; i++) {
      const top = edge + i * (side + gap);
      ctx.save();
      const native = "filter" in ctx;
      if (native) ctx.filter = looks[o.film];
      for (const [seat, b] of roll.photos[i].entries()) {
        const shot = await createImageBitmap(b);
        try {
          signal.throwIfAborted();
          ctx.drawImage(shot, edge + (seat * side) / 2, top, side / 2, side);
        } finally {
          shot.close();
        }
      }
      ctx.restore();
      if (!native && o.film !== "Original")
        fallback(ctx, edge, top, side, o.film);
      if (kind === "film") {
        ctx.fillStyle = "#f4ead6";
        for (let j = 0; j < 15; j++)
          for (const x of [edge * 0.29, width - edge * 0.71])
            ctx.fillRect(
              x,
              top + ((j + 0.18) * side) / 15,
              edge * 0.42,
              side * 0.042,
            );
        ctx.fillStyle = ink;
        text(
          "HH  35  /  0" + (i + 1),
          top - side * 0.019,
          side * 0.016,
          mono,
          edge + side * 0.09,
        );
      }
    }
    const start = height - foot;
    if (kind === "post") {
      ctx.lineWidth = side * 0.002;
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = i % 2 ? "#ad3c3a" : ink;
        ctx.fillRect(
          edge + (i * side) / 22,
          height - side * 0.015,
          side * 0.028,
          side * 0.006,
        );
      }
      ctx.fillStyle = ink;
    }
    if (kind === "seoul" || kind === "night")
      text(
        kind === "seoul" ? "SEOUL     19 98" : "H A L F   /   H A L F",
        start + foot * 0.12,
        side * 0.016,
      );
    if (kind === "letter" || kind === "days")
      text(
        kind === "days" ? "D A Y   O F   U S" : "♡",
        start + foot * 0.12,
        side * (kind === "days" ? 0.015 : 0.033),
      );
    const sz = side * (count === 4 ? 0.058 : 0.046);
    ctx.font = sz + "px " + handwriting;
    const rows = wrap(ctx, caption, side * 0.94, 2);
    rows.forEach((row, i) =>
      text(
        row,
        start + foot * (0.43 + (i - (rows.length - 1) / 2) * 0.25),
        sz,
        handwriting,
      ),
    );
    text(cities, start + foot * 0.718, side * 0.02);
    text(
      meta,
      start + foot * (caption || cities ? 0.865 : 0.55),
      side * (caption || cities ? 0.022 : 0.032),
    );
    return canvas;
  } catch (e) {
    canvas.width = 0;
    throw e;
  }
}

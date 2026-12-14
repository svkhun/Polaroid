export const films = [
  "Original",
  "Honey",
  "Silver",
  "Sakura",
  "Dusk",
  "Faded",
] as const;
export type Film = (typeof films)[number];
export const looks: Record<Film, string> = {
  Original: "none",
  Honey: "sepia(.28) saturate(1.28) contrast(1.07)",
  Silver: "grayscale(1) contrast(1.18)",
  Sakura: "sepia(.19) hue-rotate(-32deg) brightness(1.06)",
  Dusk: "saturate(.72) contrast(1.12) hue-rotate(16deg)",
  Faded: "contrast(.78) saturate(.8) brightness(1.09)",
};
export type Pair = [Blob, Blob];
export type Roll = { photos: Pair[]; stamp: number; film: Film };
export const frames = [
  { name: "The Original", paper: "#fffdf6", ink: "#25231e", kind: "classic" },
  { name: "Midnight", paper: "#222222", ink: "#faf7ee", kind: "night" },
  { name: "Love Letter", paper: "#f9e0d7", ink: "#a12c2f", kind: "letter" },
  { name: "35mm Memories", paper: "#191916", ink: "#f3bd71", kind: "film" },
  { name: "Postcard to You", paper: "#f2ebd9", ink: "#325471", kind: "post" },
  { name: "Just Us", paper: "#ffffff", ink: "#202020", kind: "bare" },
  { name: "Day of Us", paper: "#e6e9dc", ink: "#3b522f", kind: "days" },
  { name: "Seoul, 1998", paper: "#f5f4ee", ink: "#21201e", kind: "seoul" },
] as const;
export type PrintOptions = {
  frame: number;
  film: Film;
  caption: string;
  names: string;
  date: boolean;
  time: boolean;
  anniversary: string;
  note: string;
  back: boolean;
  cities: [string, string];
  zones: [string, string];
};
export function initialPrint(roll: Roll): PrintOptions {
  return {
    frame: roll.photos.length === 4 ? 7 : 0,
    film: roll.film,
    caption: "",
    names: "",
    date: true,
    time: false,
    anniversary: "",
    note: "",
    back: false,
    cities: ["", ""],
    zones: ["UTC", "UTC"],
  };
}
export function today(stamp: number) {
  const date = new Date(stamp);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function days(start: string, end: string) {
  function parse(d: string) {
    const t = Date.parse(d + "T00:00:00Z");
    return /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(t) &&
      new Date(t).toISOString().slice(0, 10) === d
      ? t
      : NaN;
  }
  const diff = (parse(end) - parse(start)) / 86400000;
  return diff >= 0 ? diff + 1 : null;
}
export function fit(sw: number, sh: number, ratio: number) {
  const w = Math.min(sw, sh * ratio),
    h = w / ratio;
  return [(sw - w) / 2, (sh - h) / 2, w, h] as const;
}
export function bounds(
  side: number,
  count: number,
  kind: string,
  marked: boolean,
) {
  const edge = Math.round(
    side *
      (kind === "bare"
        ? 0
        : kind === "film"
          ? 0.082
          : kind === "post"
            ? 0.053
            : 0.045),
  );
  const gap = Math.round(side * 0.032);
  const foot =
    kind === "bare" && !marked
      ? 0
      : Math.round(side * (count === 4 ? 0.31 : 0.234));
  return {
    width: side + edge * 2,
    height: edge + count * side + (count - 1) * gap + foot,
    edge,
    gap,
    foot,
  };
}

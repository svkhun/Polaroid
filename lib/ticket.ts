import type { Seat } from "./protocol";
export type Ticket = {
  room: string;
  seat: Seat;
  url: string;
  token: string;
  ttl: number;
  host?: string;
  invite?: string;
};
type Saved = { pass: string; proof: string; invite?: string };
export function fromLink(value: string) {
  try {
    const link = new URL(value.trim());
    if (link.origin !== location.origin || !link.hash.startsWith("#invite="))
      throw Error();
    return link.hash.slice(8);
  } catch {
    throw Error("Paste the complete invitation link for this site.");
  }
}
export class Retryable extends Error {}
function read(key: string): Saved | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return typeof s?.pass === "string" && /^[a-f0-9]{64}$/.test(s.proof)
      ? s
      : null;
  } catch {
    return null;
  }
}
export function forget() {
  try {
    sessionStorage.removeItem("half");
    sessionStorage.removeItem("half-pending");
  } catch {}
}
export async function openSeat(
  pass?: string,
  valid = () => true,
): Promise<Ticket> {
  const old = read("half");
  const pending = read("half-pending");
  if (old && pass === old.invite && pass) pass = old.pass;
  const proof =
    pass && old?.pass === pass
      ? old.proof
      : pass && pending?.pass === pass
        ? pending.proof
        : Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
            x.toString(16).padStart(2, "0"),
          ).join("");
  try {
    sessionStorage.setItem("half-pending", JSON.stringify({ pass, proof }));
  } catch {
    throw Error(
      "Allow site storage in this tab so you can keep your seat, then retry.",
    );
  }
  const offline = () => {
    throw new Retryable(
      "We couldn’t reach the booth. Check your connection and try again.",
    );
  };
  const response = await fetch("/api/seat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      pass ? { action: "enter", pass, proof } : { action: "create" },
    ),
    signal: AbortSignal.timeout(18000),
  }).catch(offline);
  const result = await response.json().catch(offline);
  if (!response.ok) {
    if (response.status >= 500 || response.status === 429)
      throw new Retryable(result.error || "Try again shortly.");
    throw Error(result.error || "Please try again.");
  }
  if (!valid()) throw Error("Cancelled.");
  const saved: Saved = {
    pass: result.host || pass,
    proof,
    invite: result.invite ?? (old?.pass === pass ? old?.invite : undefined),
  };
  sessionStorage.setItem("half", JSON.stringify(saved));
  sessionStorage.removeItem("half-pending");
  return { ...result, invite: saved.invite };
}
export function restore() {
  return read("half")?.pass;
}

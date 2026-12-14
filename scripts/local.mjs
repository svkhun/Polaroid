import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
const livekit =
  process.env.LIVEKIT_BIN ||
  path.resolve(
    ".local/livekit/livekit-server" +
      (process.platform === "win32" ? ".exe" : ""),
  );
if (!existsSync(livekit))
  throw Error(
    "Set LIVEKIT_BIN or install the server in .local/livekit as described in README.md",
  );
const rand = () => randomBytes(32).toString("hex");
const key = rand().slice(0, 16),
  secret = rand();
const prod = process.argv.includes("--production");
const config = {
  bind_addresses: ["127.0.0.1"],
  rtc: {
    udp_port: 7882,
    use_external_ip: false,
    enable_loopback_candidate: true,
  },
  keys: { [key]: secret },
};
const lk = spawn(livekit, [], {
  windowsHide: true,
  env: { ...process.env, LIVEKIT_CONFIG: JSON.stringify(config) },
  stdio: ["ignore", "ignore", "pipe"],
});
lk.stderr.on("data", (data) => {
  if (
    String(data).includes("ERROR") &&
    !String(data).includes("CPU monitoring unsupported")
  )
    console.error(
      "LiveKit reported an error. Check the local server and ports.",
    );
});
const web = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    ...(prod ? ["start"] : ["dev", "--webpack"]),
    "-H",
    "127.0.0.1",
    "-p",
    process.env.PORT || "3000",
  ],
  {
    windowsHide: true,
    stdio: "inherit",
    env: {
      ...process.env,
      HALF_LOCAL: "1",
      LIVEKIT_URL: "ws://127.0.0.1:7880",
      LIVEKIT_API_KEY: key,
      LIVEKIT_API_SECRET: secret,
      ROOM_SIGNING_SECRET: rand(),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
);
lk.on("exit", (code) => {
  if (code) console.error("LiveKit failed to start or stopped", code);
  web.kill();
});
web.on("exit", () => lk.kill());
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    web.kill();
    lk.kill();
  });

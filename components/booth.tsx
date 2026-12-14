import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  DoorOpen,
  FlipHorizontal2,
  Link2,
  RefreshCw,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Smile,
  SwitchCamera,
  Volume2,
  VolumeOff,
  VideoOff,
  X,
} from "lucide-react";
import { Session, type View } from "@/lib/session";
import { poses } from "@/lib/protocol";
import { films, looks } from "@/lib/film";
import type { Ticket } from "@/lib/ticket";
import { Dialog, Logo, Heart, Privacy } from "./base";
import Studio from "./studio";

function Invitation({ url, paired }: { url: string; paired: boolean }) {
  const [copied, set] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const share = typeof navigator.share === "function";
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      set("Link copied");
    } catch {
      input.current?.select();
      set("Select and copy the link below.");
    }
  }
  return (
    <div className="invite">
      <p>
        {paired
          ? "Your person is here. This link is now reserved for their tab."
          : "Send this link privately. The first person to open it gets the other half."}
      </p>
      <div className="row">
        <button className="primary" onClick={copy}>
          {copied === "Link copied" ? <Check /> : <Copy />}
          {copied === "Link copied" ? "Copied" : "Copy invitation link"}
        </button>
        {share && (
          <button
            className="soft"
            onClick={() =>
              void navigator
                .share({ title: "half / half.", url })
                .catch((error) => {
                  if (error.name !== "AbortError")
                    set("Copy the link to share it instead.");
                })
            }
          >
            <Share2 />
            Share
          </button>
        )}
      </div>
      <input
        aria-label="Invitation link"
        ref={input}
        readOnly
        value={url}
        onFocus={(e) => e.target.select()}
      />
      <small role="status">
        {copied === "Link copied"
          ? "Send it to your person."
          : copied || "Use this link within two hours of opening the booth."}
      </small>
    </div>
  );
}
function Guide({ pose }: { pose: number }) {
  return (
    <svg
      className="guide"
      viewBox="0 0 100 100"
      aria-hidden="true"
      fill="none"
      stroke="white"
      strokeWidth=".65"
      strokeDasharray="1.6 1"
      strokeLinecap="round"
    >
      {pose === 0 ? (
        <path d="M50 75 C46 70 35 67 35 60 A7.5 7.5 0 0 1 50 60 A7.5 7.5 0 0 1 65 60 C65 67 54 70 50 75Z" />
      ) : [2, 4].includes(pose) ? (
        <>
          <ellipse cx={pose === 2 ? 25 : 34} cy="42" rx="14" ry="21" />
          <ellipse cx={pose === 2 ? 75 : 66} cy="42" rx="14" ry="21" />
          <path d="M41 42H59M45 38L49 42 45 46M55 38L51 42 55 46" />
        </>
      ) : (
        <>
          <circle cx="50" cy={pose === 1 ? 32 : 55} r="11" />
          <path
            d={
              pose === 1
                ? "M20 62L40 42M60 42L80 62"
                : "M18 66L40 55M60 55L82 66"
            }
          />
        </>
      )}
    </svg>
  );
}
type Props = {
  ticket: Ticket;
  leave: () => void;
  reconnect: () => void;
  restart: () => void;
  sound: boolean;
};
type Modal = "invite" | "settings" | "leave" | "poses" | "privacy" | null;
export default function Booth({
  ticket,
  leave,
  reconnect,
  restart,
  sound,
}: Props) {
  const a = useRef<HTMLVideoElement>(null),
    b = useRef<HTMLVideoElement>(null);
  const [session, set] = useState<Session>(),
    [v, update] = useState<View>();
  const [modal, show] = useState<Modal>(null);
  const [invited, invite] = useState(false);
  useEffect(() => {
    const session = new Session(
      ticket,
      { A: a.current!, B: b.current! },
      (view) => {
        set(session);
        update(view);
        if (view.locked || view.roll)
          show((old) => (old === "leave" ? old : null));
      },
    );
    const begin = setTimeout(() => void session.connect(), 0);
    return () => {
      clearTimeout(begin);
      session.close();
    };
  }, [ticket]);
  const seat = ticket.seat,
    other = seat === "A" ? "B" : "A";
  const s = v?.shared,
    me = s?.[seat],
    partner = s?.[other],
    sh = s?.shot;
  const active = v?.status === "Connected",
    busy = !!sh;
  const can = active && !!s?.A.camera && !!s.B.camera && v?.local && v.remote;
  const fire = can && me?.ready && partner?.ready;
  const link = ticket.invite
    ? location.origin + "/#invite=" + ticket.invite
    : "";
  function exit(next: () => void) {
    session?.close();
    next();
  }
  const offline = v?.status === "Offline",
    recovering = v?.status === "Reconnecting";
  const initialSound = useRef(sound);
  function enable() {
    if (initialSound.current && !v?.sound) session?.toggleSound();
    initialSound.current = false;
    void session?.camera();
  }
  const status = !active
    ? (v?.status ?? "Connecting")
    : partner?.editing
      ? "Partner is editing"
      : v?.partner
        ? "Together"
        : "Waiting for partner";
  const openInvite = () => {
    invite(true);
    show("invite");
  };
  const message = v?.error || v?.notice || s?.message;
  const settings = (
    <>
      <fieldset disabled={seat === "B" && !v?.partner}>
        <legend>Shared layout</legend>
        <div className="choices">
          {["Single print", "Four-cut strip"].map((title, i) => (
            <button
              key={title}
              aria-pressed={s?.strip === !!i}
              onClick={() => session?.act({ kind: "strip", value: !!i })}
            >
              {title}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={seat === "B" && !v?.partner}>
        <legend>Shared film</legend>
        <div className="choices">
          {films.map((f) => (
            <button
              key={f}
              aria-pressed={s?.film === f}
              onClick={() => session?.act({ kind: "film", value: f })}
            >
              {f}
            </button>
          ))}
        </div>
      </fieldset>
      {v && v.devices.length > 0 && (
        <label>
          Camera
          <select
            value={v.device ?? ""}
            onChange={(e) => {
              void session?.camera(e.target.value);
              show(null);
            }}
          >
            <option value="" disabled>
              Choose a camera
            </option>
            {v.devices.map((d, i) => (
              <option key={i} value={d.deviceId}>
                {d.label || "Camera " + (i + 1)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="row">
        <button
          className="soft"
          disabled={!v?.local}
          aria-pressed={v?.mirror}
          onClick={() => session?.reflect()}
        >
          <FlipHorizontal2 />
          Mirror {v?.mirror ? "on" : "off"}
        </button>
        {v?.local && (
          <button
            className="soft"
            onClick={() => {
              session?.stopCamera();
              show(null);
            }}
          >
            <VideoOff />
            Camera off
          </button>
        )}
      </div>
      <button className="plain" onClick={() => show("privacy")}>
        How privacy works
      </button>
    </>
  );
  return (
    <main className="room">
      <header className="head">
        <Logo />
        <div className="links">
          {link && !v?.roll && (
            <button disabled={busy} onClick={openInvite}>
              <Link2 />
              Invite
            </button>
          )}
          {!v?.roll && (
            <button
              className="round"
              aria-label="Shutter sound"
              aria-pressed={v?.sound ?? false}
              onClick={() => {
                initialSound.current = false;
                session?.toggleSound();
              }}
            >
              {v?.sound ? <Volume2 /> : <VolumeOff />}
            </button>
          )}
          <button onClick={() => show("leave")}>
            <DoorOpen />
            Leave
          </button>
        </div>
      </header>
      <section className="booth" hidden={!!v?.roll}>
        <div className="meta">
          <span>
            {s?.strip ? "FOUR-CUT" : "SINGLE"} &nbsp; / &nbsp;{" "}
            {seat === "A" ? "LEFT" : "RIGHT"} SIDE
          </span>
          <span role="status">
            <i className={active ? "signal" : "signal dim"} />
            {status}
          </span>
        </div>
        <div className="finder">
          {(["A", "B"] as const).map((id, i) => {
            const local = id === seat,
              on = local ? v?.local : v?.remote;
            return (
              <div className={"half" + (on ? " on" : "")} key={id}>
                <video
                  ref={i === 0 ? a : b}
                  playsInline
                  muted
                  autoPlay
                  aria-label={local ? "Your camera" : "Partner camera"}
                  style={{
                    transform: (local ? v?.mirror : s?.[id].mirror)
                      ? "scaleX(-1)"
                      : "",
                    filter: s ? looks[s.film] : "none",
                  }}
                />
                {!on && (
                  <div className="empty">
                    <i className="cropMarks" aria-hidden="true" />
                    {local ? (
                      <>
                        <Camera />
                        <span>
                          {v?.pending ? "Allow camera access…" : "Your half"}
                        </span>
                      </>
                    ) : (
                      <>
                        <Heart />
                        <span>
                          {partner?.editing
                            ? "In the studio"
                            : v?.partner
                              ? "Camera off"
                              : "Their half"}
                        </span>
                      </>
                    )}
                  </div>
                )}
                <span className="tag">
                  {local ? "You" : "Partner"}
                  {s?.[id].ready ? " · Ready" : ""}
                </span>
              </div>
            );
          })}
          {v?.notice.startsWith("Tap the viewfinder") && (
            <button className="resumeVideo" onClick={() => session?.resume()}>
              Resume video
            </button>
          )}
          {s && s.pose >= 0 && <Guide pose={s.pose} />}
          {busy && (
            <div className="exposure" aria-live="assertive" aria-atomic="true">
              {v?.count ? (
                <span key={v.count} className="number">
                  {v.count}
                </span>
              ) : (
                <span className="sending" role="status" aria-live="polite">
                  {sh?.stage === "send"
                    ? "Sending prints · " + v?.progress + "%"
                    : sh?.stage === "done"
                      ? "Developing…"
                      : "Syncing…"}
                </span>
              )}
              {s?.strip && <span className="stripCount">{sh?.n} / 4</span>}
            </div>
          )}
        </div>
        <div className="feedback" id="booth-status" aria-live="polite">
          {busy
            ? "Hold that pose…"
            : message ||
              (!active
                ? "Connecting your two halves…"
                : !v?.local
                  ? "Video only. We never use your microphone."
                  : !v.partner
                    ? "Every photo needs its other half."
                    : !can
                      ? "Waiting for both cameras…"
                      : s && s.pose >= 0
                        ? poses[s.pose]
                        : s?.strip
                          ? "Four poses. Three seconds each."
                          : fire
                            ? "Both ready. Press the shutter."
                            : me?.ready
                              ? "Waiting for your partner to get ready…"
                              : "Line up your halves and tap ready.")}
        </div>
        {offline || recovering ? (
          <button className="primary" onClick={() => exit(reconnect)}>
            <RefreshCw />
            Reconnect
          </button>
        ) : !v?.local || v.pending ? (
          <div className="row">
            <button
              className="primary"
              disabled={!active || v?.pending}
              onClick={enable}
            >
              <Camera />
              {v?.pending
                ? "Waiting…"
                : v?.error
                  ? "Retry camera"
                  : "Turn on camera"}
            </button>
            {link && !v?.partner && (
              <button className="soft" onClick={openInvite}>
                <Link2 />
                Invite
              </button>
            )}
          </div>
        ) : !v?.partner && link ? (
          <button className="primary" onClick={openInvite}>
            <Link2 />
            {invited ? "View invitation" : "Invite your person"}
          </button>
        ) : busy ? (
          <button
            className="soft cancelShot"
            onClick={() => session?.act({ kind: "cancel" })}
          >
            <X />
            Cancel shot
          </button>
        ) : (
          <div className="shootRow">
            <button
              className="ready"
              disabled={!can}
              aria-pressed={!!me?.ready}
              onClick={() => session?.act({ kind: "ready", value: !me?.ready })}
            >
              {me?.ready ? (
                <>
                  <Check />
                  Undo ready
                </>
              ) : (
                "I’m ready"
              )}
            </button>
            <button
              className="shutter"
              aria-describedby="booth-status"
              aria-label="Take photo"
              disabled={!fire}
              onClick={() => session?.act({ kind: "fire" })}
            >
              <span />
            </button>
            <button className="ready" onClick={() => session?.roulette()}>
              <Shuffle />
              Roulette
            </button>
          </div>
        )}
        <div className="options">
          <button
            onClick={() => show("settings")}
            disabled={busy || v?.pending}
          >
            <SlidersHorizontal />
            Settings
          </button>
          <button onClick={() => show("poses")} disabled={busy || !v?.partner}>
            <Smile />
            Pose guides
          </button>
          <button
            onClick={() => session?.flipCamera()}
            disabled={busy || !v?.local || v?.pending || v.devices.length === 1}
          >
            <SwitchCamera />
            Switch
          </button>
        </div>
      </section>
      {v?.roll && (
        <Studio
          roll={v.roll}
          retake={() => session?.retake()}
          restart={() => exit(restart)}
          offline={offline}
          reconnect={() => exit(reconnect)}
        />
      )}
      {modal && (
        <Dialog
          title={
            {
              settings: "Booth settings",
              leave: "Leave the booth?",
              poses: "Meet in the middle",
              invite: "Invite your person",
              privacy: "Private by design",
            }[modal]
          }
          close={() => show(null)}
        >
          {modal === "settings" ? (
            settings
          ) : modal === "invite" ? (
            <Invitation url={link} paired={!!v?.partner} />
          ) : modal === "privacy" ? (
            <Privacy />
          ) : modal === "leave" ? (
            <>
              <p>
                Your camera will stop and any unsaved prints will be lost. Your
                seat stays reserved until this invitation expires.
              </p>
              <button className="primary" onClick={() => exit(leave)}>
                <DoorOpen />
                Leave booth
              </button>
              <button className="plain" onClick={() => show(null)}>
                <ArrowLeft />
                Stay here
              </button>
            </>
          ) : (
            <>
              <p>Both of you see the guide. It stays off the print.</p>
              <div className="choices">
                {poses.map((p, i) => (
                  <button
                    key={p}
                    aria-pressed={s?.pose === i}
                    onClick={() => {
                      session?.act({ kind: "pose", value: i });
                      show(null);
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <button
                className="plain"
                onClick={() => {
                  session?.act({ kind: "pose", value: -1 });
                  show(null);
                }}
              >
                Hide guide
              </button>
            </>
          )}
        </Dialog>
      )}
    </main>
  );
}

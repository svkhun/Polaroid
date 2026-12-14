"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  Camera,
  Link2,
  LockKeyhole,
  CircleHelp,
  RotateCw,
  AudioLines,
  VolumeOff,
} from "lucide-react";
import { Dialog, Logo, Heart, Privacy } from "@/components/base";
import {
  fromLink,
  openSeat,
  restore,
  Retryable,
  forget,
  type Ticket,
} from "@/lib/ticket";

const Booth = dynamic(() => import("@/components/booth"), {
  ssr: false,
  loading: () => (
    <main className="loading" role="status">
      Opening your booth…
    </main>
  ),
});
function Sample() {
  const [flipped, flip] = useState(false);
  return (
    <div className="printArea">
      <div className={"sample" + (flipped ? " turned" : "")}>
        <span className="face paper">
          <Image
            src="/meet.webp"
            width="1254"
            height="1254"
            alt="A couple on different shores making a heart across the middle of their photo"
            sizes="(max-width: 720px) 60vw, (max-width: 1100px) 42vw, 430px"
            preload
          />
          <span className="writing">
            <span>Kamakura</span>
            <Heart />
            <span>Tokyo</span>
          </span>
        </span>
        <span className="face paper reverse">
          <Logo />
          <span>
            For the days we can’t
            <br />
            be in the same place.
          </span>
          <Heart />
        </span>
        <span className="tape" />
        <span className="flipHint">
          flip me
          <svg
            viewBox="0 0 80 55"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M76 4Q70 39 9 39M18 29L7 39 20 48" />
          </svg>
        </span>
        <button
          className="flipSurface"
          onClick={() => flip(!flipped)}
          aria-label="Flip sample print"
          aria-pressed={flipped}
        />
      </div>
    </div>
  );
}
type Modal = "join" | "how" | "privacy" | "error" | null;
export default function Home() {
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false),
    [modal, setModal] = useState<Modal>(null);
  const [link, setLink] = useState(""),
    [error, setError] = useState("");
  const [sound, setSound] = useState(false);
  const [retry, setRetry] = useState<{ pass?: string }>();
  const operation = useRef(0);
  async function open(pass?: string) {
    const number = ++operation.current;
    setRetry(undefined);
    setBusy(true);
    setModal(null);
    setError("");
    try {
      if (
        !window.isSecureContext ||
        !window.RTCPeerConnection ||
        !navigator.mediaDevices?.getUserMedia ||
        !window.createImageBitmap ||
        !window.crypto?.randomUUID
      )
        throw Error(
          "This browser can’t run the camera booth. Open the full link in an up-to-date Safari, Chrome, Firefox or Edge over HTTPS.",
        );
      const next = await openSeat(pass, () => number === operation.current);
      if (number !== operation.current) return;
      if (location.hash === "#booth" || location.hash.startsWith("#invite="))
        history.replaceState(null, "", "/#booth");
      else history.pushState(null, "", "/#booth");
      setTicket(next);
    } catch (e) {
      if (number === operation.current) {
        if (e instanceof Retryable) setRetry({ pass });
        setError(e instanceof Error ? e.message : "Connection failed.");
        setModal("error");
      }
    } finally {
      if (number === operation.current) setBusy(false);
    }
  }
  function leave() {
    ++operation.current;
    forget();
    setRetry(undefined);
    history.replaceState(null, "", "/");
    setTicket(null);
    setBusy(false);
    setModal(null);
    setLink("");
    setError("");
  }
  useEffect(() => {
    function navigate() {
      if (location.hash.startsWith("#invite=")) {
        const p = location.hash.slice(8);
        history.replaceState(null, "", "/");
        if (p.startsWith("B.")) void open(p);
        else {
          setError("This invitation is incomplete. Ask for a fresh link.");
          setModal("error");
        }
      } else if (location.hash === "#booth" && restore()) void open(restore());
      else leave();
    }
    function recover(e: PageTransitionEvent) {
      if (e.persisted) navigate();
    }
    const handle = setTimeout(navigate, 0);
    window.addEventListener("popstate", navigate);
    window.addEventListener("pageshow", recover);
    return () => {
      clearTimeout(handle);
      window.removeEventListener("popstate", navigate);
      window.removeEventListener("pageshow", recover);
    };
  }, []);
  function join() {
    try {
      const p = fromLink(link);
      if (!p.startsWith("B.")) throw Error("Check the link and try again.");
      void open(p);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const help = (
    <>
      <p>
        <b>01</b> Enter the booth and send your private link to one person. Each
        of you turns on a camera.
      </p>
      <p>
        <b>02</b> Line up your halves. Both tap ready, then either person can
        start the three-second shutter.
      </p>
      <p>
        <b>03</b> Keep your own copy. Pick a frame, write a note and save it
        before leaving.
      </p>
      <button className="primary" onClick={() => void open()}>
        <Camera /> Enter the booth <ArrowRight />
      </button>
    </>
  );
  return (
    <>
      {ticket ? (
        <Booth
          key={ticket.token}
          ticket={ticket}
          sound={sound}
          leave={leave}
          reconnect={() => void open(restore())}
          restart={() => {
            leave();
            void open();
          }}
        />
      ) : (
        <main className="entrance">
          <header className="head">
            <Logo />
            <div className="links">
              <button onClick={() => setModal("how")}>
                <CircleHelp />
                How it works
              </button>
              <span className="divider" />
              <button
                className="round"
                aria-label={
                  sound ? "Disable shutter sound" : "Enable shutter sound"
                }
                aria-pressed={sound}
                onClick={() => setSound(!sound)}
              >
                {sound ? <AudioLines /> : <VolumeOff />}
              </button>
            </div>
          </header>
          <section className="splash">
            <div className="title">
              <div className="eyebrow">
                <span className="signal" /> A photobooth for two
              </div>
              <h1>
                Two places.
                <br />
                <em>One moment.</em>
              </h1>
              <p>
                Take a photo together in real time,
                <br />
                no matter how far apart you are.
              </p>
            </div>
            <Sample />
            <div className="actions">
              <button
                className="primary"
                disabled={busy}
                onClick={() => void open()}
              >
                <Camera />
                {busy ? "Opening booth…" : "Enter the booth"}
                <ArrowRight />
              </button>
              <button
                className="join"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setModal("join");
                }}
              >
                <Link2 />
                Join your person’s booth
              </button>
            </div>
          </section>
          <footer>
            <button onClick={() => setModal("privacy")}>
              <LockKeyhole />
              Private by design
            </button>
            <span className="stamp">
              HALF / HALF. &nbsp; © 2026 <i className="barcode" />
            </span>
          </footer>
        </main>
      )}
      {modal && (
        <Dialog
          title={
            {
              join: "Join a booth",
              how: "How it works",
              privacy: "Private by design",
              error: "Can’t open the booth",
            }[modal]
          }
          close={() => setModal(null)}
        >
          {modal === "how" ? (
            help
          ) : modal === "privacy" ? (
            <Privacy />
          ) : modal === "join" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                join();
              }}
            >
              <label>
                Paste your invitation link
                <input
                  type="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={512}
                  value={link}
                  required
                  autoComplete="off"
                  onChange={(e) => setLink(e.target.value)}
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary">
                <Link2 />
                Join the booth
                <ArrowRight />
              </button>
            </form>
          ) : (
            <>
              <p role="alert">{error}</p>
              {retry && (
                <button
                  className="primary"
                  onClick={() => void open(retry.pass)}
                >
                  <RotateCw />
                  Try again
                </button>
              )}
              <button
                className="soft"
                onClick={() => {
                  setError("");
                  setModal("join");
                }}
              >
                <RotateCw />
                Try another link
              </button>
              <button className="plain" onClick={leave}>
                Return to entrance
              </button>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}

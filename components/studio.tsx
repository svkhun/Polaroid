import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Download,
  RefreshCcw,
  RotateCw,
  Share2,
} from "lucide-react";
import {
  days,
  films,
  frames,
  initialPrint,
  today,
  type Roll,
  type PrintOptions,
} from "@/lib/film";
import { encode } from "@/lib/camera";
import { render } from "@/lib/print";
import { Dialog } from "./base";
const tabs = ["Frame", "Film", "Caption", "Details"] as const;
const zones = [
  "UTC",
  ...(typeof Intl.supportedValuesOf === "function"
    ? Intl.supportedValuesOf("timeZone")
    : ["Asia/Bangkok", "Asia/Tokyo", "Europe/London", "America/New_York"]),
];
type Props = {
  roll: Roll;
  retake: () => void;
  restart: () => void;
  offline: boolean;
  reconnect: () => void;
};
export default function Studio({
  roll,
  retake,
  restart,
  offline,
  reconnect,
}: Props) {
  const [o, set] = useState(() => initialPrint(roll));
  const [tab, select] = useState<string>("Frame");
  const [ready, done] = useState<PrintOptions>();
  const [problem, fail] = useState(""),
    [working, busy] = useState(false);
  const [ask, confirm] = useState<"new" | "retake" | null>(null);
  const [thumb, setThumb] = useState("");
  const [file, save] = useState<File>();
  const [hasSharing, allowShare] = useState(false);
  const [developing, develop] = useState(true);
  const preview = useRef<HTMLDivElement>(null);
  const valid = !o.anniversary || days(o.anniversary, today(roll.stamp));
  function patch(p: Partial<PrintOptions>) {
    set({ ...o, ...p });
    fail("");
    save(undefined);
  }
  useEffect(() => {
    const controller = new AbortController();
    let shareTimer: ReturnType<typeof setTimeout> | undefined;
    const t = setTimeout(async () => {
      try {
        const canvas = await render(roll, o, controller.signal);
        if (controller.signal.aborted || !preview.current) return;
        const old = preview.current.querySelector("canvas");
        if (!o.back) {
          const tile = document.createElement("canvas");
          tile.width = tile.height = 64;
          const side = Number(canvas.dataset.photoSide),
            edge = Number(canvas.dataset.photoEdge);
          tile
            .getContext("2d")
            ?.drawImage(canvas, edge, edge, side, side, 0, 0, 64, 64);
          setThumb(tile.toDataURL("image/jpeg"));
          tile.width = 0;
        }
        preview.current.replaceChildren(canvas);
        if (old) old.width = 0;
        done(o);
        if (navigator.canShare) {
          shareTimer = setTimeout(async () => {
            if (controller.signal.aborted) return;
            try {
              const png = new File(
                [await encode(canvas, "image/png")],
                "half-half.png",
                { type: "image/png" },
              );
              if (
                !controller.signal.aborted &&
                navigator.canShare({ files: [png] })
              ) {
                save(png);
                allowShare(true);
              }
            } catch {
              /* File sharing is optional. Download remains available. */
            }
          }, 500);
        }
      } catch {
        if (!controller.signal.aborted)
          fail("Couldn’t prepare this print. Reset and try again.");
      }
    }, 60);
    return () => {
      controller.abort();
      clearTimeout(t);
      clearTimeout(shareTimer);
    };
  }, [o, roll]);
  async function download(type: string) {
    const canvas = preview.current?.querySelector("canvas");
    if (!canvas || o !== ready) return;
    busy(true);
    try {
      const blob =
        type === "png" && file ? file : await encode(canvas, "image/" + type);
      const a = document.createElement("a");
      const url = URL.createObjectURL(blob);
      a.href = url;
      a.download =
        "half-half-" +
        roll.stamp +
        (o.back ? "-back" : "") +
        "." +
        (type === "jpeg" ? "jpg" : "png");
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    } catch {
      fail("Couldn’t save. Try the other file format.");
    } finally {
      busy(false);
    }
  }
  return (
    <section className="studio">
      <div className="printColumn">
        <div className="meta">
          <span role="status">
            {working
              ? "EXPORTING…"
              : ready !== o && !problem
                ? "PREPARING…"
                : o.back
                  ? "BACK OF PRINT"
                  : "YOUR COPY"}
          </span>
          <button
            onClick={() => {
              patch({ back: !o.back });
            }}
          >
            <RotateCw />
            {o.back ? "Show front" : "Flip print"}
          </button>
        </div>
        <div
          className={
            "preview" +
            (roll.photos.length === 4 ? " long" : "") +
            (developing ? " develop" : "")
          }
          ref={preview}
          role="img"
          aria-label={o.back ? "Note on the back" : "Finished photograph"}
          onAnimationEnd={() => develop(false)}
          onClick={() => develop(false)}
        />
      </div>
      <div className="panel">
        <div className="panelTop">
          <h2>
            Print studio<span>.</span>
          </h2>
          <button
            className="plain"
            onClick={() => {
              patch(initialPrint(roll));
              select("Frame");
            }}
          >
            Reset
          </button>
        </div>
        {o.back ? (
          <label>
            Note on the back
            <textarea
              value={o.note}
              maxLength={180}
              onChange={(e) => patch({ note: e.target.value })}
            />
            <small>Save this side separately. Flip to save the photo.</small>
          </label>
        ) : (
          <>
            <div className="tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => select(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="tools">
              {tab === "Frame" ? (
                <div className="frames">
                  {frames.map((f, i) =>
                    f.kind === "seoul" && roll.photos.length !== 4 ? null : (
                      <button
                        key={f.name}
                        aria-pressed={i === o.frame}
                        onClick={() => patch({ frame: i })}
                      >
                        <i style={{ background: f.paper }} className={f.kind}>
                          <span
                            style={{
                              backgroundImage: thumb
                                ? "url(" + thumb + ")"
                                : undefined,
                            }}
                          />
                        </i>
                        {f.name}
                      </button>
                    ),
                  )}
                </div>
              ) : tab === "Film" ? (
                <div className="choices">
                  {films.map((f) => (
                    <button
                      key={f}
                      aria-pressed={o.film === f}
                      onClick={() => patch({ film: f })}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              ) : tab === "Caption" ? (
                <>
                  <label>
                    Handwritten caption
                    <input
                      value={o.caption}
                      maxLength={76}
                      onChange={(e) => patch({ caption: e.target.value })}
                    />
                  </label>
                  <label>
                    Names
                    <input
                      value={o.names}
                      maxLength={32}
                      onChange={(e) => patch({ names: e.target.value })}
                    />
                  </label>
                </>
              ) : (
                <>
                  <div className="row">
                    <label>
                      <input
                        type="checkbox"
                        checked={o.date}
                        onChange={() => patch({ date: !o.date })}
                      />{" "}
                      Date
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={o.time}
                        onChange={() => patch({ time: !o.time })}
                      />{" "}
                      Local time
                    </label>
                  </div>
                  <label>
                    Our first day
                    <input
                      type="date"
                      value={o.anniversary}
                      max={today(roll.stamp)}
                      min="0001-01-01"
                      onChange={(e) => patch({ anniversary: e.target.value })}
                    />
                  </label>
                  {!valid && (
                    <small role="alert">
                      Use a real date on or before this photo.
                    </small>
                  )}
                  {o.cities.map((city, i) => (
                    <div className="cities" key={i}>
                      <label>
                        {i ? "Right" : "Left"} city
                        <input
                          value={city}
                          maxLength={16}
                          onChange={(e) => {
                            const cities: [string, string] = [...o.cities];
                            cities[i] = e.target.value;
                            patch({ cities });
                          }}
                        />
                      </label>
                      <label>
                        Time zone
                        <select
                          value={o.zones[i]}
                          onChange={(e) => {
                            const list: [string, string] = [...o.zones];
                            list[i] = e.target.value;
                            patch({ zones: list });
                          }}
                        >
                          {zones.map((z) => (
                            <option key={z}>{z}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ))}
                </>
              )}
            </div>
          </>
        )}
        {problem && <p role="alert">{problem}</p>}
        <div className="row saves">
          {["png", "jpeg"].map((fmt) => (
            <button
              key={fmt}
              className={fmt === "png" ? "primary" : "soft"}
              onClick={() => void download(fmt)}
              disabled={ready !== o || working || !valid}
            >
              <Download />
              {fmt.toUpperCase()}
            </button>
          ))}
          {hasSharing && (
            <button
              className="soft sharePrint"
              disabled={!file || !valid || working || ready !== o}
              aria-label="Share print"
              onClick={() =>
                file &&
                void navigator.share({ files: [file] }).catch((e) => {
                  if (e.name !== "AbortError")
                    fail("Please download your print to share it.");
                })
              }
            >
              <Share2 />
            </button>
          )}
        </div>
        <div className="between">
          <button className="plain" onClick={() => confirm("retake")}>
            <RefreshCcw />
            {offline ? "Reconnect" : "Retake"}
          </button>
          <button className="plain" onClick={() => confirm("new")}>
            New booth
            <ArrowRight />
          </button>
        </div>
      </div>
      {ask && (
        <Dialog title="Saved your copy?" close={() => confirm(null)}>
          <p>
            Going back clears your print on this device. Your partner can keep
            editing theirs.
          </p>
          <button
            className="primary"
            onClick={ask === "new" ? restart : offline ? reconnect : retake}
          >
            {ask === "new"
              ? "Start another booth"
              : offline
                ? "Reconnect"
                : "Return to booth"}
          </button>
        </Dialog>
      )}
    </section>
  );
}

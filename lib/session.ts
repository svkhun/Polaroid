import {
  Room,
  RoomEvent,
  setLogLevel,
  Track,
  type RemoteTrack,
  ConnectionState,
} from "livekit-client";
import { capture, checkPhoto, maxBytes, permissionError } from "./camera";
import type { Pair, Roll } from "./film";
import {
  applyAction,
  Clock,
  initial,
  now,
  packet,
  poses,
  freshSeat,
  type Seat,
  type Action,
  type Shot,
  type Packet,
} from "./protocol";
import type { Ticket } from "./ticket";

setLogLevel("silent");
type Status = "Connecting" | "Connected" | "Reconnecting" | "Offline";
const topic = "half.control.v1",
  photos = "half.jpeg.v1";
const peer = (seat: Seat) => (seat === "A" ? "B" : "A");
export class Session {
  private room = new Room({
    adaptiveStream: false,
    dynacast: false,
    disconnectOnPageLeave: false,
  });
  private clock = new Clock();
  private shared = initial();
  private status: Status = "Connecting";
  private seat: Seat;
  private local?: MediaStreamTrack;
  private other?: MediaStreamTrack;
  private partner = false;
  private pending = false;
  private error = "";
  private notice = "";
  private mirror = true;
  private preferredDevice?: string;
  private background?: ReturnType<typeof setTimeout>;
  private idle?: ReturnType<typeof setTimeout>;
  private lastView = "";
  private lastRoll?: Roll;
  private devices: MediaDeviceInfo[] = [];
  private tick?: ReturnType<typeof setInterval>;
  private timer?: ReturnType<typeof setTimeout>;
  private retry?: ReturnType<typeof setTimeout>;
  private watch?: ReturnType<typeof setTimeout>;
  private request = 0;
  private closed = false;
  private seq = 0;
  private version = -1;
  private lastPeer = 0;
  private lastAction = -1;
  private peerSynced = false;
  private sound?: AudioContext;
  private audible = false;
  private work = "";
  private countAck = false;
  private sent = false;
  private partnerDone = false;
  private activeShot = false;
  private received?: Blob;
  private own?: Blob;
  private roll?: Roll;
  private series: Pair[] = [];
  private count = 0;
  private progress = 0;
  private lastDone = "";
  private busyRead = "";
  private videos: Record<Seat, HTMLVideoElement>;
  private notify: (view: View) => void;
  constructor(
    private ticket: Ticket,
    videos: Record<Seat, HTMLVideoElement>,
    notify: (view: View) => void,
  ) {
    this.seat = ticket.seat;
    this.videos = videos;
    this.notify = notify;
  }
  private host() {
    return this.seat === "A";
  }
  view() {
    return {
      shared: structuredClone(this.shared),
      status: this.status,
      partner: this.partner,
      pending: this.pending,
      error: this.error,
      notice: this.notice,
      devices: this.devices,
      local: Boolean(this.local),
      remote: Boolean(this.other),
      device: this.local?.getSettings().deviceId,
      mirror: this.mirror,
      roll: this.roll,
      count: this.count,
      progress: this.progress,
      sound: this.audible,
      locked: this.shared.shot !== null,
    };
  }
  private draw() {
    if (this.closed) return;
    const view = this.view();
    const state = JSON.stringify({
      ...view,
      roll: undefined,
      devices: this.devices.map((d) => [d.deviceId, d.label]),
    });
    if (state === this.lastView && view.roll === this.lastRoll) return;
    this.lastView = state;
    this.lastRoll = view.roll;
    this.notify(view);
  }
  private live() {
    const v = this.videos[this.seat];
    return (
      !!this.local &&
      this.local.readyState === "live" &&
      !this.local.muted &&
      !v.paused &&
      v.readyState >= 2 &&
      !document.hidden &&
      !this.roll &&
      !this.pending &&
      this.status === "Connected"
    );
  }
  private paired() {
    return (
      this.partner &&
      !!this.other &&
      this.other.readyState === "live" &&
      !this.other.muted &&
      !this.videos[peer(this.seat)].paused &&
      this.videos[peer(this.seat)].readyState >= 2
    );
  }
  private connected() {
    return (
      this.room.state === ConnectionState.Connected &&
      this.partner &&
      !this.closed
    );
  }
  private send(msg: Packet) {
    if (!this.connected()) return;
    void this.room.localParticipant
      .publishData(new TextEncoder().encode(JSON.stringify(msg)), {
        topic,
        reliable: true,
        destinationIdentities: [peer(this.seat)],
      })
      .catch(() => {
        if (!this.closed) {
          this.notice = "Connection interrupted. Waiting for your partner…";
          this.draw();
        }
      });
  }
  private sync() {
    if (!this.host()) return;
    this.send({ t: "sync", state: this.shared, v: ++this.seq });
    this.reconcile();
    this.draw();
  }
  private report = () => {
    if (this.closed) return;
    const s = this.shared,
      ok = this.live(),
      paired = this.paired();
    // Video unpublish and the final reliable packet use different channels.
    // A may have entered its editor before B sees the commit.
    const awaitingCommit =
      !this.host() && this.own && this.received && this.sent;
    if (
      s.shot &&
      s.shot.stage !== "done" &&
      (!ok || (!paired && !awaitingCommit) || now() - this.lastPeer > 4800)
    ) {
      this.cancel("Capture paused. Check both cameras and try again.");
    }
    if (this.host()) {
      s.A.camera = ok;
      s.A.mirror = this.mirror;
      s.A.editing = !!this.roll;
      if (!paired || now() - this.lastPeer > 4800) s.B.camera = false;
      if (!ok || !s.B.camera) s.A.ready = s.B.ready = false;
      this.sync();
    } else {
      this.send({
        t: "ping",
        sent: now(),
        camera: ok && paired,
        mirror: this.mirror,
        editing: !!this.roll,
        synced: !!this.clock.best(),
      });
      if (now() - this.lastPeer > 4800) {
        s.A.camera = false;
        s.A.ready = s.B.ready = false;
      }
      this.draw();
    }
  };
  private receive = (bytes: Uint8Array) => {
    if (bytes.byteLength > 2400) return;
    let result;
    try {
      result = packet.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
    } catch {
      return;
    }
    if (!result.success) return;
    const m = result.data;
    this.lastPeer = now();
    if (this.notice.startsWith("Connection interrupted")) this.notice = "";
    if (!this.host()) {
      if (m.t === "ack" && m.stage === "photo" && m.id === this.work) {
        this.sent = true;
        this.finish();
        return;
      }
      if (m.t === "pong") {
        this.clock.add(m.sent, m.at, now());
        return;
      }
      if (m.t !== "sync" || m.v <= this.version) return;
      this.version = m.v;
      this.shared = m.state;
      this.reconcile();
      this.draw();
      return;
    }
    const s = this.shared;
    if (m.t === "ping") {
      this.send({ t: "pong", sent: m.sent, at: now() });
      this.peerSynced = m.synced;
      s.B.camera = m.camera && m.synced && this.paired();
      s.B.mirror = m.mirror;
      s.B.editing = m.editing;
      if (!s.B.camera) {
        s.B.ready = s.A.ready = false;
        if (s.shot && s.shot.stage !== "done")
          this.cancel("Both cameras need to be active. Try again.");
      }
      this.sync();
    }
    if (m.t === "act" && m.seq > this.lastAction) {
      this.lastAction = m.seq;
      this.command(m.action, "B");
    }
    if (m.t === "ack" && s.shot && m.id === s.shot.id) {
      const sh = s.shot;
      if (m.stage === "prepare" && sh.stage === "prepare") {
        if (sh.at - now() < 2400)
          return this.cancel("The connection is slow. Try another shot.");
        sh.stage = "count";
        this.sync();
      } else if (m.stage === "count") this.countAck = true;
      else if (m.stage === "photo") {
        this.sent = true;
        this.finish();
      } else if (m.stage === "complete") {
        this.partnerDone = true;
        this.finish();
      } else if (m.stage === "done" && sh.stage === "done") {
        s.shot = null;
        this.sync();
      } else if (m.stage === "fail" && sh.stage !== "done")
        this.cancel("The shot was interrupted. Check both cameras and retake.");
    }
  };
  act(action: Action) {
    if (!this.host() && action.kind === "cancel") {
      this.cancel("Shot cancelled.");
      return;
    }
    if (!this.host()) this.send({ t: "act", action, seq: ++this.seq });
    else this.command(action, "A");
  }
  private command(action: Action, by: Seat) {
    if (action.kind === "cancel") {
      this.cancel("Shot cancelled. Ready when you are.");
      return;
    }
    if (
      applyAction(this.shared, by, action) &&
      this.live() &&
      this.paired() &&
      this.peerSynced &&
      now() - this.lastPeer < 4000
    )
      this.start(1);
    this.sync();
  }
  roulette() {
    const current = this.shared.pose;
    this.act({
      kind: "pose",
      value:
        (current +
          1 +
          Math.floor(Math.random() * (poses.length - (current >= 0 ? 1 : 0)))) %
        poses.length,
    });
  }
  private start(n: number) {
    if (n === 1) this.series = [];
    this.shared.shot = {
      id: crypto.randomUUID(),
      n,
      at: now() + 3500,
      stage: "prepare",
    };
    this.countAck = false;
    this.sync();
  }
  private reset() {
    clearTimeout(this.timer);
    clearTimeout(this.retry);
    clearTimeout(this.watch);
    this.work = "";
    this.count = 0;
    this.progress = 0;
    this.received = this.own = undefined;
    this.partnerDone = this.sent = this.activeShot = false;
  }
  private cancel(message: string) {
    if (!this.shared.shot || this.shared.shot.stage === "done") return;
    if (!this.host())
      this.send({ t: "ack", id: this.shared.shot.id, stage: "fail" });
    this.reset();
    this.series = [];
    this.shared.shot = null;
    this.shared.A.ready = this.shared.B.ready = false;
    this.shared.message = message;
    if (this.host()) this.sync();
    else this.draw();
  }
  private reconcile() {
    const sh = this.shared.shot;
    if (!sh) {
      if (this.work) {
        this.reset();
        this.series = [];
      }
      return;
    }
    const { id, stage } = sh;
    if (stage === "done") {
      if (
        this.lastDone !== id &&
        this.work === id &&
        this.own &&
        this.received
      ) {
        this.keepPair();
        this.roll = {
          photos: this.series,
          stamp: sh.at,
          film: this.shared.film,
        };
        this.lastDone = id;
        this.reset();
        this.series = [];
        this.stopCamera();
      }
      if (!this.host()) this.send({ t: "ack", id, stage: "done" });
      return;
    }
    if (id !== this.work) {
      if (sh.n === 1) this.series = [];
      else if (this.work && this.received && this.own) this.keepPair();
      this.reset();
      this.work = id;
      if (
        this.series.length !== sh.n - 1 ||
        stage !== "prepare" ||
        !this.live() ||
        !this.paired()
      )
        return this.cancel("One half was missing. Please retake.");
      this.watch = setTimeout(
        () => this.cancel("The transfer took too long. Ready up to retake."),
        26000,
      );
    }
    if (stage === "prepare" && !this.host()) {
      if (!this.clock.best())
        return this.cancel("Waiting for the clocks to sync. Please try again.");
      this.send({ t: "ack", id, stage: "prepare" });
    }
    if (stage === "count" && !this.activeShot) {
      this.activeShot = true;
      const sample = this.clock.best();
      if (!this.host() && !sample)
        return this.cancel("Connection too slow. Try another shot.");
      const target = sh.at - (sample?.offset ?? 0);
      if (target - now() < 1800)
        return this.cancel("That countdown arrived late. Please try again.");
      if (!this.host()) this.send({ t: "ack", id, stage: "count" });
      this.schedule(sh, target);
    }
  }
  private schedule(shot: Shot, target: number) {
    const step = () => {
      if (this.work !== shot.id || this.closed) return;
      const left = target - now();
      if (left < 650 && this.host() && !this.countAck)
        return this.cancel("Your partner missed the countdown. Try again.");
      if (left > 0) {
        const n = Math.ceil(left / 1000);
        if (n <= 3 && n !== this.count) {
          this.count = n;
          this.beep(540, 0.07);
          this.draw();
        }
        this.timer = setTimeout(step, Math.min(75, left));
        return;
      }
      if (
        left < -220 ||
        !this.live() ||
        !this.paired() ||
        now() - this.lastPeer > 3200
      )
        return this.cancel("The cameras fell out of sync. Please try again.");
      this.count = 0;
      if (this.host() && this.shared.shot) {
        this.shared.shot.stage = "send";
        this.sync();
      }
      this.beep(180, 0.14);
      this.draw();
      void this.shoot(shot.id, left);
    };
    step();
  }
  private async shoot(id: string, left: number) {
    try {
      const blob = await capture(this.videos[this.seat], this.mirror);
      if (this.work !== id) return;
      this.own = blob;
      if (process.env.NODE_ENV === "development")
        console.debug("Local shutter lateness (ms)", -left, "Bytes", blob.size);
      this.transfer(id, 1);
      this.finish();
    } catch {
      if (this.work === id)
        this.cancel("Camera paused. Check your camera and retake.");
    }
  }
  private transfer(id: string, attempt: number) {
    if (this.work !== id || !this.own || this.sent) return;
    const file = new File([this.own], id + ".jpg", { type: "image/jpeg" });
    void this.room.localParticipant
      .sendFile(file, {
        topic: photos,
        destinationIdentities: [peer(this.seat)],
        compress: false,
        onProgress: (p) => {
          if (id === this.work) {
            this.progress = Math.round(100 * p);
            this.draw();
          }
        },
      })
      .catch(() => {
        if (this.work === id && attempt === 3)
          this.cancel("Photo transfer failed. Please retake.");
      });
    if (attempt < 3)
      this.retry = setTimeout(() => this.transfer(id, attempt + 1), 7000);
  }
  private keepPair() {
    if (this.own && this.received)
      this.series.push(
        this.host() ? [this.own, this.received] : [this.received, this.own],
      );
  }
  private finish() {
    const sh = this.shared.shot;
    if (!sh || sh.id !== this.work || !this.received || !this.own || !this.sent)
      return;
    if (!this.host()) {
      this.send({ t: "ack", id: sh.id, stage: "complete" });
      return;
    }
    if (!this.partnerDone || sh.stage === "done") return;
    if (this.shared.strip && sh.n < 4) {
      this.keepPair();
      this.reset();
      this.start(sh.n + 1);
    } else {
      sh.stage = "done";
      this.shared.A.ready = this.shared.B.ready = false;
      this.sync();
    }
  }
  private setupPhotos() {
    this.room.registerByteStreamHandler(photos, async (reader, from) => {
      const id = this.work,
        { name, mimeType, size } = reader.info;
      if (
        !id ||
        from.identity !== peer(this.seat) ||
        name !== id + ".jpg" ||
        mimeType !== "image/jpeg" ||
        !size ||
        size > maxBytes ||
        this.busyRead === id ||
        !this.activeShot
      )
        return;
      this.busyRead = id;
      try {
        const chunks = await reader.readAll({
          signal: AbortSignal.timeout(12000),
        });
        const photo = new Blob(
          chunks.map((c) => new Uint8Array(c)),
          { type: mimeType },
        );
        if (photo.size !== size) throw Error();
        await checkPhoto(photo);
        if (this.work !== id) return;
        this.notice = "";
        this.received ??= photo;
        this.send({ t: "ack", id, stage: "photo" });
        this.finish();
      } catch {
        if (this.work === id) {
          this.notice = "Waiting for a fresh copy…";
          this.draw();
        }
      } finally {
        if (this.busyRead === id) this.busyRead = "";
      }
    });
  }
  private attach(track: MediaStreamTrack, seat: Seat) {
    const video = this.videos[seat];
    video.muted = true;
    const stream = new MediaStream([track]);
    video.srcObject = stream;
    video.onplaying = () => {
      if (this.notice.startsWith("Tap the viewfinder")) {
        this.notice = "";
        this.draw();
      }
    };
    void video.play().catch(() => {
      if (video.srcObject === stream && video.paused && !this.closed) {
        this.notice = "Tap the viewfinder to resume video.";
        this.draw();
      }
    });
  }
  resume() {
    for (const v of Object.values(this.videos))
      if (v.srcObject) void v.play().catch(() => {});
    this.notice = "";
    this.draw();
  }
  private attachRemote = (track: RemoteTrack) => {
    if (track.kind !== Track.Kind.Video) return;
    if (this.other === track.mediaStreamTrack) return;
    this.partner = true;
    this.other = track.mediaStreamTrack;
    this.attach(this.other, peer(this.seat));
    this.report();
  };
  private detachRemote = () => {
    this.other = undefined;
    this.videos[peer(this.seat)].srcObject = null;
    this.report();
  };
  private lost = () => {
    this.partner = false;
    this.peerSynced = false;
    this.version = -1;
    this.lastAction = -1;
    this.lastPeer = 0;
    this.clock = new Clock();
    this.reset();
    this.series = [];
    this.shared.shot = null;
    this.shared[peer(this.seat)] = freshSeat();
    this.shared[this.seat].ready = false;
    this.shared.message =
      "Your partner has left. They can reconnect from their tab.";
    this.detachRemote();
  };
  private online = () => {
    this.status = "Connected";
    this.partner = this.room.remoteParticipants.has(peer(this.seat));
    const remote = this.room.remoteParticipants
      .get(peer(this.seat))
      ?.getTrackPublication(Track.Source.Camera)?.track;
    if (remote) this.attachRemote(remote);
    this.notice = "";
    this.report();
  };
  private offline = () => {
    this.status = "Offline";
    this.lost();
    this.stopCamera();
    this.draw();
  };
  private recovering = () => {
    this.status = "Reconnecting";
    this.clock = new Clock();
    this.peerSynced = false;
    this.cancel(
      "Connection interrupted. Ready up again once you’re connected.",
    );
    this.shared.A.ready = this.shared.B.ready = false;
    this.report();
  };
  async connect() {
    this.draw();
    this.setupPhotos();
    this.room
      .on(RoomEvent.ParticipantConnected, (p) => {
        if (p.identity === peer(this.seat)) {
          this.partner = true;
          this.shared.message = "";
          this.report();
        }
      })
      .on(RoomEvent.ParticipantDisconnected, this.lost)
      .on(RoomEvent.TrackSubscribed, this.attachRemote)
      .on(RoomEvent.TrackUnsubscribed, (track) => {
        if (this.other === track.mediaStreamTrack) this.detachRemote();
      })
      .on(RoomEvent.SignalReconnecting, this.recovering)
      .on(RoomEvent.Reconnecting, this.recovering)
      .on(RoomEvent.Reconnected, this.online)
      .on(RoomEvent.Disconnected, this.offline)
      .on(RoomEvent.DataReceived, (data, from, _, channel) => {
        if (from?.identity !== peer(this.seat) || channel !== topic) return;
        this.receive(data);
      });
    this.activity();
    document.addEventListener("pointerdown", this.activity);
    document.addEventListener("keydown", this.activity);
    document.addEventListener("visibilitychange", this.visibility);
    window.addEventListener("pagehide", this.close);
    navigator.mediaDevices?.addEventListener?.("devicechange", this.list);
    try {
      await this.room.connect(this.ticket.url, this.ticket.token, {
        maxRetries: 1,
        websocketTimeout: 12000,
        peerConnectionTimeout: 15000,
      });
      if (this.closed) {
        void this.room.disconnect();
        return;
      }
      this.online();
      this.tick = setInterval(this.report, 1100);
    } catch {
      this.offline();
    }
  }
  private activity = () => {
    clearTimeout(this.idle);
    if (this.closed || this.status === "Offline") return;
    this.idle = setTimeout(() => {
      if (this.shared.shot) {
        this.activity();
        return;
      }
      this.notice = "Booth paused after 15 minutes of inactivity.";
      this.stopCamera();
      void this.room.disconnect().catch(() => this.offline());
    }, 900000);
  };
  private visibility = () => {
    clearTimeout(this.background);
    if (document.hidden) {
      this.cancel("Keep both tabs open during capture. Ready up to try again.");
      if (!this.roll) this.act({ kind: "ready", value: false });
      this.background = setTimeout(() => {
        if (document.hidden && (this.local || this.pending)) this.stopCamera();
      }, 30000);
    } else {
      this.activity();
      this.resume();
    }
    this.report();
  };
  private list = async () => {
    try {
      this.devices = (await navigator.mediaDevices.enumerateDevices()).filter(
        (d) => d.kind === "videoinput",
      );
      this.draw();
    } catch {
      this.devices = [];
    }
  };
  stopCamera() {
    ++this.request;
    const old = this.local;
    this.local = undefined;
    this.pending = false;
    if (old) {
      old.onended = old.onmute = old.onunmute = null;
      old.stop();
      this.videos[this.seat].srcObject = null;
      void this.room.localParticipant.unpublishTrack(old).catch(() => {});
    }
    this.report();
  }
  async camera(
    device?: string,
    facing?: "user" | "environment",
    preserve = false,
  ) {
    if (this.shared.shot || this.roll || this.closed || this.pending) return;
    this.stopCamera();
    this.pending = true;
    this.error = "";
    const current = this.request;
    this.draw();
    const timeout = setTimeout(() => {
      if (current === this.request && this.pending) {
        this.stopCamera();
        this.error = "Camera took too long. Check permission, then try again.";
        this.draw();
      }
    }, 22000);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 24, max: 30 },
          ...(device
            ? { deviceId: { exact: device } }
            : { facingMode: facing ? { exact: facing } : { ideal: "user" } }),
        },
      });
      const track = stream.getVideoTracks()[0];
      if (this.closed || this.request !== current) {
        track.stop();
        return;
      }
      this.local = track;
      this.preferredDevice = track.getSettings().deviceId || undefined;
      if (!preserve)
        this.mirror = track.getSettings().facingMode !== "environment";
      track.onended = () => {
        if (this.local === track) {
          this.error = "Camera disconnected. Choose a camera to continue.";
          this.stopCamera();
        }
      };
      track.onmute = track.onunmute = () => this.report();
      this.attach(track, this.seat);
      await this.room.localParticipant.publishTrack(track, {
        source: Track.Source.Camera,
        simulcast: false,
        videoEncoding: { maxBitrate: 1350000, maxFramerate: 24 },
      });
      if (current !== this.request) {
        await this.room.localParticipant.unpublishTrack(track);
        return;
      }
      this.pending = false;
      this.report();
      void this.list();
    } catch (err) {
      if (current === this.request) {
        this.error = permissionError(err);
        this.stopCamera();
        void this.list();
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  flipCamera() {
    const current = this.local?.getSettings();
    const next =
      this.devices[
        (this.devices.findIndex((d) => d.deviceId === current?.deviceId) + 1) %
          this.devices.length
      ];
    void this.camera(
      this.devices.length > 1 ? next?.deviceId : undefined,
      current?.facingMode === "environment" ? "user" : "environment",
    );
  }
  reflect() {
    if (!this.shared.shot) {
      this.mirror = !this.mirror;
      this.report();
    }
  }
  retake() {
    this.roll = undefined;
    this.notice = "";
    this.shared.message = "";
    this.report();
    void this.camera(this.preferredDevice, undefined, true);
  }
  private beep(freq: number, duration: number) {
    const ctx = this.sound;
    if (!this.audible || !ctx) return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.13, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }
  toggleSound() {
    try {
      this.sound ??= new AudioContext();
      void this.sound.resume();
      this.audible = !this.audible;
      this.beep(650, 0.08);
    } catch {
      this.notice = "Sound isn’t available in this browser.";
    }
    this.draw();
  }
  close = () => {
    if (this.closed) return;
    this.closed = true;
    this.reset();
    this.roll = undefined;
    this.series = [];
    clearInterval(this.tick);
    clearTimeout(this.background);
    clearTimeout(this.idle);
    document.removeEventListener("pointerdown", this.activity);
    document.removeEventListener("keydown", this.activity);
    this.stopCamera();
    this.videos[peer(this.seat)].srcObject = null;
    document.removeEventListener("visibilitychange", this.visibility);
    window.removeEventListener("pagehide", this.close);
    navigator.mediaDevices?.removeEventListener?.("devicechange", this.list);
    this.room.unregisterByteStreamHandler(photos);
    this.room.removeAllListeners();
    void this.room.disconnect().catch(() => {});
    void this.sound?.close();
  };
}
export type View = ReturnType<Session["view"]>;

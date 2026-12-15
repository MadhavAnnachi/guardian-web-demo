/**
 * Guardian web demo: the v2 bridge in OFFLINE_MOCK mode, running in the page.
 *
 * The same Bridge class, LabCore and MockPi (a TypeScript port of the QNX
 * supervisor policy) that `npm run start:mock` runs on a laptop, hosted in a
 * Web Worker (guardian-sim-worker.js) or, if Workers are unavailable,
 * in-thread. Nothing here is QNX output: every telemetry frame carries source
 * "OFFLINE_MOCK", which the app shows as "OFFLINE MOCK - NOT QNX".
 *
 * The Unity WebGL player talks to it through window.GuardianSim (see
 * unity/GuardianXR/Assets/Plugins/WebGL/GuardianSim.jslib).
 */
import { core, nowAbsMs, type Frame } from "./core.ts";

interface Backend {
  start(): void;
  stop(): void;
  hide(): void;
  show(): void;
  send(json: string): boolean;
  connected(): boolean;
  take(): Frame[];
  source(): string;
  status(): Promise<string>;
}

function workerBackend(url: string): Backend | null {
  let w: Worker;
  try {
    w = new Worker(url);
  } catch {
    return null;
  }
  let frames: Frame[] = [];
  let connected = false;
  let source = "DISCONNECTED";
  let pendingStatus: ((s: string) => void)[] = [];
  /** Bumped by start/stop/hide/show; frames from an older generation are dropped (they may arrive late). */
  let gen = 0;
  const lifecycle = (op: string) => {
    gen += 1;
    w.postMessage({ op, gen });
  };
  w.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.t === "frames") {
      if (m.gen !== gen) return;
      for (const f of m.frames as Frame[]) frames.push(f);
      connected = m.connected;
      source = m.source;
      // A stalled reader must not grow this without bound: coalesce telemetry; too many unread
      // replies is a transport fault (drop the link, which the bridge treats as the operator leaving).
      if (frames.length > 512) {
        const last = frames.at(-1)!;
        const replies = frames.filter((f) => !isTelemetry(f));
        if (replies.length > 256) {
          console.error("[guardian-sim] reply backlog overflow: dropping the link");
          frames = [];
          connected = false;
          lifecycle("hide");
          return;
        }
        frames = replies;
        if (isTelemetry(last)) frames.push(last);
      }
    } else if (m.t === "status") {
      const r = pendingStatus;
      pendingStatus = [];
      for (const f of r) f(m.status);
    }
  };
  w.onerror = (e) => {
    console.error("[guardian-sim] worker error", e.message);
    connected = false;
  };
  const stopLocal = () => {
    connected = false;
    frames = [];
  };
  return {
    start() {
      stopLocal();
      lifecycle("start");
    },
    stop() {
      stopLocal();
      lifecycle("stop");
    },
    hide() {
      stopLocal();
      lifecycle("hide");
    },
    show() {
      lifecycle("show");
    },
    send(json) {
      if (!connected || typeof json !== "string") return false;
      w.postMessage({ op: "send", json, gen });
      return true;
    },
    connected: () => connected,
    take() {
      const f = frames;
      frames = [];
      return f;
    },
    source: () => source,
    status: () => new Promise((r) => {
      pendingStatus.push(r);
      w.postMessage({ op: "status", gen });
    }),
  };
}

const inThread: Backend = {
  start: () => core.start(),
  stop: () => core.stop(),
  hide: () => core.hide(),
  show: () => core.show(),
  send: (json) => core.send(json),
  connected: () => core.connected(),
  take: () => core.takeFrames(),
  source: () => core.source(),
  status: async () => core.status(),
};

function isTelemetry(f: Frame): boolean {
  return f.text.includes('"type":"telemetry"');
}

const script = typeof document !== "undefined" ? (document.currentScript as HTMLScriptElement | null) : null;
const workerUrl = script?.src ? new URL("guardian-sim-worker.js", script.src).href : null;
let backend: Backend | null = null;
function get(): Backend {
  if (!backend) backend = (typeof Worker !== "undefined" && workerUrl && workerBackend(workerUrl)) || inThread;
  return backend;
}

/** Hidden tab: drop the operator connection now (the bridge disarms) and reconnect when visible. */
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") get().hide();
    else get().show();
  });
  window.addEventListener("pagehide", () => get().hide());
}

const api = {
  start(): void {
    get().start();
  },
  stop(): void {
    get().stop();
  },
  connected(): boolean {
    return get().connected();
  },
  /** One client text frame, exactly as Unity would send it over WebSocket. */
  send(json: string): boolean {
    return get().send(json);
  },
  /**
   * Frames since the last poll, newline-separated (JSON never contains a raw
   * newline). Replies are kept in order; telemetry is coalesced to the newest
   * frame. The first line is "#<ms>": how long ago that newest telemetry frame
   * was sent by the bridge, so a backlog read late is not shown as fresh.
   */
  poll(): string {
    const frames = get().take();
    if (frames.length === 0) return "";
    const out: string[] = [];
    let newest: Frame | null = null;
    for (const f of frames) {
      if (isTelemetry(f)) newest = f;
      else out.push(f.text);
    }
    const age = newest ? Math.max(0, nowAbsMs() - newest.atMs) : 0;
    if (newest) out.push(newest.text);
    return `#${age.toFixed(1)}\n${out.join("\n")}`;
  },
  source(): string {
    return get().source();
  },
  /** Current bridge telemetry as JSON (what the next frame would say). */
  status(): Promise<string> {
    return get().status();
  },
  mode(): string {
    return get() === inThread ? "in-thread" : "worker";
  },
};

(globalThis as unknown as { GuardianSim: typeof api }).GuardianSim = api;

/**
 * The v2 bridge in OFFLINE_MOCK mode with one in-page operator connection.
 * Same Bridge, LabCore and MockPi code as `npm run start:mock` in guardian-v2
 * ("guardian-bridge" resolves to guardian-v2/bridge/src/bridge.ts at build time). Used by the
 * Web Worker (normal case) and in-thread when Workers are unavailable.
 */
import { Bridge } from "guardian-bridge";
import { lastServer, type WebSocket, type WebSocketServer } from "./shims/ws.ts";

export interface Frame {
  text: string;
  /** Absolute send time, performance.timeOrigin + performance.now() (comparable across threads). */
  atMs: number;
}

export function nowAbsMs(): number {
  return globalThis.performance.timeOrigin + globalThis.performance.now();
}

let bridge: Bridge | null = null;
let server: WebSocketServer | null = null;
let sock: WebSocket | null = null;
/** Bumped by every start/stop. A start that finishes under an older generation is discarded. */
let generation = 0;

async function startBridge(gen: number): Promise<void> {
  const b = new Bridge({ mode: "mock", wsHost: "in-page", wsPort: 0, log: (l) => console.log(l) });
  let srv: WebSocketServer | null = null;
  try {
    const started = b.start();
    srv = lastServer; // constructed synchronously inside start()
    await started;
    if (!srv) throw new Error("in-page server missing");
  } catch (e) {
    console.error("[guardian-sim] start failed", e);
    await b.stop();
    return;
  }
  if (gen !== generation) {
    await b.stop(); // stopped or restarted while starting
    return;
  }
  bridge = b;
  server = srv;
  sock = srv.connect();
}

/** Synchronous: the operator socket closes now (the bridge clears the target and disarms). */
function stopNow(): void {
  generation += 1;
  const b = bridge;
  bridge = null;
  server = null;
  sock?.terminate();
  sock = null;
  if (b) void b.stop();
}

export const core = {
  start(): void {
    stopNow();
    void startBridge(generation);
  },
  stop(): void {
    stopNow();
  },
  /** Page hidden: drop the operator connection now (the bridge disarms). */
  hide(): void {
    sock?.terminate();
    sock = null;
  },
  /** Page visible again: a new operator connection. Re-arming still needs an explicit Arm. */
  show(): void {
    if (bridge && server && !sock) sock = server.connect();
  },
  connected(): boolean {
    return sock !== null && sock.readyState === sock.OPEN;
  },
  send(json: string): boolean {
    if (!sock || sock.readyState !== sock.OPEN || typeof json !== "string") return false;
    sock.emit("message", json, false);
    return true;
  },
  takeFrames(): Frame[] {
    if (!sock || sock.outbox.length === 0) return [];
    return sock.outbox.splice(0).map((f) => ({ text: f.text, atMs: f.atMs }));
  },
  status(): string {
    return bridge ? JSON.stringify(bridge.telemetry()) : "null";
  },
  source(): string {
    return bridge ? bridge.source() : "DISCONNECTED";
  },
};

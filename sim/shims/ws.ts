/**
 * Browser stand-in for the "ws" package, used only by the web demo bundle.
 * The real Bridge class runs unchanged; its WebSocketServer is this in-page
 * object and the Unity WebGL player is the single in-page client.
 */
type Handler = (...args: unknown[]) => void;

class Emitter {
  private handlers = new Map<string, Handler[]>();
  on(event: string, fn: Handler): this {
    this.handlers.set(event, [...(this.handlers.get(event) ?? []), fn]);
    return this;
  }
  once(event: string, fn: Handler): this {
    const wrap: Handler = (...a) => {
      this.off(event, wrap);
      fn(...a);
    };
    (wrap as { inner?: Handler }).inner = fn;
    return this.on(event, wrap);
  }
  off(event: string, fn: Handler): this {
    const list = this.handlers.get(event) ?? [];
    this.handlers.set(
      event,
      list.filter((h) => h !== fn && (h as { inner?: Handler }).inner !== fn),
    );
    return this;
  }
  emit(event: string, ...args: unknown[]): void {
    for (const h of [...(this.handlers.get(event) ?? [])]) h(...args);
  }
}

/** The in-page client socket. Frames sent by the bridge land in `outbox`. */
export class WebSocket extends Emitter {
  readonly OPEN = 1;
  readyState = 1;
  /** Frames the bridge sent, with performance.now() at send time. Read by sim-entry's poll(). */
  readonly outbox: { text: string; atMs: number }[] = [];
  send(text: string): void {
    if (this.readyState !== this.OPEN) return;
    this.outbox.push({ text: String(text), atMs: globalThis.performance.timeOrigin + globalThis.performance.now() });
    // A paused page reader must not grow this without bound: keep replies, coalesce telemetry.
    if (this.outbox.length > 256) {
      const keep = this.outbox.filter((f) => !f.text.includes('"type":"telemetry"'));
      const last = this.outbox.at(-1)!;
      this.outbox.splice(0, this.outbox.length, ...keep.slice(-64));
      if (last.text.includes('"type":"telemetry"')) this.outbox.push(last);
    }
  }
  terminate(): void {
    if (this.readyState !== this.OPEN) return;
    this.readyState = 3;
    this.emit("close");
  }
}

export let lastServer: WebSocketServer | null = null;

export class WebSocketServer extends Emitter {
  readonly clients = new Set<WebSocket>();
  private readonly port: number;
  constructor(opts: { port?: number }) {
    super();
    this.port = opts.port ?? 0;
    lastServer = this;
    queueMicrotask(() => this.emit("listening"));
  }
  address(): { port: number } {
    return { port: this.port };
  }
  /** Connect a new in-page client (what a browser WebSocket connect would do). */
  connect(): WebSocket {
    const sock = new WebSocket();
    this.clients.add(sock);
    sock.on("close", () => this.clients.delete(sock));
    this.emit("connection", sock, { socket: { remoteAddress: "in-page (web demo)" } });
    return sock;
  }
  close(cb?: () => void): void {
    for (const c of [...this.clients]) c.terminate();
    if (lastServer === this) lastServer = null;
    cb?.();
  }
}

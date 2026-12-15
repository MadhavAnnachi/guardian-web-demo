/**
 * Web Worker host for the in-page bridge, so the simulated QNX loop (250 Hz)
 * keeps its own timing when the Unity main thread has a long frame. On the
 * real system the supervisor runs on the Pi and never waits for the renderer.
 */
import { core } from "./core.ts";

type Cmd = ({ op: "start" | "stop" | "hide" | "show" | "status" } | { op: "send"; json: string }) & { gen: number };
const post = (m: unknown) => (globalThis as unknown as { postMessage(m: unknown): void }).postMessage(m);

let lastConnected = false;
/** Generation of the last lifecycle command from the page; echoed so the page can drop superseded frames. */
let gen = 0;
setInterval(() => {
  const frames = core.takeFrames();
  const connected = core.connected();
  if (frames.length > 0 || connected !== lastConnected) post({ t: "frames", gen, frames, connected, source: core.source() });
  lastConnected = connected;
}, 4);

globalThis.addEventListener("message", (e: Event) => {
  const cmd = (e as MessageEvent<Cmd>).data;
  if (cmd.op !== "send" && cmd.op !== "status") {
    gen = cmd.gen;
    core.takeFrames(); // frames from before this command belong to the previous generation
  }
  switch (cmd.op) {
    case "start":
      return core.start();
    case "stop":
      core.stop();
      return post({ t: "frames", gen, frames: [], connected: false, source: "DISCONNECTED" });
    case "hide":
      core.hide();
      return post({ t: "frames", gen, frames: [], connected: false, source: core.source() });
    case "show":
      return core.show();
    case "send":
      core.send(cmd.json);
      return;
    case "status":
      return post({ t: "status", status: core.status() });
  }
});

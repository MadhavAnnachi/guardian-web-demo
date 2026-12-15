import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

/**
 * The web demo bundle (sim/build.mjs) is the real Bridge in OFFLINE_MOCK mode
 * with browser shims. Build it, load it the way a page does, and check it behaves
 * like the laptop mock: labeled OFFLINE_MOCK, never auto-arms, fades, disarms.
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Sim {
  start(): void;
  stop(): void;
  connected(): boolean;
  send(json: string): boolean;
  poll(): string;
  source(): string;
}

test("web demo bundle runs the mock bridge in the page", async () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gsim-")), "guardian-sim.js");
  execFileSync(process.execPath, [path.join(import.meta.dirname, "../build.mjs"), out]);
  const src = fs.readFileSync(out, "utf8");
  assert.ok(!/require\(/.test(src), "bundle must not need require()");
  const g = globalThis as unknown as { GuardianSim?: Sim; console: Console };
  const log = console.log;
  console.log = () => {};
  try {
    new Function(src)();
    const sim = g.GuardianSim!;
    let seq = 0;
    const msg = (o: object) => JSON.stringify({ version: 2, session: "web-test", seq: ++seq, ...o });
    const drain = () =>
      sim
        .poll()
        .split("\n")
        .filter((l) => l && !l.startsWith("#"))
        .map((l) => JSON.parse(l));
    const lastTelemetry = () => drain().filter((m) => m.type === "telemetry").at(-1);

    sim.start();
    await sleep(250);
    assert.equal(sim.connected(), true);
    let t = lastTelemetry();
    assert.equal(t.source, "OFFLINE_MOCK");
    assert.equal(t.arm_state, "DISARMED", "never armed without an explicit arm");

    assert.equal(sim.send(msg({ type: "arm" })), true);
    await sleep(60);
    const ack = drain().find((m) => m.type === "ack");
    assert.equal(ack.for, "arm");
    assert.equal(ack.ok, true);

    const push = setInterval(
      () => sim.send(msg({ type: "target", target_mode: "position_norm", target: 0.6, enabled: true })),
      33,
    );
    try {
      await sleep(1200);
      t = lastTelemetry();
      assert.equal(t.arm_state, "ARMED");
      assert.ok(t.applied_duty < -0.3, `pressing into the wall should push back (applied ${t.applied_duty})`);

      sim.send(msg({ type: "set_fault_preset", preset: "delay_200ms" }));
      await sleep(500);
      t = lastTelemetry();
      assert.equal(t.arm_state, "FADING");
      assert.ok(t.authority > 0 && t.authority < 1);

      sim.send(msg({ type: "set_fault_preset", preset: "dropout" }));
      await sleep(700);
      t = lastTelemetry();
      assert.equal(t.arm_state, "DISARMED");
    } finally {
      clearInterval(push);
    }

    sim.send("{bad");
    await sleep(40);
    assert.equal(drain().find((m) => m.type === "error")?.reason, "malformed JSON");

    // The newest telemetry is the only one returned, with its age header.
    await sleep(200);
    const batch = sim.poll().split("\n");
    assert.match(batch[0]!, /^#\d+(\.\d)?$/);
    assert.equal(batch.slice(1).filter((l) => l.includes('"type":"telemetry"')).length, 1);

    // start(); stop() in one turn must not leave a bridge running.
    sim.start();
    sim.stop();
    await sleep(150);
    assert.equal(sim.connected(), false);

    sim.start();
    await sleep(150);
    assert.equal(sim.connected(), true);
    sim.stop();
    await sleep(40);
    assert.equal(sim.connected(), false);
    assert.equal(sim.send(msg({ type: "arm" })), false);
  } finally {
    console.log = log;
    delete g.GuardianSim;
  }
});

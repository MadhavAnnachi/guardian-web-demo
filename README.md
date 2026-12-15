# Guardian · web demo

The Guardian v2 headset app, running in the browser. You stand at the operating table in first person and
use your mouse as the controller. Arm the robot, press the probe into the patient's thigh, then inject network
delay and dropouts to watch the safety supervisor take authority away.

**This is a simulation.** The supervisor here is the Guardian bridge's offline mock, a TypeScript port of the
QNX policy, running in a Web Worker in your browser. Nothing on screen is QNX output, and the app labels it
`OFFLINE MOCK - NOT QNX` the whole time. The real system runs the supervisor under QNX on a Raspberry Pi.

## Controls

| Input | On the headset | Does |
| --- | --- | --- |
| Mouse | Point the controller | Aim the ray |
| Left click | Trigger | Press the panel button under the ray (ARM, network scenarios) |
| Hold Space / G / middle mouse, move the mouse down or scroll | Hold grip, move the hand | Press the probe into the thigh |
| B | B button | Disarm |
| R / X | | Request arm / disarm |
| 0–4 | | Network: nominal, +100 ms, +200 ms, +300 ms, dropout |
| Right-drag, Q/E, WASD | Turn your head, step | Look around |
| V | | Headset view / desktop console view |

## Deploy

A static site with no build step. On Vercel: import this repository, framework preset **Other**, no build
command, output directory `.` (the repository root). `vercel.json` sets the gzip headers for `Build/*.unityweb`
(the loader also decompresses on its own if a host does not).

## What is in here

This repository holds build output only:

- `Build/`: the Unity 6 WebGL player
- `index.html`, `TemplateData/`: the page around it
- `guardian-sim.js`, `guardian-sim-worker.js`: the bridge in offline-mock mode, bundled for the browser

Everything is generated from the Guardian v2 sources (`unity/GuardianXR` with
`GuardianBuild.BuildWebGL`, and `bridge/web`). See `docs/web-demo.md` there for how to rebuild.

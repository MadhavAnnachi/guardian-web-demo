# Guardian · web demo

The Guardian v2 headset app, running in the browser. You stand at the operating table in first person and use
your mouse as the controller. Arm the robot, press the probe into the patient's thigh, then inject network delay
and dropouts to watch the safety supervisor take authority away.

**This is a simulation.** The supervisor here is the Guardian bridge's offline mock, a TypeScript port of the QNX
policy, running in a Web Worker in your browser. Nothing on screen is QNX output, and the app labels it
`OFFLINE MOCK - NOT QNX` the whole time. The real system runs the supervisor under QNX on a Raspberry Pi
([guardian-v2](https://github.com/MadhavAnnachi/guardian-v2)).

## Controls

| Input | On the headset | Does |
| --- | --- | --- |
| Mouse | Point the controller | Aim the ray |
| Left click | Trigger | Press the panel button under the ray (ARM, network scenarios); hold on MOVE to drag the bench |
| Hold Space / G / middle mouse, move the mouse down or scroll | Hold grip, move the hand | Press the probe into the thigh |
| B | B button | Disarm |
| C | X button | Place the bench in view |
| R / X | | Request arm / disarm |
| 0–9 | | Network: 0 nominal · 1–3 +100/+200/+300 ms · 4 dropout · 5–9 +20/50/70/90/120 ms |
| Right-drag, Q/E, WASD | Turn your head, step | Look around |
| V | | Headset view / desktop console view |

## Repository

| Path | What |
| --- | --- |
| `site/` | The deployed static site (Unity WebGL build + page). Generated; see `site/BUILD.txt`. |
| `template/` | Source of the page around the Unity player |
| `sim/` | Source of the in-page bridge (guardian-v2's bridge in offline-mock mode, bundled for the browser) |
| `scripts/build.sh` | Rebuilds `site/` from a guardian-v2 checkout |
| `docs/how-it-works.md` | Design, honesty rules, rebuild steps |

## Deploy

Import this repository in Vercel. `vercel.json` sets the output directory to `site/` and the gzip headers for
`Build/*.unityweb`, so there is nothing to configure: no framework, no build command. Pushing a rebuilt `site/`
redeploys.

## License

MIT, see `LICENSE`.

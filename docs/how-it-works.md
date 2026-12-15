# How the web demo works

The web demo is the GuardianXR app from [guardian-v2](https://github.com/MadhavAnnachi/guardian-v2), the same Unity
scene and the same `GuardianApp` code, built for WebGL. A browser forces two substitutions:

| On the Quest 3S | In the web demo |
| --- | --- |
| Head and right-controller poses from OpenXR | `HeadsetSimulator` (in guardian-v2): the mouse aims the controller ray, right-drag looks around, Space/G/middle mouse is the grip, left click is the trigger, B and C are the B and X buttons. It feeds `XrRig`, so the app runs its real XR path: relative grip-and-move targets, ray hover and press, the MOVE handle, floor-space bench placement. |
| WebSocket to the laptop bridge, which talks UDP to QNX on the Pi | The bridge itself, in `OFFLINE_MOCK` mode, in a Web Worker in the page (`sim/` here, bundled from `guardian-v2/bridge/src`). It is the same `Bridge`, `LabCore` and `MockPi` code as `npm run start:mock`, with browser shims for `ws`, `dgram` and `perf_hooks`. The worker keeps the simulated 250 Hz loop off Unity's render thread, as the Pi is on the real system. |

**Nothing in the web demo is QNX output.** Every telemetry frame says `source: OFFLINE_MOCK`; the app shows
`OFFLINE MOCK - NOT QNX`, and the page keeps a "Browser mock — not QNX" chip on screen. The Unity link
(`BrowserMockLink`) refuses any other source. If `guardian-sim.js` is missing, the app shows no telemetry; it
never invents any.

Safety behaviour is the mock's, which mirrors the v1 policy: Arm is only an explicit trigger on ARM or the R key;
information age over 80 ms fades authority, 250 ms disarms and latches; re-arm needs fresh information and a
neutral duty. Hiding the tab drops the in-page operator connection (the bridge disarms); coming back needs a new
Arm. Switching between headset and console view also disarms, as on the real app.

## Where the code lives

| Here (guardian-web-demo) | In guardian-v2 (the app compiles against these) |
| --- | --- |
| `sim/`: in-page bridge bundle (page API, worker, shims, test) | `Scripts/Runtime/HeadsetSimulator.cs`, `XrRig.cs` simulator hook |
| `template/`: the web page around the player | `Scripts/Runtime/BrowserMockLink.cs`, `IBridgeLink.cs`, `Plugins/WebGL/GuardianSim.jslib` |
| `scripts/build.sh`: rebuilds `site/` | `Editor/GuardianBuild.cs` `BuildWebGL`, controller model in `GuardianSceneBuilder.cs` |
| `site/`: the deployed build output | |

## Rebuild

Needs a guardian-v2 checkout next to this repo (or `GUARDIAN_V2=...`), Node 22, and Unity 6000.7 with the WebGL
module.

```bash
UNITY="/path/to/Unity" ./scripts/build.sh
git add site && git commit -m "Rebuild from guardian-v2 <commit>"   # Vercel redeploys on push
```

`site/BUILD.txt` records which guardian-v2 commit the build came from.

## Tests

```bash
cd sim && npm ci && npm test
```

`sim/test/web-sim.test.ts` builds the bundle and runs it the way the page does: labelled `OFFLINE_MOCK`, disarmed
until an explicit arm, ARMED while pressing, FADING at +200 ms, DISARMED on dropout, malformed frames rejected,
and start/stop races leave nothing running.

## Timing note

The Link health numbers (information age, link age) refresh every half second in the web build and show the
worst value seen in that window, in whole milliseconds, so they are readable and never hide a spike. The
sparkline, authority bar, arm state and the supervisor itself still update every frame. (`ConsoleHud`, WebGL only;
the Quest and desktop builds are unchanged.)

Information age in the browser is the worker's loop plus the injected delay. At +200 ms it sits about 30–50 ms
under the 250 ms cut-off, so on a slow or heavily loaded machine that preset can go straight to DISARMED;
+100 ms always shows a gentle fade.

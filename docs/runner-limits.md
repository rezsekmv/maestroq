# maestro-runner limits for flow authors

Things a Maestro flow can say that `maestro-runner` (the default engine of maestroq) does not do, or does differently from the Maestro CLI. Each one cost us flow-repair rounds in real projects. Read this before writing or fixing a flow; when a scenario needs one of these gestures, use the substitute or mark it "not runnable on the runner" in your scenario map instead of guessing.

Measured on Android emulators with maestro-runner 1.1.31 (devicelab driver), 2026-11 and 2026-12. Re-check after a runner upgrade; open an issue when one of these is fixed or a new one appears.

## Selectors

- **`id` and `text` together match by `id` only.** A selector such as `{ id: "row", text: "Milk" }` (also inside `childOf`) ignores the text and picks the first element with that id. Select by text alone, or by a unique id.
- **`\?` never matches.** An escaped question mark in a text regex matches nothing, so an `assertNotVisible` with it always passes (a vacuous check). Use `.*` instead, for example `"Delete list.*"`.
- **Regex only when the text has regex markers.** The text is treated as a regex only if it contains `.*`, `^`, `$` or `\`; a bare `.` or `?` is literal. Anchor exact matches with `^...$`.
- **`notVisible` by `id` can stay true-negative forever.** After a sheet or toast is dismissed, an id-based `assertNotVisible` was seen to keep failing although the element was gone. Assert on the element's texts instead.

## Gestures

- **No long press.** `longPressOn` times out on the runner. Use a slow `swipe` (about 1500 ms) where the app accepts press-and-move, or drive the gesture with an `adb shell input` script from `runScript`, and say in the scenario map which assertion that weakens.
- **`dragAndDrop` does not start a drag** (reorder handles, drag lists). Use an `adb shell input draganddrop` or `input motionevent` script with coordinates taken from the hierarchy.
- **`swipe` with `from: element` is reported as ignored.** Not re-measured on 1.1.31; until it is, compute coordinates from the element's bounds in the hierarchy.
- **Edge swipes hit the system or a drawer.** A horizontal swipe that starts within about 10% of the screen edge can open a navigation drawer or trigger back. Start horizontal swipes at x >= 25% of the width (end near 90%). Eight shopper flows that started a row swipe at 8% opened the Spaces drawer instead of swiping the row; moving the start to 25% fixed them (shopper#122).
- **Percentage coordinates depend on where the scroll stopped.** After `scrollUntilVisible`, the row can be anywhere on screen; a fixed Y percentage can land in the gap between two cards. Read the target's bounds and swipe through its centre, or assert the target is in the band you swipe.

## Flow structure

- **Subflow header `env:` defaults override the caller's `runFlow` env.** A value declared in a subflow's header `env:` wins over the same key passed by `runFlow: { file, env }`. Do not give defaults in a subflow header for keys that callers pass; pass every key explicitly, or use a separate subflow without the header defaults.
- **Lists re-render after a mutation.** After a swipe action, delete, or Undo, a long list can jump back near the top. Scroll again before asserting a neighbouring row.

## Dev-client builds and the emulator

- **Dev-client overlays cover taps and get dragged by swipes.** Symptom: on an Expo dev-client build, a tap does nothing or opens the wrong thing, a later step cannot find the app's controls, or a swipe moves a floating widget instead of the app. Two overlays were seen (observed, not root-caused; both are absent in a release build):
  - The **full-screen LogBox** ("Log 1 of 1", buttons "Dismiss", "Minimize", "Copy") stays open after a test error, for example after a Sentry test crash, and the app behind it ("Open menu", the drawer, Settings rows) is not reachable. Workaround: a shared subflow that repeats `tapOn: "Dismiss"` up to 3 times `while: visible: "Log .* of .*"` (a second log shows after the first is dismissed), then clears the toast and banner. It is a no-op on a release build. Call it right after the step that throws and at the start of a flow that follows it (shopper `.maestro/sentry/_dismiss-full-logbox.yaml`, shopper#120; also used before `receipt-apply` in shopper#116).
  - The floating dev-client **Tools bubble** is draggable and sat over a top-right close button (bubble centre about 90%,10%; button about 91%,9%). A tap on the button opened the dev tools sheet, and point taps near the button landed on the bubble too. Workaround: tap the control by `id`; if "Open React Native dev menu" shows, `pressKey: Back`; if the control is still on screen, `swipe` the bubble to a spot with no controls (from `90%,10.3%` to `20%,65%`, 800 ms) and tap the control by `id` again (shopper `.maestro/list-photo/_close.yaml`, shopper#95).
  - Prefer a release build for flows that do not need the dev client; otherwise run the dismiss subflows by default.
- **Toggling airplane mode can stall the emulator and the driver for up to about 25 s.** Symptom: a step after `setAirplaneMode` times out although the app reacted within milliseconds (shopper#95: the app closed a screen 15 to 60 ms after the tap, yet the close step took 10 to 20 s in 4 of 8 runs; launcher frames and driver queries went unanswered for about 11 s). Observed on an Android emulator under host load; the cause is not proven, and the app is not at fault. Workaround: after any `setAirplaneMode` use a generous `extendedWaitUntil` (shopper#95 widened 15 s to 30 s for a step that is instant in the app; use 60 s when the host is loaded) and keep the assertions that follow strict. Widening a timeout is a weakened assertion: record it in the scenario map with the evidence (shopper#95 did).

## maestroq itself

- **A cache hit after a job with different env can reuse a stale binary** (`clean-hit (skipping build)`, issue #52). Force a miss with a dummy env var when the app's build-time env changed.
- **Jobs fail in 0.1 s with `spawn adb ENOENT`** when the daemon's working directory was deleted or its PATH lacks platform-tools. Restart the daemon from a stable directory with `ANDROID_HOME`, platform-tools and `JAVA_HOME` on its environment.

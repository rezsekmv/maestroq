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
- **Edge swipes hit the system or a drawer.** A horizontal swipe that starts within about 10% of the screen edge can open a navigation drawer or trigger back. Start row swipes at about 25% of the width.
- **Percentage coordinates depend on where the scroll stopped.** After `scrollUntilVisible`, the row can be anywhere on screen; a fixed Y percentage can land in the gap between two cards. Read the target's bounds and swipe through its centre, or assert the target is in the band you swipe.

## Flow structure

- **Subflow header `env:` defaults override the caller's `runFlow` env.** A value declared in a subflow's header `env:` wins over the same key passed by `runFlow: { file, env }`. Do not give defaults in a subflow header for keys that callers pass; pass every key explicitly, or use a separate subflow without the header defaults.
- **Lists re-render after a mutation.** After a swipe action, delete, or Undo, a long list can jump back near the top. Scroll again before asserting a neighbouring row.

## maestroq itself

- **A cache hit after a job with different env can reuse a stale binary** (`clean-hit (skipping build)`, issue #52). Force a miss with a dummy env var when the app's build-time env changed.
- **Jobs fail in 0.1 s with `spawn adb ENOENT`** when the daemon's working directory was deleted or its PATH lacks platform-tools. Restart the daemon from a stable directory with `ANDROID_HOME`, platform-tools and `JAVA_HOME` on its environment.

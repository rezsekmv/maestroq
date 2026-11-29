import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JobSpecSchema } from "@maestroq/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runMaestro } from "../src/lifecycle/maestro.js";
import {
  androidClearStateWarning,
  isVersionBelow,
  readRunnerVersion,
} from "../src/lifecycle/runner-version.js";

let dir: string;
let oldPath: string | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "maestroq-runner-version-"));
  oldPath = process.env.PATH;
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  if (oldPath !== undefined) process.env.PATH = oldPath;
});

function installFakeRunner(version: string): void {
  const path = join(dir, "maestro-runner");
  writeFileSync(
    path,
    `#!/bin/sh
if [ "$1" = "--version" ]; then
  touch "${join(dir, "version-called")}"
  printf 'maestro-runner ${version}\\n  Commit:  abc1234\\n'
  exit 0
fi
echo "TOTAL   1/1"
exit 0
`,
  );
  chmodSync(path, 0o755);
  process.env.PATH = `${dir}:${process.env.PATH ?? ""}`;
}

async function runOn(platform: "android" | "ios"): Promise<string[]> {
  const lines: string[] = [];
  await runMaestro({
    spec: JobSpecSchema.parse({ cwd: dir, flows: ["a.yaml"], platform }),
    device: { udid: platform === "android" ? "emulator-5554" : "SIM-1", platform },
    runner: "maestro-runner",
    artifactDir: join(dir, "artifacts"),
    logSink: (line) => lines.push(line),
    onChildStart: () => undefined,
  });
  return lines;
}

describe("isVersionBelow", () => {
  it("compares numerically per component", () => {
    expect(isVersionBelow("1.1.16", "1.1.30")).toBe(true);
    expect(isVersionBelow("1.1.9", "1.1.30")).toBe(true);
    expect(isVersionBelow("1.1.30", "1.1.30")).toBe(false);
    expect(isVersionBelow("1.1.31", "1.1.30")).toBe(false);
    expect(isVersionBelow("1.2.0", "1.1.30")).toBe(false);
    expect(isVersionBelow("0.9.99", "1.1.30")).toBe(true);
  });
});

describe("androidClearStateWarning", () => {
  it("warns below 1.1.30 and when the version is unknown", () => {
    expect(androidClearStateWarning("1.1.16")).toMatch(/1\.1\.16 < 1\.1\.30.*maestroq#49/);
    expect(androidClearStateWarning(undefined)).toMatch(/could not read/);
    expect(androidClearStateWarning("1.1.30")).toBeUndefined();
  });
});

describe("maestro-runner version check (maestroq#49)", () => {
  it("parses the version line", async () => {
    installFakeRunner("1.1.31");
    expect(await readRunnerVersion()).toBe("1.1.31");
  });

  it("logs a warning for an Android job on a runner older than 1.1.30", async () => {
    installFakeRunner("1.1.16");
    const lines = await runOn("android");
    expect(lines).toContain("[maestro] maestro-runner version: 1.1.16");
    expect(lines.some((l) => l.includes("WARN maestro-runner 1.1.16 < 1.1.30"))).toBe(true);
  });

  it("does not warn for an Android job on a fixed runner", async () => {
    installFakeRunner("1.1.31");
    const lines = await runOn("android");
    expect(lines).toContain("[maestro] maestro-runner version: 1.1.31");
    expect(lines.some((l) => l.includes("WARN"))).toBe(false);
  });

  it("skips the check for iOS jobs", async () => {
    installFakeRunner("1.1.16");
    const lines = await runOn("ios");
    expect(existsSync(join(dir, "version-called"))).toBe(false);
    expect(lines.some((l) => l.includes("WARN"))).toBe(false);
  });
});

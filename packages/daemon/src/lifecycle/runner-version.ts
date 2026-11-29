import { execa } from "execa";

// maestro-runner before 1.1.30 launches right after `pm clear` on Android.
// The clear removes the app's task, and Android kills the package's processes
// about a second later ("Destroy timeout of remove-task"), taking the fresh
// launch with it: the flow hangs on the splash screen. Fixed upstream in
// devicelab-dev/maestro-runner d80da60 (v1.1.30). See maestroq#49.
export const MIN_ANDROID_CLEARSTATE_VERSION = "1.1.30";

const VERSION_LINE = /maestro-runner\s+v?(\d+\.\d+\.\d+)/;

export async function readRunnerVersion(
  env: NodeJS.ProcessEnv = process.env,
): Promise<string | undefined> {
  const result = await execa("maestro-runner", ["--version"], {
    env,
    reject: false,
    timeout: 10_000,
  });
  return VERSION_LINE.exec(result.stdout ?? "")?.[1];
}

export function isVersionBelow(version: string, minimum: string): boolean {
  const a = version.split(".").map(Number);
  const b = minimum.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}

export function androidClearStateWarning(version: string | undefined): string | undefined {
  if (version === undefined) {
    return "[maestro] WARN could not read the maestro-runner version; Android `launchApp: clearState` needs >= 1.1.30 (maestroq#49)";
  }
  if (!isVersionBelow(version, MIN_ANDROID_CLEARSTATE_VERSION)) return undefined;
  return (
    `[maestro] WARN maestro-runner ${version} < ${MIN_ANDROID_CLEARSTATE_VERSION}: ` +
    "Android can kill the app right after `launchApp: clearState` (remove-task), " +
    "leaving flows on the splash screen. Upgrade maestro-runner (maestroq#49)."
  );
}

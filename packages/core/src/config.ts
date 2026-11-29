import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { PlatformSchema } from "./job-spec.js";

export const DeviceConfigSchema = z.object({
  udid: z.string().min(1),
  platform: PlatformSchema,
  label: z.string().optional(),
  avdName: z.string().optional(),
  // Override for `expo run:android/ios --device <…>`. Needed for physical
  // Android phones whose adb serial (e.g. `d90586bb`) doesn't match the
  // device name Expo expects (e.g. `CPH2307`). When unset, falls back to
  // `avdName` (Android emulators), then `udid` (all platforms).
  expoDeviceName: z.string().min(1).optional(),
  // Android: append `-no-window -no-audio -no-boot-anim` when the daemon
  // cold-boots the emulator. iOS: declarative only — `simctl boot` is
  // already headless; whether a window appears depends on Simulator.app,
  // which the daemon does not control. The dispatcher logs a one-shot
  // warning if this is set on an iOS device.
  headless: z.boolean().default(false),
  // Android only. GPU mode for a headless cold-boot's `emulator -gpu <mode>`.
  // Unset → `swiftshader_indirect`. On Apple Silicon `-gpu host` translates
  // GL→Metal and a GPU-heavy RN app's first-frame render starves SystemUI →
  // a "System UI isn't responding" ANR that blocks every tap. Software
  // rendering avoids it. Set `host` only on hosts with a real GL stack
  // (x86 Linux) where it's both stable and faster.
  gpu: z.enum(["host", "swiftshader_indirect", "auto"]).optional(),
  // maestro-runner only: passed as `--driver <name>`. maestro-runner 1.1.28
  // switched both platforms' default to `devicelab`; this pins a driver per
  // device (e.g. `uiautomator2` / `wda`) across runner upgrades.
  driver: z.string().min(1).optional(),
});
export type DeviceConfig = z.infer<typeof DeviceConfigSchema>;

export const RunnerSchema = z.enum(["maestro-runner", "maestro"]);
export type Runner = z.infer<typeof RunnerSchema>;

export const ConfigSchema = z.object({
  devices: z.array(DeviceConfigSchema).default([]),
  metro: z
    .object({
      port_range: z
        .tuple([z.number().int().positive(), z.number().int().positive()])
        .default([8081, 8089]),
    })
    .default({ port_range: [8081, 8089] }),
  defaults: z
    .object({
      runner: RunnerSchema.default("maestro-runner"),
      reboot_sim_before: z.boolean().default(false),
      build_cache: z.boolean().default(true),
      max_concurrent_ios: z.number().int().positive().default(1),
      cancel_grace_ms: z.number().int().positive().default(5_000),
      metro_ready_timeout_ms: z.number().int().positive().default(60_000),
      maestro_finalize_timeout_ms: z.number().int().positive().default(30_000),
      queue_retention_days: z.number().int().min(0).default(14),
    })
    .default({
      runner: "maestro-runner",
      reboot_sim_before: false,
      build_cache: true,
      max_concurrent_ios: 1,
      cancel_grace_ms: 5_000,
      metro_ready_timeout_ms: 60_000,
      maestro_finalize_timeout_ms: 30_000,
      queue_retention_days: 14,
    }),
  log_dir: z.string().default("~/.local/share/maestroq/logs"),
  artifact_dir: z.string().default("~/.local/share/maestroq/artifacts"),
});
export type Config = z.infer<typeof ConfigSchema>;

export function expandHome(p: string): string {
  if (p.startsWith("~/")) return `${homedir()}/${p.slice(2)}`;
  if (p === "~") return homedir();
  return p;
}

export function loadConfig(path: string): Config {
  const raw = readFileSync(path, "utf8");
  const parsed = parseYaml(raw) ?? {};
  return ConfigSchema.parse(parsed);
}

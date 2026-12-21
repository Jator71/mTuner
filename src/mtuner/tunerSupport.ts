/* Copyright(C) 2026, mTuner contributors. Built on PrismCast, Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * tunerSupport.ts: Whether this machine can run dedicated-screen tuners.
 */

import { clampTunerCount } from "./tuners.ts";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Answers why dedicated-screen tuners cannot run on a machine. Each tuner needs a virtual display of its own, which mTuner makes with Xvfb, so they need Linux
 * with Xvfb on the PATH. The Docker image brings its own.
 * @param platform - The platform.
 * @param searchPath - The PATH to look for Xvfb on.
 * @param exists - Whether a path exists.
 * @returns The notice the page and the log show, or undefined when tuners can run.
 */
export function tunersUnavailableOn(platform: NodeJS.Platform, searchPath: string, exists: (target: string) => boolean = existsSync): string | undefined {

  if(platform !== "linux") {

    const system = (platform === "win32") ? "Windows" : ((platform === "darwin") ? "macOS" : "this system");

    return "Dedicated tuners aren't available on " + system + " yet: each one needs a virtual display of its own, which mTuner can make only on Linux and in " +
      "Docker. Every stream uses the shared window.";
  }

  if(!searchPath.split(":").some((folder) => (folder !== "") && exists(path.posix.join(folder, "Xvfb")))) {

    return "Dedicated tuners need Xvfb, which isn't installed on this machine. Install it (the xvfb package on Debian and Ubuntu) and restart mTuner. Until then, " +
      "every stream uses the shared window.";
  }

  return undefined;
}

// This machine's answer, read once: installing Xvfb takes a restart to be seen, as the notice says.
let answer: { readonly reason: string | undefined } | undefined;

/**
 * Answers why dedicated-screen tuners cannot run on this machine.
 * @returns The notice, or undefined when tuners can run.
 */
export function tunersUnavailableReason(): string | undefined {

  answer ??= { reason: tunersUnavailableOn(process.platform, process.env["PATH"] ?? "") };

  return answer.reason;
}

/**
 * The number of dedicated-screen tuners this machine runs for a configured count: the count within the pool's range, or none where tuners cannot run, so a
 * configuration brought over from a machine that has them shows no tuners the pool never starts.
 * @param count - The configured count.
 * @param unavailable - Why tuners cannot run here, this machine's answer unless a caller states one.
 * @returns The number of tuners.
 */
export function runnableTunerCount(count: number, unavailable: string | undefined = tunersUnavailableReason()): number {

  return (unavailable === undefined) ? clampTunerCount(count) : 0;
}

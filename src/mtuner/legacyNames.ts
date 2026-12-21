/* Copyright(C) 2026, mTuner contributors. Built on PrismCast, Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * legacyNames.ts: Carries installs from the ManorCast and mCast names over to mTuner's own: environment variables named MANORCAST_* and the ~/.manorcast data
 * folder.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// The prefix of mTuner's own environment variables, and the prefix ManorCast and mCast used before 0.3.10.
export const ENV_PREFIX = "MTUNER_";
export const LEGACY_ENV_PREFIX = "MANORCAST_";

// The data folder's name in the home folder, and the name ManorCast and mCast used before 0.3.10.
export const DATA_DIR_NAME = ".mtuner";
export const LEGACY_DATA_DIR_NAME = ".manorcast";

/**
 * Copies each MANORCAST_* variable to its MTUNER_* name, where the MTUNER_* name is unset, so a stack or service written for ManorCast or mCast keeps its
 * settings. A variable set under both names keeps its MTUNER_* value. Every reader in mTuner, and every child it starts, then sees the MTUNER_* names alone.
 * @param env - The environment to update in place. Defaults to the process's own.
 * @returns The legacy names it copied, for the startup log.
 */
export function adoptLegacyEnv(env: Record<string, string | undefined> = process.env): string[] {

  const adopted: string[] = [];

  for(const [ name, value ] of Object.entries(env)) {

    if(!name.startsWith(LEGACY_ENV_PREFIX) || (value === undefined)) {

      continue;
    }

    const current = ENV_PREFIX + name.slice(LEGACY_ENV_PREFIX.length);

    if(env[current] === undefined) {

      env[current] = value;
      adopted.push(name);
    }
  }

  return adopted;
}

/**
 * Picks the default data folder in a home folder: ~/.mtuner, unless only ~/.manorcast exists, in which case ManorCast's or mCast's folder stays in use. The old
 * folder is never moved, because in Docker it is a mount point that can't be renamed, and a service or a stack may name it.
 * @param homeDir - The home folder.
 * @param exists - Tells whether a path exists. Defaults to the file system's answer.
 * @returns The data folder to use.
 */
export function resolveDefaultDataDir(homeDir: string, exists: (target: string) => boolean = fs.existsSync): string {

  const current = path.join(homeDir, DATA_DIR_NAME);
  const legacy = path.join(homeDir, LEGACY_DATA_DIR_NAME);

  if(!exists(current) && exists(legacy)) {

    return legacy;
  }

  return current;
}

/**
 * The default data folder for this process's home folder.
 * @returns The data folder to use.
 */
export function defaultDataDir(): string {

  return resolveDefaultDataDir(os.homedir());
}

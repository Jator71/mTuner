/* Copyright(C) 2026, mTuner contributors. Built on PrismCast, Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * legacyNames.test.ts: Tests for carrying ManorCast and mCast names over to mTuner's.
 */

import { adoptLegacyEnv, resolveDefaultDataDir } from "./legacyNames.ts";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

describe("adoptLegacyEnv", () => {

  test("copies each MANORCAST_* variable to its MTUNER_* name, keeping an MTUNER_* value already set", () => {

    const env: Record<string, string | undefined> = { MANORCAST_TUNERS: "2", MANORCAST_VIDEO_ENCODER: "vaapi", MTUNER_VIDEO_ENCODER: "chrome", OTHER: "x" };

    assert.deepEqual(adoptLegacyEnv(env), ["MANORCAST_TUNERS"]);
    assert.equal(env["MTUNER_TUNERS"], "2");
    assert.equal(env["MTUNER_VIDEO_ENCODER"], "chrome");
    assert.equal(env["MANORCAST_TUNERS"], "2", "the old name stays set");
    assert.equal(env["MTUNER_OTHER"], undefined);
  });

  test("copies an empty value, which some settings read as unset", () => {

    const env: Record<string, string | undefined> = { MANORCAST_CHROME_FLAGS: "" };

    adoptLegacyEnv(env);

    assert.equal(env["MTUNER_CHROME_FLAGS"], "");
  });
});

describe("resolveDefaultDataDir", () => {

  const home = path.join(path.sep, "home", "u");
  const current = path.join(home, ".mtuner");
  const legacy = path.join(home, ".manorcast");

  test("uses ~/.mtuner on a new install", () => {

    assert.equal(resolveDefaultDataDir(home, true, () => false), current);
  });

  test("keeps ~/.manorcast in a container when it is the only data folder", () => {

    assert.equal(resolveDefaultDataDir(home, true, (target) => target === legacy), legacy);
  });

  test("ignores a leftover ~/.manorcast outside a container", () => {

    assert.equal(resolveDefaultDataDir(home, false, (target) => target === legacy), current);
  });

  test("prefers ~/.mtuner once it exists", () => {

    assert.equal(resolveDefaultDataDir(home, true, () => true), current);
    assert.equal(resolveDefaultDataDir(home, true, (target) => target === current), current);
  });
});

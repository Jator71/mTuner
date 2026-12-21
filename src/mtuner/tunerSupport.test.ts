/* Copyright(C) 2026, mTuner contributors. Built on PrismCast, Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * tunerSupport.test.ts: Unit tests for where dedicated-screen tuners can run.
 */

import { describe, test } from "node:test";
import { runnableTunerCount, tunersUnavailableOn } from "./tunerSupport.ts";
import assert from "node:assert/strict";

describe("tunersUnavailableOn", () => {

  test("names the system on Windows and macOS, whatever is on the PATH", () => {

    assert.match(tunersUnavailableOn("win32", "C:\\Windows", () => true) ?? "", /aren't available on Windows yet/);
    assert.match(tunersUnavailableOn("darwin", "/usr/bin", () => true) ?? "", /aren't available on macOS yet/);
  });

  test("is available on Linux with Xvfb on the PATH, and asks for Xvfb without it", () => {

    assert.equal(tunersUnavailableOn("linux", "/usr/local/bin:/usr/bin", (target) => target === "/usr/bin/Xvfb"), undefined);
    assert.match(tunersUnavailableOn("linux", "/usr/local/bin:/usr/bin", () => false) ?? "", /need Xvfb/);
  });
});

describe("runnableTunerCount", () => {

  test("is the clamped count where tuners run, and none where they cannot", () => {

    assert.equal(runnableTunerCount(20, undefined), 8);
    assert.equal(runnableTunerCount(2, "Not here."), 0);
  });
});

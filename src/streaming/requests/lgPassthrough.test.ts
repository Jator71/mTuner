/* Copyright(C) 2026, mTuner contributors. Built on PrismCast, Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * lgPassthrough.test.ts: Tests for serving LG Channels in passthrough mode.
 */

import { afterEach, describe, test } from "node:test";
import { buildLgRelayArgs, lgPassthroughChannelId } from "./lgPassthrough.ts";
import { CONFIG } from "../../config/settings/configuration.ts";
import type { ResolvedChannel } from "../../types/index.ts";
import assert from "node:assert/strict";
import { captureSourceOf } from "../../config/services/services.ts";

const SHARE = "https://lgchannels.com/?" + Buffer.from("target=detail&chId=wildearthus_wildearthus_US&caller=linkcopy").toString("base64");

// A source of the given channel.
function source(channel: Omit<ResolvedChannel, "name">): { channel: ResolvedChannel; key: string } {

  return { channel: { name: "Test", ...channel }, key: "test" };
}

describe("lgPassthroughChannelId", () => {

  afterEach(() => {

    CONFIG.channels.captureSources = [];
  });

  test("passes through an LG first source, and nothing else", () => {

    assert.equal(lgPassthroughChannelId([source({ url: SHARE })]), "wildearthus_wildearthus_US");
    assert.equal(lgPassthroughChannelId([ source({ url: "https://pluto.tv/us/live-tv/abc" }), source({ url: SHARE }) ]), null);
  });

  test("never passes through a channel locked to capture", () => {

    assert.equal(lgPassthroughChannelId([source({ forceCapture: true, url: SHARE })]), null);
  });

  test("never passes through while LG Channels' Force Capture switch is on, unless the source has a stream method of its own", () => {

    CONFIG.channels.captureSources = [captureSourceOf({ url: SHARE })];

    assert.equal(lgPassthroughChannelId([source({ url: SHARE })]), null);
    assert.equal(lgPassthroughChannelId([source({ capture: false, url: SHARE })]), "wildearthus_wildearthus_US");
  });
});

describe("buildLgRelayArgs", () => {

  test("remuxes what mTuner feeds it on stdin to MPEG-TS on stdout with no re-encode", () => {

    const args = buildLgRelayArgs();

    assert.equal(args[args.indexOf("-i") + 1], "pipe:0");
    assert.equal(args[args.indexOf("-c") + 1], "copy");
    assert.equal(args[args.lastIndexOf("-f") + 1], "mpegts");
    assert.equal(args.at(-1), "pipe:1");
  });
});

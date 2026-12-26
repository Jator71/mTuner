/* guideId.test.ts: Tests for the ID each channel goes by in a guide, and the playlist attributes that follow from it. */

import { describe, test } from "node:test";
import { isGracenoteId, resolveGuideIds } from "./guideId.ts";
import type { ResolvedChannel } from "../../types/index.ts";
import assert from "node:assert/strict";

const channel = (fields: Partial<ResolvedChannel>): ResolvedChannel => ({ name: "Example", url: "https://example.test/live", ...fields });

describe("resolveGuideIds", () => {

  test("takes the guide ID, then the station ID, then the key", () => {

    const ids = resolveGuideIds({ alpha: channel({ guideId: "alpha_one", stationId: "90001" }), beta: channel({ stationId: "beta_two" }), gamma: channel({}) });

    assert.deepEqual([...ids], [ [ "alpha", "alpha_one" ], [ "beta", "beta_two" ], [ "gamma", "gamma" ] ]);
  });

  test("gives an ID to one channel only, a channel's own guide ID first", () => {

    const ids = resolveGuideIds({ east: channel({ stationId: "90001" }), own: channel({ guideId: "90001" }), west: channel({ stationId: "90001" }) });

    assert.equal(ids.get("own"), "90001");
    assert.equal(ids.get("east"), "east");
    assert.equal(ids.get("west"), "west");
  });
});

test("isGracenoteId takes digits alone", () => {

  assert.ok(isGracenoteId("90001"));
  assert.ok(!isGracenoteId("lane.1"));
  assert.ok(!isGracenoteId(""));
  assert.ok(!isGracenoteId(undefined));
});

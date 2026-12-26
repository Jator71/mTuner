/* corrections.test.ts: Tests for the endpoint mHub and mGuide correct channel details through, and for what the playlist then says. */

import type { Express, RequestHandler } from "express";
import { afterEach, beforeEach, describe, test } from "node:test";
import { initializeUserChannels, mutateChannels } from "../../../../config/channels/store/loadedChannels.ts";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import assert from "node:assert/strict";
import { generatePlaylistContent } from "../../../endpoints/playlist.ts";
import { getResolvedChannel } from "../../../../config/services/services.ts";
import { initializeDataDir } from "../../../../config/paths.ts";
import { makeReqRes } from "../../../http/express.helpers.ts";
import os from "node:os";
import path from "node:path";
import { registerCorrectionRoutes } from "./corrections.ts";

interface Answer {

  applied?: { field: string; key: string }[];
  refused?: { error: string; field: string; key: string }[];
  success: boolean;
}

describe("POST /config/channels/corrections", () => {

  let dir: string;
  let correct: (corrections: unknown) => Promise<Answer>;

  beforeEach(async () => {

    dir = await mkdtemp(path.join(os.tmpdir(), "mtuner-corrections-"));
    initializeDataDir(dir);
    await mkdir(dir, { recursive: true });
    await initializeUserChannels();
    await mutateChannels((data) => {

      data.channels["test-one"] = { channelNumber: 9001, name: "Test One", stationId: "test_one", url: "https://example.test/one" };
      data.channels["test-two"] = { channelNumber: 9002, guideTitle: "Two on the guide", name: "Test Two", url: "https://example.test/two" };
      data.channels["test-three"] = { channelNumber: 9003, name: "Test Three", url: "https://example.test/three" };
    });

    let handler: RequestHandler | undefined;

    registerCorrectionRoutes({ post: (_path: string, route: RequestHandler): void => {

      handler = route;
    } } as unknown as Express);

    correct = async (corrections): Promise<Answer> => {

      const { json, req, res } = makeReqRes({ body: { corrections } });

      await handler?.(req, res, () => undefined);

      return json.mock.calls[0]?.arguments[0] as Answer;
    };
  });

  afterEach(async () => {

    await mutateChannels((data) => {

      for(const key of [ "test-one", "test-two", "test-three" ]) {

        Reflect.deleteProperty(data.channels, key);
      }

      data.tagRegistry = { deletedTags: [], tags: [] };
    });
    await rm(dir, { force: true, recursive: true });
  });

  const line = (key: string): string => generatePlaylistContent("http://host:3222").split("\n").find((text) => text.includes("channel-id=\"" + key + "\"")) ?? "";

  test("sets the details, and the playlist sends them", async () => {

    const answer = await correct({ "test-one": { channelNumber: 9010, guideId: "one_guide", logoUrl: "https://example.test/one.png", name: "One", stationId: "90001",
      tags: ["Example Tag"] } });

    assert.equal(answer.refused?.length, 0);
    assert.equal(answer.applied?.length, 6);
    assert.equal(line("test-one"), "#EXTINF:-1 channel-id=\"test-one\" channel-number=\"9010\" tvg-chno=\"9010\" group-title=\"Example Tag\" " +
      "tvg-logo=\"https://example.test/one.png\" tvg-id=\"one_guide\" tvg-name=\"One\" tvc-guide-stationid=\"90001\",One");
  });

  test("sends a station ID that isn't a Gracenote one as the guide ID alone, and keeps it when a Gracenote one arrives", async () => {

    assert.ok(line("test-one").includes("tvg-id=\"test_one\""));
    assert.ok(!line("test-one").includes("tvc-guide-stationid"));

    await correct({ "test-one": { stationId: "90001" } });

    assert.ok(line("test-one").includes("tvg-id=\"test_one\""));
    assert.ok(line("test-one").includes("tvc-guide-stationid=\"90001\""));
  });

  test("lets two channels trade numbers, and refuses a number another channel keeps", async () => {

    assert.equal((await correct({ "test-one": { channelNumber: 9002 }, "test-two": { channelNumber: 9001 } })).refused?.length, 0);
    assert.equal(getResolvedChannel("test-one")?.channelNumber, 9002);
    assert.equal(getResolvedChannel("test-two")?.channelNumber, 9001);

    // Refusing the first leaves its number taken, so the second is refused as well.
    const answer = await correct({ "test-one": { channelNumber: 9003 }, "test-two": { channelNumber: 9002 } });

    assert.deepEqual(answer.refused?.map((result) => result.key).toSorted(), [ "test-one", "test-two" ]);
    assert.equal(getResolvedChannel("test-one")?.channelNumber, 9002);
    assert.equal(getResolvedChannel("test-two")?.channelNumber, 9001);
  });

  test("corrects the name the playlist shows, which is the guide title where there is one", async () => {

    await correct({ "test-two": { name: "Second" } });

    assert.equal(getResolvedChannel("test-two")?.name, "Test Two");
    assert.ok(line("test-two").endsWith(",Second"));
  });

  test("never clears a value, and names what it refused", async () => {

    const answer = await correct({ "no-such": { name: "X" }, "test-one": { channelNumber: 2.5, logoUrl: "", name: null, stationId: "lane.1", tags: [] } });

    assert.deepEqual(answer.applied, []);
    assert.deepEqual(answer.refused?.map((result) => result.field), [ "key", "channelNumber", "logoUrl", "stationId", "tags" ]);
    assert.equal(getResolvedChannel("test-one")?.name, "Test One");
  });

  test("refuses a body that isn't a map of corrections", async () => {

    assert.equal((await correct([])).success, false);
    assert.equal((await correct({})).success, false);
  });
});

/* guideId.ts: The ID each channel goes by in a guide, which the playlists send as tvg-id and mTuner's own guide lists the channel under.
 *
 * Guides such as mGuide's list a channel under its Gracenote station ID or a short name. The Station ID field took both before mTuner had a Guide ID field, so a
 * station ID that is not a Gracenote one still names the channel in the guide, and is no longer sent to Channels DVR as a Gracenote ID.
 */

import type { ResolvedChannel } from "../../types/index.ts";

/**
 * Reads whether a station ID is a Gracenote one, which is digits alone.
 * @param stationId - The channel's station ID.
 * @returns True when it is.
 */
export function isGracenoteId(stationId: string | undefined): stationId is string {

  return (stationId !== undefined) && /^\d{3,}$/.test(stationId);
}

/**
 * Lists the guide ID of each channel: its own Guide ID, then its station ID, then its key. An ID names one channel, so where two share one, such as an East and a
 * Pacific feed with one station ID, a channel whose Guide ID it is comes first, then the first in the list, and the other goes by its key.
 * @param channels - The channels by key.
 * @returns Each channel's guide ID, by its key.
 */
export function resolveGuideIds(channels: Readonly<Record<string, ResolvedChannel>>): ReadonlyMap<string, string> {

  const ids = new Map<string, string>();
  const taken = new Set<string>();

  for(const field of [ "guideId", "stationId" ] as const) {

    for(const [ key, channel ] of Object.entries(channels)) {

      const id = channel[field]?.trim();

      if(id && !ids.has(key) && !taken.has(id)) {

        ids.set(key, id);
        taken.add(id);
      }
    }
  }

  for(const key of Object.keys(channels)) {

    if(!ids.has(key)) {

      ids.set(key, key);
    }
  }

  return ids;
}

/* corrections.ts: The endpoint mHub and mGuide write corrected channel details through, so what a person put right there is right in mTuner too.
 *
 * A correction carries only values to set. It never clears a field, so an app that doesn't know a value can't take it away here. The whole request is one write,
 * so two channels can trade numbers in it.
 */

import type { ChannelDelta, ChannelListingEntry } from "../../../../types/index.ts";
import type { Express, Request, Response } from "express";
import { LOG, hasWebScheme, isPlainObject, ownEntry, readTextField, sanitizeString } from "../../../../utils/index.ts";
import { applyChannelDelta, getChannelListing } from "../../../../config/channels/userChannels.ts";
import { isGracenoteId, resolveGuideIds } from "../../../../mtuner/guide/guideId.ts";
import { normalizeTags, tagVocabulary, tagsMatch } from "../../../../config/channels/tags.ts";
import { readRequestBody, sendSuccess, sendValidationError } from "../../http/envelope.ts";
import { mutateChannels } from "../../../../config/channels/store/loadedChannels.ts";
import { route } from "../http/handler.ts";
import { validateChannelName } from "../../../../config/channels/channelValidation.ts";
import { validateTagName } from "./tags.ts";

// The most channels one request corrects.
const MAX_CORRECTIONS = 5000;

// The fields a correction can set, by the names the request carries.
const CORRECTION_FIELDS = [ "channelNumber", "guideId", "logoUrl", "name", "stationId", "tags" ] as const;

type CorrectionField = (typeof CORRECTION_FIELDS)[number];

/**
 * What became of one field of a correction. A refused one names why.
 */
interface CorrectionResult {

  readonly error?: string;
  readonly field: CorrectionField | "key";
  readonly key: string;
}

/**
 * Reads one field's value into the change it stores, or the sentence that refuses it.
 * @param field - The field.
 * @param value - The value the request carries.
 * @param entry - The channel as it stands.
 * @returns The change, or the refusal.
 */
function readCorrection(field: CorrectionField, value: unknown, entry: ChannelListingEntry): ChannelDelta | string {

  if(field === "channelNumber") {

    return ((typeof value === "number") && Number.isInteger(value) && (value >= 1) && (value <= 99999)) ? { channelNumber: value } :
      "Channel number must be a whole number between 1 and 99999.";
  }

  if(field === "tags") {

    if(!Array.isArray(value) || (value.length === 0) || !value.every((tag): tag is string => (typeof tag === "string"))) {

      return "Tags must be a list of text with at least one tag.";
    }

    const tags = normalizeTags(value);

    return tags.map((tag) => validateTagName(tag)).find((error) => (error !== undefined)) ?? { tags };
  }

  const text = sanitizeString(readTextField(value)).trim();

  if(!text) {

    return "A correction needs a value.";
  }

  switch(field) {

    case "guideId": {

      return (text.length <= 200) ? { guideId: text } : "Guide ID must be 200 characters or less.";
    }

    case "logoUrl": {

      return hasWebScheme(URL.parse(text)?.protocol ?? "") ? { logoUrl: text } : "Logo URL must be a complete web address.";
    }

    case "name": {

      // The playlist shows the guide title where a channel has one, so that is the name to correct.
      return validateChannelName(text) ?? (entry.channel.guideTitle ? { guideTitle: text } : { name: text });
    }

    case "stationId": {

      return isGracenoteId(text) ? { stationId: text } : "Station ID must be a Gracenote ID, digits only.";
    }
  }
}

/**
 * Registers the corrections endpoint on the Express application.
 * @param app - The Express application.
 */
export function registerCorrectionRoutes(app: Express): void {

  // POST /config/channels/corrections - Set details of channels, by key. Body: { corrections: { "<key>": { channelNumber, guideId, logoUrl, name, stationId,
  // tags } } }, each field optional. Answers which fields were set and which were refused, and why.
  app.post("/config/channels/corrections", route("correct channels", async (req: Request, res: Response) => {

    const body = readRequestBody<{ corrections?: unknown }>(req, res);

    if(!body) {

      return;
    }

    const corrections = body.corrections;

    if(!isPlainObject(corrections) || (Object.keys(corrections).length === 0) || (Object.keys(corrections).length > MAX_CORRECTIONS)) {

      sendValidationError(res, "corrections must map channel keys to the details to set.");

      return;
    }

    let applied: CorrectionResult[] = [];
    let refused: CorrectionResult[] = [];

    await mutateChannels((data) => {

      const listing = new Map(getChannelListing().map((entry) => [ entry.key, entry ]));
      const guideIds = resolveGuideIds(Object.fromEntries([...listing].map(([ key, entry ]) => [ key, entry.channel ])));
      const changes = new Map<string, ChannelDelta>();

      applied = [];
      refused = [];

      for(const [ key, fields ] of Object.entries(corrections)) {

        const entry = listing.get(key);

        if(!entry || !isPlainObject(fields)) {

          refused.push({ error: "mTuner has no channel with this key.", field: "key", key });

          continue;
        }

        let change: ChannelDelta = {};

        for(const field of CORRECTION_FIELDS) {

          if((fields[field] === undefined) || (fields[field] === null)) {

            continue;
          }

          const read = readCorrection(field, fields[field], entry);

          if(typeof read === "string") {

            refused.push({ error: read, field, key });
          } else {

            change = { ...change, ...read };
            applied.push({ field, key });
          }
        }

        // The station ID also stands in for a missing guide ID, so the ID a channel already goes by is kept before its station ID changes.
        if(change.stationId && !change.guideId && !entry.channel.guideId && entry.channel.stationId && (entry.channel.stationId !== change.stationId)) {

          change = { ...change, guideId: guideIds.get(key) ?? key };
        }

        changes.set(key, change);
      }

      // A number belongs to one channel. They are held to how the channels stand after the whole request, and refusing one can put its old number back in another's
      // way, so this runs until no number is shared.
      for(let clash = true; clash;) {

        clash = false;

        const holders = Map.groupBy([...listing.values()].filter((entry) => (changes.get(entry.key)?.channelNumber ?? entry.channel.channelNumber)),
          (entry) => changes.get(entry.key)?.channelNumber ?? entry.channel.channelNumber);

        for(const [ , entries ] of holders) {

          const moved = entries.filter((entry) => (changes.get(entry.key)?.channelNumber !== undefined) &&
            (changes.get(entry.key)?.channelNumber !== entry.channel.channelNumber));
          const loser = (entries.length > 1) ? moved.at(-1) : undefined;

          if(!loser) {

            continue;
          }

          const { channelNumber: _refused, ...rest } = changes.get(loser.key) ?? {};
          const holder = entries.find((entry) => (entry !== loser));

          changes.set(loser.key, rest);
          applied = applied.filter((result) => (result.key !== loser.key) || (result.field !== "channelNumber"));
          refused.push({ error: "Channel '" + String(holder?.key) + "' already uses this channel number.", field: "channelNumber", key: loser.key });
          clash = true;
        }
      }

      // Only tags the tag manager holds are shown, so a new one is added to it, and a deleted built-in one comes back.
      const tags = [...changes.values()].flatMap((change) => change.tags ?? []);

      for(const tag of tags) {

        if(tagVocabulary(data.tagRegistry).some((held) => tagsMatch(held, tag))) {

          continue;
        }

        const { deletedTags, tags: own } = data.tagRegistry;

        data.tagRegistry = deletedTags.some((deleted) => tagsMatch(deleted, tag)) ?
          { deletedTags: deletedTags.filter((deleted) => !tagsMatch(deleted, tag)), tags: own } : { deletedTags, tags: [ ...own, tag ].toSorted() };
      }

      for(const [ key, change ] of changes) {

        if(Object.keys(change).length > 0) {

          data.channels[key] = applyChannelDelta(ownEntry(data.channels, key), change);
        }
      }
    });

    const affectedKeys = [...new Set(applied.map((result) => result.key))];

    if(affectedKeys.length > 0) {

      LOG.info("Corrected %d channels as another app asked.", affectedKeys.length);
    }

    sendSuccess(res, { affectedKeys, data: { applied, refused }, message: "Corrected " + String(affectedKeys.length) + " channel(s).",
      tags: applied.some((result) => result.field === "tags") });
  }));
}

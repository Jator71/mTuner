/* Copyright(C) 2024-2026, HJD (https://github.com/hjdhjd). All rights reserved.
 *
 * filter.ts: mTuner: the name filter above the channel table, which hides each row whose channel name does not hold the words typed.
 */

import { CHANNEL_FILTER_IDS } from "../../routes/config/channels/menus.shared.ts";
import { channelTable } from "../kit/channelTable/channelTable.ts";

/**
 * Starts the name filter: each change of the field's words filters the table again. The listener stands on the document, so a field the page draws again keeps it.
 * @param signal - The page's signal, which owns the listener.
 */
export function startChannelFilter(signal: AbortSignal): void {

  document.addEventListener("input", (event) => {

    if((event.target instanceof HTMLInputElement) && (event.target.id === CHANNEL_FILTER_IDS.input)) {

      channelTable.applyTextFilter();
    }
  }, { signal });
}

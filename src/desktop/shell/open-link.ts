import { openUrl } from "@tauri-apps/plugin-opener";

import { webAddress } from "./web-address";

// The Rust opener takes only addresses that start with a lowercase http:// or https://, so the
// parsed form goes through, not the text as typed.
export async function openLink(address: string): Promise<void> {
    const url = webAddress(address);
    if (!url) {
        return;
    }
    try {
        await openUrl(url.href);
    } catch (error) {
        console.error("Could not open the link", error);
    }
}

export type FetchStatus = "idle" | "loading" | "succeeded" | "failed";

// What the page shows. Once all the data loaded, a background refresh (status "loading" or
// "failed" while the old data stays in the store) must not replace the page.
export function dataState(statuses: FetchStatus[], loadedBefore: boolean): "loading" | "failed" | "ready" {
    if (loadedBefore || statuses.every((status) => status === "succeeded")) return "ready";
    return statuses.includes("failed") ? "failed" : "loading";
}

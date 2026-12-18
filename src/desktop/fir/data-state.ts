export type FetchStatus = "idle" | "loading" | "succeeded" | "failed";

export type DataPart = { status: FetchStatus; hasData: boolean };

// What a page shows. The store keeps the old data while a refresh runs or after it fails, so only
// a part with nothing in the store yet can hold the page back.
export function dataState(parts: DataPart[]): "loading" | "failed" | "ready" {
    const missing = parts.filter((part) => !part.hasData && part.status !== "succeeded");
    if (missing.length === 0) return "ready";
    return missing.some((part) => part.status === "failed") ? "failed" : "loading";
}

import type { FirSection } from "./categories";
import type { FirRow } from "./types";

// The key of a row where it is placed: a part of an item has the key of its item.
export const placeKey = (row: FirRow) => `${row.key}#${row.part ?? ""}`;

// The same row gives the same parts, so a row left as it was is not drawn again.
const partsOf = new WeakMap<FirRow, FirRow[]>();

// One part per source, with that source's counts only.
export function originParts(row: FirRow): FirRow[] {
    const cached = partsOf.get(row);
    if (cached) return cached;
    const parts = row.sources.map((source) => ({
        ...row,
        need: source.need,
        have: source.owned,
        sources: [source],
        part: source.id,
    }));
    partsOf.set(row, parts);
    return parts;
}

function node(key: string, title: string, rows: FirRow[], children: FirSection[], questId?: string): FirSection {
    const stillNeeded =
        rows.filter((r) => r.have < r.need).length + children.reduce((sum, child) => sum + child.stillNeeded, 0);
    return { key, title, rows, children, stillNeeded, ...(questId !== undefined ? { questId } : {}) };
}

type Bucket = { name: string; rows: FirRow[] };
function bucket<K>(map: Map<K, Bucket>, key: K, name: string, row: FirRow) {
    const found = map.get(key);
    if (found) found.rows.push(row);
    else map.set(key, { name, rows: [row] });
}
const byName = <K>(a: [K, Bucket], b: [K, Bucket]) => a[1].name.localeCompare(b[1].name);

// Trader → quest (traders A→Z, the unknown one last), then Hideout → station → level.
export function originSections(parts: FirRow[], prefix: string): FirSection[] {
    const traders = new Map<string, { name: string; quests: Map<string, Bucket> }>();
    const stations = new Map<string, { name: string; levels: Map<number, Bucket> }>();
    for (const row of parts) {
        const origin = row.sources[0]?.origin;
        if (!origin) continue;
        if (origin.kind === "quest") {
            let trader = traders.get(origin.traderId);
            if (!trader) traders.set(origin.traderId, (trader = { name: origin.traderName, quests: new Map() }));
            bucket(trader.quests, origin.questId, origin.questName, row);
        } else {
            let station = stations.get(origin.stationId);
            if (!station) stations.set(origin.stationId, (station = { name: origin.stationName, levels: new Map() }));
            bucket(station.levels, origin.level, `Level ${origin.level}`, row);
        }
    }

    const traderList = [...traders.entries()].sort(
        ([a, x], [b, y]) => Number(a === "") - Number(b === "") || x.name.localeCompare(y.name),
    );
    const out = traderList.map(([traderId, trader]) => {
        const key = `${prefix}origin:trader:${traderId}`;
        const quests = [...trader.quests.entries()]
            .sort(byName)
            .map(([questId, quest]) => node(`${key}/quest:${questId}`, quest.name, quest.rows, [], questId));
        return node(key, trader.name, [], quests);
    });

    if (stations.size > 0) {
        const key = `${prefix}origin:hideout`;
        const stationList = [...stations.entries()]
            .sort(([, a], [, b]) => a.name.localeCompare(b.name))
            .map(([stationId, station]) => {
                const stationKey = `${key}/station:${stationId}`;
                const levels = [...station.levels.entries()]
                    .sort(([a], [b]) => a - b)
                    .map(([level, b]) => node(`${stationKey}/level:${level}`, b.name, b.rows, []));
                return node(stationKey, station.name, [], levels);
            });
        out.push(node(key, "Hideout", [], stationList));
    }
    return out;
}

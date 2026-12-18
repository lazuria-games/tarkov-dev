import { expect, test } from "@rstest/core";

import { parseApplicationLog } from "./application-log";

// Lines copied from real game logs, with account, session and network values masked.
const SCENE_LINE =
    "2026-12-03 00:22:23.558|1.3.5.1.48982|Info|application|scene preset path:maps/city_preset.bundle rcid=<x>";
const NETWORK_LINE =
    "2026-12-03 00:22:33.722|1.3.5.1.48982|Debug|application|TRACE-NetworkGameCreate profileStatus: 'Profileid=<x>, Status: Busy, RaidMode: Online, Ip=<x>, Port=<x>, Location: TarkovStreets, Sid=<x>, GameMode: deathmatch, shortId=<x>'";
const LOADED_LINE =
    "2026-12-03 00:24:24.817|1.3.5.1.48982|Info|application|LocationLoaded:99.39 real:122.85 diff:23.46";
const PROFILE_LINE =
    "2026-12-11 23:58:28.026|1.3.5.1.48982|Info|application|PrepareSelectedProfileLocally ProfileId:<id> AccountId:<n>";

test("scene preset line", () => {
    expect(parseApplicationLog(SCENE_LINE)).toEqual([
        { type: "raidMapLoaded", raw: "city_preset", mapKey: "streets-of-tarkov", at: "2026-12-03T00:22:23.558" },
    ]);
});

test("network game line", () => {
    expect(parseApplicationLog(NETWORK_LINE)[0]).toMatchObject({
        raw: "TarkovStreets",
        mapKey: "streets-of-tarkov",
        at: "2026-12-03T00:22:33.722",
    });
});

test("unknown bundle", () => {
    const [event] = parseApplicationLog(SCENE_LINE.replace("city_preset", "hideout_preset"));
    expect(event).toMatchObject({ raw: "hideout_preset", mapKey: null });
});

test("ignores unrelated lines and keeps order", () => {
    const text = [SCENE_LINE, LOADED_LINE, NETWORK_LINE].join("\n");
    expect(parseApplicationLog(text)).toMatchObject([{ raw: "city_preset" }, { raw: "TarkovStreets" }]);
});

test("raid end line, in file order", () => {
    expect(parseApplicationLog(PROFILE_LINE)).toEqual([{ type: "raidEnded", at: "2026-12-11T23:58:28.026" }]);
    const text = [SCENE_LINE, PROFILE_LINE, SCENE_LINE].join("\n");
    expect(parseApplicationLog(text).map((event) => event.type)).toEqual([
        "raidMapLoaded",
        "raidEnded",
        "raidMapLoaded",
    ]);
});

test("handles CRLF", () => {
    expect(parseApplicationLog(`${SCENE_LINE}\r\n${LOADED_LINE}\r\n`)).toHaveLength(1);
});

test("empty text", () => {
    expect(parseApplicationLog("")).toEqual([]);
});

import { expect, test } from "@rstest/core";

import { DEFAULT_LOGS_DIR, parsePersisted, serializePersisted } from "./persistence";

test("defaults when there is no file or it is broken", () => {
    expect(parsePersisted(null)).toEqual({ logsDir: DEFAULT_LOGS_DIR });
    expect(parsePersisted("garbage")).toEqual({ logsDir: DEFAULT_LOGS_DIR });
    expect(parsePersisted('{"version":1,"settings":{"logsDir":42}}')).toEqual({ logsDir: DEFAULT_LOGS_DIR });
});

test("round trip", () => {
    expect(parsePersisted(serializePersisted({ logsDir: "D:\\Logs" }))).toEqual({ logsDir: "D:\\Logs" });
});

test("file format", () => {
    expect(JSON.parse(serializePersisted({ logsDir: "D:\\Logs" }))).toEqual({
        version: 1,
        settings: { logsDir: "D:\\Logs" },
    });
});

test("default logs folder", () => {
    expect(DEFAULT_LOGS_DIR).toBe("C:\\Battlestate Games\\Escape from Tarkov\\Logs");
});

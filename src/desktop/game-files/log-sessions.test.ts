import { expect, test } from "@rstest/core";

import { applicationLogFile, newestSession, pushLogFiles } from "./log-sessions";

test("newest session by date, not by string order", () => {
    expect(
        newestSession([
            "log_2026.12.11_9-48-39_1.3.5.1.48982",
            "log_2026.12.11_14-20-44_1.3.5.1.48982",
            "log_2026.11.23_22-01-05_1.3.5.1.48982",
            "notes.txt",
        ]),
    ).toBe("log_2026.12.11_14-20-44_1.3.5.1.48982");
});

test("no sessions", () => {
    expect(newestSession([])).toBeNull();
    expect(newestSession(["readme.txt"])).toBeNull();
});

test("application log, highest index", () => {
    expect(
        applicationLogFile([
            "2026.12.11_14-20-44_1.3.5.1.48982 application_000.log",
            "2026.12.11_14-20-44_1.3.5.1.48982 application_001.log",
            "2026.12.11_14-20-44_1.3.5.1.48982 backend_000.log",
        ]),
    ).toBe("2026.12.11_14-20-44_1.3.5.1.48982 application_001.log");
});

test("no application log", () => {
    expect(applicationLogFile(["x backend_000.log"])).toBeNull();
});

test("push log files in index order", () => {
    expect(
        pushLogFiles(["x push-notifications_001.log", "x application_000.log", "x push-notifications_000.log"]),
    ).toEqual(["x push-notifications_000.log", "x push-notifications_001.log"]);
});

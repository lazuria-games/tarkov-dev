import { expect, test } from "@rstest/core";

import { parsePushNotifications, questEventKey } from "./push-notifications";

const TASK = "5936d90786f7742b1420ba5b";

const header = (time: string) =>
    `2026-12-07 ${time}|1.3.5.1.48982|Info|push-notifications|Got notification | ChatMessageReceived\n`;

// One notification as the game writes it: a header line, then pretty-printed JSON.
// Account, dialog and message ids are masked.
function block(time: string, type: number, templateId: string): string {
    const json = {
        type: "new_message",
        eventId: "<masked>",
        dialogId: "<masked>",
        message: { _id: "<masked>", uid: "<masked>", type, dt: 1796647568, text: "quest started", templateId },
    };
    return header(time) + JSON.stringify(json, null, 2) + "\n";
}

const ms = (time: string) => new Date(`2026-12-07T${time}`).getTime();

test("accepted and turned in", () => {
    const text =
        block("09:45:52.575", 10, `${TASK} description`) + block("10:02:11.004", 12, `${TASK} successMessageText`);
    expect(parsePushNotifications(text)).toEqual({
        events: [
            { type: "questAccepted", taskId: TASK, at: ms("09:45:52.575") },
            { type: "questTurnedIn", taskId: TASK, at: ms("10:02:11.004") },
        ],
        rest: "",
    });
});

test("ignores other messages", () => {
    const other =
        "2026-12-07 09:07:48.774|1.3.5.1.48982|Info|push-notifications|NotificationMessageProcessor.ProcessMessage | Received notification: Type: ChatMessageReceived\n";
    const text = block("09:00:00.000", 4, `${TASK} 0`) + other + block("09:01:00.000", 8, `${TASK} 2`);
    expect(parsePushNotifications(text)).toEqual({ events: [], rest: "" });
});

test("leaves an unfinished block", () => {
    const second = block("09:50:00.000", 12, `${TASK} successMessageText`);
    const half = second.slice(0, second.length - 40);
    const result = parsePushNotifications(block("09:45:52.575", 10, `${TASK} description`) + half);
    expect(result.events).toEqual([{ type: "questAccepted", taskId: TASK, at: ms("09:45:52.575") }]);
    expect(result.rest).toBe(half);
});

test("skips a broken complete block", () => {
    const text = header("09:00:00.000") + "{ not json\n" + block("09:45:52.575", 10, `${TASK} description`);
    expect(parsePushNotifications(text)).toEqual({
        events: [{ type: "questAccepted", taskId: TASK, at: ms("09:45:52.575") }],
        rest: "",
    });
});

test("handles CRLF", () => {
    const text = (
        block("09:45:52.575", 10, `${TASK} description`) + block("10:02:11.004", 12, `${TASK} successMessageText`)
    )
        .split("\n")
        .join("\r\n");
    expect(parsePushNotifications(text).events).toEqual([
        { type: "questAccepted", taskId: TASK, at: ms("09:45:52.575") },
        { type: "questTurnedIn", taskId: TASK, at: ms("10:02:11.004") },
    ]);
});

test("questEventKey", () => {
    expect(questEventKey({ type: "questAccepted", taskId: TASK, at: ms("09:45:52.575") })).toBe(
        `questAccepted|${TASK}|${ms("09:45:52.575")}`,
    );
});

test("keeps a last header whose JSON is not written yet", () => {
    const first = block("09:45:52.575", 10, `${TASK} description`);
    const result = parsePushNotifications(first + header("09:50:00.000"));
    expect(result.events).toHaveLength(1);
    expect(result.rest).toBe(header("09:50:00.000"));
});

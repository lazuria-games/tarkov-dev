import type { QuestEvent } from "./types";

// Each notification is a header line followed by a pretty-printed JSON object.
const HEADER = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})\|[^|]*\|[^|]*\|push-notifications\|.*$/gm;
const TEMPLATE = /^([0-9a-f]{24}) (\w+)$/;

// The game's message types for quests, keyed by "<type> <templateId key>".
const QUEST_MESSAGES: Record<string, QuestEvent["type"]> = {
    "10 description": "questAccepted",
    "12 successMessageText": "questTurnedIn",
};

function questEventOf(message: unknown, at: number): QuestEvent | null {
    if (typeof message !== "object" || message === null) {
        return null;
    }
    const { type, templateId } = message as { type?: unknown; templateId?: unknown };
    const match = typeof templateId === "string" ? TEMPLATE.exec(templateId) : null;
    if (!match) {
        return null;
    }
    const eventType = QUEST_MESSAGES[`${type} ${match[2]}`];
    return eventType ? { type: eventType, taskId: match[1], at } : null;
}

// Reads the quest events in `text`. `rest` is the last notification when its JSON is not
// complete yet (the game is still writing it), so the caller can read it again later.
export function parsePushNotifications(text: string): { events: QuestEvent[]; rest: string } {
    const headers = [...text.matchAll(HEADER)];
    const events: QuestEvent[] = [];
    for (let i = 0; i < headers.length; i++) {
        const header = headers[i];
        const start = header.index;
        const bodyStart = start + header[0].length;
        const end = i + 1 < headers.length ? headers[i + 1].index : text.length;
        const body = text.slice(bodyStart, end).trim();
        const isLast = i === headers.length - 1;
        if (isLast && body === "") {
            // The header is written but its JSON may not be yet: read it again next time.
            return { events, rest: text.slice(start) };
        }
        if (!body.startsWith("{")) {
            continue; // A header line without a JSON message.
        }
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch {
            if (isLast) {
                return { events, rest: text.slice(start) };
            }
            continue; // A complete block that is not valid JSON: skip it.
        }
        const at = new Date(`${header[1]}T${header[2]}`).getTime();
        const event = questEventOf((parsed as { message?: unknown }).message, at);
        if (event) {
            events.push(event);
        }
    }
    return { events, rest: "" };
}

export function questEventKey(event: QuestEvent): string {
    return `${event.type}|${event.taskId}|${event.at}`;
}

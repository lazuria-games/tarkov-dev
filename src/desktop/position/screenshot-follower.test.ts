import { expect, test } from "@rstest/core";

import { ScreenshotFollower } from "./screenshot-follower";
import type { ScreenshotFile, ScreenshotStatus } from "./types";

const DIR = "C:\\Screenshots";
const a: ScreenshotFile = { name: "a.png", modified: 1 };
const b: ScreenshotFile = { name: "b.png", modified: 2 };
const c: ScreenshotFile = { name: "c.png", modified: 3 };

type Step = ScreenshotFile[] | string;

// Each call to listFiles consumes the next step: a list resolves, a string rejects.
// The last step repeats once the script runs out.
function follow(steps: Step[]) {
    let index = 0;
    const listFiles = async (): Promise<ScreenshotFile[]> => {
        const step = steps[Math.min(index, steps.length - 1)];
        index += 1;
        if (typeof step === "string") {
            throw step;
        }
        return step;
    };
    const received: ScreenshotFile[][] = [];
    const statuses: ScreenshotStatus[] = [];
    const follower = new ScreenshotFollower(
        listFiles,
        DIR,
        (files) => received.push(files),
        (status) => statuses.push(status),
    );
    return { follower, received, statuses };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("starts watching when the folder appears", async () => {
    const { follower, received, statuses } = follow(["not-found", [a]]);
    await follower.poll();
    expect(statuses).toEqual([{ state: "missing-folder" }]);
    expect(received).toEqual([]);
    await follower.poll();
    expect(statuses[1]).toEqual({ state: "watching" });
    expect(received).toEqual([[a]]);
});

test("the first successful poll reports even an empty list", async () => {
    const { follower, received } = follow([[]]);
    await follower.poll();
    await follower.poll();
    expect(received).toEqual([[]]);
});

test("reports files only when the list changed", async () => {
    const { follower, received } = follow([
        [a, b],
        [a, b],
        [a, b, c],
    ]);
    await follower.poll();
    await follower.poll();
    await follower.poll();
    expect(received.length).toBe(2);
    expect(received[1]).toEqual([a, b, c]);
});

test("a changed write time counts as a change", async () => {
    const { follower, received } = follow([[a], [{ name: "a.png", modified: 99 }]]);
    await follower.poll();
    await follower.poll();
    expect(received.length).toBe(2);
});

test("reports other errors", async () => {
    const { follower, received, statuses } = follow(["outside-roots"]);
    await follower.poll();
    expect(statuses).toEqual([{ state: "error", message: "outside-roots" }]);
    expect(received).toEqual([]);
});

test("a poll that ends after stop reports nothing", async () => {
    let release: (files: ScreenshotFile[]) => void = () => {};
    const pending = new Promise<ScreenshotFile[]>((resolve) => {
        release = resolve;
    });
    const received: ScreenshotFile[][] = [];
    const statuses: ScreenshotStatus[] = [];
    const follower = new ScreenshotFollower(
        () => pending,
        DIR,
        (files) => received.push(files),
        (status) => statuses.push(status),
    );
    follower.start(100000);
    follower.stop();
    release([a]);
    await pending;
    await sleep(10);
    expect(received).toEqual([]);
    expect(statuses).toEqual([]);
});

test("a poll that fails after stop reports nothing", async () => {
    let fail: (reason: string) => void = () => {};
    const pending = new Promise<ScreenshotFile[]>((_resolve, reject) => {
        fail = reject;
    });
    const statuses: ScreenshotStatus[] = [];
    const follower = new ScreenshotFollower(
        () => pending,
        DIR,
        () => {},
        (status) => statuses.push(status),
    );
    follower.start(100000);
    follower.stop();
    fail("not-found");
    await pending.catch(() => {});
    await sleep(10);
    expect(statuses).toEqual([]);
});

test("start works again after stop", async () => {
    const { follower, received } = follow([[a]]);
    follower.start(100000);
    follower.stop();
    follower.start(100000);
    await sleep(20);
    follower.stop();
    expect(received).toEqual([[a]]);
});

test("polls never overlap", async () => {
    let calls = 0;
    let release: (files: ScreenshotFile[]) => void = () => {};
    const follower = new ScreenshotFollower(
        () => {
            calls += 1;
            return new Promise<ScreenshotFile[]>((resolve) => {
                release = resolve;
            });
        },
        DIR,
        () => {},
        () => {},
    );
    follower.start(5);
    await sleep(40);
    expect(calls).toBe(1);
    follower.stop();
    release([]);
});

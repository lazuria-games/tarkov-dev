import { useRef } from "react";
import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import { act, cleanup, render } from "@testing-library/react";

import { useBarHeight } from "./use-bar-height";

let height = 53;
let notify: () => void = () => {};
const onResize = rs.fn();
const disconnect = rs.fn();

class FakeResizeObserver {
    constructor(callback: () => void) {
        notify = callback;
    }
    observe() {}
    disconnect = disconnect;
}

function Bar() {
    const ref = useRef<HTMLDivElement>(null);
    useBarHeight(ref);
    return <div ref={ref} />;
}

const barHeight = () => document.documentElement.style.getPropertyValue("--desktop-bar-height");

beforeEach(() => {
    height = 53;
    document.documentElement.style.removeProperty("--desktop-bar-height");
    rs.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ height }) as DOMRect);
    window.addEventListener("resize", onResize);
    Object.assign(window, { ResizeObserver: FakeResizeObserver });
});

afterEach(() => {
    cleanup();
    window.removeEventListener("resize", onResize);
    rs.restoreAllMocks();
    onResize.mockClear();
    disconnect.mockClear();
    Object.assign(window, { ResizeObserver: undefined });
});

test("sets the bar's height, rounded up so the page never overflows the window", () => {
    height = 52.4;
    render(<Bar />);
    expect(barHeight()).toBe("53px");
});

test("follows a change of height and tells the map with a window resize", () => {
    render(<Bar />);
    onResize.mockClear();
    height = 78;
    act(() => notify());
    expect(barHeight()).toBe("78px");
    expect(onResize).toHaveBeenCalledTimes(1);
    act(() => notify());
    expect(onResize).toHaveBeenCalledTimes(1);
});

test("stops observing when it goes away", () => {
    const { unmount } = render(<Bar />);
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
});

test("still sets the height once without ResizeObserver", () => {
    Object.assign(window, { ResizeObserver: undefined });
    render(<Bar />);
    expect(barHeight()).toBe("53px");
});

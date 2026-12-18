import { afterEach, expect, rs, test } from "@rstest/core";
import { cleanup, render, screen } from "@testing-library/react";
import { mockIsIntersecting } from "react-intersection-observer/test-utils";

import LazyRow from "./LazyRow";

// rstest.setup.ts puts a fake IntersectionObserver in place before every test.
const observer = () => rs.mocked(window.IntersectionObserver);

afterEach(cleanup);

const root = document.createElement("div");
const rows = (names: string[]) =>
    names.map((name) => (
        <LazyRow key={name} root={root}>
            <p>{name}</p>
        </LazyRow>
    ));

test("mounts a row when it comes near the visible area, and keeps it mounted", () => {
    const { container, rerender } = render(<>{rows(["One", "Two"])}</>);
    const [first, second] = [...container.querySelectorAll(".desktop-lazy-row")];
    expect(screen.queryByText("One")).toBeNull();

    mockIsIntersecting(first, true);
    expect(screen.getByText("One")).toBeTruthy();
    expect(screen.queryByText("Two")).toBeNull();

    mockIsIntersecting(second, false);
    rerender(<>{rows(["One", "Two"])}</>);
    expect(screen.getByText("One")).toBeTruthy();
    expect(screen.queryByText("Two")).toBeNull();
});

test("all rows of a page share one observer on the page's container, with a margin", () => {
    render(<>{rows(["One", "Two", "Three"])}</>);
    expect(observer()).toHaveBeenCalledTimes(1);
    const options = observer().mock.calls[0][1] as IntersectionObserverInit;
    expect(options.root).toBe(root);
    expect(options.rootMargin).toBe("600px 0px");
});

test("waits for the container before observing", () => {
    const row = (container: Element | null) => (
        <LazyRow root={container}>
            <p>One</p>
        </LazyRow>
    );
    const { rerender } = render(row(null));
    expect(observer()).not.toHaveBeenCalled();
    rerender(row(root));
    expect(observer()).toHaveBeenCalledTimes(1);
});

test("renders at once where IntersectionObserver doesn't exist", () => {
    Object.assign(window, { IntersectionObserver: undefined });
    render(<>{rows(["One", "Two"])}</>);
    expect(screen.getByText("One")).toBeTruthy();
    expect(screen.getByText("Two")).toBeTruthy();
});

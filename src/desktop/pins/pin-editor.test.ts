import { readFileSync } from "node:fs";

import { afterEach, beforeEach, expect, rs, test } from "@rstest/core";
import L from "leaflet";

import { chooseShape, editDraft, newDraft, withFields } from "./draft";
import { askForSpot, showDraft, type PinEditor } from "./pin-editor";
import { defaultLook, type Draft, type PinShape, type Spot } from "./types";

const at = (x: number, z: number): Spot => ({ x, z });
const square = [at(-20, -20), at(20, -20), at(20, 20), at(-20, 20)];

let map: L.Map;
let stops: (() => void)[] = [];

beforeEach(() => {
    rs.spyOn(window, "scrollTo").mockImplementation(() => {}); // a press focuses the map
    const element = document.createElement("div");
    Object.defineProperties(element, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
    document.body.append(element);
    // Leaflet doesn't recognize jsdom's SVG by itself.
    const renderer = new L.SVG();
    map = L.map(element, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 5, renderer }).setView([0, 0], 2);
    renderer.addTo(map); // Leaflet keeps it on the map after its last path
});

afterEach(() => {
    for (const stop of stops) stop();
    stops = [];
    map.remove();
    document.body.replaceChildren();
    rs.restoreAllMocks();
});

const container = () => map.getContainer();
const all = (selector: string) => [...container().querySelectorAll<HTMLElement>(selector)];
const pin = () => all(".desktop-draft-pin")[0];
const squares = () => all(".desktop-draft-square");
const dots = () => all(".desktop-draft-dot");
const shape = () => container().querySelector<SVGPathElement>("path.desktop-draft-shape");
const trail = () => container().querySelector<SVGPathElement>("path.desktop-draft-trail");
// Where Leaflet put a handle; jsdom has no transforms.
const left = (element: HTMLElement) => parseFloat(element.style.left);
const top = (element: HTMLElement) => parseFloat(element.style.top);
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

// Where a spot is in the window: jsdom puts the map at its top left.
function pixel(spot: Spot): [number, number] {
    const { x, y } = map.latLngToContainerPoint([spot.z, spot.x]);
    return [x, y];
}

function mouse(target: EventTarget, type: string, [clientX, clientY]: [number, number], init: MouseEventInit = {}) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, ...init });
    // What Leaflet's own drags ask for; jsdom leaves it at 0.
    Object.defineProperty(event, "which", { value: event.button + 1 });
    target.dispatchEvent(event);
    return event;
}
const press = (target: EventTarget, spot: Spot, init?: MouseEventInit) =>
    mouse(target, "mousedown", pixel(spot), { buttons: 1, ...init });
const moveTo = (spot: Spot) => mouse(document.body, "mousemove", pixel(spot), { buttons: 1 });
const release = (spot: Spot) => mouse(document.body, "mouseup", pixel(spot));
function drag(target: EventTarget, from: Spot, to: Spot) {
    press(target, from);
    moveTo(to);
    release(to);
}
function click(spot: Spot, target: EventTarget = container()) {
    press(target, spot);
    mouse(target, "mouseup", pixel(spot));
    mouse(target, "click", pixel(spot));
}
function doubleClick(spot: Spot) {
    click(spot);
    click(spot);
    mouse(container(), "dblclick", pixel(spot));
}
function key(name: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) {
    const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}

// The owner keeps the draft and hands every change straight back, as the store does.
function edit(start: Draft) {
    const reports: Draft[] = [];
    const onCancel = rs.fn<() => void>();
    const editor: PinEditor = showDraft(map, start, {
        onChange: (next) => {
            reports.push(next);
            editor.update(next);
        },
        onCancel,
    });
    stops.push(editor.stop);
    return { editor, reports, onCancel, last: () => reports[reports.length - 1] };
}

const plain = () => newDraft("a", "customs", at(0, 0), null);
const saved = (shape: PinShape) =>
    editDraft({ id: "a", map: "customs", name: "Mine", spot: at(0, 0), floor: null, ...defaultLook, shape });
const area = (points = square) => saved({ kind: "area", points });
const line = (points: Spot[]) => saved({ kind: "line", points });
const circle = (radius: number) => saved({ kind: "circle", radius });
const drawArea = () => chooseShape(plain(), "area", 20);
const drawLine = () => chooseShape(plain(), "line", 20);
const pointsOf = (draft: Draft | undefined) => {
    const { shape } = draft!.pin;
    return shape && shape.kind !== "circle" ? shape.points : null;
};

// --- Drawing

test("clicks add points and report each", () => {
    const { reports } = edit(drawLine());
    expect(container().classList.contains("desktop-placing")).toBe(true);
    click(at(10, 5));
    expect(reports.map((draft) => draft.drawing?.points)).toEqual([[at(10, 5)]]);
    expect(squares()).toHaveLength(1);
    expect(shape()).not.toBeNull();
    click(at(30, 5));
    expect(reports).toHaveLength(2);
    expect(reports[1].drawing?.points).toEqual([at(10, 5), at(30, 5)]);
    expect(squares()).toHaveLength(2);
    expect(dots()).toHaveLength(0);
});

test("a double click ends the line without a point twice", () => {
    const { reports, last } = edit(drawLine());
    doubleClick(at(10, 5));
    expect(reports).toHaveLength(2);
    expect(last().drawing).toBeNull();
    expect(last().pin.shape).toEqual({ kind: "line", points: [at(10, 5)] });
    expect(container().classList.contains("desktop-placing")).toBe(false);
});

test("a double click with too few points goes on drawing", () => {
    const { last } = edit(drawArea());
    click(at(10, 5));
    doubleClick(at(30, 5));
    expect(last().drawing?.points).toEqual([at(10, 5), at(30, 5)]);
    doubleClick(at(30, 30));
    expect(last().pin.shape).toEqual({ kind: "area", points: [at(10, 5), at(30, 5), at(30, 30)] });
});

test("a double click doesn't zoom the map, not even the one that ends the drawing", () => {
    edit(drawArea());
    for (const spot of [at(10, 5), at(30, 5), at(30, 30)]) {
        doubleClick(spot);
        expect(map.getZoom()).toBe(2);
    }
    doubleClick(at(-50, -50));
    expect(map.getZoom()).toBe(3); // once drawn, it does again
});

test("a click on the pin doesn't start a line of no length", () => {
    const { reports } = edit(drawLine());
    click(at(1, 0));
    expect(reports).toHaveLength(0);
});

test("Backspace, Enter and Esc work on the drawing", () => {
    const { last, reports, onCancel } = edit(drawArea());
    key("Backspace"); // nothing to take back
    expect(reports).toHaveLength(0);
    for (const spot of square) click(spot);
    key("Backspace");
    expect(last().drawing?.points).toEqual(square.slice(0, 3));
    expect(squares()).toHaveLength(3);
    key("Backspace");
    const before = reports.length;
    key("Enter"); // too few
    expect(reports).toHaveLength(before);
    click(square[2]);
    expect(key("Enter").defaultPrevented).toBe(true);
    expect(last().pin.shape).toEqual({ kind: "area", points: square.slice(0, 3) });
    expect(last().drawing).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
    key("Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
});

test("Esc gives the drawing up and keeps the edit, also when held down", () => {
    const { last, onCancel } = edit(drawLine());
    click(at(10, 5));
    key("Escape");
    key("Escape", document.body, { repeat: true });
    expect(last().drawing).toBeNull();
    expect(last().pin.shape).toBeNull();
    expect(squares()).toHaveLength(0);
    expect(shape()).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
});

test("keys typed in a field don't reach the drawing", () => {
    const { last, reports } = edit(drawLine());
    click(at(10, 5));
    for (const tag of ["input", "select", "textarea"]) {
        const field = document.createElement(tag);
        document.body.append(field);
        expect(key("Backspace", field).defaultPrevented).toBe(false);
        expect(key("Enter", field).defaultPrevented).toBe(false);
    }
    expect(reports).toHaveLength(1);
    key("Escape", document.querySelector("input")!);
    expect(last().drawing).toBeNull();
});

test("after a choice in the form, Backspace and Enter still work on the drawing", () => {
    const { last, reports } = edit(drawLine());
    for (const x of [10, 20, 30, 40, 50]) click(at(x, 5));
    const field = (tag: string, type?: string) => {
        const element = document.createElement(tag);
        if (type) element.setAttribute("type", type);
        document.body.append(element);
        return element;
    };
    const choices = [field("button"), field("input", "range"), field("input", "color"), field("input", "checkbox")];
    for (const choice of choices) expect(key("Backspace", choice).defaultPrevented).toBe(true);
    expect(last().drawing?.points).toEqual([at(10, 5)]);
    // Enter is for the button that has the focus; a slider has no use for it.
    const before = reports.length;
    expect(key("Enter", choices[0]).defaultPrevented).toBe(false);
    expect(reports).toHaveLength(before);
    expect(key("Enter", choices[1]).defaultPrevented).toBe(true);
    expect(last().drawing).toBeNull();
    expect(pointsOf(last())).toEqual([at(10, 5)]);
});

test("Esc in one of the map's own fields only leaves the field", () => {
    const { reports, onCancel } = edit(drawLine());
    const search = document.createElement("input");
    container().append(search);
    search.focus();
    expect(key("Escape", search).defaultPrevented).toBe(true);
    expect(document.activeElement).not.toBe(search);
    expect(reports).toEqual([]);
    expect(onCancel).not.toHaveBeenCalled();
    key("Escape");
    key("Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
});

test("keys in a dialog are left alone", () => {
    const { reports, onCancel } = edit(drawLine());
    click(at(10, 5));
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const inside = dialog.appendChild(document.createElement("span"));
    document.body.append(dialog);
    for (const name of ["Backspace", "Enter", "Escape"]) key(name, inside);
    // Nor the ones somebody else used.
    const used = (event: Event) => event.preventDefault();
    document.body.addEventListener("keydown", used);
    for (const name of ["Backspace", "Enter", "Escape"]) key(name);
    document.body.removeEventListener("keydown", used);
    expect(reports).toHaveLength(1);
    expect(onCancel).not.toHaveBeenCalled();
});

test("a dashed line follows the pointer from the last point, also when the map zooms", () => {
    edit(drawLine());
    expect(trail()).toBeNull();
    mouse(container(), "mousemove", pixel(at(20, 0)));
    const length = () => {
        const [x1, y1, x2, y2] = trail()!
            .getAttribute("d")!
            .match(/-?[\d.]+/g)!
            .map(Number);
        return Math.hypot(x2 - x1, y2 - y1);
    };
    expect(length()).toBeCloseTo(80); // from the pin
    expect(trail()!.getAttribute("stroke")).toBe(defaultLook.color);
    expect(trail()!.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(trail()!.classList.contains("leaflet-interactive")).toBe(false);
    map.setView([0, 0], 3, { animate: false });
    expect(length()).toBeCloseTo(80); // the pointer is where it was in the window
    mouse(container(), "mouseleave", [900, 0]);
    expect(trail()).toBeNull();
    mouse(container(), "mousemove", pixel(at(20, 0)));
    key("Escape");
    expect(trail()).toBeNull();
});

test("an area has no line to the pointer before its first corner", () => {
    edit(drawArea());
    mouse(container(), "mousemove", pixel(at(20, 0)));
    expect(trail()).toBeNull();
    click(at(20, 0));
    mouse(container(), "mousemove", pixel(at(40, 0)));
    expect(trail()).not.toBeNull();
});

test("points land under the pointer after the map zoomed while drawing", () => {
    const { last } = edit(drawLine());
    click(at(10, 5));
    map.setView([10, 10], 4, { animate: false });
    click(at(11, 5)); // 16 px from the last one now
    expect(last().drawing?.points).toEqual([at(10, 5), at(11, 5)]);
});

test("while drawing, pin and shape aren't dragged and take no click from the map", () => {
    const { last, reports } = edit(drawArea());
    for (const spot of square) click(spot);
    const count = reports.length;
    for (const element of [pin(), shape()!, squares()[0]]) drag(element, at(0, 0), at(10, 10));
    expect(reports).toHaveLength(count);
    expect(map.getCenter().lng).not.toBeCloseTo(0); // the map was, as from anywhere else
    map.setView([0, 0], 2, { animate: false });
    click(at(2, 1), pin());
    expect(last().drawing?.points).toEqual([...square, at(2, 1)]);
});

// --- Dragging

test("dragging a point shows it at once and reports it once", () => {
    const { reports } = edit(area());
    const [first] = squares();
    const before = shape()!.getAttribute("d");
    press(first, square[0]);
    moveTo(at(-30, -30));
    const during = shape()!.getAttribute("d");
    expect(during).not.toBe(before);
    moveTo(at(-40, -35));
    expect(shape()!.getAttribute("d")).not.toBe(during);
    expect(reports).toHaveLength(0);
    release(at(-40, -35));
    expect(reports).toHaveLength(1);
    expect(pointsOf(reports[0])).toEqual([at(-40, -35), ...square.slice(1)]);
    expect(squares()[0]).toBe(first);
    moveTo(at(0, 0)); // let go
    expect(reports).toHaveLength(1);
});

test("a press that hardly moves changes nothing", () => {
    const { reports } = edit(area());
    for (const element of [dots()[0], squares()[0], pin(), shape()!]) {
        mouse(element, "mousedown", [100, 100], { buttons: 1 });
        mouse(document.body, "mousemove", [101, 101], { buttons: 1 });
        mouse(document.body, "mouseup", [101, 101]);
    }
    expect(reports).toHaveLength(0);
});

test("a handle keeps its place under the pointer when it is grabbed off its middle", () => {
    const { last } = edit(plain());
    drag(pin(), at(3, 0), at(13, 10));
    expect(last().pin.spot).toEqual(at(10, 10));
});

test("dragging the pin leaves an area and takes the start of a line along", () => {
    const corners = edit(area());
    drag(pin(), at(0, 0), at(5, 5));
    expect(corners.last().pin.spot).toEqual(at(5, 5));
    expect(pointsOf(corners.last())).toEqual(square);
    corners.editor.stop();

    edit(line([at(40, 0)]));
    const before = shape()!.getAttribute("d");
    press(pin(), at(0, 0));
    moveTo(at(0, 20));
    expect(shape()!.getAttribute("d")).not.toBe(before);
    release(at(0, 20));
});

test("dragging a dot adds a point there; right-clicking a square removes it", () => {
    const { last, reports } = edit(line([at(20, 0), at(40, 0)]));
    expect(dots()).toHaveLength(2);
    drag(dots()[0], at(10, 0), at(10, 15)); // between the pin and the first point
    expect(reports).toHaveLength(1);
    expect(pointsOf(last())).toEqual([at(10, 15), at(20, 0), at(40, 0)]);
    expect(squares()).toHaveLength(3);
    expect(dots()).toHaveLength(3);

    const onMenu = rs.fn();
    map.on("contextmenu", onMenu);
    const menu = mouse(squares()[1], "contextmenu", pixel(at(20, 0)), { button: 2 });
    expect(menu.defaultPrevented).toBe(true);
    expect(onMenu).not.toHaveBeenCalled();
    expect(reports).toHaveLength(2);
    expect(pointsOf(last())).toEqual([at(10, 15), at(40, 0)]);
    expect(squares()).toHaveLength(2);
});

test("an area has a dot between its last and its first corner too", () => {
    const { last } = edit(area());
    expect(dots()).toHaveLength(4);
    drag(dots()[3], at(-20, 0), at(-30, 0));
    expect(pointsOf(last())).toEqual([...square, at(-30, 0)]);
    drag(dots()[0], at(0, -20), at(0, -30));
    expect(pointsOf(last())).toEqual([square[0], at(0, -30), ...square.slice(1), at(-30, 0)]);
});

test("dragging the shape moves the pin too, and the map stays", () => {
    const { last, reports } = edit(area());
    const onClick = rs.fn();
    map.on("click", onClick);
    const center = map.getCenter();
    press(shape()!, at(10, 10));
    moveTo(at(20, 15));
    const shown = [left(pin()), top(pin()), left(squares()[0]), top(squares()[0])];
    expect(shown).toEqual([440, 280, 360, 360]);
    release(at(20, 15));
    mouse(container(), "click", pixel(at(20, 15))); // the browser's, after a drag
    expect(reports).toHaveLength(1);
    expect(last().pin.spot).toEqual(at(10, 5));
    expect(pointsOf(last())).toEqual(square.map((point) => at(point.x + 10, point.z + 5)));
    expect([left(pin()), top(pin()), left(squares()[0]), top(squares()[0])]).toEqual(shown);
    expect(map.getCenter()).toEqual(center);
    expect(onClick).not.toHaveBeenCalled();
});

test("clicks on pin, shape and handles don't reach the map, the next one beside them does", async () => {
    edit(area());
    const heard = rs.fn();
    map.on("click dblclick contextmenu", heard);
    for (const element of [pin(), shape()!, squares()[0], dots()[0]]) {
        click(at(0, 0), element);
        mouse(element, "dblclick", pixel(at(0, 0)));
    }
    mouse(pin(), "contextmenu", pixel(at(0, 0)));
    mouse(shape()!, "contextmenu", pixel(at(0, 0)));
    expect(heard).not.toHaveBeenCalled();
    expect(map.getZoom()).toBe(2);
    drag(squares()[0], square[0], at(-30, -30));
    await nextTask();
    click(at(60, 60));
    expect(heard).toHaveBeenCalledTimes(1);
});

test("dragging a circle's handle changes its radius", () => {
    const { last, reports } = edit(circle(20));
    expect(squares()).toHaveLength(1);
    expect(dots()).toHaveLength(0);
    press(squares()[0], at(20, 0));
    moveTo(at(0, 30)); // any direction counts
    expect(left(squares()[0])).toBe(520); // still east of the pin: 400 + 30 × 4
    release(at(0, 30));
    expect(reports).toHaveLength(1);
    expect(last().pin.shape).toEqual({ kind: "circle", radius: 30 });
    mouse(squares()[0], "contextmenu", pixel(at(30, 0)));
    expect(reports).toHaveLength(1);
});

test("a drag in progress isn't disturbed by an update", () => {
    const start = area();
    const { editor, reports } = edit(start);
    const [held] = squares();
    const heldShape = shape();
    press(held, square[0]);
    moveTo(at(-30, -30));
    const during = shape()!.getAttribute("d");
    editor.update(withFields(start, { color: "#4dd2ff", name: "Other" }));
    expect(squares()[0]).toBe(held);
    expect(shape()!.getAttribute("d")).toBe(during);
    moveTo(at(-40, -30));
    moveTo(at(-30, -30));
    expect(shape()!.getAttribute("d")).toBe(during);
    expect(shape()!.getAttribute("stroke")).toBe(defaultLook.color); // not before the end
    release(at(-30, -30));
    expect(reports).toHaveLength(1);
    expect(reports[0].pin.color).toBe("#4dd2ff");
    expect(reports[0].pin.name).toBe("Other");
    expect(pointsOf(reports[0])![0]).toEqual(at(-30, -30));
    expect(shape()).toBe(heldShape);
    expect(shape()!.getAttribute("stroke")).toBe("#4dd2ff");
    expect(pin().innerHTML).toContain("#4dd2ff");
});

test("an update between press and release shows without a drag", () => {
    const start = area();
    const { editor, reports } = edit(start);
    press(squares()[0], square[0]);
    editor.update(withFields(start, { color: "#4dd2ff" }));
    release(square[0]);
    expect(reports).toHaveLength(0);
    expect(shape()!.getAttribute("stroke")).toBe("#4dd2ff");
});

test("a point dragged while its shape became another one is dropped, a moved pin isn't", () => {
    const start = area();
    const other = line([at(50, 0), at(60, 0), at(70, 0), at(80, 0)]);
    const { editor, reports } = edit(start);
    press(squares()[1], square[1]);
    moveTo(at(30, -30));
    editor.update(other);
    release(at(30, -30));
    expect(reports).toHaveLength(0);
    expect(left(squares()[0])).toBe(600); // 400 + 50 × 4

    press(pin(), at(0, 0));
    moveTo(at(0, 10));
    editor.update(start);
    release(at(0, 10));
    expect(reports).toHaveLength(1);
    expect(reports[0].pin.spot).toEqual(at(0, 10));
    expect(pointsOf(reports[0])).toEqual(square);
});

test("an owner that answers later finds the change still shown", () => {
    const start = area();
    const reports: Draft[] = [];
    const editor = showDraft(map, start, { onChange: (next) => reports.push(next), onCancel: () => {} });
    stops.push(editor.stop);
    drag(squares()[0], square[0], at(-30, -30));
    const shown = shape()!.getAttribute("d");
    const elements = [pin(), shape(), ...squares(), ...dots()];
    drag(squares()[1], square[1], at(30, -30)); // builds on the first
    expect(pointsOf(reports[1])).toEqual([at(-30, -30), at(30, -30), square[2], square[3]]);
    expect(shape()!.getAttribute("d")).not.toBe(shown);
    const now = shape()!.getAttribute("d");
    editor.update(reports[1]);
    expect(shape()!.getAttribute("d")).toBe(now);
    expect([pin(), shape(), ...squares(), ...dots()]).toEqual(elements);
});

test("dragging works past the map's edge and over a map that zooms", () => {
    const { last } = edit(area());
    press(squares()[1], square[1]);
    mouse(document.body, "mousemove", [1200, -100], { buttons: 1 });
    map.setView([0, 0], 3, { animate: false });
    mouse(document.body, "mousemove", [1200, -100], { buttons: 1 });
    mouse(document.body, "mouseup", [1200, -100]);
    expect(pointsOf(last())![1]).toEqual(at(100, 50)); // 800 and 400 px from the middle, 8 px a meter
});

test("a release the window never heard of ends the drag where it was", () => {
    const { reports } = edit(area());
    press(squares()[0], square[0]);
    moveTo(at(-30, -30));
    mouse(document.body, "mousemove", pixel(at(50, 50)), { buttons: 0 });
    expect(reports).toHaveLength(1);
    expect(pointsOf(reports[0])![0]).toEqual(at(-30, -30));
    moveTo(at(60, 60));
    release(at(60, 60));
    expect(reports).toHaveLength(1);
});

test("other mouse buttons drag nothing, and the right one doesn't end a drag", () => {
    const { reports } = edit(area());
    const center = map.getCenter();
    for (const button of [1, 2]) {
        press(shape()!, at(0, 0), { button });
        moveTo(at(10, 10));
        release(at(10, 10));
    }
    expect(reports).toHaveLength(0);
    expect(map.getCenter()).toEqual(center);
    press(squares()[0], square[0]);
    moveTo(at(-30, -30));
    mouse(squares()[0], "contextmenu", pixel(at(-30, -30)), { button: 2 });
    mouse(document.body, "mouseup", pixel(at(-30, -30)), { button: 2 });
    expect(reports).toHaveLength(0);
    release(at(-30, -30));
    expect(pointsOf(reports[0])).toHaveLength(4);
});

test("the last square of an area can't be removed below three", () => {
    const { last, reports } = edit(area());
    mouse(squares()[3], "contextmenu", pixel(square[3]));
    expect(pointsOf(last())).toEqual(square.slice(0, 3));
    mouse(squares()[0], "contextmenu", pixel(square[0]));
    expect(reports).toHaveLength(1);
    expect(squares()).toHaveLength(3);
});

// --- Looks

test("the shape looks as it will be saved, and follows the form", () => {
    const start = area();
    const { editor } = edit(start);
    const look = () =>
        ["stroke", "stroke-width", "stroke-opacity", "fill", "fill-opacity"].map((name) => shape()!.getAttribute(name));
    expect(look()).toEqual(["#ff5a4d", "4", "0.9", "#ff5a4d", "0.225"]);
    const element = shape();
    const styled = withFields(start, { color: "#e5e200", width: 7, opacity: 40, filled: false });
    editor.update(styled);
    expect(shape()).toBe(element);
    expect(look().slice(0, 4)).toEqual(["#e5e200", "7", "0.4", "none"]);
    expect(pin().querySelector("path")?.getAttribute("fill")).toBe("#e5e200");
    editor.update(withFields(styled, { filled: true }));
    expect(look()[3]).toBe("#e5e200");
    editor.update(line([at(20, 0)]));
    expect(look()[3]).toBe("none"); // a line is never filled
    editor.update(chooseShape(start, null, 20));
    expect(shape()).toBeNull();
    expect(squares()).toHaveLength(0);
    expect(dots()).toHaveLength(0);
});

test("the pin is above its handles, and they are above the shape, wherever the map is", () => {
    edit(area([at(-20, -300), at(20, -20), at(0, 300)]));
    const order = (element: HTMLElement) => Number(element.style.zIndex);
    expect(pin().parentElement?.style.zIndex).toBe("665");
    for (const square of squares()) {
        expect(order(square)).toBeLessThan(order(pin()));
        for (const dot of dots()) expect(order(dot)).toBeLessThan(order(square));
    }
    for (const dot of dots()) expect(order(dot)).toBeGreaterThan(200); // Leaflet's for an SVG in a pane
});

test("the map's search can't hide the pin, its shape or its handles", () => {
    // jsdom takes the last rule that fits, whatever its selector. So ours comes last here, and that it also wins
    // when the page's comes last, as in the app, is checked below.
    const [, ours] = ["src/pages/map/index.css", "src/desktop/pins/pin-editor.css"].map((file) => {
        const style = document.createElement("style");
        style.textContent = readFileSync(file, "utf8");
        stops.push(() => style.remove());
        return document.head.appendChild(style);
    });
    edit(area());
    const elements = [pin(), shape()!, ...squares(), ...dots()];
    const other = container().appendChild(document.createElement("div"));
    for (const element of [...elements, other]) element.classList.add("not-shown"); // what the search does
    expect(getComputedStyle(other).display).toBe("none");
    const selectors = [...ours.sheet!.cssRules]
        .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.style.display === "block")
        .flatMap((rule) => rule.selectorText.split(","));
    for (const element of elements) {
        expect(getComputedStyle(element).display).toBe("block");
        // More classes than the page's `.not-shown`.
        expect(selectors.some((one) => element.matches(one) && one.split(".").length > 2)).toBe(true);
    }
});

// --- Esc and the map's popups

const escape = (target: EventTarget) => key("Escape", target, { keyCode: 27 });
const openPopup = () => {
    const marker = L.marker([10, 10]).addTo(map).bindPopup("PMC spawn").openPopup();
    expect(marker.isPopupOpen()).toBe(true);
    return marker;
};
const field = () => document.body.appendChild(document.createElement("input"));
// Leaflet listens to keys from the moment the map has the focus: before the editor does, or after.
const focusMap = () => {
    container().focus();
    return container();
};

for (const [name, before, after] of [
    ["the map focused first", focusMap, focusMap],
    ["the map focused later", () => {}, focusMap],
    ["the focus in a field", () => {}, field],
] as const) {
    test(`Esc closes an open popup and nothing else, ${name}`, () => {
        before();
        const { reports, onCancel } = edit(drawLine());
        const target = after();
        for (const given of ["the drawing", "the edit"]) {
            const marker = openPopup();
            const count = reports.length;
            escape(target);
            expect(marker.isPopupOpen()).toBe(false);
            expect(reports).toHaveLength(count);
            expect(onCancel).not.toHaveBeenCalled();
            // The next one gives up, though Leaflet still remembers the popup.
            escape(target);
            if (given === "the drawing") expect(reports).toHaveLength(count + 1);
            else expect(onCancel).toHaveBeenCalledTimes(1);
        }
    });

    test(`nor does it stop asking for a spot, ${name}`, () => {
        before();
        const onGiveUp = rs.fn<() => void>();
        stops.push(askForSpot(map, { onSpot: () => {}, onGiveUp }));
        const target = after();
        const marker = openPopup();
        escape(target);
        expect(marker.isPopupOpen()).toBe(false);
        expect(onGiveUp).not.toHaveBeenCalled();
        escape(target);
        expect(onGiveUp).toHaveBeenCalledTimes(1);
    });
}

test("Esc in a dialog leaves the map's popup open", () => {
    edit(plain());
    const marker = openPopup();
    const dialog = document.body.appendChild(document.createElement("div"));
    dialog.setAttribute("role", "dialog");
    escape(dialog);
    expect(marker.isPopupOpen()).toBe(true);
});

// --- Choosing a spot, and the end

test("asking for a spot gives the first click, Esc gives up, and both put the map back", () => {
    const onSpot = rs.fn<(spot: Spot) => void>();
    const onGiveUp = rs.fn<() => void>();
    const ask = () => {
        const stop = askForSpot(map, { onSpot, onGiveUp });
        stops.push(stop);
        expect(container().classList.contains("desktop-placing")).toBe(true);
        expect(map.doubleClickZoom.enabled()).toBe(false);
        return stop;
    };
    const expectBack = () => {
        expect(container().classList.contains("desktop-placing")).toBe(false);
        expect(map.doubleClickZoom.enabled()).toBe(true);
        expect(map.listens("click")).toBe(false);
    };
    ask();
    key("Enter");
    click(at(12, -7));
    click(at(50, 50));
    expect(onSpot.mock.calls).toEqual([[at(12, -7)]]);
    expectBack();

    const stop = ask();
    key("Escape");
    key("Escape");
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    expectBack();

    const stopAgain = ask();
    stop(); // an old one touches nothing
    expect(map.doubleClickZoom.enabled()).toBe(false);
    stopAgain();
    stopAgain();
    expectBack();
    key("Escape");
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    expect(onSpot).toHaveBeenCalledTimes(1);
});

test("a double-click zoom that was off stays off", () => {
    map.doubleClickZoom.disable();
    askForSpot(map, { onSpot: () => {}, onGiveUp: () => {} })();
    edit(drawLine()).editor.stop();
    expect(map.doubleClickZoom.enabled()).toBe(false);
});

// The listeners added to the document or its root and not removed since.
function watchDocument() {
    const heard = new Set<unknown>();
    for (const target of [document, document.documentElement]) watch(target, heard);
    return heard;
}
function watch(target: Document | HTMLElement, heard: Set<unknown>) {
    const { addEventListener, removeEventListener } = target;
    rs.spyOn(target, "addEventListener").mockImplementation((...args: Parameters<typeof addEventListener>) => {
        heard.add(args[1]);
        addEventListener.apply(target, args);
    });
    rs.spyOn(target, "removeEventListener").mockImplementation((...args: Parameters<typeof removeEventListener>) => {
        heard.delete(args[1]);
        removeEventListener.apply(target, args);
    });
}

test("stop in the middle of a drag leaves no listener and the map movable", () => {
    container().focus(); // Leaflet then listens to keys itself
    const listeners = watchDocument();
    const { editor, reports, onCancel } = edit(area());
    press(squares()[0], square[0]);
    moveTo(at(-30, -30));
    expect(listeners.size).toBeGreaterThan(1);
    editor.stop();
    editor.stop();
    expect([...listeners]).toEqual([]);
    expect(document.body.className).toBe("");
    moveTo(at(-40, -40));
    release(at(-40, -40));
    key("Escape");
    editor.update(area());
    expect(reports).toHaveLength(0);
    expect(onCancel).not.toHaveBeenCalled();
    expect([pin(), shape(), ...squares(), ...dots()].filter(Boolean)).toEqual([]);

    press(container(), at(0, 0));
    moveTo(at(10, 0));
    release(at(10, 0));
    expect(map.getCenter().lng).toBeCloseTo(-10);
});

test("stop right after a drag, or while drawing, leaves nothing either", () => {
    container().focus(); // Leaflet then listens to keys itself
    const listeners = watchDocument();
    const dragged = edit(area());
    drag(squares()[0], square[0], at(-30, -30));
    dragged.editor.stop();
    expect([...listeners]).toEqual([]);

    const drawing = edit(drawLine());
    click(at(10, 0));
    mouse(container(), "mousemove", pixel(at(20, 0)));
    drawing.editor.stop();
    expect([...listeners]).toEqual([]);
    expect(container().classList.contains("desktop-placing")).toBe(false);
    expect(map.doubleClickZoom.enabled()).toBe(true);
    for (const type of ["click", "mousemove", "move"]) expect(map.listens(type)).toBe(false);
    expect(trail()).toBeNull();
});

test("the owner may stop from inside a report, and after the map is gone", () => {
    const editor: PinEditor = showDraft(map, drawLine(), { onChange: () => editor.stop(), onCancel: () => {} });
    click(at(10, 5));
    expect(pin()).toBeUndefined();
    expect(container().classList.contains("desktop-placing")).toBe(false);

    const { editor: late } = edit(drawLine());
    const other = L.map(document.createElement("div"));
    map.remove();
    expect(() => late.stop()).not.toThrow();
    map = other; // for afterEach
});

import { describe, expect, test } from "@rstest/core";

import {
    addPoint,
    canFinish,
    canSave,
    cancelDrawing,
    chooseShape,
    copyDraft,
    drawAgain,
    editDraft,
    finishDrawing,
    insertPoint,
    movePin,
    moveAll,
    movePoint,
    newDraft,
    pinToSave,
    removePoint,
    setRadius,
    takePointBack,
    withFields,
} from "./draft";
import { defaultLook, type Draft, type OwnPin, type Spot } from "./types";

const at = (x: number, z: number): Spot => ({ x, z });
const start = () => newDraft("a", "customs", at(1, 2), null);

// A draft with a finished shape, built only through the public functions.
function withArea(points: Spot[]): Draft {
    let draft = chooseShape(start(), "area", 20);
    for (const point of points) draft = addPoint(draft, point);
    return finishDrawing(draft);
}
const triangle = [at(0, 0), at(10, 0), at(0, 10)];

describe("draft", () => {
    test("a copy keeps the look and takes its shape along to its place", () => {
        const original: OwnPin = {
            ...pinToSave(withFields(withArea(triangle), { name: "Cache", icon: "run", group: "Loose Loot" })),
            color: "#57d26a",
            width: 7,
            opacity: 40,
            filled: false,
            floor: "Basement",
        };
        const copy = copyDraft(original, "b", at(101, 202), null);
        expect(copy.isNew).toBe(true);
        expect(copy.drawing).toBeNull();
        expect(copy.pin).toEqual({
            ...original,
            id: "b",
            floor: null,
            spot: at(101, 202),
            shape: { kind: "area", points: [at(100, 200), at(110, 200), at(100, 210)] },
        });
        expect(original.spot).toEqual(at(1, 2));
    });

    test("a copy of a circle keeps its radius", () => {
        const original = pinToSave(chooseShape(start(), "circle", 25));
        expect(copyDraft(original, "b", at(50, 50), "Basement").pin).toMatchObject({
            spot: at(50, 50),
            floor: "Basement",
            shape: { kind: "circle", radius: 25 },
        });
    });

    test("a new pin has the default look and no shape", () => {
        const draft = newDraft("a", "customs", at(1, 2), "Basement");
        expect(draft.isNew).toBe(true);
        expect(draft.drawing).toBeNull();
        expect(draft.pin).toEqual({
            id: "a",
            map: "customs",
            name: "",
            spot: at(1, 2),
            floor: "Basement",
            ...defaultLook,
        });
    });

    test("editing a pin starts from it, with nothing kept", () => {
        const pin: OwnPin = { ...start().pin, name: "Stash", shape: { kind: "circle", radius: 5 } };
        const draft = editDraft(pin);
        expect(draft.isNew).toBe(false);
        expect(draft.pin).toEqual(pin);
        expect(draft.kept).toEqual({ line: [], area: [], radius: null });
    });

    test("fields change, and the same values give the same draft", () => {
        const draft = start();
        expect(withFields(draft, { name: "", width: 4 })).toBe(draft);
        const changed = withFields(draft, { name: "Door", group: "Spawns", width: 7 });
        expect(changed.pin).toMatchObject({ name: "Door", group: "Spawns", width: 7, color: "#ff5a4d" });
        expect(draft.pin.name).toBe("");
    });

    test("a line or an area without points starts a drawing, a circle is there at once", () => {
        const line = chooseShape(start(), "line", 20);
        expect(line.pin.shape).toBeNull();
        expect(line.drawing).toEqual({ kind: "line", points: [], before: null });
        expect(chooseShape(start(), "area", 20).drawing?.kind).toBe("area");
        const circle = chooseShape(start(), "circle", 20);
        expect(circle.pin.shape).toEqual({ kind: "circle", radius: 20 });
        expect(circle.drawing).toBeNull();
    });

    test("going from area to line and back brings the area back", () => {
        const draft = withArea(triangle);
        const line = chooseShape(draft, "line", 20);
        expect(line.pin.shape).toBeNull();
        expect(line.drawing?.kind).toBe("line");
        const back = chooseShape(line, "area", 20);
        expect(back.pin.shape).toEqual({ kind: "area", points: triangle });
        expect(back.drawing).toBeNull();
    });

    test("an area changed before leaving comes back as changed", () => {
        let draft = movePoint(withArea(triangle), 0, at(5, 5));
        draft = chooseShape(chooseShape(draft, "circle", 20), "area", 20);
        expect(draft.pin.shape).toEqual({ kind: "area", points: [at(5, 5), at(10, 0), at(0, 10)] });
    });

    test("a circle keeps its radius while another kind is chosen", () => {
        let draft = setRadius(chooseShape(start(), "circle", 20), 33);
        draft = chooseShape(chooseShape(draft, null, 20), "circle", 20);
        expect(draft.pin.shape).toEqual({ kind: "circle", radius: 33 });
    });

    test("choosing the same kind, or none without a shape, changes nothing", () => {
        const draft = start();
        expect(chooseShape(draft, null, 20)).toBe(draft);
        const circle = chooseShape(draft, "circle", 20);
        expect(chooseShape(circle, "circle", 99)).toBe(circle);
        const drawing = chooseShape(draft, "line", 20);
        expect(chooseShape(drawing, "line", 20)).toBe(drawing);
    });

    test("None takes the shape off, and choosing the kind again brings it back", () => {
        const draft = withArea(triangle);
        const none = chooseShape(draft, null, 20);
        expect(none.pin.shape).toBeNull();
        expect(none.drawing).toBeNull();
        expect(chooseShape(none, "area", 20).pin.shape).toEqual(draft.pin.shape);
    });

    test("choosing another kind in the middle of a drawing drops the unfinished points", () => {
        const area = withArea(triangle);
        let draft = addPoint(drawAgain(area), at(1, 1));
        draft = chooseShape(draft, "line", 20);
        expect(draft.drawing).toMatchObject({ kind: "line", points: [] });
        const back = chooseShape(draft, "area", 20);
        expect(back.pin.shape).toEqual(area.pin.shape);
        expect(back.drawing).toBeNull();
        expect(chooseShape(drawAgain(area), "circle", 20).pin.shape).toEqual({ kind: "circle", radius: 20 });
    });

    test("a drawing with too few points can't be finished or saved", () => {
        let line = chooseShape(start(), "line", 20);
        expect(canFinish(line)).toBe(false);
        expect(canSave(line)).toBe(false);
        expect(finishDrawing(line)).toBe(line);
        line = addPoint(line, at(3, 3));
        expect(canFinish(line)).toBe(true);
        expect(canSave(line)).toBe(true);

        let area = chooseShape(start(), "area", 20);
        area = addPoint(addPoint(area, at(0, 0)), at(1, 0));
        expect(canFinish(area)).toBe(false);
        expect(canSave(area)).toBe(false);
        expect(finishDrawing(area)).toBe(area);
        expect(canSave(start())).toBe(true);
    });

    test("finishing makes the points the shape", () => {
        const line = finishDrawing(addPoint(chooseShape(start(), "line", 20), at(3, 3)));
        expect(line.drawing).toBeNull();
        expect(line.pin.shape).toEqual({ kind: "line", points: [at(3, 3)] });
    });

    test("giving up a drawing brings the shape before back", () => {
        const area = withArea(triangle);
        const again = addPoint(drawAgain(area), at(7, 7));
        expect(again.pin.shape).toBeNull();
        expect(again.drawing).toEqual({ kind: "area", points: [at(7, 7)], before: area.pin.shape });
        expect(cancelDrawing(again).pin.shape).toEqual(area.pin.shape);
        expect(cancelDrawing(again).drawing).toBeNull();
        expect(cancelDrawing(area)).toBe(area);
        // a first drawing leaves nothing behind
        expect(cancelDrawing(chooseShape(start(), "line", 20)).pin.shape).toBeNull();
    });

    test("giving up a drawing started from a circle brings the circle back", () => {
        const circle = chooseShape(start(), "circle", 12);
        const line = chooseShape(circle, "line", 20);
        expect(cancelDrawing(line).pin.shape).toEqual({ kind: "circle", radius: 12 });
    });

    test("drawing again does nothing for a circle or without a shape", () => {
        const none = start();
        expect(drawAgain(none)).toBe(none);
        const circle = chooseShape(none, "circle", 20);
        expect(drawAgain(circle)).toBe(circle);
        const empty = chooseShape(none, "line", 20);
        expect(drawAgain(empty)).toBe(empty);
    });

    test("taking back the only point leaves an empty drawing", () => {
        const draft = addPoint(chooseShape(start(), "line", 20), at(3, 3));
        const empty = takePointBack(draft);
        expect(empty.drawing).toMatchObject({ kind: "line", points: [] });
        expect(takePointBack(empty)).toBe(empty);
        expect(addPoint(start(), at(1, 1)).drawing).toBeNull();
    });

    test("moving the pin moves a circle, the start of a line, and not an area", () => {
        const circle = movePin(chooseShape(start(), "circle", 20), at(8, 9));
        expect(circle.pin.spot).toEqual(at(8, 9));
        expect(circle.pin.shape).toEqual({ kind: "circle", radius: 20 });

        const area = withArea(triangle);
        expect(movePin(area, at(8, 9)).pin.shape).toEqual(area.pin.shape);

        const line = finishDrawing(addPoint(chooseShape(start(), "line", 20), at(3, 3)));
        expect(movePin(line, at(8, 9)).pin.shape).toEqual({ kind: "line", points: [at(3, 3)] });
        expect(movePin(line, line.pin.spot)).toBe(line);
    });

    test("moving all moves every point by the same", () => {
        const draft = moveAll(withArea(triangle), at(5, -1));
        expect(draft.pin.spot).toEqual(at(6, 1));
        expect(draft.pin.shape).toEqual({ kind: "area", points: [at(5, -1), at(15, -1), at(5, 9)] });
        const circle = moveAll(chooseShape(start(), "circle", 20), at(1, 1));
        expect(circle.pin.shape).toEqual({ kind: "circle", radius: 20 });
    });

    test("moving all also moves a drawing and what is kept", () => {
        const area = withArea(triangle);
        const drawing = moveAll(addPoint(chooseShape(area, "line", 20), at(2, 2)), at(1, 1));
        expect(drawing.drawing?.points).toEqual([at(3, 3)]);
        expect(chooseShape(drawing, "area", 20).pin.shape).toEqual({
            kind: "area",
            points: [at(1, 1), at(11, 1), at(1, 11)],
        });
    });

    test("a point can be moved, and a wrong index changes nothing", () => {
        const area = withArea(triangle);
        expect(movePoint(area, 1, at(4, 4)).pin.shape).toEqual({
            kind: "area",
            points: [at(0, 0), at(4, 4), at(0, 10)],
        });
        expect(movePoint(area, 3, at(4, 4))).toBe(area);
        expect(movePoint(area, -1, at(4, 4))).toBe(area);
        expect(movePoint(start(), 0, at(4, 4)).pin.shape).toBeNull();
    });

    test("a point goes in before the index, also at the end", () => {
        const area = withArea(triangle);
        expect((insertPoint(area, 1, at(5, 0)).pin.shape as { points: Spot[] }).points).toEqual([
            at(0, 0),
            at(5, 0),
            at(10, 0),
            at(0, 10),
        ]);
        expect((insertPoint(area, 3, at(0, 5)).pin.shape as { points: Spot[] }).points).toEqual([
            ...triangle,
            at(0, 5),
        ]);
        expect(insertPoint(area, 4, at(0, 5))).toBe(area);
    });

    test("the last needed point can't be removed", () => {
        let area = withArea(triangle);
        expect(removePoint(area, 0)).toBe(area);
        area = insertPoint(area, 3, at(0, 5));
        expect((removePoint(area, 3).pin.shape as { points: Spot[] }).points).toEqual(triangle);

        const line = finishDrawing(addPoint(chooseShape(start(), "line", 20), at(3, 3)));
        expect(removePoint(line, 0)).toBe(line);
    });

    test("the radius is at least 1 and to the decimeter", () => {
        const circle = chooseShape(start(), "circle", 20);
        expect((setRadius(circle, 0.2).pin.shape as { radius: number }).radius).toBe(1);
        expect((setRadius(circle, 12.34).pin.shape as { radius: number }).radius).toBe(12.3);
        expect(setRadius(circle, 20)).toBe(circle);
        const none = start();
        expect(setRadius(none, 5)).toBe(none);
    });

    test("saving trims the name, and an empty one becomes Pin", () => {
        expect(pinToSave(withFields(start(), { name: "  Door  " })).name).toBe("Door");
        expect(pinToSave(withFields(start(), { name: "   " })).name).toBe("Pin");
        expect(pinToSave(start()).name).toBe("Pin");
    });

    test("saving in the middle of a drawing with enough points keeps it", () => {
        let draft = chooseShape(start(), "area", 20);
        for (const point of triangle) draft = addPoint(draft, point);
        expect(draft.drawing).not.toBeNull();
        expect(pinToSave(draft).shape).toEqual({ kind: "area", points: triangle });
    });

    test("no draft is changed by the functions", () => {
        const draft = withArea(triangle);
        const frozen = JSON.parse(JSON.stringify(draft)) as Draft;
        const deepFreeze = <T>(value: T): T => {
            if (value && typeof value === "object") {
                Object.values(value).forEach(deepFreeze);
                Object.freeze(value);
            }
            return value;
        };
        deepFreeze(draft);
        let next = moveAll(draft, at(1, 1));
        next = insertPoint(movePoint(addPoint(drawAgain(next), at(1, 1)), 0, at(2, 2)), 0, at(3, 3));
        next = chooseShape(takePointBack(next), "circle", 5);
        pinToSave(next);
        expect(draft).toEqual(frozen);
    });

    test("choosing another shape keeps a drawing with enough points, finished or not", () => {
        const corners = [
            { x: 0, z: 0 },
            { x: 9, z: 0 },
            { x: 9, z: 9 },
        ];
        const start = newDraft("p", "customs", { x: 5, z: 5 }, null);
        const drawn = corners.reduce(addPoint, chooseShape(start, "area", 20));
        for (const kind of ["line", "circle", null] as const) {
            expect(chooseShape(chooseShape(drawn, kind, 20), "area", 20).pin.shape).toEqual({
                kind: "area",
                points: corners,
            });
        }
        const other = corners.map(({ x, z }) => ({ x: x + 100, z }));
        const again = other.reduce(addPoint, drawAgain(finishDrawing(drawn)));
        expect(chooseShape(chooseShape(again, "circle", 20), "area", 20).pin.shape).toEqual({
            kind: "area",
            points: other,
        });
    });

    test("a shape put away moves along with the pin", () => {
        const points = [
            { x: 0, z: 0 },
            { x: 9, z: 0 },
            { x: 9, z: 9 },
        ];
        for (const kind of ["line", "area"] as const) {
            const pin = { ...newDraft("p", "customs", { x: 5, z: 5 }, null).pin, shape: { kind, points } };
            const moved = moveAll(chooseShape(editDraft(pin), "circle", 20), { x: 1, z: 2 });
            expect(chooseShape(moved, kind, 20).pin.shape).toEqual({
                kind,
                points: points.map(({ x, z }) => ({ x: x + 1, z: z + 2 })),
            });
        }
    });
});

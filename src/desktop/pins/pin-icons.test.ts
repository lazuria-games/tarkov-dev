import { readdirSync } from "node:fs";

import { expect, test } from "@rstest/core";

import { DEFAULT_ICON, isPinIcon, PIN_ICONS, pinHtml } from "./pin-icons";

const icons = PIN_ICONS.flatMap((section) => section.icons);

test("every icon of the map can be chosen, once", () => {
    const files = readdirSync("public/maps/interactive")
        .filter((file) => file.endsWith(".png") && !file.startsWith("player-position"))
        .map((file) => file.replace(".png", ""));
    expect(icons.flatMap((icon) => ("image" in icon ? [icon.id] : [])).sort()).toEqual(files.sort());
    expect(new Set(icons.map((icon) => icon.id)).size).toBe(icons.length);
    expect(new Set(icons.map((icon) => icon.name)).size).toBe(icons.length);
});

test("an unknown icon is drawn as the default one", () => {
    expect(isPinIcon(DEFAULT_ICON)).toBe(true);
    expect(isPinIcon("constructor")).toBe(false);
    expect(pinHtml({ icon: "gone", color: "#ff5a4d" })).toBe(pinHtml({ icon: DEFAULT_ICON, color: "#ff5a4d" }));
});

test("a sign takes the pin's color, an icon of the map only its ring", () => {
    expect(pinHtml({ icon: "flag", color: "#4dd2ff" }).split("#4dd2ff")).toHaveLength(3);
    const scav = pinHtml({ icon: "spawn_scav", color: "#4dd2ff" });
    expect(scav).toContain("/maps/interactive/spawn_scav.png");
    expect(scav.split("#4dd2ff")).toHaveLength(2);
});

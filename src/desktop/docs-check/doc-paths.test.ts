import { existsSync, readdirSync, readFileSync } from "node:fs";

import { expect, test } from "@rstest/core";

import { docPaths } from "./doc-paths";

// The Companion's docs: CLAUDE.md and every Markdown file under docs/companion/. Tests run from the
// repo root.
function docFiles(): string[] {
    const files = existsSync("CLAUDE.md") ? ["CLAUDE.md"] : [];
    const walk = (dir: string) => {
        if (!existsSync(dir)) {
            return;
        }
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const path = `${dir}/${entry.name}`;
            if (entry.isDirectory()) {
                walk(path);
            } else if (entry.name.endsWith(".md")) {
                files.push(path);
            }
        }
    };
    walk("docs/companion");
    return files;
}

test("the check reads the docs' entry points", () => {
    expect(docFiles()).toEqual(expect.arrayContaining(["CLAUDE.md", "docs/companion/README.md"]));
});

test("every path the docs name exists", () => {
    const missing = docFiles().flatMap((file) =>
        docPaths(readFileSync(file, "utf8"))
            .filter((path) => !existsSync(path))
            .map((path) => `${file}: ${path}`),
    );
    expect(missing).toEqual([]);
});

test("takes backticked repo paths", () => {
    expect(docPaths("See `src/desktop/store.ts` and `src-tauri/src/lib.rs`.")).toEqual([
        "src/desktop/store.ts",
        "src-tauri/src/lib.rs",
    ]);
});

test("takes root files and the other repo folders", () => {
    expect(
        docPaths(
            "`package.json` `docs/companion/` `scripts/update-props.mjs` `public/maps` `rsbuild.desktop.config.ts`",
        ),
    ).toEqual([
        "package.json",
        "docs/companion/",
        "scripts/update-props.mjs",
        "public/maps",
        "rsbuild.desktop.config.ts",
    ]);
});

test("cuts a :suffix", () => {
    expect(docPaths("`src/desktop/persistence.ts:FILE_VERSION` `src/desktop/store.ts:12`")).toEqual([
        "src/desktop/persistence.ts",
        "src/desktop/store.ts",
    ]);
});

test("skips patterns, placeholders and Windows paths", () => {
    expect(
        docPaths("`src/desktop/*.ts` `src/desktop/<slice>/types.ts` `%APPDATA%\\dev.lazuria.tarkov-companion`"),
    ).toEqual([]);
});

test("ignores backticked text that is not a path", () => {
    expect(docPaths("`pve` `pnpm test` `version: 7` `progress.json` `srcfoo/bar`")).toEqual([]);
});

test("reads paths inside fenced blocks, one per token", () => {
    expect(docPaths("```\nsrc/desktop/\n  fir/   (FIR list)\nsrc-tauri/src/lib.rs\n```")).toEqual([
        "src/desktop/",
        "src-tauri/src/lib.rs",
    ]);
});

test("returns each path once", () => {
    expect(docPaths("`src/desktop/store.ts` and again `src/desktop/store.ts`")).toEqual(["src/desktop/store.ts"]);
});

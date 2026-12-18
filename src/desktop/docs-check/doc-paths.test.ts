import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";

import { expect, test } from "@rstest/core";

import { docLinks, docPaths, isRepoPath } from "./doc-paths";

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

// What git has or could take, so a page counts before it is committed and an ignored file doesn't.
function repoFiles(): Set<string> {
    const list = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
        encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024,
    });
    return new Set(list.split("\0").filter((file) => file !== "" && existsSync(file)));
}

test("the check reads the docs' entry points", () => {
    expect(docFiles()).toEqual(expect.arrayContaining(["CLAUDE.md", "docs/companion/README.md"]));
});

test("every path the docs name exists", () => {
    const files = repoFiles();
    const missing = docFiles().flatMap((file) =>
        docPaths(readFileSync(file, "utf8"))
            .filter((path) => !isRepoPath(path, files))
            .map((path) => `${file}: ${path}`),
    );
    expect(missing).toEqual([]);
});

test("every page the docs link exists", () => {
    const files = repoFiles();
    const missing = docFiles().flatMap((file) =>
        docLinks(readFileSync(file, "utf8"))
            .map((link) => posix.join(posix.dirname(file), link))
            .filter((path) => !isRepoPath(path, files))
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

test("reads paths inside ~~~ fences", () => {
    expect(docPaths("~~~\nsrc/desktop/store.ts\n~~~")).toEqual(["src/desktop/store.ts"]);
});

test("a fence ends only at one at least as long", () => {
    expect(docPaths("````\n```\nsrc/desktop/store.ts\n```\n````\n`src/desktop/index.tsx`")).toEqual([
        "src/desktop/store.ts",
        "src/desktop/index.tsx",
    ]);
});

test("cuts punctuation after a path in a fenced block", () => {
    expect(docPaths("```\nsrc/desktop/store.ts, src/desktop/index.tsx.\n```")).toEqual([
        "src/desktop/store.ts",
        "src/desktop/index.tsx",
    ]);
});

test("takes relative links, without their anchor", () => {
    expect(docLinks("[a](overview.md) [b](../README.md#contents) [c](overview.md)")).toEqual([
        "overview.md",
        "../README.md",
    ]);
});

test("skips web links, anchors and links in code", () => {
    expect(docLinks("[a](https://tarkov.dev) [b](#rules) `[c](x.md)`\n```\n[d](y.md)\n```")).toEqual([]);
});

test("a path exists only with its exact case", () => {
    const files = new Set(["src/desktop/store.ts"]);
    expect(isRepoPath("src/desktop/store.ts", files)).toBe(true);
    expect(isRepoPath("src/desktop/", files)).toBe(true);
    expect(isRepoPath("src/desktop/Store.ts", files)).toBe(false);
    expect(isRepoPath("src/desk", files)).toBe(false);
});

test("takes the path of a command", () => {
    expect(docPaths("Run `pnpm test src/desktop/fir`.")).toEqual(["src/desktop/fir"]);
});

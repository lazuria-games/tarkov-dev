// Reads what a Markdown text of the Companion's docs (CLAUDE.md and docs/companion/) points at, so a
// test can check that it still exists:
// - repo paths: a word of an inline code span or of a fenced block that starts with a repo
//   folder or is one of the root files. Patterns and placeholders (*, <, >, %) are skipped, and a
//   ":suffix" (function name, line) is cut;
// - relative links to other pages, without their anchor.

const ROOT_FOLDERS = ["src/", "src-tauri/", "docs/", "scripts/", "public/"];

const ROOT_FILES = new Set([
    "package.json",
    "pnpm-lock.yaml",
    ".gitignore",
    "CLAUDE.md",
    "README.md",
    "rsbuild.config.ts",
    "rsbuild.desktop.config.ts",
    "rstest.config.ts",
    "tsconfig.json",
]);

function asRepoPath(candidate: string): string | undefined {
    if (/[*<>%]/.test(candidate)) {
        return undefined;
    }
    const path = candidate.split(":")[0];
    if (ROOT_FILES.has(path) || ROOT_FOLDERS.some((folder) => path.startsWith(folder))) {
        return path;
    }
    return undefined;
}

type Line = { text: string; inFence: boolean };

// A fence ends at a line of its own character only, at least as long as the one that opened it.
function contentLines(markdown: string): Line[] {
    const lines: Line[] = [];
    let fence: string | null = null;
    for (const text of markdown.split(/\r?\n/)) {
        const marker = /^\s*(`{3,}|~{3,})(.*)$/.exec(text);
        if (fence === null && marker) {
            fence = marker[1];
        } else if (fence !== null && marker?.[1].startsWith(fence) && marker[2].trim() === "") {
            fence = null;
        } else {
            lines.push({ text, inFence: fence !== null });
        }
    }
    return lines;
}

const CODE_SPAN = /`([^`]+)`/g;

function candidates({ text, inFence }: Line): string[] {
    const code = inFence ? [text] : [...text.matchAll(CODE_SPAN)].map((match) => match[1]);
    return code.flatMap((part) => part.split(/\s+/)).map((word) => word.replace(/[,;.)]+$/, ""));
}

export function docPaths(markdown: string): string[] {
    const paths = contentLines(markdown)
        .flatMap(candidates)
        .map(asRepoPath)
        .filter((path) => path !== undefined);
    return [...new Set(paths)];
}

export function docLinks(markdown: string): string[] {
    const targets = contentLines(markdown)
        .filter((line) => !line.inFence)
        .flatMap((line) => [...line.text.replace(CODE_SPAN, "").matchAll(/\]\(([^)\s]+)\)/g)])
        .map((match) => match[1])
        .filter((target) => !/^[a-z]+:/i.test(target))
        .map((target) => target.split("#")[0])
        .filter((target) => target !== "");
    return [...new Set(targets)];
}

// True for a listed file, or a folder that holds one. The case counts, as it does on GitHub: the disk
// of a Windows PC would also find a path typed with the wrong one.
export function isRepoPath(path: string, files: ReadonlySet<string>): boolean {
    if (files.has(path)) {
        return true;
    }
    const folder = path.endsWith("/") ? path : `${path}/`;
    return [...files].some((file) => file.startsWith(folder));
}

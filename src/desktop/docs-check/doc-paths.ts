// Pulls the repo paths out of a Markdown text, so a test can check that every file or folder the
// Companion's docs name (CLAUDE.md and docs/companion/) still exists. A path is an inline code span,
// or a word on a line of a fenced block, that starts with a repo folder or is one of the root files.
// Patterns and placeholders (*, <, >, %) are skipped, and a ":suffix" (function name, line) is cut.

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

function candidates(markdown: string): string[] {
    const found: string[] = [];
    let inFence = false;
    for (const line of markdown.split(/\r?\n/)) {
        if (line.trimStart().startsWith("```")) {
            inFence = !inFence;
            continue;
        }
        if (inFence) {
            found.push(...line.split(/\s+/).filter(Boolean));
        } else {
            for (const match of line.matchAll(/`([^`]+)`/g)) {
                found.push(match[1].trim());
            }
        }
    }
    return found;
}

export function docPaths(markdown: string): string[] {
    const paths: string[] = [];
    for (const candidate of candidates(markdown)) {
        const path = asRepoPath(candidate);
        if (path !== undefined && !paths.includes(path)) {
            paths.push(path);
        }
    }
    return paths;
}

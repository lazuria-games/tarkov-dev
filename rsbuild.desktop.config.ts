import { mergeRsbuildConfig } from "@rsbuild/core";
import baseConfig from "./rsbuild.config";

// Build config for the desktop companion app (Tauri). It reuses the website's config
// and only swaps the entry, the output folder and the dev server port.
export default mergeRsbuildConfig(baseConfig, {
    source: {
        entry: {
            index: "./src/desktop/index.tsx",
        },
    },
    output: {
        distPath: {
            root: "build-desktop",
        },
    },
    server: {
        port: 1420,
        strictPort: true,
    },
});

import { useEffect, useRef } from "react";
import { useSelector } from "react-redux";

import { closeWindow, onClosing } from "../game-files/tauri-bridge";
import { type DesktopSettings, savePersisted } from "../persistence";
import type { DesktopRootState } from "../store";

type Props = {
    // False until progress.json was read, and for good when it could not be.
    canSave: boolean;
    settings: DesktopSettings;
    onSaved: () => void;
    onFailed: (error: unknown) => void;
};

// How long to wait after the last change before writing progress.json.
const SAVE_DELAY_MS = 500;

// Changes without a pause between them, as while typing, don't put the write off for longer than this.
const MAX_WAIT_MS = 2000;

// Writes progress.json shortly after the last change, once it has been read, and before the app closes. A component of its
// own, showing nothing, so that a letter typed in a note doesn't render the whole app.
export default function ProgressSaver({ canSave, settings, onSaved, onFailed }: Props): null {
    const tracker = useSelector((root: DesktopRootState) => root.tracker.data);
    const fir = useSelector((root: DesktopRootState) => root.fir.data);
    const views = useSelector((root: DesktopRootState) => root.views.data);
    const notebook = useSelector((root: DesktopRootState) => root.notebook.data);
    const pins = useSelector((root: DesktopRootState) => root.pins.data);
    const loaded = useSelector(
        ({ tracker, fir, views, notebook, pins }: DesktopRootState) =>
            tracker.loaded && fir.loaded && views.loaded && notebook.loaded && pins.loaded,
    );
    // The app's callbacks are new on every render; that must not put the save off again.
    const callbacksRef = useRef({ onSaved, onFailed });
    callbacksRef.current = { onSaved, onFailed };

    // When the first change not written yet was made; null when there is none.
    const firstChangeRef = useRef<number | null>(null);
    // Writes that change without waiting any longer.
    const writeRef = useRef<(() => Promise<void>) | null>(null);

    useEffect(() => {
        if (!canSave || !loaded) {
            return;
        }
        const now = Date.now();
        firstChangeRef.current ??= now;
        const delay = Math.min(SAVE_DELAY_MS, Math.max(0, firstChangeRef.current + MAX_WAIT_MS - now));
        const write = () => {
            clearTimeout(timer);
            firstChangeRef.current = null;
            writeRef.current = null;
            const { notes, photos } = notebook;
            return savePersisted({ settings, tracker, fir, views, notes, photos, pins })
                .then(() => callbacksRef.current.onSaved())
                .catch((error) => {
                    writeRef.current ??= write; // closing the app tries once more
                    callbacksRef.current.onFailed(error);
                });
        };
        const timer = setTimeout(write, delay);
        writeRef.current = write;
        return () => clearTimeout(timer);
    }, [canSave, loaded, settings, tracker, fir, views, notebook, pins]);

    useEffect(() => {
        const listening = onClosing(async () => {
            await writeRef.current?.();
            await closeWindow();
        });
        // Without it the window closes by itself after its wait.
        listening.catch((error) => console.error("The app can't tell when its window closes:", error));
        return () => void listening.then((stop) => stop()).catch(() => {});
    }, []);

    return null;
}

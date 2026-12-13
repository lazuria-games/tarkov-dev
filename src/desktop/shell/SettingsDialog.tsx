import { type ChangeEvent, type ReactNode, useState, useSyncExternalStore } from "react";
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    TextField,
    Typography,
} from "@mui/material";

import { parseHideoutViewerProgress } from "../fir/import";
import type { BuiltLevels } from "../fir/types";
import { DEFAULT_LOGS_DIR, type DesktopSettings, type PersistedFile } from "../persistence";
import { parseQuestViewerProgress } from "../tracker/import";
import { FACTIONS, type Faction, type ImportedProgress } from "../tracker/types";
import { errorMessage } from "./error-text";
import { missingText, type PickedProgress, readPickedFile } from "./progress-transfer";

type Progress = Pick<PersistedFile, "tracker" | "fir" | "notes" | "photos">;

type Props = {
    open: boolean;
    settings: DesktopSettings;
    // Where the game saves screenshots by default; "" when unknown.
    defaultScreenshotsDir: string;
    faction: Faction;
    // What the app holds now: Replace wipes it, so the prompt counts it. The prompt asks again after
    // each change, so that the app needn't render for every note and photo.
    current: () => Progress;
    // Calls the listener after every change of it, until the returned function is called.
    subscribe: (listener: () => void) => () => void;
    // False when progress.json could not be read: then nothing is saved over it.
    canSave: boolean;
    // False while the app starts: what it still reads would undo a Replace, and its cleaning of old
    // photo files would delete the photos just brought in.
    canReplace: boolean;
    onClose: () => void;
    onSave: (settings: DesktopSettings, faction: Faction) => void;
    onImport: (progress: ImportedProgress) => void;
    onImportHideout: (progress: { built: BuiltLevels; owned: Record<string, number> }) => void;
    // Resolves to the path of the saved file and how many photos had no file.
    onExport: () => Promise<{ path: string; missing: number }>;
    // Called only after the current progress was exported as a backup. Rejects, with the progress
    // untouched, when the photos can't be brought in.
    onReplaceProgress: (picked: PickedProgress) => Promise<void>;
    // Shown after the import part.
    children?: ReactNode;
};

type Message = { text: string; error: boolean };

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const positive = (values: Record<string, number>) => Object.values(values).filter((value) => value > 0).length;

function progressSummary({ tracker, fir, notes, photos }: Progress): string {
    return [
        count(tracker.events.length, "log event"),
        count(Object.keys(tracker.marks).length, "quest mark"),
        count(tracker.ticked.length, "ticked objective"),
        count(Object.keys(tracker.pinOverrides).length, "pin change"),
        count(positive(fir.built), "built hideout station"),
        count(positive(fir.owned), "owned count"),
        count(tracker.tracked.length, "tracked quest"),
        count(tracker.groups.labels.length, "quest group"),
        count(fir.categories.labels.length, "item category", "item categories"),
        count(Object.keys(notes).length, "note"),
        count(photos.length, "photo"),
    ].join(", ");
}

function CurrentSummary({ current, subscribe }: Pick<Props, "current" | "subscribe">) {
    return useSyncExternalStore(subscribe, () => progressSummary(current()));
}

// What to know of the photos of the file before replacing with it.
function photosText({ archive, missing }: PickedProgress): string {
    if (!archive) {
        return " A .json file brings no photos.";
    }
    if (missing === 0) {
        return "";
    }
    return ` ${missing} of its photos ${missing === 1 ? "is" : "are"} not in the file.`;
}

function MessageLine({ message }: { message: Message | null }) {
    if (!message) {
        return null;
    }
    return (
        <Typography variant="body2" sx={{ mt: 1 }} color={message.error ? "error" : "text.secondary"} role="status">
            {message.text}
        </Typography>
    );
}

export default function SettingsDialog({
    open,
    settings,
    defaultScreenshotsDir,
    faction,
    current,
    subscribe,
    canSave,
    canReplace,
    onClose,
    onSave,
    onImport,
    onImportHideout,
    onExport,
    onReplaceProgress,
    children,
}: Props) {
    // The parent mounts the dialog only while it is open, so these start from the saved values.
    const [logsDir, setLogsDir] = useState(settings.logsDir);
    const [screenshotsDir, setScreenshotsDir] = useState(settings.screenshotsDir ?? defaultScreenshotsDir);
    const [chosenFaction, setChosenFaction] = useState<Faction>(faction);
    const [importMessage, setImportMessage] = useState<Message | null>(null);
    const [hideoutMessage, setHideoutMessage] = useState<Message | null>(null);
    const [exportMessage, setExportMessage] = useState<Message | null>(null);
    const [progressMessage, setProgressMessage] = useState<Message | null>(null);
    // A progress file that was read and waits for the player to confirm the replacement.
    const [pending, setPending] = useState<PickedProgress | null>(null);
    // With hundreds of photos each of these takes a while: one at a time.
    const [busy, setBusy] = useState<"exporting" | "reading" | "replacing" | null>(null);
    // Nothing else goes on meanwhile: what it changed would be lost, and a closed dialog couldn't say
    // how it ended.
    const replacing = busy === "replacing";

    const trimmed = logsDir.trim();
    // A blank folder, or the default one, is saved as null: "use the default".
    const trimmedShots = screenshotsDir.trim();
    const savedShots = trimmedShots === "" || trimmedShots === defaultScreenshotsDir ? null : trimmedShots;

    const importHideoutFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) {
            return;
        }
        try {
            const progress = parseHideoutViewerProgress(await file.text());
            onImportHideout(progress);
            setHideoutMessage({
                text: `Imported hideout progress: ${Object.keys(progress.built).length} stations built.`,
                error: false,
            });
        } catch (error) {
            setHideoutMessage({ text: errorMessage(error), error: true });
        }
    };

    const exportClicked = async () => {
        setBusy("exporting");
        setExportMessage({ text: "Exporting…", error: false });
        try {
            const { path, missing } = await onExport();
            setExportMessage({ text: `Saved to ${path}.${missingText(missing)}`, error: false });
        } catch (error) {
            setExportMessage({ text: `Export failed: ${errorMessage(error)}`, error: true });
        } finally {
            setBusy(null);
        }
    };

    const importProgressFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) {
            return;
        }
        // The file picked before is no longer the one to replace with, whatever this one is.
        setPending(null);
        setBusy("reading");
        setProgressMessage({ text: "Reading the file…", error: false });
        try {
            // Nothing changes yet: the player confirms the replacement first.
            setPending(await readPickedFile(file));
            setProgressMessage(null);
        } catch (error) {
            setProgressMessage({ text: errorMessage(error), error: true });
        } finally {
            setBusy(null);
        }
    };

    // Each step only after the one before worked, so the progress goes last, when its photos and the
    // backup are there.
    const replace = async (picked: PickedProgress): Promise<Message> => {
        let backup: { path: string; missing: number };
        try {
            backup = await onExport();
        } catch (error) {
            return { text: `Backup export failed, nothing was replaced: ${errorMessage(error)}`, error: true };
        }
        try {
            await onReplaceProgress(picked);
        } catch (error) {
            return {
                text: `The photos could not be brought in, nothing was replaced: ${errorMessage(error)}`,
                error: true,
            };
        }
        const { settings: newSettings, tracker } = picked.file;
        // Save writes these fields, so they follow the replaced settings.
        setLogsDir(newSettings.logsDir);
        setScreenshotsDir(newSettings.screenshotsDir ?? defaultScreenshotsDir);
        setChosenFaction(tracker.faction);
        setPending(null);
        return {
            text: canSave
                ? `Replaced. Your previous progress is in ${backup.path}.${missingText(backup.missing)}`
                : "Replaced, but not saved: progress.json could not be read. The original progress.json was left untouched.",
            error: !canSave,
        };
    };

    const replaceClicked = async (picked: PickedProgress) => {
        setBusy("replacing");
        setProgressMessage({ text: "Replacing…", error: false });
        setProgressMessage(await replace(picked));
        setBusy(null);
    };

    const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) {
            return;
        }
        try {
            const progress = parseQuestViewerProgress(await file.text());
            onImport(progress);
            setImportMessage({ text: `Imported ${progress.done.length} done quests from ${file.name}.`, error: false });
        } catch (error) {
            setImportMessage({ text: errorMessage(error), error: true });
        }
    };

    return (
        <Dialog open={open} onClose={replacing ? undefined : onClose} fullWidth maxWidth="sm">
            <DialogTitle>Settings</DialogTitle>
            <DialogContent>
                <TextField
                    label="Game logs folder"
                    value={logsDir}
                    onChange={(event) => setLogsDir(event.target.value)}
                    fullWidth
                    margin="dense"
                    helperText="The app only reads this folder; it never changes anything in it."
                />
                <TextField
                    label="Screenshots folder"
                    value={screenshotsDir}
                    onChange={(event) => setScreenshotsDir(event.target.value)}
                    fullWidth
                    margin="dense"
                    helperText="The app only reads file names in this folder; it never changes anything in it."
                />
                <TextField
                    select
                    label="Faction"
                    value={chosenFaction}
                    onChange={(event) => setChosenFaction(event.target.value as Faction)}
                    margin="dense"
                    sx={{ minWidth: 160 }}
                >
                    {FACTIONS.map((option) => (
                        <MenuItem key={option} value={option}>
                            {option}
                        </MenuItem>
                    ))}
                </TextField>
                <div style={{ marginTop: 16 }}>
                    <Button component="label" variant="outlined" disabled={replacing}>
                        Import Quest Viewer progress…
                        <input
                            type="file"
                            accept=".json,application/json"
                            hidden
                            disabled={replacing}
                            onChange={importFile}
                        />
                    </Button>
                    <MessageLine message={importMessage} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <Button component="label" variant="outlined" disabled={replacing}>
                        Import Hideout Viewer progress…
                        <input
                            type="file"
                            accept=".json,application/json"
                            hidden
                            disabled={replacing}
                            onChange={importHideoutFile}
                        />
                    </Button>
                    <MessageLine message={hideoutMessage} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <Button variant="outlined" disabled={busy !== null} onClick={exportClicked}>
                        Export progress
                    </Button>
                    <MessageLine message={exportMessage} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <Button component="label" variant="outlined" disabled={busy !== null}>
                        Import progress file…
                        <input
                            type="file"
                            accept=".zip,.json"
                            hidden
                            disabled={busy !== null}
                            onChange={importProgressFile}
                        />
                    </Button>
                    <MessageLine message={progressMessage} />
                    {pending && (
                        <div role="status">
                            <Typography variant="body2" sx={{ mt: 1 }}>
                                {`Replace all progress with this file? It has ${progressSummary(pending.file)}.${photosText(pending)} Your current progress (`}
                                <CurrentSummary current={current} subscribe={subscribe} />) is exported to Downloads
                                first.
                                {!canReplace && " The app is still starting: wait a moment to replace."}
                                {canReplace &&
                                    !canSave &&
                                    " progress.json could not be read when the app started, so the replaced progress is not saved: it lasts until the app closes."}
                            </Typography>
                            <Button
                                variant="contained"
                                color="warning"
                                disabled={!canReplace || busy !== null}
                                onClick={() => replaceClicked(pending)}
                            >
                                Replace
                            </Button>{" "}
                            <Button disabled={replacing} onClick={() => setPending(null)}>
                                Keep current
                            </Button>
                        </div>
                    )}
                </div>
                {children}
            </DialogContent>
            <DialogActions>
                <Button
                    onClick={() => {
                        setLogsDir(DEFAULT_LOGS_DIR);
                        setScreenshotsDir(defaultScreenshotsDir);
                    }}
                >
                    Reset to default
                </Button>
                <Button disabled={replacing} onClick={onClose}>
                    Cancel
                </Button>
                <Button
                    variant="contained"
                    disabled={trimmed === "" || replacing}
                    onClick={() => onSave({ logsDir: trimmed, screenshotsDir: savedShots }, chosenFaction)}
                >
                    Save
                </Button>
            </DialogActions>
        </Dialog>
    );
}

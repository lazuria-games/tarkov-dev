import { type ChangeEvent, useState } from "react";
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
import { DEFAULT_LOGS_DIR, type DesktopSettings, type PersistedFile, parseProgressFile } from "../persistence";
import { parseQuestViewerProgress } from "../tracker/import";
import { FACTIONS, type Faction, type ImportedProgress } from "../tracker/types";

type Props = {
    open: boolean;
    settings: DesktopSettings;
    // Where the game saves screenshots by default; "" when unknown.
    defaultScreenshotsDir: string;
    faction: Faction;
    // What the app holds now: Replace wipes it, so the prompt counts it.
    current: Pick<PersistedFile, "tracker" | "fir">;
    // False when progress.json could not be read: then nothing is saved over it.
    canSave: boolean;
    onClose: () => void;
    onSave: (settings: DesktopSettings, faction: Faction) => void;
    onImport: (progress: ImportedProgress) => void;
    onImportHideout: (progress: { built: BuiltLevels; owned: Record<string, number> }) => void;
    // Resolves to the path of the saved file.
    onExport: () => Promise<string>;
    // Called only after the current progress was exported as a backup.
    onReplaceProgress: (file: PersistedFile) => void;
};

type Message = { text: string; error: boolean };

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const positive = (values: Record<string, number>) => Object.values(values).filter((value) => value > 0).length;

function progressSummary({ tracker, fir }: Pick<PersistedFile, "tracker" | "fir">): string {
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
    ].join(", ");
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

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
    canSave,
    onClose,
    onSave,
    onImport,
    onImportHideout,
    onExport,
    onReplaceProgress,
}: Props) {
    // The parent mounts the dialog only while it is open, so these start from the saved values.
    const [logsDir, setLogsDir] = useState(settings.logsDir);
    const [screenshotsDir, setScreenshotsDir] = useState(settings.screenshotsDir ?? defaultScreenshotsDir);
    const [chosenFaction, setChosenFaction] = useState<Faction>(faction);
    const [importMessage, setImportMessage] = useState<Message | null>(null);
    const [hideoutMessage, setHideoutMessage] = useState<Message | null>(null);
    const [exportMessage, setExportMessage] = useState<Message | null>(null);
    const [progressMessage, setProgressMessage] = useState<Message | null>(null);
    // A parsed progress file waiting for the player to confirm the replacement.
    const [pendingFile, setPendingFile] = useState<PersistedFile | null>(null);
    const [replacing, setReplacing] = useState(false);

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
            setHideoutMessage({ text: errorText(error), error: true });
        }
    };

    const exportClicked = async () => {
        try {
            const path = await onExport();
            setExportMessage({ text: `Saved to ${path}.`, error: false });
        } catch (error) {
            setExportMessage({ text: `Export failed: ${errorText(error)}`, error: true });
        }
    };

    const importProgressFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) {
            return;
        }
        try {
            // Nothing changes yet: the player confirms the replacement first.
            setPendingFile(parseProgressFile(await file.text()));
            setProgressMessage(null);
        } catch (error) {
            setPendingFile(null);
            setProgressMessage({ text: errorText(error), error: true });
        }
    };

    const replaceClicked = async (file: PersistedFile) => {
        setReplacing(true);
        try {
            const backup = await onExport();
            onReplaceProgress(file);
            // Save writes these fields, so they follow the replaced settings.
            setLogsDir(file.settings.logsDir);
            setScreenshotsDir(file.settings.screenshotsDir ?? defaultScreenshotsDir);
            setChosenFaction(file.tracker.faction);
            setPendingFile(null);
            setProgressMessage({
                text: canSave
                    ? `Replaced. Your previous progress is in ${backup}.`
                    : "Replaced, but not saved: progress.json could not be read. The original progress.json was left untouched.",
                error: !canSave,
            });
        } catch (error) {
            setProgressMessage({
                text: `Backup export failed, nothing was replaced: ${errorText(error)}`,
                error: true,
            });
        } finally {
            setReplacing(false);
        }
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
            setImportMessage({ text: error instanceof Error ? error.message : String(error), error: true });
        }
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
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
                    <Button component="label" variant="outlined">
                        Import Quest Viewer progress…
                        <input type="file" accept=".json,application/json" hidden onChange={importFile} />
                    </Button>
                    <MessageLine message={importMessage} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <Button component="label" variant="outlined">
                        Import Hideout Viewer progress…
                        <input type="file" accept=".json,application/json" hidden onChange={importHideoutFile} />
                    </Button>
                    <MessageLine message={hideoutMessage} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <Button variant="outlined" onClick={exportClicked}>
                        Export progress
                    </Button>
                    <MessageLine message={exportMessage} />
                </div>
                <div style={{ marginTop: 16 }}>
                    <Button component="label" variant="outlined">
                        Import progress file…
                        <input type="file" accept=".json,application/json" hidden onChange={importProgressFile} />
                    </Button>
                    <MessageLine message={progressMessage} />
                    {pendingFile && (
                        <div role="status">
                            <Typography variant="body2" sx={{ mt: 1 }}>
                                {`Replace all progress with this file? It has ${progressSummary(pendingFile)}. Your current progress (${progressSummary(current)}) is exported to Downloads first.`}
                                {!canSave &&
                                    " progress.json could not be read when the app started, so the replaced progress is not saved: it lasts until the app closes."}
                            </Typography>
                            <Button
                                variant="contained"
                                color="warning"
                                disabled={replacing}
                                onClick={() => replaceClicked(pendingFile)}
                            >
                                Replace
                            </Button>{" "}
                            <Button onClick={() => setPendingFile(null)}>Keep current</Button>
                        </div>
                    )}
                </div>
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
                <Button onClick={onClose}>Cancel</Button>
                <Button
                    variant="contained"
                    disabled={trimmed === ""}
                    onClick={() => onSave({ logsDir: trimmed, screenshotsDir: savedShots }, chosenFaction)}
                >
                    Save
                </Button>
            </DialogActions>
        </Dialog>
    );
}

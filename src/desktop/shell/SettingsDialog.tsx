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

import { DEFAULT_LOGS_DIR, type DesktopSettings } from "../persistence";
import { parseQuestViewerProgress } from "../tracker/import";
import { FACTIONS, type Faction, type ImportedProgress } from "../tracker/types";

type Props = {
    open: boolean;
    settings: DesktopSettings;
    faction: Faction;
    onClose: () => void;
    onSave: (settings: DesktopSettings, faction: Faction) => void;
    onImport: (progress: ImportedProgress) => void;
};

export default function SettingsDialog({ open, settings, faction, onClose, onSave, onImport }: Props) {
    // The parent mounts the dialog only while it is open, so these start from the saved values.
    const [logsDir, setLogsDir] = useState(settings.logsDir);
    const [chosenFaction, setChosenFaction] = useState<Faction>(faction);
    const [importMessage, setImportMessage] = useState<{ text: string; error: boolean } | null>(null);

    const trimmed = logsDir.trim();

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
                    {importMessage && (
                        <Typography
                            variant="body2"
                            sx={{ mt: 1 }}
                            color={importMessage.error ? "error" : "text.secondary"}
                            role="status"
                        >
                            {importMessage.text}
                        </Typography>
                    )}
                </div>
            </DialogContent>
            <DialogActions>
                <Button onClick={() => setLogsDir(DEFAULT_LOGS_DIR)}>Reset to default</Button>
                <Button onClick={onClose}>Cancel</Button>
                <Button
                    variant="contained"
                    disabled={trimmed === ""}
                    onClick={() => onSave({ logsDir: trimmed }, chosenFaction)}
                >
                    Save
                </Button>
            </DialogActions>
        </Dialog>
    );
}

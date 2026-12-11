import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";

import { DEFAULT_LOGS_DIR, type DesktopSettings } from "../persistence";

type Props = {
    open: boolean;
    settings: DesktopSettings;
    onClose: () => void;
    onSave: (settings: DesktopSettings) => void;
};

export default function SettingsDialog({ open, settings, onClose, onSave }: Props) {
    // The parent mounts the dialog only while it is open, so this starts from the saved value.
    const [logsDir, setLogsDir] = useState(settings.logsDir);

    const trimmed = logsDir.trim();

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
            </DialogContent>
            <DialogActions>
                <Button onClick={() => setLogsDir(DEFAULT_LOGS_DIR)}>Reset to default</Button>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="contained" disabled={trimmed === ""} onClick={() => onSave({ logsDir: trimmed })}>
                    Save
                </Button>
            </DialogActions>
        </Dialog>
    );
}

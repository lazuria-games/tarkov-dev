import { Snackbar } from "@mui/material";
import type { ReactNode } from "react";
import { useDispatch, useSelector } from "react-redux";

import { failureForgotten, photoRestored, removedForgotten } from "../notebook/notebookSlice";
import type { DesktopDispatch, DesktopRootState } from "../store";
import "./photos.css";

const MESSAGE_MS = 6000;

function Message({ text, action, onGone }: { text: string; action?: ReactNode; onGone: () => void }) {
    return (
        <Snackbar
            open
            className="desktop-photo-message"
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            autoHideDuration={MESSAGE_MS}
            // The player is back in the game by then: the time must run there too.
            disableWindowBlurListener
            onClose={(_event, reason) => {
                if (reason !== "clickaway") onGone();
            }}
            message={text}
            action={action}
        />
    );
}

// "Photo removed" with Undo, for the photo last removed anywhere in the app, and why a photo wasn't
// added when its place no longer shows. One at a time: a failure waits until the Undo has gone.
export default function PhotoMessages() {
    const dispatch = useDispatch<DesktopDispatch>();
    const removed = useSelector((root: DesktopRootState) => root.notebook.removed);
    const failure = useSelector((root: DesktopRootState) => root.notebook.failure);
    // By their keys, a message that replaces another starts the time again.
    if (removed) {
        return (
            <Message
                key={removed.id}
                text="Photo removed"
                action={
                    <button type="button" className="desktop-photo-undo" onClick={() => dispatch(photoRestored())}>
                        Undo
                    </button>
                }
                onGone={() => dispatch(removedForgotten())}
            />
        );
    }
    return failure === null ? null : (
        <Message key={failure} text={`Photo not added: ${failure}`} onGone={() => dispatch(failureForgotten())} />
    );
}

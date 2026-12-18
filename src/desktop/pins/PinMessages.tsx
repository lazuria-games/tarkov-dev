import { Snackbar } from "@mui/material";
import { useDispatch, useSelector } from "react-redux";

import type { DesktopDispatch, DesktopRootState } from "../store";
import { pinRestored, removedPinForgotten } from "./pinsSlice";
import "../photos/photos.css"; // looks like "Photo removed"
import "./pin-form.css";

const MESSAGE_MS = 6000;

// "Pin deleted" with Undo, for the pin last deleted.
export default function PinMessages() {
    const dispatch = useDispatch<DesktopDispatch>();
    const removed = useSelector((root: DesktopRootState) => root.pins.removed);
    if (!removed) {
        return null;
    }
    return (
        <Snackbar
            key={removed.id} // another pin starts the time again
            open
            className="desktop-photo-message desktop-pin-message"
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            autoHideDuration={MESSAGE_MS}
            // The player is back in the game by then: the time must run there too.
            disableWindowBlurListener
            onClose={(_event, reason) => {
                if (reason !== "clickaway") dispatch(removedPinForgotten());
            }}
            message="Pin deleted"
            action={
                <button type="button" className="desktop-photo-undo" onClick={() => dispatch(pinRestored())}>
                    Undo
                </button>
            }
        />
    );
}

import { type MouseEvent, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { TextField } from "@mui/material";
import { ErrorBoundary } from "react-error-boundary";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

import { openLink } from "../shell/open-link";
import { isWebAddress } from "../shell/web-address";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { noteSet } from "./notebookSlice";
import "./notes.css";

// Web addresses only; anything else becomes "" and shows as plain text.
const urlTransform = (url: string) => (isWebAddress(url) ? url : "");

const components: Components = {
    a({ href, children }) {
        if (!href) {
            return <span>{children}</span>;
        }
        // The window must not navigate, and a middle click must not open a window of the app's own;
        // the system browser opens it. Other buttons (right click) do nothing extra.
        const open = (event: MouseEvent<HTMLAnchorElement>) => {
            event.preventDefault();
            void openLink(href);
        };
        return (
            <a href={href} onClick={open} onAuxClick={(event) => event.button === 1 && open(event)}>
                {children}
            </a>
        );
    },
    img({ src, alt }) {
        if (!src || typeof src !== "string") {
            return <span>{alt}</span>;
        }
        return <img src={src} alt={alt ?? ""} referrerPolicy="no-referrer" />;
    },
};

export default function NotesBox({ questId }: { questId: string }) {
    const dispatch = useDispatch<DesktopDispatch>();
    const note = useSelector((root: DesktopRootState) => root.notebook.data.notes[questId]);
    // While editing the box keeps its own text: the store drops a blank note, and a box that lost
    // what was typed (spaces included), or closed between letters, would be unusable.
    const [draft, setDraft] = useState<string | null>(null);
    // What the store holds because of this box's own typing. A different note means the progress was
    // replaced meanwhile; a blank draft is stored as no note, which is not a change from outside.
    const sentRef = useRef<string | undefined>(undefined);
    if (draft !== null && note !== sentRef.current) {
        setDraft(null);
    }

    const edit = (text: string) => {
        sentRef.current = text.trim() === "" ? undefined : text;
        setDraft(text);
    };

    if (draft !== null) {
        return (
            <div className="desktop-notes">
                <TextField
                    multiline
                    fullWidth
                    size="small"
                    autoFocus
                    value={draft}
                    onChange={(event) => {
                        edit(event.target.value);
                        dispatch(noteSet({ questId, text: event.target.value }));
                    }}
                    slotProps={{ htmlInput: { "aria-label": "Notes" } }}
                />
                <button type="button" className="desktop-notes-button" onClick={() => setDraft(null)}>
                    Done
                </button>
            </div>
        );
    }

    if (!note) {
        return (
            <div className="desktop-notes">
                <button type="button" className="desktop-notes-button" onClick={() => edit("")}>
                    Add note
                </button>
            </div>
        );
    }

    return (
        <div className="desktop-notes">
            <h4 className="desktop-notes-title">Notes</h4>
            <div className="desktop-notes-text">
                {/* Thousands of nested quotes are too much for it: the note must stay within reach. */}
                <ErrorBoundary fallback={<p>{note}</p>} resetKeys={[note]}>
                    <Markdown remarkPlugins={[remarkGfm]} urlTransform={urlTransform} components={components}>
                        {note}
                    </Markdown>
                </ErrorBoundary>
            </div>
            <button type="button" className="desktop-notes-button" onClick={() => edit(note)}>
                Edit
            </button>
        </div>
    );
}

import { type ClipboardEvent, type KeyboardEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSelector, useStore } from "react-redux";

import { photoFailed, photoRemoved } from "../notebook/notebookSlice";
import type { Photo, PhotoPlace } from "../notebook/types";
import { errorMessage } from "../shell/error-text";
import type { DesktopRootState } from "../store";
import { addPhoto, readClipboard } from "./add-photo";
import { photoSource } from "./photo-source";
import PhotoViewer from "./PhotoViewer";
import "./photos.css";

const FIELD_LABEL = "Paste an image or its address";

// The map's full screen shows nothing but the map.
const inFullScreen = () => Boolean(document.fullscreenElement);
function onFullScreen(listener: () => void) {
    document.addEventListener("fullscreenchange", listener);
    return () => document.removeEventListener("fullscreenchange", listener);
}

type Props = {
    place?: PhotoPlace; // without it nothing can be added
    placeName: string;
    photos: Photo[];
};

type ThumbnailProps = {
    photo: Photo;
    name: string;
    canOpen: boolean;
    onOpen: () => void;
    onRemove: () => void;
};

function Thumbnail({ photo, name, canOpen, onOpen, onRemove }: ThumbnailProps) {
    // The photo itself, not a yes or no: an import, which may bring the file, lists new ones.
    const [failed, setFailed] = useState<Photo | null>(null);
    const missing = failed === photo;
    return (
        <div className="desktop-photo">
            {missing ? (
                <div className="desktop-photo-box">Photo not found</div>
            ) : (
                <button
                    type="button"
                    className="desktop-photo-open"
                    aria-label={name}
                    aria-disabled={!canOpen}
                    title={canOpen ? undefined : "Leave full screen to see it large"}
                    onClick={canOpen ? onOpen : undefined}
                >
                    <img
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        src={photoSource(photo)}
                        onError={() => setFailed(photo)}
                    />
                </button>
            )}
            {photo.onlineOnly && <span className="desktop-photo-online">online only</span>}
            <button
                type="button"
                className="desktop-photo-remove"
                aria-label="Remove photo"
                title="Remove photo"
                onClick={(event) => {
                    // By the second click of a double click the next photo is under the pointer.
                    if (event.detail <= 1) onRemove();
                }}
                onKeyDown={(event) => {
                    // The focus moves to the next photo: a key held down would remove that one too.
                    if (event.repeat && event.key === "Enter") event.preventDefault();
                }}
            >
                ✕
            </button>
        </div>
    );
}

// The photos of a place and "+ Photo". The button, the field and the list are siblings: the
// wrapping row they are put in can hold more, such as an objective's text before the button.
export default function PhotoStrip({ place, placeName, photos }: Props) {
    const store = useStore<DesktopRootState>();
    const canAdd = useSelector((root: DesktopRootState) => root.notebook.canAddPhotos);
    const loaded = useSelector((root: DesktopRootState) => root.notebook.loaded);
    const offReason = loaded ? "The app is still starting." : "Photos are off: progress.json could not be read.";
    const buttonRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const mountedRef = useRef(false);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [adding, setAdding] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [viewedId, setViewedId] = useState<string | null>(null);
    // There the large view would be unseen and still keep the focus to itself.
    const fullScreen = useSyncExternalStore(onFullScreen, inFullScreen);
    if (fullScreen && viewedId !== null) {
        setViewedId(null);
    }

    const setField = (isOpen: boolean) => {
        setOpen(isOpen);
        setText("");
        setError(null);
    };

    // Resolves to false when the photo could not be added.
    const add = async (source: Blob | string, addedAt: number): Promise<boolean> => {
        if (!place) {
            return false;
        }
        setError(null);
        setAdding((count) => count + 1);
        try {
            await addPhoto(source, place, placeName, store, addedAt);
            return true;
        } catch (problem) {
            if (mountedRef.current) {
                setError(errorMessage(problem));
            } else {
                store.dispatch(photoFailed(errorMessage(problem)));
            }
            return false;
        } finally {
            setAdding((count) => count - 1);
        }
    };

    const remove = (photo: Photo, index: number) => {
        // Before its button goes, which would leave the focus nowhere.
        const crosses = listRef.current?.querySelectorAll<HTMLElement>(".desktop-photo-remove") ?? [];
        (crosses[index + 1] ?? crosses[index - 1] ?? buttonRef.current)?.focus();
        store.dispatch(photoRemoved(photo.id));
    };

    const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = readClipboard(event.clipboardData);
        if (!pasted) {
            return;
        }
        event.preventDefault();
        setText("");
        const now = Date.now();
        const sources = "images" in pasted ? pasted.images : [pasted.address];
        sources.forEach((source, index) => void add(source, now + index)); // their times keep their order
    };

    const addTyped = async () => {
        const typed = text.trim();
        if (typed === "") {
            return;
        }
        setText("");
        if (!(await add(typed, Date.now()))) {
            setText((current) => current || typed); // to put right
        }
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.preventDefault();
            void addTyped();
        } else if (event.key === "Escape") {
            event.stopPropagation(); // the map would close its popup
            setField(false);
            buttonRef.current?.focus();
        }
    };

    return (
        <>
            {place && (
                <button
                    ref={buttonRef}
                    type="button"
                    className="desktop-photo-add"
                    aria-expanded={open}
                    disabled={!canAdd}
                    title={canAdd ? undefined : offReason}
                    onClick={() => setField(!open)}
                >
                    + Photo
                </button>
            )}
            {/* A photo can fail after the field was closed: its reason still shows. */}
            {(open || error !== null) && (
                <div className="desktop-photo-field">
                    {open && (
                        <input
                            type="text"
                            autoFocus
                            placeholder={FIELD_LABEL}
                            aria-label={FIELD_LABEL}
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            onPaste={onPaste}
                            onKeyDown={onKeyDown}
                        />
                    )}
                    {error !== null && (
                        <div role="alert" className="desktop-photo-error">
                            {error}
                        </div>
                    )}
                </div>
            )}
            {photos.length + adding > 0 && (
                <div ref={listRef} className="desktop-photo-list">
                    {photos.map((photo, index) => (
                        <Thumbnail
                            key={photo.id}
                            photo={photo}
                            name={`Photo ${index + 1} of ${photos.length}: ${placeName}`}
                            canOpen={!fullScreen}
                            onOpen={() => setViewedId(photo.id)}
                            onRemove={() => remove(photo, index)}
                        />
                    ))}
                    {Array.from({ length: adding }, (_, index) => (
                        <div key={index} className="desktop-photo-box">
                            Adding…
                        </div>
                    ))}
                </div>
            )}
            {viewedId !== null && photos.length > 0 && (
                <PhotoViewer photos={photos} startId={viewedId} onClose={() => setViewedId(null)} />
            )}
        </>
    );
}

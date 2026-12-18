import { type KeyboardEvent, useState } from "react";
import { Dialog } from "@mui/material";

import type { Photo } from "../notebook/types";
import { photoSource } from "./photo-source";
import "./photos.css";

type Props = {
    photos: Photo[];
    startId: string;
    onClose: () => void;
};

function LargePhoto({ photo, name }: { photo: Photo; name: string }) {
    const [missing, setMissing] = useState(false);
    return missing ? (
        <div className="desktop-photo-missing">Photo not found</div>
    ) : (
        <img
            className="desktop-photo-large"
            alt={name}
            referrerPolicy="no-referrer"
            src={photoSource(photo)}
            onError={() => setMissing(true)}
        />
    );
}

// The photos of one place, large, over the whole app.
export default function PhotoViewer({ photos, startId, onClose }: Props) {
    const [shownId, setShownId] = useState(startId);
    const index = Math.max(
        0,
        photos.findIndex((photo) => photo.id === shownId),
    );
    const photo = photos[index];
    const several = photos.length > 1;
    const name = `Photo ${index + 1} of ${photos.length}: ${photo.placeName}`;
    // After the last comes the first again.
    const go = (step: number) => setShownId(photos[(index + step + photos.length) % photos.length].id);

    const onKeyDown = (event: KeyboardEvent) => {
        // React passes a dialog's events on to what rendered it: a popup of the map, a quest row.
        event.stopPropagation();
        if (several && event.key === "ArrowLeft") go(-1);
        if (several && event.key === "ArrowRight") go(1);
    };

    return (
        <Dialog
            open
            className="desktop-photo-viewer"
            maxWidth={false}
            slotProps={{ paper: { "aria-label": name } }}
            onClose={(event) => {
                // The second click of a double click on a thumbnail lands here.
                if ((event as MouseEvent).detail > 1) return;
                onClose();
            }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={onKeyDown}
        >
            <LargePhoto key={photo.id} photo={photo} name={name} />
            {several && (
                <>
                    <button
                        type="button"
                        className="desktop-photo-step desktop-photo-previous"
                        aria-label="Previous photo"
                        onClick={() => go(-1)}
                    >
                        ‹
                    </button>
                    <button
                        type="button"
                        className="desktop-photo-step desktop-photo-next"
                        aria-label="Next photo"
                        onClick={() => go(1)}
                    >
                        ›
                    </button>
                </>
            )}
        </Dialog>
    );
}

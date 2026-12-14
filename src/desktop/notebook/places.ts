import { createSelector } from "@reduxjs/toolkit";

import { baseMapKey } from "../quests/quest-maps";
import type { Position } from "../quests/quest-pins";
import type { DesktopRootState } from "../store";
import type { Photo, PhotoPlace } from "./types";

// How far apart on each axis, in meters, two positions can be and still be one pin. The variants of
// a map put the same pin up to 5 cm apart; different pins of one kind are farther, but for a few
// containers less than 1 cm apart, which look like one pin anyway.
export const SAME_SPOT = 0.05;

// 10.05 - 10 is a little over 0.05 in floating point.
const FLOAT_ERROR = 1e-6;

export const sameSpot = (a: Position, b: Position): boolean =>
    Math.abs(a.x - b.x) <= SAME_SPOT + FLOAT_ERROR &&
    Math.abs(a.y - b.y) <= SAME_SPOT + FLOAT_ERROR &&
    Math.abs(a.z - b.z) <= SAME_SPOT + FLOAT_ERROR;

// All that tells places apart, except the position: that one is only ever close, never equal.
function groupKey(place: PhotoPlace): string {
    switch (place.kind) {
        case "quest":
            return `quest:${place.questId}`;
        case "objective":
            return `objective:${place.objectiveId}`;
        case "objectivePin":
            return `objectivePin:${place.objectiveId}:${baseMapKey(place.map)}`;
        case "pin":
            return `pin:${place.pin}:${baseMapKey(place.map)}`;
        case "ownPin":
            return `ownPin:${place.pinId}`;
    }
}

// Of two places of one group.
const sameInGroup = (a: PhotoPlace, b: PhotoPlace): boolean =>
    "position" in a && "position" in b ? sameSpot(a.position, b.position) : true;

export const samePlace = (a: PhotoPlace, b: PhotoPlace): boolean => groupKey(a) === groupKey(b) && sameInGroup(a, b);

// The order photos are kept and shown in. Photos pasted together can share their time; the id then
// decides, so that a photo brought back by Undo lands where it was.
export const byAddedAt = (a: Photo, b: Photo): number =>
    a.addedAt - b.addedAt || (a.id < b.id ? -1 : Number(a.id > b.id));

// Photos by all of their place but the position, so that looking one of thousands of pins up is
// cheap. Read it with pinPhotos, which compares the positions.
export function photosByPlace(photos: Photo[]): Map<string, Photo[]> {
    const result = new Map<string, Photo[]>();
    for (const photo of photos) {
        const key = groupKey(photo.place);
        const group = result.get(key);
        if (group) {
            group.push(photo);
        } else {
            result.set(key, [photo]);
        }
    }
    return result;
}

// One constant, so that a place without photos doesn't look like a new list each time.
const NO_PHOTOS: Photo[] = [];

// An objective shows its own photos and those of each of its pins.
export function objectivePhotos(photos: Photo[], objectiveId: string): Photo[] {
    return photos.filter(
        ({ place }) =>
            (place.kind === "objective" || place.kind === "objectivePin") && place.objectiveId === objectiveId,
    );
}

// A pin shows its own photos and its objective's, but not those of the objective's other pins.
export function pinPhotos(byPlace: Map<string, Photo[]>, place: PhotoPlace): Photo[] {
    const own = byPlace.get(groupKey(place))?.filter((photo) => sameInGroup(photo.place, place)) ?? NO_PHOTOS;
    const shared =
        place.kind === "objectivePin"
            ? (byPlace.get(groupKey({ kind: "objective", objectiveId: place.objectiveId })) ?? NO_PHOTOS)
            : NO_PHOTOS;
    return own.length + shared.length === 0 ? NO_PHOTOS : [...own, ...shared].sort(byAddedAt);
}

export const selectPhotosByPlace = createSelector(
    [(root: DesktopRootState) => root.notebook.data.photos],
    photosByPlace,
);

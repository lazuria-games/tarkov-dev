import { useMemo, useState } from "react";
import { useSelector } from "react-redux";

import { type LostMap, lostPhotos, type LostQuest } from "../notebook/lost-places";
import { samePlace } from "../notebook/places";
import type { Photo } from "../notebook/types";
import PhotoStrip from "../photos/PhotoStrip";
import { baseMapKey } from "../quests/quest-maps";
import type { DesktopRootState } from "../store";
import Section from "./Section";

type NamedMap = LostMap & { name: string };

type LostPlace = { title: string; photos: Photo[] };

// The photos of each place together, by title: an order that removing a photo doesn't change.
function lostPlaces(photos: Photo[], maps: NamedMap[]): LostPlace[] {
    const groups: Photo[][] = [];
    for (const photo of photos) {
        const group = groups.find(([first]) => samePlace(first.place, photo.place));
        if (group) {
            group.push(photo);
        } else {
            groups.push([photo]);
        }
    }
    return groups
        .map((group) => ({ title: titleOf(group[0], maps), photos: group }))
        .sort((a, b) => a.title.localeCompare(b.title));
}

// The name the place had; a pin's alone says little, so its map goes first.
function titleOf({ place, placeName }: Photo, maps: NamedMap[]): string {
    const name = placeName || "Unknown place";
    if (!("map" in place)) {
        return name;
    }
    const key = baseMapKey(place.map);
    return `${maps.find((map) => map.normalizedName === key)?.name ?? key} · ${name}`;
}

// Photos whose quest, objective or pin the game's data no longer has, or whose own pin was deleted, to
// look at or remove.
export default function LostPhotos() {
    const photos = useSelector((root: DesktopRootState) => root.notebook.data.photos);
    // As they came, not as the pages filter them: a quest that is only hidden isn't gone.
    const quests = useSelector((root: DesktopRootState) => root.quests.data.tasks) as LostQuest[];
    const maps = useSelector((root: DesktopRootState) => root.maps.data.maps) as NamedMap[];
    const pins = useSelector((root: DesktopRootState) => (root.pins.loaded ? root.pins.data : null));
    const ownPinIds = useMemo(() => pins && new Set(pins.map((pin) => pin.id)), [pins]);
    const lost = useMemo(() => lostPhotos(photos, { quests, maps, ownPinIds }), [photos, quests, maps, ownPinIds]);
    const [collapsed, setCollapsed] = useState(true);
    if (lost.length === 0) {
        return null;
    }
    return (
        <Section
            title={`Photos without a place (${lost.length})`}
            count=""
            collapsed={collapsed}
            onToggle={() => setCollapsed(!collapsed)}
        >
            {lostPlaces(lost, maps).map((place) => (
                // Not by a photo: removing that one would make the strip anew, and the focus be lost.
                <div key={JSON.stringify(place.photos[0].place)}>
                    <div className="desktop-lost-place">{place.title}</div>
                    <PhotoStrip placeName={place.title} photos={place.photos} />
                </div>
            ))}
        </Section>
    );
}

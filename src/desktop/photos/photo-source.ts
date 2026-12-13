import { photoUrl } from "../game-files/tauri-bridge";
import type { Photo } from "../notebook/types";

// What an <img> of a photo shows: its file, or the site it can't be copied from.
export const photoSource = (photo: Photo): string =>
    photo.onlineOnly && photo.address ? photo.address : photoUrl(photo.id);

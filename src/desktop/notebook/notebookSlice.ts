import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

import { pinSaved } from "../pins/pinsSlice";
import { byAddedAt } from "./places";
import { emptyNotebook, type Notebook, type Photo } from "./types";

export type NotebookSliceState = {
    data: Notebook;
    // False until the progress file was read; nothing is saved before that.
    loaded: boolean;
    // False until the files no progress lists were deleted: a photo added before could go with them.
    // Stays false when the progress could not be read.
    canAddPhotos: boolean;
    // The photo last removed, for Undo. Not saved.
    removed: Photo | null;
    // Why a photo wasn't added, when the place it was for no longer shows. Not saved.
    failure: string | null;
};

const initialState: NotebookSliceState = {
    data: emptyNotebook,
    loaded: false,
    canAddPhotos: false,
    removed: null,
    failure: null,
};

const notebookSlice = createSlice({
    name: "notebook",
    initialState,
    reducers: {
        notebookLoaded(state, action: PayloadAction<Notebook>) {
            state.data = action.payload;
            state.loaded = true;
            state.removed = null;
        },
        noteSet(state, action: PayloadAction<{ questId: string; text: string }>) {
            const { questId, text } = action.payload;
            if (text.trim() === "") {
                delete state.data.notes[questId];
            } else {
                state.data.notes[questId] = text;
            }
        },
        photoAdded(state, action: PayloadAction<Photo>) {
            state.data.photos = [...state.data.photos, action.payload].sort(byAddedAt);
        },
        photoRemoved(state, action: PayloadAction<string>) {
            const index = state.data.photos.findIndex((photo) => photo.id === action.payload);
            if (index !== -1) {
                [state.removed] = state.data.photos.splice(index, 1);
            }
        },
        photoRestored(state) {
            if (state.removed) {
                state.data.photos = [...state.data.photos, state.removed].sort(byAddedAt);
                state.removed = null;
            }
        },
        removedForgotten(state) {
            state.removed = null;
        },
        photoFailed(state, action: PayloadAction<string>) {
            state.failure = action.payload;
        },
        failureForgotten(state) {
            state.failure = null;
        },
        photosAllowed(state) {
            state.canAddPhotos = true;
        },
    },
    extraReducers: (builder) => {
        // Once a pin is gone, its photos are listed under this name.
        builder.addCase(pinSaved, (state, { payload: { id, name } }) => {
            for (const photo of [...state.data.photos, state.removed]) {
                if (photo?.place?.kind === "ownPin" && photo.place.pinId === id) {
                    photo.placeName = name;
                }
            }
        });
    },
});

export const notebookReducer = notebookSlice.reducer;
export const {
    notebookLoaded,
    noteSet,
    photoAdded,
    photoRemoved,
    photoRestored,
    removedForgotten,
    photoFailed,
    failureForgotten,
    photosAllowed,
} = notebookSlice.actions;

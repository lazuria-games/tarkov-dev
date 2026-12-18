import { configureStore } from "@reduxjs/toolkit";

import { itemsReducer } from "../features/items/index.js";
import { craftsReducer } from "../features/crafts/index.js";
import { bartersReducer } from "../features/barters/index.js";
import { hideoutReducer } from "../features/hideout/index.js";
import { questsReducer } from "../features/quests/index.js";
import { tradersReducer } from "../features/traders/index.js";
import { mapsReducer } from "../features/maps/index.js";
import { seasonReducer } from "../features/season/index.js";
import { statusReducer } from "../features/status/index.mjs";
import socketsReducer from "#src/features/sockets/socketsSlice";
import settingsReducer from "#src/features/settings/settingsSlice";
import { firReducer } from "./fir/firSlice";
import { notebookReducer } from "./notebook/notebookSlice";
import { pinsReducer } from "./pins/pinsSlice";
import { positionReducer } from "./position/positionSlice";
import { trackerReducer } from "./tracker/trackerSlice";
import { viewsReducer } from "./views/viewsSlice";

// The website's store (src/store.ts) plus the quest tracker. store.test.ts fails when the
// website gains a slice this list lacks. The app has one store, below; tests make their own when
// they need it as it is when the app starts.
export const createDesktopStore = () =>
    configureStore({
        reducer: {
            items: itemsReducer,
            crafts: craftsReducer,
            barters: bartersReducer,
            hideout: hideoutReducer,
            quests: questsReducer,
            traders: tradersReducer,
            maps: mapsReducer,
            sockets: socketsReducer,
            settings: settingsReducer,
            status: statusReducer,
            season: seasonReducer,
            tracker: trackerReducer,
            fir: firReducer,
            position: positionReducer,
            views: viewsReducer,
            notebook: notebookReducer,
            pins: pinsReducer,
        },
        middleware: (getDefaultMiddleware) =>
            getDefaultMiddleware({
                immutableCheck: false,
                serializableCheck: false,
            }),
    });

const desktopStore = createDesktopStore();

export type DesktopRootState = ReturnType<typeof desktopStore.getState>;
export type DesktopDispatch = typeof desktopStore.dispatch;

export default desktopStore;

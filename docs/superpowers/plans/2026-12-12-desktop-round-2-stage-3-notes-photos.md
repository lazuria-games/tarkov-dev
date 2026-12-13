# Desktop Round 2, Stage 3: Notes and Photos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quests get a wiki link, markdown notes and photos; every pin of the map takes photos and shows them when pointed at; everything travels in one `.zip`.

**Architecture:** Notes and the list of photos live in a new store slice, `notebook`, saved in `progress.json` (version 5). The photos themselves are files that only Rust writes and reads, under names made by the app; the window sees them through a `photo` address of its own. The map page doesn't change: the app listens to the Leaflet map for pins being added, works out what each pin is, and puts its React photo strip inside the pin's popup through a portal.

**Tech Stack:** React 19, Redux Toolkit, MUI 9, Leaflet 1.9, Tauri 2.13 (Rust), rstest, cargo test. New: `react-markdown` 10, `remark-gfm` 4, `tauri-plugin-opener` 2 with `@tauri-apps/plugin-opener`, Rust `zip` 9.

**Spec:** `docs/superpowers/specs/2026-12-12-desktop-round-2-design.md` ("Stage 3: notes and photos").

## Global Constraints

- Everything the player sees is in English. All code, comments and commit messages are in English.
- No file of the website changes: outside `src/desktop/`, `src-tauri/` and `docs/` only `package.json` and `pnpm-lock.yaml` do. The new libraries must not end up in the website's build.
- Photos go to `photos` in the app's data folder, never to a game folder. The game's images are never opened.
- A photo is WebP, at most 2560 px on its longest side; over 50 MB is refused.
- Commands that take a photo's name accept only the app's own names: a lowercase UUID plus `.webp`.
- Requests for an address given by the player carry no referrer and no credentials.
- Links and images in notes, and the browser, take `http` and `https` addresses only.
- Progress file version 5. The version 4 file is kept as `progress.v4.json` before the first save.
- Adding or removing a photo never closes a popup, moves the map, or renders a quest row other than its own.
- **The player's real `progress.json` is copied (through PowerShell) before any build with this code runs.** Dev runs use an identifier of their own or the private copy; never the player's file.
- Agents never commit and never add dependencies: the controller does both. Commit messages carry no AI attribution. Stage explicit paths, never `git add -A`.
- Checks: `pnpm exec rstest run src/desktop`, `pnpm exec tsc --noEmit` (no error in `src/desktop`), `pnpm exec eslint src/desktop`, `pnpm exec stylelint "src/desktop/**/*.css"`; in `src-tauri`: `cargo test`, `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check`.

## Facts checked (2026-12-12)

- Leaflet fires `layeradd` on the map for a group after adding the group's markers. The page sets `layer.key` before adding a group, and again removes and adds groups when the player uses the layer control or the data changes. So listening on the map is enough; the page needs no change.
- Every pin of the page carries `options.position`. So do place names (`place-names`) and the player (`player-position`, `player-trail`), which aren't pins.
- Loose loot markers carry `options.categories` (an array) and sit in one group per category. No other marker has it.
- Layer keys: `spawn_<type>`, `container_<type>`, `hazard_<type>` (mortars too), `extract_pmc|scav|shared`, `extract_transit`, `stationarygun`, `btr-stop`, `switch`, `lock`, `quest_item`, `quest_objective`.
- In the real data no two pins of different container, hazard, lock, switch or gun types share a spot. Three spots hold a PMC and a Scav extract, so the extract's faction is part of its kind.
- The quest pins' popup content passes through `addPopupControls`, the page's and the app's own alike, and then is the popup's content element.
- A spawn, a switch and the app's own pins have no useful `options.title`; the others do.
- `popup.update()` takes the content out and puts it back, which loses the focus of a field in it, and pans the map. A popup is anchored at its bottom, so content that grows goes up by itself.
- Leaflet's keyboard handler pans on arrows and closes the popup on Esc for keys that reach the map's element, fields inside popups included.
- In the app's window `convertFileSrc(name, "photo")` gives the address of a `photo` protocol registered in Rust.
- `invoke(command, Uint8Array, { headers })` reaches Rust as `tauri::ipc::InvokeBody::Raw`.
- `tauri-plugin-opener` by default takes over every `_blank` link, the map popups' included. It must be built with `open_js_links_on_click(false)`.
- Maps in `state.maps.data`: `spawns`, `lootContainers`, `lootLoose`, `stationaryWeapons`, `extracts` (`faction`, missing means shared), `transits`, `locks`, `switches`, `hazards`, `artillery.zones`, each with `position`; `btrStops` have `x`, `y`, `z` themselves.
- The player may have a window of an older debug build open, which locks `src-tauri/target/debug/tarkov-companion.exe`. Use `CARGO_TARGET_DIR` in the scratchpad for runs; never close that window.

## Running tasks in parallel (the player asked for parallel agents)

- **First:** Task 1 (controller). It decides whether wiki photos can be copied in the real window.
- **Wave 1 (parallel):** Tasks 2 and 3.
- **Wave 2 (parallel):** Tasks 4, 5 and 6.
- **Wave 3 (parallel):** Tasks 7 and 8.
- **Then:** Task 9, in the running app.

After each wave the controller runs every check, has the wave reviewed, and commits each task by explicit path.

## Review Focus

1. **Closing the popup or the row while a photo is still being added:** the photo still arrives. *(Task 5 test `a photo being added survives its strip`)*
2. **Arrows and Esc in the "+ Photo" field of a pin's popup:** they work in the field; the map doesn't pan and the popup stays. *(Task 7 test `keys typed in a popup's field don't reach the map`)*
3. **A pin that goes away while its photo is shown beside it (ticked, layer off, another map):** the photo goes too. *(Task 6 test `the preview goes with its pin`)*
4. **A `.zip` that isn't the app's, is cut short, or holds paths that lead elsewhere:** a plain message, nothing replaced, nothing written outside `photos`. *(Task 2 tests `refuses an archive that is not a progress export` and `only writes listed photos under their own names`)*
5. **Undo after a photo in the middle was removed and the row closed:** it returns in its place among the others. *(Task 3 test `a restored photo returns to its place`)*

---

## File Structure

| File | Responsibility |
|---|---|
| `src-tauri/src/photos.rs` | Photo names, writing, serving, deleting what nothing lists |
| `src-tauri/src/archive.rs` | The export `.zip`: write, look inside, take the photos out |
| `src-tauri/src/state_file.rs`, `lib.rs` | `progress.v4.json`; registering commands, the `photo` protocol and the opener |
| `src/desktop/game-files/tauri-bridge.ts` | Typed wrappers of the new commands |
| `src/desktop/notebook/types.ts`, `sanitize.ts`, `notebookSlice.ts` | Notes and the list of photos |
| `src/desktop/notebook/places.ts` | What a photo belongs to; which photos a place has |
| `src/desktop/notebook/lost-places.ts` | Photos whose place is gone |
| `src/desktop/notebook/NotesBox.tsx`, `notes.css` | Notes of a quest |
| `src/desktop/shell/open-link.ts` | Opens the browser |
| `src/desktop/shell/ProgressSaver.tsx` | Writes `progress.json`, so a typed letter doesn't render the whole app |
| `src/desktop/photos/image-file.ts` | Bytes of an image → WebP within the limits |
| `src/desktop/photos/add-photo.ts` | Clipboard or address → saved photo |
| `src/desktop/photos/PhotoStrip.tsx`, `PhotoViewer.tsx`, `PhotoMessages.tsx`, `photos.css` | Thumbnails and "+ Photo"; large view; "Photo removed" with Undo |
| `src/desktop/map/pin-place.ts` | Which place a marker is |
| `src/desktop/map/pin-photos.ts`, `pin-photos.css` | Listens to the map: popups, rings, the photo beside a pin |
| `src/desktop/map/PinPhotos.tsx` | Joins the above with the store and the open popup |
| `src/desktop/shell/LostPhotos.tsx`, `progress-transfer.ts` | Settings: photos without a place; export and import |

---

### Task 1: Try it in the real window, and what the others build on (controller)

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src/desktop/game-files/tauri-bridge.ts`, `src/desktop/shell/DesktopApp.tsx`

**Interfaces:**
- Produces, in `tauri-bridge.ts`:

```ts
export const photoFileName = (id: string): string => `${id}.webp`;
export function photoUrl(id: string): string;                                       // convertFileSrc(photoFileName(id), "photo")
export function savePhoto(id: string, bytes: Uint8Array): Promise<void>;            // raw body, header "photo-name"
export function cleanPhotos(): Promise<void>;
export function keepOldProgress(version: number): Promise<void>;
export function exportProgress(fileName: string, contents: string, photoIds: string[]): Promise<{ path: string; missing: number }>;
export function readProgressArchive(bytes: Uint8Array): Promise<{ progress: string; photos: string[] }>;
export function importPhotos(bytes: Uint8Array): Promise<void>;
```

- [ ] Read the address of one full photo and one thumbnail from a quest's wiki page in the browser pane.
- [ ] In the scratchpad, write a page that copies both with `fetch(address, { referrerPolicy: "no-referrer", credentials: "omit" })`, decodes them with `createImageBitmap`, encodes them with a canvas `toBlob("image/webp")` and saves the results (sizes, types, errors, `location.origin`) with `window.__TAURI_INTERNALS__.invoke("save_state", { contents })`.
- [ ] Build it as the release does, without the dev server and with data of its own: `CARGO_TARGET_DIR=<scratchpad>/probe-target pnpm exec tauri build --debug --no-bundle --config <scratchpad>/probe.json`, where `probe.json` sets `identifier: "dev.lazuria.tarkov-companion.probe"`, `build.frontendDist` to the page's folder and `build.beforeBuildCommand: ""`. Start the exe, read its `progress.json`, close it.
- [ ] Expected: origin `http://tauri.localhost`, both photos copied and encoded. **If the copy fails there, stop and tell the player** before building on it: the "online only" path would then be the rule, not the exception.
- [ ] Add the dependencies: `pnpm add react-markdown@^10.1.0 remark-gfm@^4.0.1 @tauri-apps/plugin-opener@~2.7.3`; in `Cargo.toml` `tauri-plugin-opener = "2"` and `zip = { version = "9", default-features = false, features = ["deflate-flate2-zlib-rs"] }`.
- [ ] Write the wrappers above in `tauri-bridge.ts`, so that Tasks 2 and 3 can run at the same time. `exportProgress` changes: until Task 3, `DesktopApp.tsx` passes `[]` and takes `.path`. Every check is clean.
- [ ] Commit `chore(desktop): add the libraries and calls for notes and photos`.

---

### Task 2: Photo files and the archive, in Rust (wave 1)

**Files:**
- Create: `src-tauri/src/photos.rs`, `src-tauri/src/archive.rs`
- Modify: `src-tauri/src/state_file.rs`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`
- Test: `mod tests` in each Rust file

**Interfaces:**
- Produces, in Rust (commands are thin wrappers over functions that take folders, as in `state_file.rs`; those that move bytes are `#[tauri::command(async)]`):

```rust
// photos.rs
pub const MAX_PHOTO_BYTES: usize = 50 * 1024 * 1024;
pub fn is_photo_name(name: &str) -> bool;              // "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.webp", lowercase hex
pub fn is_webp(bytes: &[u8]) -> bool;                  // "RIFF" at 0, "WEBP" at 8
pub fn write_photo(dir: &Path, name: &str, bytes: &[u8]) -> Result<(), String>; // "bad-photo-name" | "not-webp" | "too-big" | system text
pub fn listed_photos(progress: &str) -> Option<HashSet<String>>; // file names from `photos[].id`; None when it can't be read
pub fn clean_photos_in(data_dir: &Path) -> io::Result<usize>;
// archive.rs
pub fn write_archive(file: File, progress: &str, photos_dir: &Path, names: &[String]) -> Result<usize, String>; // how many were missing
pub struct ArchiveInfo { pub progress: String, pub photos: Vec<String> }
pub fn read_archive(bytes: &[u8]) -> Result<ArchiveInfo, String>;               // "not-a-progress-archive"
pub fn import_photos_from(bytes: &[u8], photos_dir: &Path) -> Result<usize, String>;
```

- The commands match the wrappers of `src/desktop/game-files/tauri-bridge.ts` written in Task 1: names in snake case, arguments and results as there.

Behaviour:
- `write_photo` writes `<name>.tmp` and renames it. An existing photo of that name is left as it is.
- The `photo` protocol is asynchronous: a valid name that exists gives 200, `image/webp` and `Cache-Control: max-age=31536000, immutable`; anything else 404.
- `clean_photos_in` deletes from `photos` the app's own names that neither `progress.json` nor `progress.json.bak` lists, and leftover `.tmp` files. When `progress.json` is missing or unreadable, or a `.bak` is there but unreadable, it deletes nothing.
- `keep_old_progress(version)` copies `progress.json` to `progress.v<version>.json`. Same contents already there: nothing to do. Other contents: `progress.v4 (2).json`, through `write_new`.
- `write_new` and the name check take the extension from the name; `export_progress` accepts `.zip` names only. When writing the archive fails, the unfinished file is deleted.
- The archive holds `progress.json` (deflated) and `photos/<name>` (stored as they are). Photos missing from the folder are counted, not an error.
- `import_photos_from` writes only entries named `photos/<app name>` that the archive's own `progress.json` lists, each checked as WebP and against the size limit while it is read. A photo the folder already has is skipped.
- The opener plugin is built with `open_js_links_on_click(false)`; `default.json` gains `opener:allow-open-url` with the scope `http://*` and `https://*`, nothing else of the plugin.

- [ ] **Step 1: Write the failing tests**
  - `photos.rs`: `photo_names_are_the_apps_own` (accepts a UUID name; refuses `../a.webp`, uppercase, `.png`, a UUID followed by `/x.webp`, the empty name); `writes_a_photo_once` (second write of the same name leaves the first bytes, no `.tmp` stays); `refuses_what_is_not_a_photo` (PNG bytes → `not-webp`; one byte over the limit → `too-big`); `cleaning_keeps_photos_of_both_files` (one listed by each file, one by none, one `notes.txt` → only the unlisted photo goes); `cleaning_deletes_nothing_without_readable_progress` (missing, damaged, damaged `.bak`).
  - `archive.rs`: `round_trip_with_a_missing_photo` (2 names, 1 file → returns 1 missing; `read_archive` gives the same text and 1 photo; `import_photos_from` into an empty folder writes the same bytes); `refuses_an_archive_that_is_not_a_progress_export` (text bytes, a zip without `progress.json`, the first half of a good archive); `only_writes_listed_photos_under_their_own_names` (entries `photos/../evil.webp`, `evil.webp`, an unlisted UUID and a listed one → only the last is written); `a_damaged_photo_fails_the_import`.
  - `state_file.rs`: `keeps_the_old_progress_once` and `a_different_old_progress_gets_its_own_copy`; adapt the `write_new` and name tests to `.zip`.
- [ ] **Step 2: Run `cargo test`, see them fail to compile or fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run `cargo test`, `cargo clippy --all-targets -- -D warnings`, `cargo fmt --check`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): keep photo files and export them with the progress`

---

### Task 3: Notes and photos in the saved data (wave 1)

**Files:**
- Create: `src/desktop/notebook/types.ts`, `sanitize.ts`, `notebookSlice.ts`, `places.ts`, `lost-places.ts`, `src/desktop/shell/ProgressSaver.tsx`
- Modify: `src/desktop/persistence.ts`, `src/desktop/store.ts`, `src/desktop/quests/quest-maps.ts`, `src/desktop/shell/DesktopApp.tsx`
- Test: `notebookSlice.test.ts`, `places.test.ts`, `lost-places.test.ts` beside them; `persistence.test.ts`, `DesktopApp.test.tsx`

**Interfaces:**
- Consumes: `Position` (`quests/quest-pins`), `mapIndex` (`quests/quest-maps`), `keepOldProgress`, `cleanPhotos`, `exportProgress` (`game-files/tauri-bridge.ts`, from Task 1; mocked in tests).
- Produces:

```ts
// types.ts
export type PinKind = "spawn" | "container" | "loose-loot" | "stationarygun" | "btr-stop" | "transit"
    | "extract_pmc" | "extract_scav" | "extract_shared" | "lock" | "switch" | "hazard";
export type PhotoPlace =
    | { kind: "quest"; questId: string }
    | { kind: "objective"; objectiveId: string }
    | { kind: "objectivePin"; objectiveId: string; map: string; position: Position } // map: the base map's key
    | { kind: "pin"; pin: PinKind; map: string; position: Position };
export type Photo = {
    id: string; place: PhotoPlace; placeName: string;
    address?: string; onlineOnly?: true; // onlineOnly: there is no file, the address is shown
    addedAt: number;
};
export type Notebook = { notes: Record<string, string>; photos: Photo[] }; // notes by quest id
export const emptyNotebook: Notebook;
// sanitize.ts
export function sanitizeNotebook(notes: unknown, photos: unknown): Notebook;
// notebookSlice.ts; state { data: Notebook; loaded: boolean; canAddPhotos: boolean; removed: Photo | null }
notebookLoaded(Notebook); noteSet({ questId, text }); photoAdded(Photo); photoRemoved(id);
photoRestored(); removedForgotten(); photosAllowed();
// places.ts
export function placeKey(place: PhotoPlace): string; // positions as whole centimeters
export function photosByPlace(photos: Photo[]): Map<string, Photo[]>;                        // the place's own
export function objectivePhotos(photos: Photo[], objectiveId: string): Photo[];              // its own and its pins'
export function pinPhotos(byPlace: Map<string, Photo[]>, place: PhotoPlace): Photo[];        // a pin's own and its objective's
export const selectPhotosByPlace: (root: DesktopRootState) => Map<string, Photo[]>;          // memoized
// quest-maps.ts
export const baseMapKey: (key: string) => string; // "night-factory" → "factory"; others unchanged
// lost-places.ts
export function lostPhotos(photos: Photo[], data: { quests: LostQuest[]; maps: LostMap[] }): Photo[];
// ProgressSaver.tsx
export default function ProgressSaver(props: { canSave: boolean; settings: DesktopSettings; onSaved: () => void; onFailed: (error: unknown) => void }): null;
```

Behaviour:
- `PersistedFile` gains `notes` and `photos`; the JSON has them at the top level; `FILE_VERSION` is 5. `loadPersisted` calls `keepOldProgress(version)` when the file's version is below 5 (1 when it has none) and waits for it; a failure there is a load error, so nothing is saved.
- `sanitizeNotebook` drops, one by one, notes that aren't non-empty text, and photos with a bad id (the UUID shape of Task 2), a place of an unknown shape, positions that aren't finite, an `address` that isn't `http(s)`, `onlineOnly` without an address, or a repeated id.
- The list is always in the order of `addedAt`. `photoRemoved` keeps the photo in `removed`, `photoRestored` puts it back, a newer removal replaces it, `notebookLoaded` forgets it. `noteSet` with blank text removes the note.
- `canAddPhotos` starts false. `DesktopApp` dispatches `photosAllowed()` only after the progress was read **and** `cleanPhotos()` settled, whichever way: otherwise cleaning could delete a photo not saved yet.
- `lostPhotos`: a quest photo is lost when the quest isn't in the data; an objective's, pin or not, when no quest has the objective; a pin's when no map with that base key has that kind at that spot (`placeKey` equal). Without any quests, or any maps, nothing of that sort is lost. `artillery.zones` count as hazards.
- `DesktopApp` no longer writes the file or reads the notebook while rendering: `ProgressSaver` does, with today's 500 ms and the same checks. The export reads `store.getState()`, passes the ids of the photos that have files, and its file name ends in `.zip`.

- [ ] **Step 1: Write the failing tests**
  - `places.test.ts`: `positions are compared to the centimeter` (x 10.004 and 10.0 equal; 10.0 and 10.02 differ; -0.001 and 0 equal); `an objective shows its pins' photos and a pin shows its objective's`; `one pin's photo stays off the other pins`; `night factory counts as factory`.
  - `notebookSlice.test.ts`: `a restored photo returns to its place` (three photos, the middle one removed and restored → original order); `an emptied note is removed`; `loading another file forgets the removed photo`.
  - `lost-places.test.ts`: `a pin that moved loses its photo, and gets it back`; `a pin on one variant is enough`; `a lost pin of a known objective is not lost`; `nothing is lost before the data loads`; `a scav extract doesn't stand for a PMC one on the same spot`.
  - `persistence.test.ts`: `a version 4 file starts without notes and photos`; `keeps the version 4 file before anything is saved`; `a copy that can't be kept refuses the file`; `notes and photos survive saving`; `a damaged photo loses only itself`.
  - `DesktopApp.test.tsx`: `typing a note doesn't render the app` (the mocked Quests page counts its renders: the count stays after `noteSet`, and the file is saved with the note); `photos are allowed only after the old files were cleaned`; `photos stay off when the progress can't be read`; `the export names the photos that have files` (an `onlineOnly` one isn't asked for).
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): save notes and the list of photos`

---

### Task 4: Wiki link and notes (wave 2)

**Files:**
- Create: `src/desktop/shell/open-link.ts`, `src/desktop/notebook/NotesBox.tsx`, `src/desktop/notebook/notes.css`
- Modify: `src/desktop/quests/QuestRow.tsx`, `src/desktop/quests/quests.css`
- Test: `src/desktop/notebook/NotesBox.test.tsx`, `src/desktop/shell/open-link.test.ts`, `src/desktop/quests/QuestsPage.test.tsx`

**Interfaces:**
- Consumes: `noteSet` and `root.notebook.data.notes` (Task 3); `openUrl` from `@tauri-apps/plugin-opener`.
- Produces: `isWebAddress(text: string): boolean` (parses as a URL with `http:` or `https:`), `openLink(address: string): Promise<void>` (does nothing for others; a failure goes to the console); `NotesBox({ questId }: { questId: string })`.

Behaviour:
- `Wiki ↗` is a button in the row's header after the trader, `aria-label` `Wiki page of <quest>`, inside `keepClosed`. No button without a `wikiLink`. `PageQuest` gains `wikiLink?: string`, compared in `sameQuest`.
- Empty: a button "Add note". With a note: the heading "Notes", the formatted text and "Edit". Editing: a text box with focus, `aria-label` `Notes`, that grows with its text, and "Done". Every change dispatches `noteSet`. Leaving it empty goes back to "Add note".
- `Markdown` with `remarkGfm`, no `rehype-raw`, `urlTransform` that keeps web addresses and gives `""` for the rest. A link without address shows as plain text; the others call `openLink`. Images carry `referrerPolicy="no-referrer"` and are at most as wide as the note. The note keeps the app's dark look (code, tables, quotes).

- [ ] **Step 1: Write the failing tests**
  - `NotesBox.test.tsx`, on a real store: `what is typed is saved before Done`; `an emptied note goes back to Add note`; `shows headings, lists, checklists, tables and links`; `HTML shows as text` (`<img src=x onerror=…>` gives no `img` and its text is there); `only web links open` (`https://…` calls `openLink`, `javascript:…` and `file:///…` show as text); `an image tells its site nothing` (the `referrerPolicy`).
  - `open-link.test.ts`: `opens web addresses only`.
  - `QuestsPage.test.tsx`: `Wiki opens the quest's page and leaves the row as it was`; `typing a note renders no other row`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`, `stylelint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): wiki link and notes on quests`

---

### Task 5: Adding and seeing photos (wave 2)

**Files:**
- Create: `src/desktop/photos/image-file.ts`, `add-photo.ts`, `PhotoStrip.tsx`, `PhotoViewer.tsx`, `PhotoMessages.tsx`, `photos.css`
- Test: `image-file.test.ts`, `add-photo.test.ts`, `PhotoStrip.test.tsx`, `PhotoMessages.test.tsx` beside them

**Interfaces:**
- Consumes: Task 3's `Photo`, `PhotoPlace`, slice actions; `savePhoto`, `photoUrl` of `game-files/tauri-bridge.ts`.
- Produces:

```ts
// image-file.ts
export const MAX_SIDE = 2560;
export const MAX_BYTES = 50 * 1024 * 1024;
export class PhotoError extends Error {} // its message can be shown to the player
export function keepsItsBytes(bytes: Uint8Array, width: number, height: number): boolean; // a still WebP within MAX_SIDE
export function fittedSize(width: number, height: number): { width: number; height: number };
export async function toPhoto(image: Blob): Promise<Uint8Array>;
// add-photo.ts
export type Pasted = { images: File[] } | { address: string } | null;
export function readClipboard(data: DataTransfer): Pasted;       // images win; an address only when it is a web address
export function fullAddress(address: string): string;            // without "/scale-to-width-down/<n>", query kept
export async function addPhoto(source: Blob | string, place: PhotoPlace, placeName: string, store: Store<DesktopRootState>): Promise<void>;
// components
export default function PhotoStrip(props: { place?: PhotoPlace; placeName: string; photos: Photo[] }): JSX.Element; // without place: nothing can be added
export default function PhotoViewer(props: { photos: Photo[]; startId: string; onClose: () => void }): JSX.Element;
export default function PhotoMessages(): JSX.Element | null;
```

Behaviour:
- `toPhoto` decodes with `createImageBitmap`, draws on a canvas at `fittedSize` and encodes WebP at quality 0.9. An animated WebP (flag `0x02` of byte 20, when bytes 12 to 15 are `VP8X`) doesn't keep its bytes.
- `addPhoto` takes `addedAt` when it starts and dispatches `photoAdded` only after `savePhoto` resolved. From an address: `fetch(fullAddress, { referrerPolicy: "no-referrer", credentials: "omit", signal: AbortSignal.timeout(30000) })`. When that fails or gives an error status, the address is tried in an `Image` with `referrerPolicy` set: if it loads, the photo is added as `onlineOnly`; otherwise it isn't an image. The address kept is the full one.
- Messages, exactly: `This address is not an image. On the wiki, open the photo and copy the image's address.` · `This is not an image.` (pasted file) · `The photo is over 50 MB.` · `The address took too long to answer.` · `The photo could not be saved: <reason>`.
- `PhotoStrip` renders, as siblings for a wrapping flex row: the button `+ Photo`, the field, the list. The field: placeholder and `aria-label` `Paste an image or its address`, focused on opening. A pasted image, or a pasted web address, is added at once and the field stays empty; other text goes in normally and Enter tries it. Esc closes the field and goes no further. Each photo on its way shows one "Adding…" box. An error shows under the field until the next try.
- With `canAddPhotos` false the button is disabled, with the title `Photos are off: progress.json could not be read.`
- Thumbnails are 96 × 72 px, cover, `loading="lazy"`, and buttons named `Photo 1 of 3: <placeName>`; "Remove photo" is a small ✕ with that `aria-label`, shown on hover and on focus. `online only` shows as a small mark. An image that fails to load shows "Photo not found" and keeps its ✕.
- `PhotoViewer` is an MUI `Dialog` over the whole app: the photo as large as fits, "Previous photo" and "Next photo" (also ← and →, only when there are several), Esc or a click outside the photo closes it.
- `PhotoMessages`: "Photo removed" with "Undo", at the bottom left, 6 seconds, `disableWindowBlurListener`, keyed by the photo's id, as "Marked as done" does in `MapTab.tsx`.

- [ ] **Step 1: Write the failing tests** (jsdom has no canvas or `createImageBitmap`: the tests give fakes of those browser functions, not of the app's own)
  - `image-file.test.ts`: `fits the longest side` (5120×1440 → 2560×720; 800×600 unchanged; 1×9000 → at least 1 px wide); `a still WebP within the limits keeps its bytes` (animated, PNG and too large don't); `refuses more than 50 MB before decoding it`.
  - `add-photo.test.ts`: `the clipboard's image wins over its text`; `several images are all taken`; `a thumbnail's address becomes the full photo's` (`https://static.wikia.nocookie.net/e/images/a/ab/X.png/revision/latest/scale-to-width-down/300?cb=1` → without that part, with `?cb=1`); `asks the site without saying who asks`; `a site that doesn't allow copies gives an online only photo`; `a web page is not an image`; `a photo is listed only after it was saved` (a failed save adds nothing and gives the message).
  - `PhotoStrip.test.tsx`, on a real store: `pasting an image adds it and leaves the field ready for the next`; `an address is added with Enter`; `a failure keeps the field open with the reason`; `Esc closes the field and nothing else`; `a photo being added survives its strip` (unmounted before the save resolves: the store gets the photo); `a missing photo says so and can be removed`; `without saved progress the button says why it is off`; `the large view goes through the photos and closes with Esc`.
  - `PhotoMessages.test.tsx`: `Undo brings the photo back`; `the message leaves after 6 seconds`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`, `stylelint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): add, see and remove photos`

---

### Task 6: What each pin is, its ring and the photo beside it (wave 2)

**Files:**
- Create: `src/desktop/map/pin-place.ts`, `src/desktop/map/pin-photos.ts`, `src/desktop/map/pin-photos.css`
- Modify: `src/desktop/map/pin-popup.ts` (remembers the objective), `src/desktop/map/leaflet.d.ts`
- Test: `pin-place.test.ts`, `pin-photos.test.ts` beside them

**Interfaces:**
- Consumes: Task 3's `PhotoPlace`, `PinKind`, `Photo`, `baseMapKey`.
- Produces:

```ts
// pin-popup.ts
export function popupObjective(content: HTMLElement): { quest: PopupQuest; objective: PopupObjective } | undefined; // set by addPopupControls, in a WeakMap
// pin-place.ts
export type PinPlace = { place: PhotoPlace; name: string };
export function pinPlace(marker: L.Marker, layerKey: string | undefined, mapKey: string): PinPlace | null;
// pin-photos.ts
export type OpenPin = { host: HTMLElement; popup: L.Popup; pin: PinPlace };
export function watchPins(map: L.Map, options: {
    mapKey: () => string;                        // read when a pin is added
    photosOf: (place: PhotoPlace) => Photo[];    // read when needed
    onOpen: (open: OpenPin | null) => void;      // a pin's popup opened; null when it closed
}): { refresh: () => void; stop: () => void };   // refresh: the photos changed
```

Behaviour:
- `pinPlace`: with `popupObjective` on its popup → `objectivePin`, named `<quest>: <objective's description, or the item's name>`. Otherwise by kind: `options.categories` is an array → `loose-loot`; `spawn_*`, `container_*`, `hazard_*` → the part before `_`; `extract_transit` → `transit`; the keys that are a `PinKind` → themselves; the rest → null. Named by `options.title`, or by its popup's text (first 80 characters), or by the kind. `map` is the base key.
- `watchPins` goes over the layers already on the map, then listens to `layeradd`: for a group with a `key`, every marker inside it at any depth; for a marker alone, only when its popup has an objective. A marker is prepared once and its ring set every time it is added.
- Preparing: without a popup, one is bound whose content is the pin's name; then a `div.desktop-pin-photos` 240 px wide is appended to the popup's content, so the popup's width is right before the photos are in it. Existing click handlers stay.
- Ring: class `desktop-has-photos` on the marker's element, a 3 px light blue (`#6ec6ff`) ring; around the image, not the name, for extracts, transits and BTR stops; outside the yellow border for pins gone to with 📍.
- Beside the pin: on `mouseover`, when it has photos and its popup is closed, `div.desktop-pin-preview` in the map's element: the first photo, at most 320 × 320 px, and `+2` for two more. On the side with more room, kept inside the map's height, `pointer-events: none`. It goes on `mouseout`, on the marker's `remove`, when any popup opens, on `movestart` and `zoomstart`, and on `stop`.

- [ ] **Step 1: Write the failing tests**, on a real `L.map` as in `focus-pins.test.ts`
  - `pin-place.test.ts`: one case per layer key of "Facts checked"; `loose loot is one kind in every category`; `place names and the player aren't pins`; `a quest pin is known by its popup`; `a pin without a title is named by its popup`.
  - `pin-photos.test.ts`: `pins drawn before and after are watched`; `a pin without a popup gets one with its name, and its own click still works`; `a pin in two groups is prepared once`; `the ring follows the photos and comes back with the layer`; `pointing at a pin shows its first photo and how many more`; `no preview while its popup is open`; `the preview goes with its pin`; `the preview stays inside the map` (pin at the right edge → on the left; at the top → not above 0); `opening and closing a popup is reported`; `nothing is left after stop`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`, `stylelint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): know every pin and show its photo beside it`

---

### Task 7: Photos on quests and in popups (wave 3)

**Files:**
- Create: `src/desktop/map/PinPhotos.tsx`
- Modify: `src/desktop/map/MapTab.tsx`, `src/desktop/quests/QuestRow.tsx`, `src/desktop/quests/quests.css`, `src/desktop/map/map-panel.css`
- Test: `src/desktop/map/MapTab.test.tsx`, `src/desktop/quests/QuestsPage.test.tsx`

**Interfaces:**
- Consumes: `PhotoStrip` (Task 5), `watchPins`, `OpenPin` (Task 6), `selectPhotosByPlace`, `pinPhotos`, `objectivePhotos` (Task 3).
- Produces: `PinPhotos({ map, mapKey }: { map: L.Map; mapKey: string })`, rendered by `MapTab` once a map is drawn.

Behaviour:
- `PinPhotos` calls `watchPins` once per map, `refresh` when the photos change, and renders `<PhotoStrip>` for the open pin with `createPortal` into `open.host`. Right after the strip first shows, and only then, it calls `popup.update()`, so a popup that opens with photos is wholly in view. Later photos never call it. The strip's list scrolls above 170 px.
- The strip's container stops `keydown` from reaching the map.
- It is mounted before `MapTab`'s own focus effect runs, so the pins gone to with 📍 are watched too.
- `QuestRow`, in the open row: under each objective its `PhotoStrip` (`objectivePhotos`, place `objective`, named `<quest>: <description>`); after the objectives `NotesBox`; then "Photos" with the quest's own strip. Each reads the store itself: the row's props don't change.

- [ ] **Step 1: Write the failing tests**
  - `MapTab.test.tsx`: `a photo added in a popup shows there, and neither the popup nor the map moves` (same popup open, same centre and zoom, the page got the same `companion`); `keys typed in a popup's field don't reach the map` (`ArrowLeft` and `Escape`: centre unchanged, popup open); `a transit takes a photo`; `a photo of one pin shows on that pin only, one of the objective on all`; `a pin gone to with 📍 takes photos too`; `undoing a removal brings the photo back to the open popup`.
  - `QuestsPage.test.tsx`: `a photo of a pin shows under its objective`; `the quest's photos show apart from its objectives'`; `adding a photo renders no other row`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`, `stylelint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): photos on quests and in the map's popups`

---

### Task 8: Export, import and photos without a place (wave 3)

**Files:**
- Create: `src/desktop/shell/progress-transfer.ts`, `src/desktop/shell/LostPhotos.tsx`
- Modify: `src/desktop/shell/SettingsDialog.tsx`, `src/desktop/shell/DesktopApp.tsx`, `src/desktop/shell/desktop.css`
- Test: `progress-transfer.test.ts`, `LostPhotos.test.tsx` beside them; `SettingsDialog.test.tsx`, `DesktopApp.test.tsx`

**Interfaces:**
- Consumes: the calls of `game-files/tauri-bridge.ts`, Task 3's `lostPhotos`, Task 5's `PhotoStrip` and `PhotoMessages`.
- Produces:

```ts
export type PickedProgress = { file: PersistedFile; archive: Uint8Array | null; missing: number }; // missing: listed photos the archive lacks
export async function readPickedFile(file: File): Promise<PickedProgress>; // a .zip by its first bytes "PK", not by its name
export default function LostPhotos(): JSX.Element | null; // null when there are none
```

`SettingsDialog` changes: `onExport: () => Promise<{ path: string; missing: number }>`, `onReplaceProgress: (picked: PickedProgress) => Promise<void>`, `current` becomes a function that also gives the notebook, called when the prompt shows (a lost photo may have been removed meanwhile), `children` shows after the import part.

Behaviour:
- Export message: `Saved to <path>.`, plus ` 2 photos were missing and are not in it.` when so.
- The file field takes `.zip,.json`. The summary adds `N notes` and `N photos`. For a `.json`: ` A .json file brings no photos.`, and its list of photos is emptied. For an archive that lacks photos: ` 2 of its photos are not in the file.`
- Replace: export the backup, then `importPhotos(archive)`, then replace the store. A failure in either of the first two replaces nothing: `Backup export failed, nothing was replaced: …` · `The photos could not be brought in, nothing was replaced: …`.
- An archive that can't be read: `This file is not a progress export from this app, or it is damaged.`
- `LostPhotos` reads the unfiltered quests and maps of the store: `Photos without a place (N)` as a closed section; inside, one `PhotoStrip` without a place per lost place, under `placeName`, with the map's name first for pins.
- `DesktopApp` renders `PhotoMessages` outside the routes, so Undo stays when the tab changes.

- [ ] **Step 1: Write the failing tests**
  - `progress-transfer.test.ts`: `reads an archive whatever its name`; `a .json brings no photos`; `an archive from a newer app is refused`; `counts the photos the archive lacks`.
  - `SettingsDialog.test.tsx`: `the prompt counts notes and photos`; `photos come in before the progress is replaced`; `photos that fail to come in replace nothing`; `the export says how many photos were missing`.
  - `LostPhotos.test.tsx`: `lists lost photos by place and removes them`; `shows nothing when every place is there`.
  - `DesktopApp.test.tsx`: `Undo is still there on another tab`.
- [ ] **Step 2: Run them, see them fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run the suite, `tsc`, `eslint`, `stylelint`; all clean**
- [ ] **Step 5 (controller): Commit** `feat(desktop): export and import with photos, and list photos without a place`

---

### Task 9: In the running app (controller)

- [ ] Copy the player's real `progress.json` through PowerShell and note its hash.
- [ ] Website: `pnpm exec rsbuild build`; no file in `build/` has `remark-gfm`, `plugin-opener` or `desktop-photo`. `git diff 7f8ba083 --stat` names no website file.
- [ ] Browser pane with simulated files: every behaviour of the spec on Customs, Factory and Night Factory; an extract, a transit, a BTR stop, a spawn, a container, loose loot and a quest pin; the ring in each; the preview at the edges and in full screen; a popup near the top that opens with photos; a 900 px wide window; a quest with a long note. With the layers on, drawing a map takes no longer than before by more than a tenth.
- [ ] Real window, built with its own `CARGO_TARGET_DIR` on the private copy: paste a screenshot (Ctrl+V) and a wiki address; restart and see them; open the wiki; export, replace with a `.json`, import the `.zip` back; remove a photo, restart twice and see its file go; `progress.v4.json` equals the old file.
- [ ] The real `progress.json` still has the noted hash.
- [ ] Whole-stage review by a fresh reviewer; fix what matters.
- [ ] Update the spec with what was settled; push.

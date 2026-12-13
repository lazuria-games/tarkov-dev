// The player's photos: WebP files in the `photos` folder of the app data folder, under names
// made by the app. Nothing else of the app writes there.

use crate::state_file::{STATE_FILE, data_dir, read_optional};
use serde_json::Value;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, ErrorKind, Read, Write};
use std::path::Path;
use tauri::AppHandle;
use tauri::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use tauri::http::{HeaderValue, Response, StatusCode};
use tauri::ipc::{InvokeBody, Request};

pub const PHOTOS_DIR: &str = "photos";

/// Largest photo that is saved or brought in.
pub const MAX_PHOTO_BYTES: usize = 50 * 1024 * 1024;

/// True only for the names the app gives: a lowercase UUID plus `.webp`. Guards every way into
/// the photos folder, so no name can lead out of it.
pub fn is_photo_name(name: &str) -> bool {
    let Some(id) = name.strip_suffix(".webp") else {
        return false;
    };
    id.len() == 36
        && id.bytes().enumerate().all(|(index, byte)| match index {
            8 | 13 | 18 | 23 => byte == b'-',
            _ => matches!(byte, b'0'..=b'9' | b'a'..=b'f'),
        })
}

pub fn is_webp(bytes: &[u8]) -> bool {
    bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP")
}

/// True when the file is there and starts like a photo. One that a power cut left empty or full
/// of zeros doesn't count, so that saving or importing the photo again repairs it.
pub fn has_photo(dir: &Path, name: &str) -> bool {
    let mut start = [0; 12];
    File::open(dir.join(name))
        .and_then(|mut file| file.read_exact(&mut start))
        .is_ok_and(|()| is_webp(&start))
}

/// The whole photo, or None when there is no file, it can't be read or it isn't a photo.
pub fn read_photo(dir: &Path, name: &str) -> Option<Vec<u8>> {
    let mut bytes = Vec::new();
    File::open(dir.join(name))
        .and_then(|file| {
            file.take(MAX_PHOTO_BYTES as u64 + 1)
                .read_to_end(&mut bytes)
        })
        .ok()?;
    (is_webp(&bytes) && bytes.len() <= MAX_PHOTO_BYTES).then_some(bytes)
}

/// Saves a photo through `name.tmp`, so a half-written one never has a photo's name. A photo
/// that is already there stays as it is: a name is only ever given to one photo.
pub fn write_photo(dir: &Path, name: &str, bytes: &[u8]) -> Result<(), String> {
    if !is_photo_name(name) {
        return Err("bad-photo-name".into());
    }
    if bytes.len() > MAX_PHOTO_BYTES {
        return Err("too-big".into());
    }
    if !is_webp(bytes) {
        return Err("not-webp".into());
    }
    if has_photo(dir, name) {
        return Ok(());
    }
    let temp = dir.join(format!("{name}.tmp"));
    fs::create_dir_all(dir)
        .and_then(|()| write_synced(&temp, bytes))
        .and_then(|()| fs::rename(&temp, dir.join(name)))
        .map_err(|error| {
            // The disk may be full: don't keep its space until the next start.
            let _ = fs::remove_file(&temp);
            error.to_string()
        })
}

/// Returns once the bytes are on the disk. Renamed before that, a power cut could leave the
/// photo's name on an empty file.
fn write_synced(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = File::create(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

/// File names of the photos a progress file lists. None when the text isn't a progress file;
/// a damaged photo in the list only loses itself, as when the app reads it.
pub fn listed_photos(progress: &str) -> Option<HashSet<String>> {
    let progress: Value = serde_json::from_str(progress).ok()?;
    // Files from before version 5 have no list.
    let Some(photos) = progress.as_object()?.get("photos") else {
        return Some(HashSet::new());
    };
    let names = photos
        .as_array()?
        .iter()
        .filter_map(|photo| Some(format!("{}.webp", photo.get("id")?.as_str()?)))
        .filter(|name| is_photo_name(name))
        .collect();
    Some(names)
}

/// Deletes the photos that neither `progress.json` nor its backup lists, and what an
/// interrupted save left. Returns how many files went. When either file can't be read it is
/// unknown what they list, so everything stays.
pub fn clean_photos_in(data_dir: &Path) -> io::Result<usize> {
    let Ok(Some(progress)) = read_optional(data_dir, STATE_FILE) else {
        return Ok(0);
    };
    let Some(mut listed) = listed_photos(&progress) else {
        return Ok(0);
    };
    match read_optional(data_dir, &format!("{STATE_FILE}.bak")) {
        Ok(None) => {}
        Ok(Some(backup)) => match listed_photos(&backup) {
            Some(names) => listed.extend(names),
            None => return Ok(0),
        },
        Err(_) => return Ok(0),
    }

    let entries = match fs::read_dir(data_dir.join(PHOTOS_DIR)) {
        Ok(entries) => entries,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(0),
        Err(error) => return Err(error),
    };
    let mut deleted = 0;
    for entry in entries.filter_map(|entry| entry.ok()) {
        let name = entry.file_name();
        let Some(name) = name.to_str() else {
            continue;
        };
        let unlisted = is_photo_name(name) && !listed.contains(name);
        let leftover = name.strip_suffix(".tmp").is_some_and(is_photo_name);
        // One that can't be deleted now is tried again at the next start.
        if (unlisted || leftover) && fs::remove_file(entry.path()).is_ok() {
            deleted += 1;
        }
    }
    Ok(deleted)
}

/// Answer of the `photo` protocol for the path of an address: the photo, or 404 for anything
/// that isn't one.
pub fn photo_response(dir: &Path, path: &str) -> Response<Vec<u8>> {
    let name = path.strip_prefix('/').unwrap_or(path);
    let photo = is_photo_name(name).then(|| read_photo(dir, name)).flatten();
    let Some(bytes) = photo else {
        return not_found();
    };
    let mut response = Response::new(bytes);
    let headers = response.headers_mut();
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("image/webp"));
    headers.insert(
        CACHE_CONTROL,
        HeaderValue::from_static("max-age=31536000, immutable"),
    );
    response
}

pub fn not_found() -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = StatusCode::NOT_FOUND;
    response
}

/// The bytes of a command called with a Uint8Array instead of named arguments.
pub fn raw_body<'a>(request: &'a Request<'_>) -> Result<&'a [u8], String> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err("no-bytes".into()),
    }
}

#[tauri::command(async)]
pub fn save_photo(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    let name = request
        .headers()
        .get("photo-name")
        .and_then(|name| name.to_str().ok())
        .ok_or("bad-photo-name")?;
    write_photo(&data_dir(&app)?.join(PHOTOS_DIR), name, raw_body(&request)?)
}

#[tauri::command(async)]
pub fn clean_photos(app: AppHandle) -> Result<(), String> {
    clean_photos_in(&data_dir(&app)?)
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;
    use tauri::http::StatusCode;

    pub const FIRST: &str = "0b6f3c1e-5a7d-4e2b-9c8f-1234567890ab.webp";
    pub const SECOND: &str = "1c7a4d2f-6b8e-4f3c-8d9a-abcdef012345.webp";
    pub const THIRD: &str = "2d8b5e30-7c9f-4a4d-9eab-00112233cafe.webp";

    /// Enough of a WebP for the checks: its header, then `content`.
    pub fn webp(content: &[u8]) -> Vec<u8> {
        let size = (content.len() as u32 + 4).to_le_bytes();
        [b"RIFF", &size[..], b"WEBP", content].concat()
    }

    /// A progress file as the app writes it, listing the photos with these file names.
    pub fn progress_with(names: &[&str]) -> String {
        let photos = names
            .iter()
            .map(|name| {
                serde_json::json!({
                    "id": name.trim_end_matches(".webp"),
                    "place": { "on": "quest", "questId": "5936d90786f7742b1420ba5b" },
                    "placeName": "Debut",
                    "addedAt": 1_765_500_000_000_u64,
                })
            })
            .collect::<Vec<_>>();
        serde_json::json!({ "version": 5, "quests": {}, "notes": {}, "photos": photos }).to_string()
    }

    fn data_dir_with(photos: &[&str]) -> (tempfile::TempDir, PathBuf) {
        let data = tempfile::tempdir().unwrap();
        let photos_dir = data.path().join(PHOTOS_DIR);
        fs::create_dir(&photos_dir).unwrap();
        for name in photos {
            fs::write(photos_dir.join(name), webp(b"photo")).unwrap();
        }
        (data, photos_dir)
    }

    #[test]
    fn photo_names_are_the_apps_own() {
        assert!(is_photo_name(FIRST));
        assert!(!is_photo_name("../a.webp"));
        assert!(!is_photo_name("0B6F3C1E-5A7D-4E2B-9C8F-1234567890AB.webp"));
        assert!(!is_photo_name("0b6f3c1e-5a7d-4e2b-9c8f-1234567890ab.WEBP"));
        assert!(!is_photo_name("0b6f3c1e-5a7d-4e2b-9c8f-1234567890ab.png"));
        assert!(!is_photo_name(
            "0b6f3c1e-5a7d-4e2b-9c8f-1234567890ab/x.webp"
        ));
        assert!(!is_photo_name(&format!("{FIRST}/x.webp")));
        assert!(!is_photo_name("0b6f3c1e05a7d-4e2b-9c8f-1234567890ab.webp"));
        assert!(!is_photo_name(".webp"));
        assert!(!is_photo_name(""));
    }

    #[test]
    fn writes_a_photo_once() {
        let data = tempfile::tempdir().unwrap();
        let dir = data.path().join(PHOTOS_DIR);
        write_photo(&dir, FIRST, &webp(b"one")).unwrap();
        write_photo(&dir, FIRST, &webp(b"two")).unwrap();
        assert_eq!(fs::read(dir.join(FIRST)).unwrap(), webp(b"one"));
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn a_broken_photo_is_written_again() {
        let (_data, dir) = data_dir_with(&[]);
        for broken in [&b""[..], b"RIFF", &[0; 4096]] {
            fs::write(dir.join(FIRST), broken).unwrap();
            write_photo(&dir, FIRST, &webp(b"again")).unwrap();
            assert_eq!(fs::read(dir.join(FIRST)).unwrap(), webp(b"again"));
        }
    }

    #[test]
    fn a_failed_save_leaves_no_file() {
        let (_data, dir) = data_dir_with(&[]);
        // A folder in the photo's place can't be replaced by a file.
        fs::create_dir(dir.join(FIRST)).unwrap();
        fs::write(dir.join(FIRST).join("inside"), "").unwrap();
        assert!(write_photo(&dir, FIRST, &webp(b"one")).is_err());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
    }

    #[test]
    fn refuses_what_is_not_a_photo() {
        let data = tempfile::tempdir().unwrap();
        let dir = data.path().join(PHOTOS_DIR);
        let refused = |name: &str, bytes: &[u8]| write_photo(&dir, name, bytes).unwrap_err();
        assert_eq!(refused("../a.webp", &webp(b"one")), "bad-photo-name");
        assert_eq!(refused(FIRST, b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR"), "not-webp");
        assert_eq!(refused(FIRST, b"RIFF"), "not-webp");
        assert_eq!(refused(FIRST, b""), "not-webp");
        let mut big = webp(b"");
        big.resize(MAX_PHOTO_BYTES + 1, 0);
        assert_eq!(refused(FIRST, &big), "too-big");
        assert!(!dir.join(FIRST).exists());
        big.pop();
        write_photo(&dir, FIRST, &big).unwrap();
    }

    #[test]
    fn lists_the_photos_of_a_progress_file() {
        let listed = listed_photos(&progress_with(&[FIRST, SECOND])).unwrap();
        assert_eq!(listed, HashSet::from([FIRST.into(), SECOND.into()]));
        // Versions before 5 have no photos at all.
        assert_eq!(
            listed_photos(r#"{"version":4,"quests":{}}"#),
            Some(HashSet::new())
        );
        let damaged = r#"{"photos":[7,{"id":null},{"id":"../../x"},{"id":"0b6f3c1e-5a7d-4e2b-9c8f-1234567890ab"}]}"#;
        assert_eq!(
            listed_photos(damaged),
            Some(HashSet::from([FIRST.to_string()]))
        );
        assert_eq!(listed_photos(r#"{"photos":"none"}"#), None);
        assert_eq!(listed_photos("[]"), None);
        assert_eq!(listed_photos(""), None);
    }

    #[test]
    fn cleaning_keeps_photos_of_both_files() {
        let (data, photos) = data_dir_with(&[FIRST, SECOND, THIRD]);
        let leftover = format!("{THIRD}.tmp");
        fs::write(photos.join(&leftover), b"RIFF").unwrap();
        fs::write(photos.join("notes.txt"), "mine").unwrap();
        fs::write(data.path().join(STATE_FILE), progress_with(&[FIRST])).unwrap();
        fs::write(
            data.path().join("progress.json.bak"),
            progress_with(&[SECOND]),
        )
        .unwrap();
        assert_eq!(clean_photos_in(data.path()).unwrap(), 2);
        assert!(photos.join(FIRST).exists());
        assert!(photos.join(SECOND).exists());
        assert!(photos.join("notes.txt").exists());
        assert!(!photos.join(THIRD).exists());
        assert!(!photos.join(leftover).exists());
    }

    #[test]
    fn cleaning_deletes_nothing_without_readable_progress() {
        let (data, photos) = data_dir_with(&[FIRST]);
        let progress = data.path().join(STATE_FILE);
        let backup = data.path().join("progress.json.bak");
        let cleaned = || clean_photos_in(data.path()).unwrap();

        assert_eq!(cleaned(), 0, "missing progress.json");
        fs::write(&progress, "{\"version\":5,").unwrap();
        assert_eq!(cleaned(), 0, "damaged progress.json");
        fs::write(&progress, progress_with(&[])).unwrap();
        fs::write(&backup, [0xff, 0xfe, 0x00]).unwrap();
        assert_eq!(cleaned(), 0, "backup that isn't text");
        fs::write(&backup, "").unwrap();
        assert_eq!(cleaned(), 0, "empty backup");
        assert!(photos.join(FIRST).exists());

        fs::remove_file(&backup).unwrap();
        assert_eq!(cleaned(), 1, "no backup yet");
    }

    #[test]
    fn cleaning_without_a_photos_folder_is_fine() {
        let data = tempfile::tempdir().unwrap();
        fs::write(data.path().join(STATE_FILE), progress_with(&[FIRST])).unwrap();
        assert_eq!(clean_photos_in(data.path()).unwrap(), 0);
    }

    #[test]
    fn serves_only_photos() {
        let (data, photos) = data_dir_with(&[FIRST]);
        fs::write(data.path().join(STATE_FILE), "{}").unwrap();
        fs::write(photos.join(THIRD), [0; 4096]).unwrap();
        let found = photo_response(&photos, &format!("/{FIRST}"));
        assert_eq!(found.status(), StatusCode::OK);
        assert_eq!(found.headers()["content-type"], "image/webp");
        assert_eq!(
            found.headers()["cache-control"],
            "max-age=31536000, immutable"
        );
        assert_eq!(found.body(), &webp(b"photo"));
        for path in [
            "/",
            "",
            "/../progress.json",
            "/..%2Fprogress.json",
            &format!("/{SECOND}"),
            &format!("/{THIRD}"),
        ] {
            let missing = photo_response(&photos, path);
            assert_eq!(missing.status(), StatusCode::NOT_FOUND, "{path}");
            assert!(missing.body().is_empty());
        }
    }
}

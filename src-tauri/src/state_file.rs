// The app's own state file (progress.json) in the app data folder.

use std::fs::{self, File, OpenOptions};
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub const STATE_FILE: &str = "progress.json";

/// Writes `name` in `dir` without ever leaving a half-written file: the new contents go to
/// `name.tmp`, the current file is copied to `name.bak`, then `.tmp` replaces `name`. After a power
/// cut too, `name` is either the old file or the new one.
pub fn write_atomic(dir: &Path, name: &str, contents: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let target = dir.join(name);
    let temp = dir.join(format!("{name}.tmp"));
    write_synced(&temp, contents.as_bytes())?;
    if target.exists() {
        fs::copy(&target, dir.join(format!("{name}.bak")))?;
    }
    fs::rename(&temp, &target)
}

/// Returns once the bytes are on the disk. Renamed before that, a power cut could leave the new
/// name on an empty file.
pub fn write_synced(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = File::create(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

pub fn read_optional(dir: &Path, name: &str) -> io::Result<Option<String>> {
    match fs::read_to_string(dir.join(name)) {
        Ok(contents) => Ok(Some(contents)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

pub fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn load_state(app: AppHandle) -> Result<Option<String>, String> {
    read_optional(&data_dir(&app)?, STATE_FILE).map_err(|error| error.to_string())
}

/// True only for a bare file name with an extension: no path separators or drive colon, not
/// hidden, not empty. Guards the export command against writing outside the Downloads folder.
pub fn is_plain_file_name(name: &str) -> bool {
    !name.starts_with('.')
        && !name.contains(['/', '\\', ':'])
        && name
            .rsplit_once('.')
            .is_some_and(|(_, extension)| !extension.is_empty())
}

/// `name`, then `stem (2).ext`, `stem (3).ext` and so on.
fn numbered_names(name: &str) -> impl Iterator<Item = String> {
    let (stem, extension) = match name.rfind('.') {
        Some(dot) => name.split_at(dot),
        None => (name, ""),
    };
    std::iter::once(name.to_string())
        .chain((2_u32..).map(move |counter| format!("{stem} ({counter}){extension}")))
}

/// Creates a file in `dir` under the first of the numbered names that is free, so nothing is
/// ever overwritten. Returns it with its path.
pub fn create_new(dir: &Path, name: &str) -> io::Result<(File, PathBuf)> {
    fs::create_dir_all(dir)?;
    for candidate in numbered_names(name) {
        let path = dir.join(candidate);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(file) => return Ok((file, path)),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    Err(ErrorKind::AlreadyExists.into())
}

/// Writes a new file as `create_new` names it, and deletes it when that fails halfway.
/// Returns the path that was written.
pub fn write_new(dir: &Path, name: &str, contents: &[u8]) -> io::Result<PathBuf> {
    let (mut file, path) = create_new(dir, name)?;
    if let Err(error) = file.write_all(contents) {
        drop(file);
        let _ = fs::remove_file(&path);
        return Err(error);
    }
    Ok(path)
}

/// Copies `progress.json` to `progress.v<version>.json`, or to a numbered name when that one
/// holds something else. A copy with the same contents is enough: until the first save the
/// app asks for one at every start.
pub fn keep_old_progress_in(dir: &Path, version: u32) -> io::Result<()> {
    let contents = fs::read(dir.join(STATE_FILE))?;
    let name = format!("progress.v{version}.json");
    for candidate in numbered_names(&name) {
        match fs::read(dir.join(candidate)) {
            Ok(kept) if kept == contents => return Ok(()),
            Ok(_) => {}
            Err(error) if error.kind() == ErrorKind::NotFound => break,
            Err(error) => return Err(error),
        }
    }
    write_new(dir, &name, &contents).map(|_| ())
}

#[tauri::command]
pub fn keep_old_progress(app: AppHandle, version: u32) -> Result<(), String> {
    keep_old_progress_in(&data_dir(&app)?, version).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_state(app: AppHandle, contents: String) -> Result<(), String> {
    write_atomic(&data_dir(&app)?, STATE_FILE, &contents).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn write_atomic_keeps_backup() {
        let dir = tempfile::tempdir().unwrap();
        write_atomic(dir.path(), STATE_FILE, "one").unwrap();
        write_atomic(dir.path(), STATE_FILE, "two").unwrap();
        assert_eq!(
            fs::read_to_string(dir.path().join("progress.json")).unwrap(),
            "two"
        );
        assert_eq!(
            fs::read_to_string(dir.path().join("progress.json.bak")).unwrap(),
            "one"
        );
        assert!(!dir.path().join("progress.json.tmp").exists());
    }

    #[test]
    fn write_new_never_overwrites() {
        let dir = tempfile::tempdir().unwrap();
        let first = write_new(dir.path(), "a.b.zip", b"one").unwrap();
        let second = write_new(dir.path(), "a.b.zip", b"two").unwrap();
        let third = write_new(dir.path(), "a.b.zip", b"three").unwrap();
        assert!(first.ends_with("a.b.zip"));
        assert!(second.ends_with("a.b (2).zip"));
        assert!(third.ends_with("a.b (3).zip"));
        assert_eq!(fs::read_to_string(&first).unwrap(), "one");
        assert_eq!(fs::read_to_string(&second).unwrap(), "two");
    }

    #[test]
    fn plain_file_name_rejects_paths() {
        assert!(is_plain_file_name("x.zip"));
        assert!(is_plain_file_name("x.json"));
        assert!(!is_plain_file_name("..\\x.zip"));
        assert!(!is_plain_file_name("C:x.zip"));
        assert!(!is_plain_file_name("a/b.zip"));
        assert!(!is_plain_file_name(".zip"));
        assert!(!is_plain_file_name("x."));
        assert!(!is_plain_file_name("x"));
        assert!(!is_plain_file_name(""));
    }

    #[test]
    fn keeps_the_old_progress_once() {
        let dir = tempfile::tempdir().unwrap();
        let old = r#"{"version":4,"quests":{}}"#;
        fs::write(dir.path().join(STATE_FILE), old).unwrap();
        keep_old_progress_in(dir.path(), 4).unwrap();
        keep_old_progress_in(dir.path(), 4).unwrap();
        let kept = dir.path().join("progress.v4.json");
        assert_eq!(fs::read_to_string(kept).unwrap(), old);
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 2);
    }

    #[test]
    fn a_different_old_progress_gets_its_own_copy() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("progress.v4.json"), "older").unwrap();
        fs::write(dir.path().join(STATE_FILE), "newer").unwrap();
        // Every start until the first save asks again, and one copy is enough.
        keep_old_progress_in(dir.path(), 4).unwrap();
        keep_old_progress_in(dir.path(), 4).unwrap();
        let read = |name: &str| fs::read_to_string(dir.path().join(name)).unwrap();
        assert_eq!(read("progress.v4.json"), "older");
        assert_eq!(read("progress.v4 (2).json"), "newer");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 3);
    }

    #[test]
    fn an_old_progress_that_is_not_there_cannot_be_kept() {
        let dir = tempfile::tempdir().unwrap();
        assert!(keep_old_progress_in(dir.path(), 4).is_err());
    }

    #[test]
    fn read_optional_missing_is_none() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(read_optional(dir.path(), STATE_FILE).unwrap(), None);
        write_atomic(dir.path(), STATE_FILE, "{}").unwrap();
        assert_eq!(
            read_optional(dir.path(), STATE_FILE).unwrap(),
            Some("{}".into())
        );
    }
}

// The app's own state file (progress.json) in the app data folder.

use std::fs::{self, OpenOptions};
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

pub const STATE_FILE: &str = "progress.json";

/// Writes `name` in `dir` without ever leaving a half-written file: the new contents go to
/// `name.tmp`, the current file is copied to `name.bak`, then `.tmp` replaces `name`.
pub fn write_atomic(dir: &Path, name: &str, contents: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let target = dir.join(name);
    let temp = dir.join(format!("{name}.tmp"));
    fs::write(&temp, contents)?;
    if target.exists() {
        fs::copy(&target, dir.join(format!("{name}.bak")))?;
    }
    fs::rename(&temp, &target)
}

pub fn read_optional(dir: &Path, name: &str) -> io::Result<Option<String>> {
    match fs::read_to_string(dir.join(name)) {
        Ok(contents) => Ok(Some(contents)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn data_dir(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    app.path().app_data_dir().map_err(|error| error.to_string())
}

#[tauri::command]
pub fn load_state(app: AppHandle) -> Result<Option<String>, String> {
    read_optional(&data_dir(&app)?, STATE_FILE).map_err(|error| error.to_string())
}

/// True only for a bare file name ending in `.json`: no path separators or drive colon, not
/// hidden, not empty. Guards the export command against writing outside the Downloads folder.
pub fn is_plain_json_name(name: &str) -> bool {
    name.ends_with(".json") && !name.starts_with('.') && !name.contains(['/', '\\', ':'])
}

/// Writes a new file in `dir` and never overwrites: when `name` exists the file becomes
/// `stem (2).json`, `stem (3).json` and so on. Returns the path that was written.
pub fn write_new(dir: &Path, name: &str, contents: &str) -> io::Result<PathBuf> {
    fs::create_dir_all(dir)?;
    let stem = name.strip_suffix(".json").unwrap_or(name);
    let mut candidate = name.to_string();
    let mut counter = 2;
    loop {
        let path = dir.join(&candidate);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(mut file) => {
                file.write_all(contents.as_bytes())?;
                return Ok(path);
            }
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {
                candidate = format!("{stem} ({counter}).json");
                counter += 1;
            }
            Err(error) => return Err(error),
        }
    }
}

#[tauri::command]
pub fn export_progress(
    app: AppHandle,
    file_name: String,
    contents: String,
) -> Result<String, String> {
    if !is_plain_json_name(&file_name) {
        return Err("bad-file-name".into());
    }
    let dir = app
        .path()
        .download_dir()
        .map_err(|error| error.to_string())?;
    write_new(&dir, &file_name, &contents)
        .map(|path| path.to_string_lossy().into_owned())
        .map_err(|error| error.to_string())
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
        let first = write_new(dir.path(), "a.json", "one").unwrap();
        let second = write_new(dir.path(), "a.json", "two").unwrap();
        assert!(first.ends_with("a.json"));
        assert!(second.to_string_lossy().ends_with("a (2).json"));
        assert_eq!(fs::read_to_string(&first).unwrap(), "one");
        assert_eq!(fs::read_to_string(&second).unwrap(), "two");
    }

    #[test]
    fn plain_json_name_rejects_paths() {
        assert!(is_plain_json_name("x.json"));
        assert!(!is_plain_json_name("..\\x.json"));
        assert!(!is_plain_json_name("C:x.json"));
        assert!(!is_plain_json_name("a/b.json"));
        assert!(!is_plain_json_name(".json"));
        assert!(!is_plain_json_name("x.txt"));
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

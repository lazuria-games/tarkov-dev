// The app's own state file (progress.json) in the app data folder.

use std::fs;
use std::io::{self, ErrorKind};
use std::path::Path;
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

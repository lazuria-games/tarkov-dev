// Read-only access to the game's log and screenshot folders. Nothing in this module
// opens a file for writing: the app must never change anything in the game's folders.

use serde::Serialize;
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::State;

/// Most bytes returned by one read_appended call.
pub const MAX_READ: u64 = 8 * 1024 * 1024;

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Appended {
    pub text: String,
    pub next_offset: u64,
}

/// Folders the frontend may read from, set by set_read_roots.
#[derive(Default)]
pub struct ReadRoots(pub Mutex<Vec<PathBuf>>);

/// True when `path` resolves to a location inside one of `roots`.
pub fn is_inside(roots: &[PathBuf], path: &Path) -> bool {
    match path.canonicalize() {
        Ok(resolved) => roots.iter().any(|root| resolved.starts_with(root)),
        Err(_) => false,
    }
}

/// Reads the complete lines added to `path` since `offset`. Starts over from 0 when the
/// file is now shorter than `offset` (it was replaced). A trailing partial line is left for
/// the next call, unless it alone fills the whole `max` buffer.
pub fn read_appended_from(path: &Path, offset: u64, max: u64) -> io::Result<Appended> {
    let mut file = File::open(path)?;
    let len = file.metadata()?.len();
    let start = if len < offset { 0 } else { offset };
    file.seek(SeekFrom::Start(start))?;
    let mut buffer = Vec::new();
    file.take(max.min(len - start)).read_to_end(&mut buffer)?;

    let keep = match buffer.iter().rposition(|&byte| byte == b'\n') {
        Some(last_newline) => last_newline + 1,
        None if buffer.len() as u64 == max => buffer.len(),
        None => 0,
    };
    buffer.truncate(keep);
    Ok(Appended {
        text: String::from_utf8_lossy(&buffer).into_owned(),
        next_offset: start + keep as u64,
    })
}

fn check_readable(path: &Path, roots: &State<'_, ReadRoots>) -> Result<(), String> {
    if !path.exists() {
        return Err("not-found".into());
    }
    let roots = roots.0.lock().map_err(|error| error.to_string())?;
    if !is_inside(&roots, path) {
        return Err("outside-roots".into());
    }
    Ok(())
}

#[tauri::command]
pub fn set_read_roots(roots: Vec<String>, state: State<'_, ReadRoots>) -> Result<(), String> {
    // A root that does not exist yet is kept as given; list_dir reports it as not-found.
    let resolved = roots
        .iter()
        .map(|root| {
            let path = PathBuf::from(root);
            path.canonicalize().unwrap_or(path)
        })
        .collect();
    *state.0.lock().map_err(|error| error.to_string())? = resolved;
    Ok(())
}

#[tauri::command]
pub fn list_dir(path: String, state: State<'_, ReadRoots>) -> Result<Vec<String>, String> {
    let path = PathBuf::from(path);
    check_readable(&path, &state)?;
    let mut names = std::fs::read_dir(&path)
        .map_err(|error| error.to_string())?
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .collect::<Vec<_>>();
    names.sort();
    Ok(names)
}

#[tauri::command]
pub fn read_appended(
    path: String,
    offset: u64,
    state: State<'_, ReadRoots>,
) -> Result<Appended, String> {
    let path = PathBuf::from(path);
    check_readable(&path, &state)?;
    read_appended_from(&path, offset, MAX_READ).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::io::Write;

    fn file_with(dir: &tempfile::TempDir, contents: &str) -> PathBuf {
        let path = dir.path().join("application_000.log");
        fs::write(&path, contents).unwrap();
        path
    }

    #[test]
    fn stops_at_last_newline() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, "a\nb\nhalf");
        let read = read_appended_from(&path, 0, MAX_READ).unwrap();
        assert_eq!(
            read,
            Appended {
                text: "a\nb\n".into(),
                next_offset: 4
            }
        );
    }

    #[test]
    fn continues_from_offset() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, "a\nb\nhalf");
        let mut file = fs::OpenOptions::new().append(true).open(&path).unwrap();
        file.write_all(b"line\n").unwrap();
        let read = read_appended_from(&path, 4, MAX_READ).unwrap();
        assert_eq!(
            read,
            Appended {
                text: "halfline\n".into(),
                next_offset: 13
            }
        );
    }

    #[test]
    fn restarts_when_file_shrank() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, "x\ny\n");
        let read = read_appended_from(&path, 100, MAX_READ).unwrap();
        assert_eq!(
            read,
            Appended {
                text: "x\ny\n".into(),
                next_offset: 4
            }
        );
    }

    #[test]
    fn respects_max() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, &"123456789\n".repeat(10));
        let read = read_appended_from(&path, 0, 25).unwrap();
        assert_eq!(read.text, "123456789\n123456789\n");
        assert_eq!(read.next_offset, 20);
    }

    #[test]
    fn long_line_filling_the_buffer_is_returned() {
        let dir = tempfile::tempdir().unwrap();
        let path = file_with(&dir, "0123456789");
        let read = read_appended_from(&path, 0, 4).unwrap();
        assert_eq!(
            read,
            Appended {
                text: "0123".into(),
                next_offset: 4
            }
        );
    }

    #[test]
    fn is_inside_accepts_child_rejects_sibling_and_parent_traversal() {
        let dir = tempfile::tempdir().unwrap();
        let logs = dir.path().join("logs");
        let other = dir.path().join("other");
        fs::create_dir_all(logs.join("a")).unwrap();
        fs::create_dir_all(&other).unwrap();
        let roots = vec![logs.canonicalize().unwrap()];
        assert!(is_inside(&roots, &logs.join("a")));
        assert!(!is_inside(&roots, &other));
        assert!(!is_inside(&roots, &logs.join("..").join("other")));
    }
}

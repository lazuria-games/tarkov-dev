// The export: one .zip with progress.json and the photos it lists. An archive comes from a
// file the player picked, so nothing in it is trusted: not its names, not its sizes. It is read
// from the disk as it is needed: the page could hand over hundreds of MB only by stopping the
// window for seconds, or for good.

use crate::photos::{
    MAX_PHOTO_BYTES, PHOTOS_DIR, has_photo, is_photo_name, listed_photos, read_photo, write_photo,
};
use crate::state_file::{STATE_FILE, create_new, data_dir, is_plain_file_name};
use serde::Serialize;
use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::{BufReader, ErrorKind, Read, Seek, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// Largest progress.json taken from an archive, or on its own. A real one is some 20 KB plus
/// the notes; a few KB of .zip can unpack to gigabytes.
pub const MAX_PROGRESS_BYTES: usize = 16 * 1024 * 1024;

const NOT_AN_ARCHIVE: &str = "not-a-progress-archive";

/// What the page learns of the file the player picked.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct PickedFile {
    pub progress: String,
    /// File names of the listed photos that are in the archive. None for a file that isn't one.
    pub photos: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
pub struct Exported {
    pub path: String,
    pub missing: usize,
}

fn entry_name(photo: &str) -> String {
    format!("{PHOTOS_DIR}/{photo}")
}

/// Writes the progress and the named photos. Returns how many photos had no usable file: not
/// there, unreadable, or not a photo, over which the import would refuse the whole archive. Only
/// the archive itself can fail, so one bad photo never stops an export.
pub fn write_archive(
    file: File,
    progress: &str,
    photos_dir: &Path,
    names: &[String],
) -> Result<usize, String> {
    if !names.iter().all(|name| is_photo_name(name)) {
        return Err("bad-photo-name".into());
    }
    let options = SimpleFileOptions::default();
    let deflated = options.compression_method(CompressionMethod::Deflated);
    // WebP doesn't get any smaller.
    let stored = options.compression_method(CompressionMethod::Stored);

    let mut zip = ZipWriter::new(file);
    zip.start_file(STATE_FILE, deflated)
        .map_err(|error| error.to_string())?;
    zip.write_all(progress.as_bytes())
        .map_err(|error| error.to_string())?;
    let mut missing = 0;
    for name in names.iter().collect::<BTreeSet<_>>() {
        // Read whole before its entry starts: half a photo would be a damaged one.
        let Some(bytes) = read_photo(photos_dir, name) else {
            missing += 1;
            continue;
        };
        zip.start_file(entry_name(name), stored)
            .map_err(|error| error.to_string())?;
        zip.write_all(&bytes).map_err(|error| error.to_string())?;
    }
    zip.finish().map_err(|error| error.to_string())?;
    Ok(missing)
}

/// Writes a new archive in `dir`, never over another file. A failed one is deleted.
pub fn export_to(
    dir: &Path,
    file_name: &str,
    progress: &str,
    photos_dir: &Path,
    names: &[String],
) -> Result<Exported, String> {
    if !is_plain_file_name(file_name) || !file_name.ends_with(".zip") {
        return Err("bad-file-name".into());
    }
    let (file, path) = create_new(dir, file_name).map_err(|error| error.to_string())?;
    match write_archive(file, progress, photos_dir, names) {
        Ok(missing) => Ok(Exported {
            path: path.to_string_lossy().into_owned(),
            missing,
        }),
        Err(error) => {
            let _ = fs::remove_file(&path);
            Err(error)
        }
    }
}

/// The contents of one entry, None when there is none of that name. `limit` counts the bytes
/// that really come out, whatever size the archive declares. Reading to the end also checks
/// the entry's checksum.
fn read_entry<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
    name: &str,
    limit: usize,
) -> Result<Option<Vec<u8>>, String> {
    let Some(index) = archive.index_for_name_raw(name.as_bytes()) else {
        return Ok(None);
    };
    let entry = archive.by_index(index).map_err(|error| error.to_string())?;
    let mut bytes = Vec::new();
    entry
        .take(limit as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() > limit {
        return Err("too-big".into());
    }
    Ok(Some(bytes))
}

/// An open export, what the page learns of it, and the photos its progress lists, sorted.
struct OpenArchive<R> {
    archive: ZipArchive<R>,
    file: PickedFile,
    listed: Vec<String>,
}

/// Opens an export without writing anything. None when it isn't one.
fn open_archive<R: Read + Seek>(reader: R) -> Option<OpenArchive<R>> {
    let mut archive = ZipArchive::new(reader).ok()?;
    // Two files of one name: it can't be told which one is meant, and the app writes none.
    if archive.has_duplicate_names() {
        return None;
    }
    let progress = read_entry(&mut archive, STATE_FILE, MAX_PROGRESS_BYTES).ok()??;
    let progress = String::from_utf8(progress).ok()?;
    let mut listed = listed_photos(&progress)?.into_iter().collect::<Vec<_>>();
    listed.sort();
    let held = listed
        .iter()
        .filter(|name| {
            archive
                .index_for_name_raw(entry_name(name).as_bytes())
                .is_some()
        })
        .cloned()
        .collect();
    Some(OpenArchive {
        archive,
        file: PickedFile {
            progress,
            photos: Some(held),
        },
        listed,
    })
}

/// Reads an export, or a progress file on its own, whatever its name is. A .zip is known by its
/// first bytes.
fn read_picked(mut file: File) -> Result<PickedFile, String> {
    let mut start = Vec::new();
    (&mut file)
        .take(2)
        .read_to_end(&mut start)
        .and_then(|_| file.rewind())
        .map_err(|error| error.to_string())?;
    if start == b"PK" {
        let opened = open_archive(BufReader::new(file)).ok_or(NOT_AN_ARCHIVE)?;
        return Ok(opened.file);
    }
    let mut bytes = Vec::new();
    file.take(MAX_PROGRESS_BYTES as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() > MAX_PROGRESS_BYTES {
        return Err(NOT_AN_ARCHIVE.into());
    }
    let text = String::from_utf8(bytes).map_err(|_| NOT_AN_ARCHIVE)?;
    Ok(PickedFile {
        // The mark some editors put in front isn't JSON.
        progress: text.strip_prefix('\u{feff}').unwrap_or(&text).to_string(),
        photos: None,
    })
}

/// The archive last picked, with what the page was told of it. Only its path is kept, so that the
/// page never names one.
#[derive(Default)]
pub struct PickedArchive(Mutex<Option<(PathBuf, PickedFile)>>);

impl PickedArchive {
    /// Reads a file the player picked. From then on the one picked before is forgotten, also
    /// when this one can't be used.
    pub fn read(&self, path: &Path) -> Result<PickedFile, String> {
        // Held while reading: a file picked later waits, so it is also the one that is kept.
        let mut kept = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        *kept = None;
        let file = read_picked(open_file(path)?)?;
        if file.photos.is_some() {
            *kept = Some((path.to_path_buf(), file.clone()));
        }
        Ok(file)
    }

    /// Writes the photos of the picked archive and returns how many were new. The player agreed
    /// to what the file held when it was picked, so one that holds something else by now is
    /// refused.
    pub fn import_photos(&self, photos_dir: &Path) -> Result<usize, String> {
        let kept = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let (path, picked) = kept.as_ref().ok_or("nothing-picked")?;
        let file = open_file(path)?;
        let size = file.metadata().map_err(|error| error.to_string())?.len();
        let opened = open_archive(BufReader::new(file))
            .filter(|opened| opened.file == *picked)
            .ok_or("file-changed")?;
        import_photos_from(opened, size, photos_dir)
    }
}

fn open_file(path: &Path) -> Result<File, String> {
    File::open(path).map_err(|error| match error.kind() {
        ErrorKind::NotFound => "file-gone".into(),
        _ => error.to_string(),
    })
}

/// Writes the photos the archive's progress lists and returns how many were new. It asks the
/// archive for those names instead of going through its entries, so a path in it is never
/// used. After a failure the photos it wrote are deleted again.
fn import_photos_from<R: Read + Seek>(
    opened: OpenArchive<R>,
    archive_size: u64,
    photos_dir: &Path,
) -> Result<usize, String> {
    let mut archive = opened.archive;
    // WebP hardly gets smaller in a .zip, so photos that add up to far more than the whole
    // archive are there to fill the disk.
    let mut budget = archive_size.saturating_mul(2);
    let mut written = Vec::new();
    for name in opened.listed {
        // Only names without a photo go on, so what is deleted below was never the player's.
        if has_photo(photos_dir, &name) {
            continue;
        }
        match import_photo(&mut archive, photos_dir, &name, &mut budget) {
            Ok(true) => written.push(name),
            Ok(false) => {}
            Err(error) => {
                for name in &written {
                    let _ = fs::remove_file(photos_dir.join(name));
                }
                return Err(error);
            }
        }
    }
    Ok(written.len())
}

/// Writes one photo of the archive, false when the archive doesn't have it. Its size is taken
/// from `budget`, the bytes all photos may still add up to.
fn import_photo<R: Read + Seek>(
    archive: &mut ZipArchive<R>,
    photos_dir: &Path,
    name: &str,
    budget: &mut u64,
) -> Result<bool, String> {
    let limit = (MAX_PHOTO_BYTES as u64).min(*budget) as usize;
    let photo = match read_entry(archive, &entry_name(name), limit) {
        Ok(Some(photo)) => photo,
        Ok(None) => return Ok(false),
        Err(error) if error == "too-big" => return Err(error),
        Err(_) => return Err("damaged-photo".into()),
    };
    write_photo(photos_dir, name, &photo)?;
    *budget -= photo.len() as u64;
    Ok(true)
}

#[tauri::command(async)]
pub fn export_progress(
    app: AppHandle,
    file_name: String,
    contents: String,
    photos: Vec<String>,
) -> Result<Exported, String> {
    let downloads = app
        .path()
        .download_dir()
        .map_err(|error| error.to_string())?;
    let photos_dir = data_dir(&app)?.join(PHOTOS_DIR);
    export_to(&downloads, &file_name, &contents, &photos_dir, &photos)
}

/// Lets the player pick an export or a .json, and reads it. None when they cancel, which leaves
/// the file picked before as it was. Async, so that the dialog doesn't wait on the main thread.
#[tauri::command(async)]
pub fn pick_progress_file(
    app: AppHandle,
    window: WebviewWindow,
    picked: State<'_, PickedArchive>,
) -> Result<Option<PickedFile>, String> {
    let mut dialog = app.dialog().file().set_parent(&window);
    // Where the exports are.
    if let Ok(downloads) = app.path().download_dir() {
        dialog = dialog.set_directory(downloads);
    }
    let Some(path) = dialog
        .set_title("Import progress file")
        .add_filter("Progress export", &["zip", "json"])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = path.into_path().map_err(|error| error.to_string())?;
    picked.read(&path).map(Some)
}

#[tauri::command(async)]
pub fn import_photos(app: AppHandle, picked: State<'_, PickedArchive>) -> Result<(), String> {
    picked
        .import_photos(&data_dir(&app)?.join(PHOTOS_DIR))
        .map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::photos::tests::{FIRST, SECOND, THIRD, progress_with, webp};
    use std::fs;
    use std::io::Cursor;
    use std::path::PathBuf;
    use tempfile::TempDir;

    fn deflated() -> SimpleFileOptions {
        SimpleFileOptions::default().compression_method(CompressionMethod::Deflated)
    }

    fn stored() -> SimpleFileOptions {
        SimpleFileOptions::default().compression_method(CompressionMethod::Stored)
    }

    /// A .zip with these entries, good names or not.
    fn zip_of(entries: &[(&str, &[u8])], options: SimpleFileOptions) -> Vec<u8> {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, bytes) in entries {
            zip.start_file(*name, options).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    fn photo_entry(name: &str) -> String {
        format!("photos/{name}")
    }

    fn replace_all(bytes: &mut [u8], from: &[u8], to: &[u8]) -> usize {
        assert_eq!(from.len(), to.len());
        let mut count = 0;
        for start in 0..=bytes.len() - from.len() {
            if bytes[start..].starts_with(from) {
                bytes[start..start + to.len()].copy_from_slice(to);
                count += 1;
            }
        }
        count
    }

    /// An import folder inside another one, to see anything that lands beside it.
    fn import_dir() -> (TempDir, PathBuf) {
        let data = tempfile::tempdir().unwrap();
        let photos = data.path().join("photos");
        (data, photos)
    }

    /// Picks a file with these bytes, as the player does, and tells what the app learns of it.
    fn pick(bytes: &[u8]) -> Result<PickedFile, String> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("picked");
        fs::write(&path, bytes).unwrap();
        PickedArchive::default().read(&path)
    }

    /// Picks an archive with these bytes and takes its photos out.
    fn import(bytes: &[u8], photos_dir: &Path) -> Result<usize, String> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("picked");
        fs::write(&path, bytes).unwrap();
        let picked = PickedArchive::default();
        picked.read(&path)?;
        picked.import_photos(photos_dir)
    }

    fn names_in(dir: &Path) -> Vec<String> {
        let Ok(entries) = fs::read_dir(dir) else {
            return Vec::new();
        };
        let mut names = entries
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect::<Vec<_>>();
        names.sort();
        names
    }

    #[test]
    fn round_trip_with_a_missing_photo() {
        let (source, photos) = import_dir();
        fs::create_dir(&photos).unwrap();
        fs::write(photos.join(FIRST), webp(b"a photo")).unwrap();
        let progress = progress_with(&[FIRST, SECOND]);
        let path = source.path().join("export.zip");
        let names = [FIRST.to_string(), SECOND.to_string()];
        let file = File::create(&path).unwrap();
        assert_eq!(write_archive(file, &progress, &photos, &names).unwrap(), 1);

        let bytes = fs::read(&path).unwrap();
        let info = pick(&bytes).unwrap();
        assert_eq!(info.progress, progress);
        assert_eq!(info.photos.unwrap(), [FIRST]);

        let (_target, imported) = import_dir();
        assert_eq!(import(&bytes, &imported).unwrap(), 1);
        assert_eq!(fs::read(imported.join(FIRST)).unwrap(), webp(b"a photo"));
        assert_eq!(names_in(&imported), [FIRST]);
    }

    #[test]
    fn importing_leaves_the_photos_already_there() {
        let progress = progress_with(&[FIRST, SECOND]);
        let bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &webp(b"theirs")),
                (&photo_entry(SECOND), &webp(b"new")),
            ],
            stored(),
        );
        let (_data, photos) = import_dir();
        fs::create_dir(&photos).unwrap();
        fs::write(photos.join(FIRST), webp(b"mine")).unwrap();
        assert_eq!(import(&bytes, &photos).unwrap(), 1);
        assert_eq!(fs::read(photos.join(FIRST)).unwrap(), webp(b"mine"));
        assert_eq!(fs::read(photos.join(SECOND)).unwrap(), webp(b"new"));
    }

    #[test]
    fn refuses_an_archive_that_is_not_a_progress_export() {
        let progress = progress_with(&[FIRST]);
        let good = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &webp(&[7; 500])),
            ],
            deflated(),
        );
        assert!(pick(&good).is_ok());
        let bad: [(&str, Vec<u8>); 7] = [
            ("bytes that are no text", vec![0xff, 0xfe, 0]),
            ("a progress file that is too long", {
                let mut long = progress.clone().into_bytes();
                long.resize(MAX_PROGRESS_BYTES + 1, b' ');
                long
            }),
            ("only its start", b"PK".to_vec()),
            (
                "no progress.json",
                zip_of(&[("readme.txt", b"hello")], deflated()),
            ),
            ("half an archive", good[..good.len() / 2].to_vec()),
            (
                "a progress.json that isn't one",
                zip_of(&[("progress.json", b"hello")], deflated()),
            ),
            (
                "a progress.json that isn't text",
                zip_of(&[("progress.json", &[0xff, 0xfe, 0])], deflated()),
            ),
        ];
        for (what, bytes) in bad {
            let (data, photos) = import_dir();
            assert_eq!(
                pick(&bytes).unwrap_err(),
                "not-a-progress-archive",
                "{what}"
            );
            assert_eq!(
                import(&bytes, &photos).unwrap_err(),
                "not-a-progress-archive",
                "{what}"
            );
            assert!(names_in(data.path()).is_empty(), "{what}");
        }
    }

    #[test]
    fn only_writes_listed_photos_under_their_own_names() {
        let progress = progress_with(&[FIRST, "../evil.webp", "evil.webp"]);
        let photo = webp(b"photo");
        let bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                ("photos/../evil.webp", &photo),
                ("photos/evil.webp", &photo),
                ("evil.webp", &photo),
                (SECOND, &photo),
                (&photo_entry(THIRD), &photo),
                (&photo_entry(FIRST), &photo),
            ],
            stored(),
        );
        assert_eq!(pick(&bytes).unwrap().photos.unwrap(), [FIRST]);
        let (data, photos) = import_dir();
        assert_eq!(import(&bytes, &photos).unwrap(), 1);
        assert_eq!(names_in(&photos), [FIRST]);
        assert_eq!(names_in(data.path()), ["photos"]);
    }

    #[test]
    fn a_damaged_photo_fails_the_import() {
        let progress = progress_with(&[FIRST]);
        let content = [7; 500];
        let entries: [(&str, &[u8]); 2] = [
            ("progress.json", progress.as_bytes()),
            (&photo_entry(FIRST), &webp(&content)),
        ];
        let mut changed = zip_of(&entries, stored());
        assert_eq!(replace_all(&mut changed, &content, &[8; 500]), 1);
        let not_webp = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), b"<html>not a photo</html>"),
            ],
            stored(),
        );
        for (bytes, reason) in [(changed, "damaged-photo"), (not_webp, "not-webp")] {
            let (_data, photos) = import_dir();
            assert_eq!(import(&bytes, &photos).unwrap_err(), reason);
            assert!(names_in(&photos).is_empty());
        }
    }

    #[test]
    fn importing_replaces_a_broken_photo() {
        let progress = progress_with(&[FIRST]);
        let bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &webp(b"whole")),
            ],
            stored(),
        );
        let (_data, photos) = import_dir();
        fs::create_dir(&photos).unwrap();
        fs::write(photos.join(FIRST), [0; 4096]).unwrap();
        assert_eq!(import(&bytes, &photos).unwrap(), 1);
        assert_eq!(fs::read(photos.join(FIRST)).unwrap(), webp(b"whole"));
    }

    #[test]
    fn a_failed_import_takes_back_only_its_own_photos() {
        // Photos are written in the order of their names, so the last one fails.
        let progress = progress_with(&[FIRST, SECOND, THIRD]);
        let bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &webp(b"new")),
                (&photo_entry(SECOND), &webp(b"theirs")),
                (&photo_entry(THIRD), b"<html>not a photo</html>"),
            ],
            stored(),
        );
        let (_data, photos) = import_dir();
        fs::create_dir(&photos).unwrap();
        fs::write(photos.join(SECOND), webp(b"mine")).unwrap();
        assert_eq!(import(&bytes, &photos).unwrap_err(), "not-webp");
        assert_eq!(names_in(&photos), [SECOND]);
        assert_eq!(fs::read(photos.join(SECOND)).unwrap(), webp(b"mine"));
    }

    #[test]
    fn a_bomb_is_stopped_while_it_is_read() {
        let mut big_progress = progress_with(&[]).into_bytes();
        big_progress.resize(MAX_PROGRESS_BYTES + 1, b' ');
        let bytes = zip_of(&[("progress.json", &big_progress)], deflated());
        assert!(bytes.len() < 1024 * 1024);
        assert_eq!(pick(&bytes).unwrap_err(), "not-a-progress-archive");
        big_progress.pop();
        let bytes = zip_of(&[("progress.json", &big_progress)], deflated());
        assert!(pick(&bytes).is_ok());

        // Within the limit of one photo, but far more than an archive this small can hold.
        let progress = progress_with(&[FIRST]);
        let bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &webp(&vec![0; MAX_PHOTO_BYTES / 2])),
            ],
            deflated(),
        );
        let (_data, photos) = import_dir();
        assert_eq!(import(&bytes, &photos).unwrap_err(), "too-big");
        assert!(names_in(&photos).is_empty());
    }

    #[test]
    fn a_photo_over_the_limit_fails_the_import() {
        let progress = progress_with(&[FIRST]);
        let mut bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &webp(&vec![0; MAX_PHOTO_BYTES])),
            ],
            stored(),
        );
        // Its last byte is wrong, which only shows when it is read to the end.
        let directory = bytes
            .windows(4)
            .position(|window| window == b"PK\x01\x02")
            .unwrap();
        bytes[directory - 1] = 1;
        let (_data, photos) = import_dir();
        assert_eq!(import(&bytes, &photos).unwrap_err(), "too-big");
        assert!(names_in(&photos).is_empty());
    }

    #[test]
    fn sizes_the_archive_declares_are_not_trusted() {
        let progress = progress_with(&[FIRST]);
        let photo = webp(b"photo");
        let mut bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                (&photo_entry(FIRST), &photo),
            ],
            stored(),
        );
        // The photo's compressed and real sizes, side by side in both of its headers.
        let sizes = (photo.len() as u32).to_le_bytes().repeat(2);
        let huge = 0xffff_fff0_u32.to_le_bytes().repeat(2);
        assert_eq!(replace_all(&mut bytes, &sizes, &huge), 2);
        let (_data, photos) = import_dir();
        assert!(import(&bytes, &photos).is_err());
        assert!(names_in(&photos).is_empty());
    }

    #[test]
    fn refuses_an_archive_with_the_same_name_twice() {
        let progress = progress_with(&[FIRST]);
        let other = progress_with(&[SECOND]);
        let mut bytes = zip_of(
            &[
                ("progress.json", progress.as_bytes()),
                ("progress.jsoX", other.as_bytes()),
            ],
            stored(),
        );
        assert_eq!(
            replace_all(&mut bytes, b"progress.jsoX", b"progress.json"),
            2
        );
        assert_eq!(pick(&bytes).unwrap_err(), "not-a-progress-archive");
    }

    #[test]
    fn an_export_never_overwrites_and_tells_where_it_is() {
        let (data, photos) = import_dir();
        let progress = progress_with(&[FIRST]);
        // The same photo asked for twice goes in once.
        let names = [FIRST.to_string(), FIRST.to_string()];
        fs::create_dir(&photos).unwrap();
        fs::write(photos.join(FIRST), webp(b"photo")).unwrap();
        let downloads = data.path().join("Downloads");
        let export = || export_to(&downloads, "a.zip", &progress, &photos, &names).unwrap();
        let first = export();
        let second = export();
        assert_eq!((first.missing, second.missing), (0, 0));
        assert!(first.path.ends_with("a.zip"));
        assert!(second.path.ends_with("a (2).zip"));
        let info = pick(&fs::read(second.path).unwrap()).unwrap();
        assert_eq!(info.photos.unwrap(), [FIRST]);
    }

    #[test]
    fn an_export_that_fails_leaves_no_file() {
        let (data, photos) = import_dir();
        let downloads = data.path().join("Downloads");
        fs::create_dir(&downloads).unwrap();
        let export = |file_name: &str, names: &[String]| {
            export_to(&downloads, file_name, "{}", &photos, names).unwrap_err()
        };
        assert_eq!(export("a.json", &[]), "bad-file-name");
        assert_eq!(export("../a.zip", &[]), "bad-file-name");
        assert_eq!(
            export("a.zip", &["../progress.webp".to_string()]),
            "bad-photo-name"
        );
        assert!(names_in(&downloads).is_empty());
    }

    #[test]
    fn an_archive_that_cannot_be_written_is_an_error() {
        let (data, photos) = import_dir();
        let path = data.path().join("a.zip");
        fs::write(&path, "").unwrap();
        // Opened for reading only, so every write fails.
        let file = File::open(&path).unwrap();
        assert!(write_archive(file, "{}", &photos, &[]).is_err());
    }

    #[test]
    fn a_photo_that_cannot_be_read_is_missing_from_the_export() {
        let (data, photos) = import_dir();
        // A folder in the photo's place can't be read.
        fs::create_dir_all(photos.join(FIRST)).unwrap();
        fs::write(photos.join(SECOND), webp(b"photo")).unwrap();
        let progress = progress_with(&[FIRST, SECOND]);
        let names = [FIRST.to_string(), SECOND.to_string()];
        let exported = export_to(data.path(), "a.zip", &progress, &photos, &names).unwrap();
        assert_eq!(exported.missing, 1);
        let bytes = fs::read(exported.path).unwrap();
        assert_eq!(pick(&bytes).unwrap().photos.unwrap(), [SECOND]);
        let (_target, imported) = import_dir();
        assert_eq!(import(&bytes, &imported).unwrap(), 1);
    }

    #[test]
    fn a_file_that_is_no_photo_is_left_out_of_the_export() {
        // Otherwise the export would look fine and then be refused by the import.
        let (data, photos) = import_dir();
        fs::create_dir(&photos).unwrap();
        fs::write(photos.join(FIRST), b"").unwrap();
        let progress = progress_with(&[FIRST]);
        let exported =
            export_to(data.path(), "a.zip", &progress, &photos, &[FIRST.into()]).unwrap();
        assert_eq!(exported.missing, 1);
        let info = pick(&fs::read(exported.path).unwrap()).unwrap();
        assert!(info.photos.unwrap().is_empty());
    }

    #[test]
    fn a_json_is_picked_as_it_is() {
        // The page judges its text, so anything that is text goes through.
        for text in [progress_with(&[FIRST]).as_str(), "", "P", "holiday"] {
            let picked = pick(text.as_bytes()).unwrap();
            assert_eq!(picked.progress, text);
            assert_eq!(picked.photos, None);
        }
        // Windows' own editor can put a mark in front, which JSON doesn't allow.
        assert_eq!(pick(b"\xef\xbb\xbf{}").unwrap().progress, "{}");
        let longest = vec![b' '; MAX_PROGRESS_BYTES];
        assert_eq!(pick(&longest).unwrap().progress.len(), MAX_PROGRESS_BYTES);
    }

    /// An archive with these photos, all with the same content.
    fn archive_of(names: &[&str], content: &[u8]) -> Vec<u8> {
        let progress = progress_with(names);
        let photo = webp(content);
        let entries = names
            .iter()
            .map(|name| photo_entry(name))
            .collect::<Vec<_>>();
        let mut all: Vec<(&str, &[u8])> = vec![("progress.json", progress.as_bytes())];
        all.extend(
            entries
                .iter()
                .map(|entry| (entry.as_str(), photo.as_slice())),
        );
        zip_of(&all, stored())
    }

    #[test]
    fn without_a_picked_archive_no_photos_come_in() {
        let (data, photos) = import_dir();
        let path = data.path().join("picked");
        let picked = PickedArchive::default();
        assert_eq!(picked.import_photos(&photos).unwrap_err(), "nothing-picked");

        // What was picked before doesn't count once something else was, whatever that is.
        for later in [b"{}".as_slice(), b"PK, but no archive"] {
            fs::write(&path, archive_of(&[FIRST], b"photo")).unwrap();
            picked.read(&path).unwrap();
            let other = data.path().join("other");
            fs::write(&other, later).unwrap();
            let _ = picked.read(&other);
            assert_eq!(picked.import_photos(&photos).unwrap_err(), "nothing-picked");
        }
        picked.read(&path).unwrap();
        assert!(picked.read(&data.path().join("no such file")).is_err());
        assert_eq!(picked.import_photos(&photos).unwrap_err(), "nothing-picked");
        assert!(names_in(&photos).is_empty());
    }

    #[test]
    fn a_picked_archive_that_is_gone_or_changed_brings_nothing() {
        let (data, photos) = import_dir();
        let path = data.path().join("picked.zip");
        let original = archive_of(&[FIRST], b"photo");
        fs::write(&path, &original).unwrap();
        let picked = PickedArchive::default();
        picked.read(&path).unwrap();

        // The player agreed to another progress, or to more photos, than these hold.
        let progress = progress_with(&[FIRST]);
        let without_photo = zip_of(&[("progress.json", progress.as_bytes())], stored());
        for changed in [
            archive_of(&[FIRST, SECOND], b"photo"),
            without_photo,
            original[..original.len() / 2].to_vec(),
            b"{}".to_vec(),
            Vec::new(),
        ] {
            fs::write(&path, changed).unwrap();
            assert_eq!(picked.import_photos(&photos).unwrap_err(), "file-changed");
        }
        fs::remove_file(&path).unwrap();
        assert_eq!(picked.import_photos(&photos).unwrap_err(), "file-gone");
        assert_eq!(names_in(data.path()), Vec::<String>::new());

        // Back as it was, it can be tried again without picking it again.
        fs::write(&path, &original).unwrap();
        assert_eq!(picked.import_photos(&photos).unwrap(), 1);
        assert_eq!(picked.import_photos(&photos).unwrap(), 0);
    }
}

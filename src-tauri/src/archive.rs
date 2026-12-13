// The export: one .zip with progress.json and the photos it lists. An archive comes from a
// file the player picked, so nothing in it is trusted: not its names, not its sizes.

use crate::photos::{
    MAX_PHOTO_BYTES, PHOTOS_DIR, has_photo, is_photo_name, listed_photos, raw_body, read_photo,
    write_photo,
};
use crate::state_file::{STATE_FILE, create_new, data_dir, is_plain_file_name};
use serde::Serialize;
use std::collections::BTreeSet;
use std::fs::{self, File};
use std::io::{Cursor, Read, Write};
use std::path::Path;
use tauri::ipc::Request;
use tauri::{AppHandle, Manager};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// Largest progress.json taken from an archive. A real one is some 20 KB plus the notes; a
/// few KB of .zip can unpack to gigabytes.
pub const MAX_PROGRESS_BYTES: usize = 16 * 1024 * 1024;

const NOT_AN_ARCHIVE: &str = "not-a-progress-archive";

#[derive(Debug, Serialize)]
pub struct ArchiveInfo {
    pub progress: String,
    /// File names of the listed photos that are in the archive.
    pub photos: Vec<String>,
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

type Archive<'a> = ZipArchive<Cursor<&'a [u8]>>;

/// The contents of one entry, None when there is none of that name. `limit` counts the bytes
/// that really come out, whatever size the archive declares. Reading to the end also checks
/// the entry's checksum.
fn read_entry(archive: &mut Archive, name: &str, limit: usize) -> Result<Option<Vec<u8>>, String> {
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

/// Opens an export: the archive, its progress and the photos that one lists, sorted.
fn open_archive(bytes: &[u8]) -> Option<(Archive<'_>, String, Vec<String>)> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).ok()?;
    // Two files of one name: it can't be told which one is meant, and the app writes none.
    if archive.has_duplicate_names() {
        return None;
    }
    let progress = read_entry(&mut archive, STATE_FILE, MAX_PROGRESS_BYTES).ok()??;
    let progress = String::from_utf8(progress).ok()?;
    let mut listed = listed_photos(&progress)?.into_iter().collect::<Vec<_>>();
    listed.sort();
    Some((archive, progress, listed))
}

/// Looks inside an export without writing anything.
pub fn read_archive(bytes: &[u8]) -> Result<ArchiveInfo, String> {
    let (archive, progress, mut photos) = open_archive(bytes).ok_or(NOT_AN_ARCHIVE)?;
    photos.retain(|name| {
        archive
            .index_for_name_raw(entry_name(name).as_bytes())
            .is_some()
    });
    Ok(ArchiveInfo { progress, photos })
}

/// Writes the photos the archive's progress lists and returns how many were new. It asks the
/// archive for those names instead of going through its entries, so a path in it is never
/// used. After a failure the photos it wrote are deleted again.
pub fn import_photos_from(bytes: &[u8], photos_dir: &Path) -> Result<usize, String> {
    let (mut archive, _, listed) = open_archive(bytes).ok_or(NOT_AN_ARCHIVE)?;
    // WebP hardly gets smaller in a .zip, so photos that add up to far more than the whole
    // archive are there to fill the disk.
    let mut budget = bytes.len().saturating_mul(2);
    let mut written = Vec::new();
    for name in listed {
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
fn import_photo(
    archive: &mut Archive,
    photos_dir: &Path,
    name: &str,
    budget: &mut usize,
) -> Result<bool, String> {
    let limit = MAX_PHOTO_BYTES.min(*budget);
    let photo = match read_entry(archive, &entry_name(name), limit) {
        Ok(Some(photo)) => photo,
        Ok(None) => return Ok(false),
        Err(error) if error == "too-big" => return Err(error),
        Err(_) => return Err("damaged-photo".into()),
    };
    write_photo(photos_dir, name, &photo)?;
    *budget -= photo.len();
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

#[tauri::command(async)]
pub fn read_progress_archive(request: Request<'_>) -> Result<ArchiveInfo, String> {
    read_archive(raw_body(&request)?)
}

#[tauri::command(async)]
pub fn import_photos(app: AppHandle, request: Request<'_>) -> Result<(), String> {
    import_photos_from(raw_body(&request)?, &data_dir(&app)?.join(PHOTOS_DIR)).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::photos::tests::{FIRST, SECOND, THIRD, progress_with, webp};
    use std::fs;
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
        let info = read_archive(&bytes).unwrap();
        assert_eq!(info.progress, progress);
        assert_eq!(info.photos, [FIRST]);

        let (_target, imported) = import_dir();
        assert_eq!(import_photos_from(&bytes, &imported).unwrap(), 1);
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
        assert_eq!(import_photos_from(&bytes, &photos).unwrap(), 1);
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
        assert!(read_archive(&good).is_ok());
        let bad: [(&str, Vec<u8>); 6] = [
            ("text", progress.clone().into_bytes()),
            ("nothing", Vec::new()),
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
                read_archive(&bytes).unwrap_err(),
                "not-a-progress-archive",
                "{what}"
            );
            assert_eq!(
                import_photos_from(&bytes, &photos).unwrap_err(),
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
        assert_eq!(read_archive(&bytes).unwrap().photos, [FIRST]);
        let (data, photos) = import_dir();
        assert_eq!(import_photos_from(&bytes, &photos).unwrap(), 1);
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
            assert_eq!(import_photos_from(&bytes, &photos).unwrap_err(), reason);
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
        assert_eq!(import_photos_from(&bytes, &photos).unwrap(), 1);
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
        assert_eq!(import_photos_from(&bytes, &photos).unwrap_err(), "not-webp");
        assert_eq!(names_in(&photos), [SECOND]);
        assert_eq!(fs::read(photos.join(SECOND)).unwrap(), webp(b"mine"));
    }

    #[test]
    fn a_bomb_is_stopped_while_it_is_read() {
        let mut big_progress = progress_with(&[]).into_bytes();
        big_progress.resize(MAX_PROGRESS_BYTES + 1, b' ');
        let bytes = zip_of(&[("progress.json", &big_progress)], deflated());
        assert!(bytes.len() < 1024 * 1024);
        assert_eq!(read_archive(&bytes).unwrap_err(), "not-a-progress-archive");
        big_progress.pop();
        let bytes = zip_of(&[("progress.json", &big_progress)], deflated());
        assert!(read_archive(&bytes).is_ok());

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
        assert_eq!(import_photos_from(&bytes, &photos).unwrap_err(), "too-big");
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
        assert_eq!(import_photos_from(&bytes, &photos).unwrap_err(), "too-big");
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
        assert!(import_photos_from(&bytes, &photos).is_err());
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
        assert_eq!(read_archive(&bytes).unwrap_err(), "not-a-progress-archive");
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
        let info = read_archive(&fs::read(second.path).unwrap()).unwrap();
        assert_eq!(info.photos, [FIRST]);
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
        assert_eq!(read_archive(&bytes).unwrap().photos, [SECOND]);
        let (_target, imported) = import_dir();
        assert_eq!(import_photos_from(&bytes, &imported).unwrap(), 1);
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
        let info = read_archive(&fs::read(exported.path).unwrap()).unwrap();
        assert!(info.photos.is_empty());
    }
}

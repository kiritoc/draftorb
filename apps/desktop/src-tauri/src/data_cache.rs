//! Downloaded aggregate cache under `<config>/data-cache/` (BL-010b, D-111).
//! Names are relative posix paths (`latest.json`, `16.22/champions.json`);
//! `..`, absolute paths and backslashes are rejected so the frontend can
//! never escape the cache dir.

use std::fs;
use std::path::Path;

use crate::app_files::write_atomic;

fn resolve(dir: &Path, name: &str) -> Result<std::path::PathBuf, String> {
    if name.is_empty()
        || name.starts_with('/')
        || name.contains('\\')
        || name.split('/').any(|seg| seg.is_empty() || seg == "." || seg == "..")
    {
        return Err(format!("invalid cache name: {name}"));
    }
    let path = dir.join(name);
    if !path.starts_with(dir) {
        return Err(format!("cache name escapes dir: {name}"));
    }
    Ok(path)
}

/// File content as UTF-8; `None` when the file does not exist; `Err` when it
/// exists but cannot be read or is not UTF-8 (callers treat that as no data).
pub fn read(dir: &Path, name: &str) -> Result<Option<String>, String> {
    let path = resolve(dir, name)?;
    match fs::read(&path) {
        Ok(bytes) => String::from_utf8(bytes)
            .map(Some)
            .map_err(|_| format!("cache file is not UTF-8: {name}")),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Atomic write through `app_files::write_atomic` (`<file name>.tmp` then
/// rename, temp file removed on failure), creating parent dirs.
pub fn write(dir: &Path, name: &str, content: &str) -> Result<(), String> {
    let path = resolve(dir, name)?;
    let parent = path.parent().ok_or_else(|| format!("invalid cache name: {name}"))?;
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| format!("invalid cache name: {name}"))?;
    fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    write_atomic(parent, file_name, content)
}

/// Removes every top-level entry whose name is not in `keep` (file or dir).
/// Used after a successful download to drop stale patch directories; the
/// cache stays consistent because the frontend blanks `latest.json` during
/// the download, restores it after every other file and writes
/// `cache-meta.json` last (B-112).
pub fn prune(dir: &Path, keep: &[String]) -> Result<(), String> {
    if !dir.exists() {
        return Ok(());
    }
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if keep.iter().any(|k| k == &name) {
            continue;
        }
        let path = entry.path();
        if path.is_dir() {
            fs::remove_dir_all(&path).map_err(|e| e.to_string())?;
        } else {
            fs::remove_file(&path).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Removes the whole cache dir contents (keeps the dir).
pub fn clear(dir: &Path) -> Result<(), String> {
    if dir.exists() {
        for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
            let path = entry.map_err(|e| e.to_string())?.path();
            if path.is_dir() {
                fs::remove_dir_all(&path).map_err(|e| e.to_string())?;
            } else {
                fs::remove_file(&path).map_err(|e| e.to_string())?;
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("draftorb-cache-{tag}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn write_leaves_no_tmp_file() {
        let dir = temp_dir("notmp");
        write(&dir, "16.22/champions.json", "[]").unwrap();
        assert_eq!(read(&dir, "16.22/champions.json").unwrap().as_deref(), Some("[]"));
        assert!(!dir.join("16.22").join("champions.json.tmp").exists());
        assert!(!dir.join("16.22").join("champions.tmp").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn write_leaves_no_tmp_file_when_the_rename_fails() {
        let dir = temp_dir("failedrename");
        // A directory at the target name makes the rename fail on every OS.
        fs::create_dir_all(dir.join("16.22").join("champions.json")).unwrap();
        assert!(write(&dir, "16.22/champions.json", "[]").is_err());
        assert!(!dir.join("16.22").join("champions.json.tmp").exists());
        assert!(!dir.join("16.22").join("champions.tmp").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn round_trip_nested_name() {
        let dir = temp_dir("roundtrip");
        write(&dir, "16.22/champions.json", "{}").unwrap();
        assert_eq!(read(&dir, "16.22/champions.json").unwrap().as_deref(), Some("{}"));
        assert_eq!(read(&dir, "latest.json").unwrap(), None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn rejects_traversal_and_bad_names() {
        let dir = temp_dir("reject");
        for name in ["", "../x", "a/../b", "/abs", "a\\b", "a//b", "./x"] {
            assert!(write(&dir, name, "x").is_err(), "{name}");
            assert!(read(&dir, name).is_err(), "{name}");
        }
        assert!(!dir.exists());
    }

    #[test]
    fn prune_drops_everything_not_kept() {
        let dir = temp_dir("prune");
        write(&dir, "latest.json", "{}").unwrap();
        write(&dir, "16.22/champions.json", "[]").unwrap();
        write(&dir, "15.1/champions.json", "[]").unwrap();
        write(&dir, "cache-meta.json", "{}").unwrap();
        write(&dir, "stray.tmp", "x").unwrap();
        prune(
            &dir,
            &["latest.json".to_string(), "16.22".to_string(), "cache-meta.json".to_string()],
        )
        .unwrap();
        assert_eq!(read(&dir, "latest.json").unwrap().as_deref(), Some("{}"));
        assert_eq!(read(&dir, "16.22/champions.json").unwrap().as_deref(), Some("[]"));
        assert_eq!(read(&dir, "cache-meta.json").unwrap().as_deref(), Some("{}"));
        assert_eq!(read(&dir, "15.1/champions.json").unwrap(), None);
        assert_eq!(read(&dir, "stray.tmp").unwrap(), None);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn clear_empties_the_dir() {
        let dir = temp_dir("clear");
        write(&dir, "latest.json", "{}").unwrap();
        write(&dir, "16.22/x.json", "{}").unwrap();
        clear(&dir).unwrap();
        assert_eq!(read(&dir, "latest.json").unwrap(), None);
        let _ = fs::remove_dir_all(&dir);
    }
}

//! Program-stored files in the app config dir (D-101): an allowlist of names, so
//! the frontend can never read or write anywhere else (no path traversal).

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

const ALLOWED: [&str; 2] = ["settings.json", "pool.json"];

fn check_name(name: &str) -> Result<(), String> {
    if ALLOWED.contains(&name) {
        Ok(())
    } else {
        Err(format!("file not allowed: {name}"))
    }
}

/// Error prefix for a file that was read but is not valid UTF-8: corrupt
/// content, not a read failure, so the frontend resets it instead of
/// blocking saves (B-175 review).
pub const INVALID_CONTENT_PREFIX: &str = "invalid content: ";

/// Returns the file content; `""` when the file does not exist; `Err` when it
/// exists but cannot be read, or (prefixed with `INVALID_CONTENT_PREFIX`) when
/// its bytes are not UTF-8.
pub fn load_from(dir: &Path, name: &str) -> Result<String, String> {
    check_name(name)?;
    match fs::read_to_string(dir.join(name)) {
        Ok(text) => Ok(text),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(String::new()),
        Err(e) if e.kind() == ErrorKind::InvalidData => {
            Err(format!("{INVALID_CONTENT_PREFIX}cannot read {name}: {e}"))
        }
        Err(e) => Err(format!("cannot read {name}: {e}")),
    }
}

/// Writes `<name>.tmp` then renames it over `<name>`, creating `dir` if needed.
pub fn save_to(dir: &Path, name: &str, json: &str) -> Result<(), String> {
    check_name(name)?;
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    write_atomic(dir, name, json)
}

/// Temp-file (`<name>.tmp`) write plus rename inside an existing directory.
/// The single atomic-write helper of the shell (program files, repo pool,
/// data cache); a failed write or rename removes its temp file (B-124).
pub fn write_atomic(dir: &Path, name: &str, content: &str) -> Result<(), String> {
    let tmp = dir.join(format!("{name}.tmp"));
    let result = fs::write(&tmp, content).and_then(|()| fs::rename(&tmp, dir.join(name)));
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("draftorb-appfiles-{}-{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn load_returns_empty_for_a_missing_file() {
        assert_eq!(load_from(&temp_dir("missing"), "settings.json").unwrap(), "");
    }

    #[test]
    fn save_creates_the_dir_and_round_trips_atomically() {
        let dir = temp_dir("roundtrip").join("nested");
        save_to(&dir, "pool.json", "{\"a\":1}").unwrap();
        assert_eq!(load_from(&dir, "pool.json").unwrap(), "{\"a\":1}");
        assert!(!dir.join("pool.json.tmp").exists());
        save_to(&dir, "pool.json", "{\"a\":2}").unwrap();
        assert_eq!(load_from(&dir, "pool.json").unwrap(), "{\"a\":2}");
        let _ = fs::remove_dir_all(dir.parent().unwrap());
    }

    #[test]
    fn load_fails_when_the_path_is_not_a_file() {
        let dir = temp_dir("unreadable");
        fs::create_dir_all(dir.join("settings.json")).unwrap();
        assert!(load_from(&dir, "settings.json").is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn load_fails_for_non_utf8_content() {
        let dir = temp_dir("non-utf8");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("settings.json"), [0xff, 0xfe]).unwrap();
        let err = load_from(&dir, "settings.json").unwrap_err();
        assert!(err.starts_with(INVALID_CONTENT_PREFIX), "{err}");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn write_atomic_removes_the_tmp_file_when_the_rename_fails() {
        let dir = temp_dir("failedrename");
        fs::create_dir_all(dir.join("pool.json")).unwrap();
        assert!(write_atomic(&dir, "pool.json", "{}").is_err());
        assert!(!dir.join("pool.json.tmp").exists());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_allowlist_rejects_traversal_and_other_names() {
        let dir = temp_dir("allowlist");
        for name in ["../x.json", "other.json", "settings.json/../pool.json", ""] {
            assert!(load_from(&dir, name).is_err(), "{name}");
            assert!(save_to(&dir, name, "x").is_err(), "{name}");
        }
        assert!(!dir.exists());
    }
}

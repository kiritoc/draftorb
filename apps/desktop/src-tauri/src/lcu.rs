//! LCU champ-select reader (BL-041a / issue #97, SPECS §9, D-105/D-140).
//!
//! Read-only bridge between the League Client API and the webview: the
//! webview cannot reliably do HTTPS to the LCU's self-signed certificate,
//! so this module owns lockfile discovery, authentication and the two GET
//! calls, and returns raw JSON for the TypeScript layer to map.
//!
//! Hard limits (SPECS §9): GET requests only — no writes to the client, no
//! memory reading, no input injection. Every failure path returns a typed
//! `state` so the UI can fall back to manual input without hanging.
//!
//! Kill switch: `<config dir>/settings.json` `"lcuEnabled": false` disables
//! all LCU reading here, before any file or network access (D-144).

use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::Manager;

const LCU_HOST: &str = "127.0.0.1";
const REQUEST_TIMEOUT: Duration = Duration::from_millis(3000);
const PHASE_PATH: &str = "/lol-gameflow/v1/gameflow-phase";
const SESSION_PATH: &str = "/lol-champ-select/v1/session";
const CHAMP_SELECT_PHASE: &str = "ChampSelect";

/// Parsed LCU lockfile (`name:pid:port:password:protocol`).
pub struct Lockfile {
    port: u16,
    password: String,
    protocol: String,
}

fn http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            // The LCU serves a self-signed cert on 127.0.0.1 only; this client
            // never talks to any other host, so disabling verification is
            // scoped to loopback by construction (same approach as
            // scripts/live-client-probe.ts).
            .danger_accept_invalid_certs(true)
            .timeout(REQUEST_TIMEOUT)
            .user_agent("DraftOrb/0.0.1")
            .build()
            .expect("failed to build the LCU HTTP client")
    })
}

/// Parse a lockfile body. Returns `None` when the five-field format is not
/// matched (same contract as `parseLockfileContent` in the probe script).
pub fn parse_lockfile(content: &str) -> Option<Lockfile> {
    let parts: Vec<&str> = content.trim().split(':').collect();
    if parts.len() < 5 {
        return None;
    }
    let port: u16 = parts[2].parse().ok()?;
    if port == 0 || parts[3].is_empty() || parts[4].is_empty() {
        return None;
    }
    Some(Lockfile {
        port,
        password: parts[3].to_string(),
        protocol: parts[4].to_string(),
    })
}

/// Candidate lockfile locations, in order: explicit env override (dev and
/// tests), the documented `%LOCALAPPDATA%` path, then the install directory
/// of the running LeagueClientUx/LeagueClient process (found via
/// PowerShell, the same trick as `scripts/live-client-probe.ts`).
pub fn lockfile_candidates() -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(explicit) = std::env::var("DRAFTORB_LCU_LOCKFILE") {
        if !explicit.is_empty() {
            candidates.push(PathBuf::from(explicit));
        }
    }
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        candidates.push(
            Path::new(&local_app_data)
                .join("Riot Games")
                .join("League of Legends")
                .join("lockfile"),
        );
    }
    if let Some(from_process) = lockfile_from_process() {
        candidates.push(from_process);
    }
    candidates
}

/// First existing candidate, or `None` when the client is not installed at
/// a known location / not running.
pub fn find_lockfile() -> Option<PathBuf> {
    lockfile_candidates().into_iter().find(|p| p.is_file())
}

/// Locate the lockfile next to the running client executable. Windows-only
/// and best-effort: any failure yields `None` and the caller reports the
/// client as unavailable.
#[cfg(windows)]
fn lockfile_from_process() -> Option<PathBuf> {
    let script = "(Get-Process LeagueClientUx,LeagueClient -ErrorAction SilentlyContinue | \
                   Select-Object -First 1 -ExpandProperty Path)";
    for shell in ["powershell", "pwsh"] {
        let output = std::process::Command::new(shell)
            .args(["-NoProfile", "-Command", script])
            .output();
        if let Ok(output) = output {
            if output.status.success() {
                let exe = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !exe.is_empty() {
                    return Path::new(&exe).parent().map(|d| d.join("lockfile"));
                }
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn lockfile_from_process() -> Option<PathBuf> {
    None
}

/// Kill switch (D-144): `lcuEnabled: false` in the app settings file
/// disables all LCU reading. Missing, unreadable or malformed settings keep
/// the feature enabled — the same default the settings schema applies.
pub fn lcu_enabled(config_dir: &Path) -> bool {
    let Ok(raw) = std::fs::read_to_string(config_dir.join("settings.json")) else {
        return true;
    };
    let Ok(value) = serde_json::from_str::<Value>(&raw) else {
        return true;
    };
    value.get("lcuEnabled").and_then(Value::as_bool) != Some(false)
}

/// One authenticated GET against the LCU. `path` must start with '/'.
async fn lcu_get(lock: &Lockfile, path: &str) -> Result<String, String> {
    let scheme = if lock.protocol.eq_ignore_ascii_case("http") {
        "http"
    } else {
        "https"
    };
    let url = format!("{scheme}://{LCU_HOST}:{}{path}", lock.port);
    let response = http_client()
        .get(&url)
        .basic_auth("riot", Some(lock.password.as_str()))
        .send()
        .await
        .map_err(|e| format!("LCU request failed: {e}"))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("LCU response read failed: {e}"))?;
    if !status.is_success() {
        return Err(format!("LCU returned HTTP {status}"));
    }
    Ok(body)
}

fn unavailable(reason: &str, message: Option<String>) -> Value {
    match message {
        Some(m) => json!({ "state": "unavailable", "reason": reason, "message": m }),
        None => json!({ "state": "unavailable", "reason": reason }),
    }
}

/// Tauri command polled by the frontend while the pick screen is active.
///
/// Returns one of:
/// - `{"state":"disabled"}` — kill switch off, nothing was read;
/// - `{"state":"unavailable","reason":...}` — client closed/crashed,
///   lockfile missing/invalid, or the request failed/timed out;
/// - `{"state":"ok","phase":<gameflow phase>,"session":<raw JSON|null>}` —
///   `session` is populated only during the `ChampSelect` phase.
#[tauri::command]
pub async fn lcu_champ_select_snapshot(app: tauri::AppHandle) -> Value {
    let config_dir = match app.path().app_config_dir() {
        Ok(dir) => dir,
        Err(e) => return unavailable("config-dir", Some(e.to_string())),
    };
    if !lcu_enabled(&config_dir) {
        return json!({ "state": "disabled" });
    }

    let Some(lockfile_path) = find_lockfile() else {
        return unavailable("lockfile-missing", None);
    };
    let Ok(content) = std::fs::read_to_string(&lockfile_path) else {
        return unavailable("lockfile-unreadable", None);
    };
    let Some(lock) = parse_lockfile(&content) else {
        return unavailable("lockfile-invalid", None);
    };

    let phase_body = match lcu_get(&lock, PHASE_PATH).await {
        Ok(body) => body,
        Err(e) => return unavailable("request-failed", Some(e)),
    };
    let phase = serde_json::from_str::<Value>(&phase_body).unwrap_or(Value::Null);
    let phase_name = phase.as_str().unwrap_or_default().to_string();
    if phase_name != CHAMP_SELECT_PHASE {
        return json!({ "state": "ok", "phase": phase_name, "session": null });
    }

    match lcu_get(&lock, SESSION_PATH).await {
        Ok(body) => match serde_json::from_str::<Value>(&body) {
            Ok(session) => json!({ "state": "ok", "phase": phase_name, "session": session }),
            Err(e) => unavailable("bad-session-json", Some(e.to_string())),
        },
        Err(e) => unavailable("request-failed", Some(e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;

    #[test]
    fn parse_lockfile_accepts_the_probe_format() {
        let lock = parse_lockfile("League of Legends:1234:54321:deadbeefcafebabe:https\n")
            .expect("valid lockfile");
        assert_eq!(lock.port, 54321);
        assert_eq!(lock.password, "deadbeefcafebabe");
        assert_eq!(lock.protocol, "https");
    }

    #[test]
    fn parse_lockfile_rejects_malformed_content() {
        for bad in [
            "",
            "a:b:c",
            "name:pid:notaport:pw:https",
            "name:pid:80::https",
        ] {
            assert!(parse_lockfile(bad).is_none(), "{bad}");
        }
    }

    #[test]
    fn lcu_enabled_defaults_to_true() {
        let dir = std::env::temp_dir().join(format!("draftorb-lcu-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Missing file -> enabled.
        assert!(lcu_enabled(&dir));
        // Malformed JSON -> enabled.
        std::fs::write(dir.join("settings.json"), "{").unwrap();
        assert!(lcu_enabled(&dir));
        // Explicit false -> disabled.
        std::fs::write(dir.join("settings.json"), r#"{"lcuEnabled":false}"#).unwrap();
        assert!(!lcu_enabled(&dir));
        // Explicit true and absent field -> enabled.
        std::fs::write(dir.join("settings.json"), r#"{"lcuEnabled":true}"#).unwrap();
        assert!(lcu_enabled(&dir));
        std::fs::write(dir.join("settings.json"), r#"{"theme":"dark"}"#).unwrap();
        assert!(lcu_enabled(&dir));
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Minimal HTTP/1.1 responder on loopback for `lcu_get` tests.
    fn spawn_http_server(body: &'static str) -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                // Drain the request headers so the client sees a clean reply.
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut line = String::new();
                loop {
                    line.clear();
                    match reader.read_line(&mut line) {
                        Ok(0) | Err(_) => break,
                        Ok(_) if line == "\r\n" || line == "\n" => break,
                        Ok(_) => {}
                    }
                }
                let response = format!(
                    "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                let _ = stream.write_all(response.as_bytes());
                let _ = stream.flush();
            }
        });
        port
    }

    #[tokio::test]
    async fn lcu_get_fetches_json_over_plain_http() {
        let port = spawn_http_server(r#"{"ok":true}"#);
        let lock = Lockfile {
            port,
            password: "pw".to_string(),
            protocol: "http".to_string(),
        };
        let body = lcu_get(&lock, "/lol-gameflow/v1/gameflow-phase")
            .await
            .expect("GET should succeed");
        assert!(body.contains("ok"));
    }

    #[tokio::test]
    async fn lcu_get_reports_connection_refused() {
        // Bind then drop to get a port that refuses connections.
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let lock = Lockfile {
            port,
            password: "pw".to_string(),
            protocol: "http".to_string(),
        };
        let err = lcu_get(&lock, "/x").await.expect_err("must fail");
        assert!(err.contains("LCU request failed"), "{err}");
    }
}

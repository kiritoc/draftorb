//! Live Client Data API reader (BL-042a / issue #99, SPECS §9, D-105/D-147).
//!
//! Read-only bridge between the in-game Live Client Data API and the
//! webview: the LCD serves plain HTTP on `127.0.0.1:2999` only while a game
//! is running, so this module owns the three narrow GET calls and returns
//! raw JSON for the TypeScript layer to map into `GameState`.
//!
//! Hard limits (owner ruling 2026-11-29, D-147): GET requests only, and only
//! the narrow endpoints `/liveclientdata/gamestats` and
//! `/liveclientdata/playerlist`. `/liveclientdata/allgamedata` and
//! `/liveclientdata/activeplayer` are explicitly excluded — fields they
//! alone expose (notably per-player gold and the local-player marker) stay
//! unpopulated rather than invented. `/liveclientdata/eventdata` is allowed
//! but unused by this ticket. Every failure path returns a typed `state` so
//! the UI can fall back to manual input without hanging; out-of-game
//! (connection refused) is the normal idle case, not an error.
//!
//! Kill switch: `<config dir>/settings.json` `"liveClientEnabled": true`
//! enables all LCD reading — the flag defaults to DISABLED (unlike
//! `lcuEnabled`), and the check runs here before any network access.

use std::path::Path;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::Manager;

const REQUEST_TIMEOUT: Duration = Duration::from_millis(2000);
const GAMESTATS_PATH: &str = "/liveclientdata/gamestats";
const PLAYERLIST_PATH: &str = "/liveclientdata/playerlist";
const DEFAULT_BASE_URL: &str = "http://127.0.0.1:2999";

fn http_client() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            // Plain HTTP on loopback only; the LCD needs no auth and no TLS.
            // Loopback-only is enforced (B-123): no proxy, no redirects.
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(REQUEST_TIMEOUT)
            .user_agent(concat!("DraftOrb/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("failed to build the LCD HTTP client")
    })
}

/// Kill switch (D-147): `liveClientEnabled: true` in the app settings file
/// enables all LCD reading. Missing, unreadable, malformed or absent-field
/// settings keep the feature DISABLED — the inverse of `lcu_enabled`.
pub fn live_client_enabled(config_dir: &Path) -> bool {
    let Ok(raw) = std::fs::read_to_string(config_dir.join("settings.json")) else {
        return false;
    };
    let Ok(value) = serde_json::from_str::<Value>(&raw) else {
        return false;
    };
    value.get("liveClientEnabled").and_then(Value::as_bool) == Some(true)
}

/// One GET against the LCD. `base_url` is `scheme://host:port` (no path);
/// `path` must start with '/'.
async fn lcd_get(base_url: &str, path: &str) -> Result<String, String> {
    let url = format!("{}{path}", base_url.trim_end_matches('/'));
    let response = http_client()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("LCD request failed: {e}"))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("LCD response read failed: {e}"))?;
    if !status.is_success() {
        return Err(format!("LCD returned HTTP {status}"));
    }
    Ok(body)
}

fn unavailable(reason: &str, message: Option<String>) -> Value {
    match message {
        Some(m) => json!({ "state": "unavailable", "reason": reason, "message": m }),
        None => json!({ "state": "unavailable", "reason": reason }),
    }
}

/// Fetches gamestats + playerlist and returns the raw payloads for the TS
/// mapper. `gamestats` is fetched first: it is the cheap liveness probe —
/// connection refused here means "not in game" and skips the bigger
/// playerlist call entirely.
pub async fn fetch_game_snapshot(base_url: &str) -> Value {
    let stats_body = match lcd_get(base_url, GAMESTATS_PATH).await {
        Ok(body) => body,
        Err(e) => return unavailable("request-failed", Some(e)),
    };
    let game_stats = match serde_json::from_str::<Value>(&stats_body) {
        Ok(value) => value,
        Err(e) => return unavailable("bad-gamestats-json", Some(e.to_string())),
    };

    let players_body = match lcd_get(base_url, PLAYERLIST_PATH).await {
        Ok(body) => body,
        Err(e) => return unavailable("request-failed", Some(e)),
    };
    let players = match serde_json::from_str::<Value>(&players_body) {
        Ok(value) => value,
        Err(e) => return unavailable("bad-playerlist-json", Some(e.to_string())),
    };

    json!({ "state": "ok", "gameStats": game_stats, "players": players })
}

/// Tauri command polled by the frontend while a game may be running.
///
/// Returns one of:
/// - `{"state":"disabled"}` — kill switch off (the default), nothing was read;
/// - `{"state":"unavailable","reason":...}` — LCD server not running
///   (the normal out-of-game state), HTTP error, timeout or bad JSON;
/// - `{"state":"ok","gameStats":<raw>,"players":<raw>}` — in-game payloads.
///
/// `DRAFTORB_LCD_BASE_URL` overrides the LCD base URL (dev/tests only).
#[tauri::command]
pub async fn lcd_game_state_snapshot(app: tauri::AppHandle) -> Value {
    let config_dir = match app.path().app_config_dir() {
        Ok(dir) => dir,
        Err(e) => return unavailable("config-dir", Some(e.to_string())),
    };
    if !live_client_enabled(&config_dir) {
        return json!({ "state": "disabled" });
    }

    let base_url = std::env::var("DRAFTORB_LCD_BASE_URL")
        .ok()
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| DEFAULT_BASE_URL.to_string());
    fetch_game_snapshot(&base_url).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;

    #[test]
    fn live_client_enabled_defaults_to_disabled() {
        let dir = std::env::temp_dir().join(format!("draftorb-lcd-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Missing file -> disabled (inverse of lcu_enabled).
        assert!(!live_client_enabled(&dir));
        // Malformed JSON -> disabled.
        std::fs::write(dir.join("settings.json"), "{").unwrap();
        assert!(!live_client_enabled(&dir));
        // Absent field -> disabled.
        std::fs::write(dir.join("settings.json"), r#"{"theme":"dark"}"#).unwrap();
        assert!(!live_client_enabled(&dir));
        // Explicit false -> disabled.
        std::fs::write(dir.join("settings.json"), r#"{"liveClientEnabled":false}"#).unwrap();
        assert!(!live_client_enabled(&dir));
        // Explicit true -> enabled.
        std::fs::write(dir.join("settings.json"), r#"{"liveClientEnabled":true}"#).unwrap();
        assert!(live_client_enabled(&dir));
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Minimal HTTP/1.1 responder on loopback; routes by path suffix.
    fn spawn_http_server(
        gamestats: &'static str,
        playerlist: &'static str,
    ) -> (u16, std::thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut line = String::new();
                let mut path = String::new();
                loop {
                    line.clear();
                    match reader.read_line(&mut line) {
                        Ok(0) | Err(_) => break,
                        Ok(_) if line == "\r\n" || line == "\n" => break,
                        Ok(_) if path.is_empty() => {
                            // Request line: "GET /liveclientdata/x HTTP/1.1".
                            path = line.split_whitespace().nth(1).unwrap_or("").to_string();
                        }
                        Ok(_) => {}
                    }
                }
                let body = if path.ends_with("gamestats") {
                    gamestats
                } else {
                    playerlist
                };
                let response = format!(
                    "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{}",
                    body.len(),
                    body
                );
                let _ = stream.write_all(response.as_bytes());
                let _ = stream.flush();
            }
        });
        (port, handle)
    }

    #[tokio::test]
    async fn fetch_game_snapshot_returns_raw_payloads() {
        let (port, _handle) = spawn_http_server(r#"{"gameTime":65}"#, r#"[{"championName":"Annie"}]"#);
        let value = fetch_game_snapshot(&format!("http://127.0.0.1:{port}")).await;
        assert_eq!(value["state"], "ok");
        assert_eq!(value["gameStats"]["gameTime"], 65);
        assert_eq!(value["players"][0]["championName"], "Annie");
    }

    #[tokio::test]
    async fn fetch_game_snapshot_reports_connection_refused() {
        // Bind then drop to get a port that refuses connections.
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let value = fetch_game_snapshot(&format!("http://127.0.0.1:{port}")).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
    }

    /// Answers every request with the raw `response` text.
    fn spawn_raw_server(response: String) -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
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
                let _ = stream.write_all(response.as_bytes());
                let _ = stream.flush();
            }
        });
        port
    }

    #[tokio::test]
    async fn fetch_game_snapshot_does_not_follow_redirects() {
        let (target, _handle) = spawn_http_server(r#"{"gameTime":65}"#, r#"[]"#);
        let port = spawn_raw_server(format!(
            "HTTP/1.1 302 Found\r\nlocation: http://127.0.0.1:{target}/liveclientdata/gamestats\r\ncontent-length: 0\r\nconnection: close\r\n\r\n"
        ));
        let value = fetch_game_snapshot(&format!("http://127.0.0.1:{port}")).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
        assert!(value["message"].as_str().unwrap_or_default().contains("HTTP 302"), "{value}");
    }

    #[tokio::test]
    async fn fetch_game_snapshot_rejects_bad_playerlist_json() {
        let (port, _handle) = spawn_http_server(r#"{"gameTime":65}"#, "not json");
        let value = fetch_game_snapshot(&format!("http://127.0.0.1:{port}")).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "bad-playerlist-json");
    }

    #[tokio::test]
    async fn fetch_game_snapshot_rejects_bad_gamestats_json() {
        let (port, _handle) = spawn_http_server("not json", r#"[]"#);
        let value = fetch_game_snapshot(&format!("http://127.0.0.1:{port}")).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "bad-gamestats-json");
    }
}

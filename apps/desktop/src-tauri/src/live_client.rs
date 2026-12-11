//! Live Client Data API reader (BL-042a / issue #99, SPECS §9, D-105/D-147/D-150).
//!
//! Read-only bridge between the in-game Live Client Data API and the
//! webview: the LCD listens on `127.0.0.1:2999` only while a game is
//! running, so this module owns the narrow GET calls and returns raw JSON
//! for the TypeScript layer to map into `GameState`.
//!
//! Transport (D-150 option b): Riot documents the Game Client API as HTTPS
//! with a self-signed certificate, but no real game run is recorded yet, so
//! every poll tries `https://` first and falls back to `http://` when the
//! HTTPS attempt gets no HTTP answer at all (connection refused, TLS
//! failure, timeout). The scheme that answered is returned as `transport`
//! so the UI can show it and the owner can record which protocol real games
//! use. Out of game both attempts are refused at once; the TS poller's
//! backoff bounds the extra attempt.
//!
//! Hard limits (owner ruling 2026-11-29, D-147): GET requests only, and only
//! the narrow endpoints `/liveclientdata/gamestats` and
//! `/liveclientdata/playerlist`. `/liveclientdata/allgamedata` and
//! `/liveclientdata/activeplayer` are explicitly excluded — fields they
//! alone expose (notably per-player gold and the local-player marker) stay
//! unpopulated rather than invented. `/liveclientdata/eventdata` is allowed
//! but unused. Every failure path returns a typed `state` so the UI can fall
//! back to manual input without hanging; out-of-game (connection refused)
//! is the normal idle case, not an error.
//!
//! Kill switch: `<config dir>/settings.json` `"liveClientEnabled": false`
//! disables all LCD reading. Absent means enabled for personal use, like
//! `lcuEnabled` (D-140, D-147 update); the check runs here before any
//! network access.

use std::path::Path;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::Manager;

const REQUEST_TIMEOUT: Duration = Duration::from_millis(2000);
const GAMESTATS_PATH: &str = "/liveclientdata/gamestats";
const PLAYERLIST_PATH: &str = "/liveclientdata/playerlist";
/// Tried in order on every poll (D-150 option b): HTTPS first, HTTP fallback.
const DEFAULT_BASE_URLS: [&str; 2] = ["https://127.0.0.1:2999", "http://127.0.0.1:2999"];

fn http_client() -> &'static reqwest::Client {
    static CLIENT: std::sync::OnceLock<reqwest::Client> = std::sync::OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            // The game serves a self-signed certificate (Riot Game Client API
            // docs). Accepting it is safe for the same reason as the LCU
            // client (D-144 item 2): this client only ever dials loopback,
            // ignores proxies and never follows redirects (B-123).
            .danger_accept_invalid_certs(true)
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(REQUEST_TIMEOUT)
            .user_agent(concat!("DraftOrb/", env!("CARGO_PKG_VERSION")))
            .build()
            .expect("failed to build the LCD HTTP client")
    })
}

/// Kill switch (D-147 update, D-140): `liveClientEnabled: false` in the app
/// settings file disables all LCD reading. Missing, unreadable, malformed
/// or absent-field settings keep the reader ENABLED, the same default as
/// `lcu_enabled` (personal use; off by default is required again only
/// before any public distribution).
pub fn live_client_enabled(config_dir: &Path) -> bool {
    let Ok(raw) = std::fs::read_to_string(config_dir.join("settings.json")) else {
        return true;
    };
    let Ok(value) = serde_json::from_str::<Value>(&raw) else {
        return true;
    };
    value.get("liveClientEnabled").and_then(Value::as_bool) != Some(false)
}

/// Why one GET failed. Only `NoAnswer` lets the caller try the next scheme:
/// once a server answered (any status), the protocol is the right one.
enum LcdError {
    /// No HTTP answer: connection refused, TLS handshake failure, timeout.
    NoAnswer(String),
    /// The server answered but the exchange failed (non-2xx, body read error).
    Answered(String),
}

impl LcdError {
    fn message(self) -> String {
        match self {
            LcdError::NoAnswer(m) | LcdError::Answered(m) => m,
        }
    }
}

/// One GET against the LCD. `base_url` is `scheme://host:port` (no path);
/// `path` must start with '/'.
async fn lcd_get(base_url: &str, path: &str) -> Result<String, LcdError> {
    let url = format!("{}{path}", base_url.trim_end_matches('/'));
    let response = http_client()
        .get(&url)
        .send()
        .await
        .map_err(|e| LcdError::NoAnswer(format!("LCD request failed: {e}")))?;
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| LcdError::Answered(format!("LCD response read failed: {e}")))?;
    if !status.is_success() {
        return Err(LcdError::Answered(format!("LCD returned HTTP {status}")));
    }
    Ok(body)
}

fn unavailable(reason: &str, message: Option<String>) -> Value {
    match message {
        Some(m) => json!({ "state": "unavailable", "reason": reason, "message": m }),
        None => json!({ "state": "unavailable", "reason": reason }),
    }
}

/// `https` / `http` part of a base URL, reported as `transport`.
fn scheme_of(base_url: &str) -> &str {
    base_url.split("://").next().unwrap_or(base_url)
}

/// Fetches gamestats + playerlist and returns the raw payloads for the TS
/// mapper. `gamestats` is fetched first on each base URL in order: it is the
/// cheap liveness probe, and the first base that gets an HTTP answer is used
/// for playerlist too. A base that got no answer at all moves on to the next
/// one (D-150 option b); an answered error does not, since the protocol was
/// right and the next scheme would only hide the real failure.
pub async fn fetch_game_snapshot(base_urls: &[&str]) -> Value {
    let mut failures: Vec<String> = Vec::new();
    let mut answered: Option<(&str, String)> = None;
    for base in base_urls {
        match lcd_get(base, GAMESTATS_PATH).await {
            Ok(body) => {
                answered = Some((base, body));
                break;
            }
            Err(LcdError::NoAnswer(e)) => failures.push(format!("{}: {e}", scheme_of(base))),
            Err(LcdError::Answered(e)) => return unavailable("request-failed", Some(e)),
        }
    }
    let Some((base, stats_body)) = answered else {
        let message = if failures.is_empty() {
            "no LCD base URL".to_string()
        } else {
            failures.join("; ")
        };
        return unavailable("request-failed", Some(message));
    };
    let game_stats = match serde_json::from_str::<Value>(&stats_body) {
        Ok(value) => value,
        Err(e) => return unavailable("bad-gamestats-json", Some(e.to_string())),
    };

    let players_body = match lcd_get(base, PLAYERLIST_PATH).await {
        Ok(body) => body,
        Err(e) => return unavailable("request-failed", Some(e.message())),
    };
    let players = match serde_json::from_str::<Value>(&players_body) {
        Ok(value) => value,
        Err(e) => return unavailable("bad-playerlist-json", Some(e.to_string())),
    };

    json!({
        "state": "ok",
        "transport": scheme_of(base),
        "gameStats": game_stats,
        "players": players
    })
}

/// Tauri command polled by the frontend while a game may be running.
///
/// Returns one of:
/// - `{"state":"disabled"}` — kill switch off, nothing was read;
/// - `{"state":"unavailable","reason":...}` — LCD server not running
///   (the normal out-of-game state), HTTP error, timeout or bad JSON;
/// - `{"state":"ok","transport":"https"|"http","gameStats":<raw>,"players":<raw>}`
///   — in-game payloads and the scheme that answered.
///
/// `DRAFTORB_LCD_BASE_URL` overrides the LCD base URL (dev/tests only); an
/// override is used alone, without the HTTP fallback.
#[tauri::command]
pub async fn lcd_game_state_snapshot(app: tauri::AppHandle) -> Value {
    let config_dir = match app.path().app_config_dir() {
        Ok(dir) => dir,
        Err(e) => return unavailable("config-dir", Some(e.to_string())),
    };
    if !live_client_enabled(&config_dir) {
        return json!({ "state": "disabled" });
    }

    match std::env::var("DRAFTORB_LCD_BASE_URL")
        .ok()
        .filter(|v| !v.is_empty())
    {
        Some(base_url) => fetch_game_snapshot(&[base_url.as_str()]).await,
        None => fetch_game_snapshot(&DEFAULT_BASE_URLS).await,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;

    #[test]
    fn live_client_enabled_defaults_to_enabled() {
        let dir = std::env::temp_dir().join(format!("draftorb-lcd-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        // Missing file -> enabled (same default as lcu_enabled, D-147 update).
        assert!(live_client_enabled(&dir));
        // Malformed JSON -> enabled.
        std::fs::write(dir.join("settings.json"), "{").unwrap();
        assert!(live_client_enabled(&dir));
        // Absent field -> enabled.
        std::fs::write(dir.join("settings.json"), r#"{"theme":"dark"}"#).unwrap();
        assert!(live_client_enabled(&dir));
        // Explicit true -> enabled.
        std::fs::write(dir.join("settings.json"), r#"{"liveClientEnabled":true}"#).unwrap();
        assert!(live_client_enabled(&dir));
        // Explicit false -> disabled: the Settings toggle is the off switch.
        std::fs::write(dir.join("settings.json"), r#"{"liveClientEnabled":false}"#).unwrap();
        assert!(!live_client_enabled(&dir));
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// First byte of a TLS record carrying a handshake (ClientHello).
    const TLS_HANDSHAKE_RECORD: u8 = 0x16;

    /// True when the client opened with a TLS ClientHello instead of HTTP.
    fn is_tls_hello(stream: &std::net::TcpStream) -> bool {
        let mut first = [0u8; 1];
        matches!(stream.peek(&mut first), Ok(1) if first[0] == TLS_HANDSHAKE_RECORD)
    }

    /// Minimal plain-HTTP/1.1 responder on loopback; routes by path suffix.
    /// Like a real plain-HTTP server it cannot speak TLS: a ClientHello gets
    /// the connection closed, so an `https://` request fails its handshake.
    fn spawn_http_server(
        gamestats: &'static str,
        playerlist: &'static str,
    ) -> (u16, std::thread::JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                if is_tls_hello(&stream) {
                    drop(stream);
                    continue;
                }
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

    /// A loopback port that refuses connections (bound, then released).
    fn refused_port() -> u16 {
        TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port()
    }

    #[tokio::test]
    async fn fetch_game_snapshot_returns_raw_payloads() {
        let (port, _handle) = spawn_http_server(r#"{"gameTime":65}"#, r#"[{"championName":"Annie"}]"#);
        let base = format!("http://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[base.as_str()]).await;
        assert_eq!(value["state"], "ok");
        assert_eq!(value["transport"], "http");
        assert_eq!(value["gameStats"]["gameTime"], 65);
        assert_eq!(value["players"][0]["championName"], "Annie");
    }

    #[tokio::test]
    async fn fetch_game_snapshot_reports_connection_refused() {
        let base = format!("http://127.0.0.1:{}", refused_port());
        let value = fetch_game_snapshot(&[base.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
    }

    #[tokio::test]
    async fn https_base_on_a_plain_http_server_is_request_failed() {
        // D-150: an https:// base pointing at a plain-HTTP server fails the
        // TLS handshake; without a fallback base it is an honest failure.
        let (port, _handle) = spawn_http_server(r#"{"gameTime":65}"#, r#"[]"#);
        let base = format!("https://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[base.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
        assert!(value["message"].as_str().unwrap_or_default().starts_with("https: "), "{value}");
    }

    #[tokio::test]
    async fn falls_back_to_http_when_https_gets_no_answer() {
        // D-150 option b: HTTPS first; a plain-HTTP game client still answers.
        let (port, _handle) = spawn_http_server(r#"{"gameTime":90}"#, r#"[{"championName":"Nami"}]"#);
        let https = format!("https://127.0.0.1:{port}");
        let http = format!("http://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[https.as_str(), http.as_str()]).await;
        assert_eq!(value["state"], "ok", "{value}");
        assert_eq!(value["transport"], "http");
        assert_eq!(value["gameStats"]["gameTime"], 90);
        assert_eq!(value["players"][0]["championName"], "Nami");
    }

    #[tokio::test]
    async fn reports_every_scheme_when_no_base_answers() {
        // Out of game: both schemes are refused; the message names both.
        let port = refused_port();
        let https = format!("https://127.0.0.1:{port}");
        let http = format!("http://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[https.as_str(), http.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
        let message = value["message"].as_str().unwrap_or_default();
        assert!(message.contains("https: ") && message.contains("; http: "), "{value}");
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
        let base = format!("http://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[base.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
        assert!(value["message"].as_str().unwrap_or_default().contains("HTTP 302"), "{value}");
    }

    #[tokio::test]
    async fn an_answered_error_does_not_fall_back() {
        // The first base answered (HTTP 404): the protocol is right, so the
        // next base is not tried and the real failure is reported.
        let (good, _handle) = spawn_http_server(r#"{"gameTime":65}"#, r#"[]"#);
        let port = spawn_raw_server(
            "HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\nconnection: close\r\n\r\n".to_string(),
        );
        let first = format!("http://127.0.0.1:{port}");
        let second = format!("http://127.0.0.1:{good}");
        let value = fetch_game_snapshot(&[first.as_str(), second.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "request-failed");
        assert!(value["message"].as_str().unwrap_or_default().contains("HTTP 404"), "{value}");
    }

    #[tokio::test]
    async fn fetch_game_snapshot_rejects_bad_playerlist_json() {
        let (port, _handle) = spawn_http_server(r#"{"gameTime":65}"#, "not json");
        let base = format!("http://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[base.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "bad-playerlist-json");
    }

    #[tokio::test]
    async fn fetch_game_snapshot_rejects_bad_gamestats_json() {
        let (port, _handle) = spawn_http_server("not json", r#"[]"#);
        let base = format!("http://127.0.0.1:{port}");
        let value = fetch_game_snapshot(&[base.as_str()]).await;
        assert_eq!(value["state"], "unavailable");
        assert_eq!(value["reason"], "bad-gamestats-json");
    }
}

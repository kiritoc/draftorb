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
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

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
            // The LCU serves a self-signed cert on 127.0.0.1 only. This client
            // is enforced loopback-only (B-123): every URL it builds targets
            // `LCU_HOST`, proxies are ignored and redirects are never
            // followed, so disabling certificate verification cannot reach
            // another host (same approach as scripts/live-client-probe.ts).
            .danger_accept_invalid_certs(true)
            .no_proxy()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(REQUEST_TIMEOUT)
            .user_agent(concat!("DraftOrb/", env!("CARGO_PKG_VERSION")))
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

/// Cheap lockfile candidates, in order: explicit env override (dev and
/// tests), then the documented `%LOCALAPPDATA%` path. Checked by
/// `find_lockfile` whenever no cached path exists as a file. Building these
/// never spawns a process, so they stay eager.
fn static_lockfile_candidates() -> Vec<PathBuf> {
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
    candidates
}

/// How often the PowerShell process probe may run while no lockfile has
/// been found yet. Bounds the spawn to one per interval instead of one
/// per 2 s poll when the client is simply not running.
const LOCKFILE_REPROBE_INTERVAL: Duration = Duration::from_secs(30);

#[derive(Default)]
struct LockfileCache {
    /// Last resolved lockfile path, re-validated with `is_file()` on every
    /// call. Kept when the file disappears: the client rewrites the lockfile
    /// at the same place on restart, so the next poll sees it at once.
    resolved: Option<PathBuf>,
    /// Last process-probe attempt (hit or miss); throttles the PowerShell
    /// spawn when no lockfile exists at any known location.
    last_probe: Option<Instant>,
}

/// What `find_lockfile` must do next, decided under the cache lock.
enum LockfilePlan {
    Found(PathBuf),
    Throttled,
    Probe,
}

impl LockfileCache {
    /// Decides without side effects beyond the cache itself (and `is_file`
    /// checks): a still-existing cached path, then a static candidate, then
    /// a process probe at most once per `LOCKFILE_REPROBE_INTERVAL`. Stamps
    /// `last_probe` when it answers `Probe`, so concurrent callers see
    /// `Throttled` while the probe runs outside the lock.
    fn plan(&mut self, now: Instant, find_static: impl FnOnce() -> Option<PathBuf>) -> LockfilePlan {
        if let Some(path) = self.resolved.as_ref() {
            if path.is_file() {
                return LockfilePlan::Found(path.clone());
            }
        }
        if let Some(path) = find_static() {
            self.resolved = Some(path.clone());
            return LockfilePlan::Found(path);
        }
        if let Some(last) = self.last_probe {
            if now.duration_since(last) < LOCKFILE_REPROBE_INTERVAL {
                return LockfilePlan::Throttled;
            }
        }
        self.last_probe = Some(now);
        LockfilePlan::Probe
    }

    /// Caches a probed path when it exists as a file.
    fn record_probe(&mut self, probed: Option<PathBuf>) -> Option<PathBuf> {
        let path = probed.filter(|p| p.is_file())?;
        self.resolved = Some(path.clone());
        Some(path)
    }
}

static LOCKFILE_CACHE: OnceLock<Mutex<LockfileCache>> = OnceLock::new();

fn lockfile_cache() -> &'static Mutex<LockfileCache> {
    LOCKFILE_CACHE.get_or_init(|| Mutex::new(LockfileCache::default()))
}

/// First existing static candidate, or `None`. Cheap: filesystem checks
/// only, no process spawn.
fn find_static_lockfile() -> Option<PathBuf> {
    static_lockfile_candidates()
        .into_iter()
        .find(|p| p.is_file())
}

/// Resolves the lockfile path, in order:
///
/// 1. The cached path, while it exists as a file (the path is remembered
///    even after the file disappears, see `LockfileCache::resolved`).
/// 2. Otherwise the env override, then the `%LOCALAPPDATA%` path (cheap
///    `is_file` checks, no process spawn).
/// 3. Only when those miss does the PowerShell process probe run — at most
///    once per `LOCKFILE_REPROBE_INTERVAL` while nothing is found.
///
/// The cache mutex is never held across the probe (B-122). Blocking: call
/// it from a blocking thread. Returns `None` when the client is not
/// installed at a known location / not running.
pub fn find_lockfile() -> Option<PathBuf> {
    let cache = lockfile_cache();
    // Bind the plan first: a temporary guard in a `match` scrutinee would
    // live until the end of the `match` and deadlock the `Probe` arm.
    let plan = cache
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .plan(Instant::now(), find_static_lockfile);
    match plan {
        LockfilePlan::Found(path) => Some(path),
        LockfilePlan::Throttled => None,
        LockfilePlan::Probe => {
            let probed = lockfile_from_process();
            cache.lock().unwrap_or_else(|e| e.into_inner()).record_probe(probed)
        }
    }
}

/// Finds, reads and parses the lockfile. Blocking (process probe, file I/O):
/// runs on the blocking pool. Errors are the existing `reason` strings.
fn read_lockfile() -> Result<Lockfile, &'static str> {
    let path = find_lockfile().ok_or("lockfile-missing")?;
    let content = std::fs::read_to_string(&path).map_err(|_| "lockfile-unreadable")?;
    parse_lockfile(&content).ok_or("lockfile-invalid")
}

/// Locate the lockfile next to the running client executable. Windows-only
/// and best-effort: any failure yields `None` and the caller reports the
/// client as unavailable.
///
/// `Get-Process` emits `LeagueClient` before `LeagueClientUx`, and the
/// backend process's `Path` can be unreadable (elevated/protected), so a
/// blind `-First 1` grabs an empty path and the probe reports the client
/// missing even though the UX process resolves fine (B-180). Enumerate all
/// candidate paths and keep the first non-empty one instead.
#[cfg(windows)]
fn lockfile_from_process() -> Option<PathBuf> {
    use std::os::windows::process::CommandExt;
    // Win32 CREATE_NO_WINDOW: a console child of a GUI-subsystem parent
    // otherwise gets a new visible console window.
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let script = "Get-Process LeagueClientUx,LeagueClient -ErrorAction SilentlyContinue | \
                   ForEach-Object { try { $_.Path } catch { $null } } | \
                   Where-Object { $_ } | Select-Object -First 1";
    for shell in ["powershell", "pwsh"] {
        let output = std::process::Command::new(shell)
            .args(["-NoProfile", "-Command", script])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        match output {
            // The shell ran: its answer is final, even when empty.
            Ok(output) if output.status.success() => return lockfile_next_to_exe(&output.stdout),
            // Not installed or failed to run: try the next shell.
            _ => continue,
        }
    }
    None
}

/// Lockfile path next to the executable printed by the probe; `None` for
/// empty output (the client is not running). The probe ends in
/// `Select-Object -First 1`, so stdout holds at most one path line; the
/// first-non-empty-line scan is defensive only (B-180).
#[cfg(any(windows, test))]
fn lockfile_next_to_exe(stdout: &[u8]) -> Option<PathBuf> {
    let text = String::from_utf8_lossy(stdout);
    let exe = text
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())?;
    Path::new(exe).parent().map(|dir| dir.join("lockfile"))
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

/// The gameflow phase when `body` is a JSON string; `None` for invalid JSON
/// or any other JSON value (B-155: never reported as a healthy idle phase).
fn parse_phase(body: &str) -> Option<String> {
    match serde_json::from_str::<Value>(body) {
        Ok(Value::String(phase)) => Some(phase),
        _ => None,
    }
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

    // Lockfile discovery may spawn PowerShell and reads a file: keep it off
    // the async runtime's worker threads (B-122).
    let lock = match tauri::async_runtime::spawn_blocking(read_lockfile).await {
        Ok(Ok(lock)) => lock,
        Ok(Err(reason)) => return unavailable(reason, None),
        Err(e) => return unavailable("lockfile-task-failed", Some(e.to_string())),
    };

    let phase_body = match lcu_get(&lock, PHASE_PATH).await {
        Ok(body) => body,
        Err(e) => return unavailable("request-failed", Some(e)),
    };
    let Some(phase_name) = parse_phase(&phase_body) else {
        return unavailable("bad-phase-json", None);
    };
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
    fn parse_phase_accepts_only_a_json_string() {
        assert_eq!(
            parse_phase("\"ChampSelect\""),
            Some("ChampSelect".to_string())
        );
        assert_eq!(parse_phase("not json"), None);
        assert_eq!(parse_phase("null"), None);
        assert_eq!(parse_phase("{}"), None);
    }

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

    #[test]
    fn lockfile_next_to_exe_handles_empty_and_real_output() {
        assert_eq!(lockfile_next_to_exe(b""), None);
        assert_eq!(lockfile_next_to_exe(b" \r\n"), None);
        let exe = std::env::temp_dir().join("LeagueClientUx.exe");
        let stdout = format!("{}\r\n", exe.display());
        assert_eq!(
            lockfile_next_to_exe(stdout.as_bytes()),
            Some(std::env::temp_dir().join("lockfile"))
        );
        // Empty lines (unreadable process paths) are skipped.
        let stdout = format!("\r\n{}\r\n", exe.display());
        assert_eq!(
            lockfile_next_to_exe(stdout.as_bytes()),
            Some(std::env::temp_dir().join("lockfile"))
        );
    }

    fn temp_lockfile(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("draftorb-lcu-{}-{}", name, std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("lockfile");
        std::fs::write(&path, "name:1:2:pw:https").unwrap();
        path
    }

    fn remove_temp_lockfile(path: &Path) {
        if let Some(dir) = path.parent() {
            let _ = std::fs::remove_dir_all(dir);
        }
    }

    #[test]
    fn plan_probes_once_then_throttles() {
        let mut cache = LockfileCache::default();
        let t0 = Instant::now();
        assert!(matches!(cache.plan(t0, || None), LockfilePlan::Probe));
        assert!(matches!(
            cache.plan(t0 + Duration::from_secs(1), || None),
            LockfilePlan::Throttled
        ));
        assert!(matches!(
            cache.plan(t0 + LOCKFILE_REPROBE_INTERVAL, || None),
            LockfilePlan::Probe
        ));
    }

    #[test]
    fn plan_prefers_a_static_candidate_and_caches_it() {
        let path = temp_lockfile("static");
        let mut cache = LockfileCache::default();
        let t0 = Instant::now();
        let found = path.clone();
        assert!(matches!(cache.plan(t0, move || Some(found)), LockfilePlan::Found(p) if p == path));
        let second = cache.plan(t0, || panic!("the cached path must be used"));
        assert!(matches!(second, LockfilePlan::Found(p) if p == path));
        remove_temp_lockfile(&path);
    }

    #[test]
    fn record_probe_ignores_missing_files_and_caches_existing_ones() {
        let path = temp_lockfile("record");
        let mut cache = LockfileCache::default();
        assert_eq!(cache.record_probe(None), None);
        assert_eq!(cache.record_probe(Some(path.with_file_name("missing"))), None);
        assert_eq!(cache.record_probe(Some(path.clone())), Some(path.clone()));
        let next = cache.plan(Instant::now(), || panic!("the recorded path must be used"));
        assert!(matches!(next, LockfilePlan::Found(p) if p == path));
        remove_temp_lockfile(&path);
    }

    #[test]
    fn plan_finds_the_remembered_path_again_after_it_reappears() {
        let path = temp_lockfile("reappear");
        let mut cache = LockfileCache::default();
        cache.record_probe(Some(path.clone()));
        std::fs::remove_file(&path).unwrap();
        let t0 = Instant::now();
        assert!(!matches!(cache.plan(t0, || None), LockfilePlan::Found(_)));
        std::fs::write(&path, "name:1:2:pw:https").unwrap();
        let again = cache.plan(t0, || panic!("the remembered path must be checked first"));
        assert!(matches!(again, LockfilePlan::Found(p) if p == path));
        remove_temp_lockfile(&path);
    }

    #[test]
    fn find_lockfile_prefers_the_env_override_and_caches_it() {
        let dir = std::env::temp_dir().join(format!("draftorb-lcu-lock-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let lockfile = dir.join("lockfile");
        std::fs::write(&lockfile, "name:1:2:pw:https").unwrap();
        std::env::set_var("DRAFTORB_LCU_LOCKFILE", &lockfile);
        // First call resolves via the env override (before any process
        // probe); the second is served from the cache.
        assert_eq!(find_lockfile(), Some(lockfile.clone()));
        assert_eq!(find_lockfile(), Some(lockfile));
        std::env::remove_var("DRAFTORB_LCU_LOCKFILE");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Minimal HTTP/1.1 responder on loopback: answers every request with
    /// `response` (full status line, headers and body) and sends the
    /// received header lines of each request through the returned channel.
    fn spawn_raw_server(response: String) -> (u16, std::sync::mpsc::Receiver<Vec<String>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                // Drain the request headers so the client sees a clean reply.
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut line = String::new();
                let mut headers = Vec::new();
                loop {
                    line.clear();
                    match reader.read_line(&mut line) {
                        Ok(0) | Err(_) => break,
                        Ok(_) if line == "\r\n" || line == "\n" => break,
                        Ok(_) => headers.push(line.trim_end().to_string()),
                    }
                }
                let _ = tx.send(headers);
                let _ = stream.write_all(response.as_bytes());
                let _ = stream.flush();
            }
        });
        (port, rx)
    }

    fn reply(status: &str, extra_headers: &str, body: &str) -> String {
        format!(
            "HTTP/1.1 {status}\r\ncontent-type: application/json\r\n{extra_headers}content-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        )
    }

    /// 200 JSON responder for `lcu_get` tests.
    fn spawn_http_server(body: &'static str) -> u16 {
        spawn_raw_server(reply("200 OK", "", body)).0
    }

    fn lock_on(port: u16) -> Lockfile {
        Lockfile {
            port,
            password: "pw".to_string(),
            protocol: "http".to_string(),
        }
    }

    #[tokio::test]
    async fn lcu_get_does_not_follow_redirects() {
        let target = spawn_http_server(r#"{"ok":true}"#);
        let (port, _rx) = spawn_raw_server(reply(
            "302 Found",
            &format!("location: http://127.0.0.1:{target}/x\r\n"),
            "",
        ));
        let err = lcu_get(&lock_on(port), PHASE_PATH).await.expect_err("302 must not be followed");
        assert!(err.contains("LCU returned HTTP 302"), "{err}");
    }

    #[tokio::test]
    async fn lcu_get_sends_basic_auth_for_the_riot_user() {
        let (port, rx) = spawn_raw_server(reply("200 OK", "", r#""None""#));
        lcu_get(&lock_on(port), PHASE_PATH).await.expect("GET should succeed");
        let headers = rx.recv().unwrap();
        // Header name and scheme compared in lower case only (no-credentials
        // .test.ts scans this file); the Base64 of `riot:pw` is case-sensitive.
        assert!(
            headers.iter().any(|h| {
                h.to_lowercase().starts_with("authorization: basic ") && h.ends_with(" cmlvdDpwdw==")
            }),
            "{headers:?}"
        );
    }

    #[tokio::test]
    async fn lcu_get_maps_a_non_success_status_to_an_error() {
        let (port, _rx) = spawn_raw_server(reply("404 Not Found", "", "{}"));
        let err = lcu_get(&lock_on(port), PHASE_PATH).await.expect_err("404 is an error");
        assert!(err.contains("LCU returned HTTP 404"), "{err}");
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

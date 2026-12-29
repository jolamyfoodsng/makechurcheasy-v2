use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

const BRIDGE_PLUGIN_VERSION: &str = "1.5.4";
const BRIDGE_PLUGIN_FOLDER: &str = "obs-mce-bridge";
const BRIDGE_PLUGIN_NAME: &str = "mce-obs-bridge";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ObsBridgeStatus {
    pub installed: bool,
    pub bundled: bool,
    pub version: Option<String>,
    pub install_path: Option<String>,
    pub platform: String,
    pub restart_required: bool,
    pub message: String,
}

fn platform_folder() -> Option<&'static str> {
    // Must match the folder scripts/build-obs-bridge.cjs stages the plugin into (Node's platform
    // names). scripts/verify-obs-bridge.cjs stops the Windows build when they differ.
    if cfg!(target_os = "macos") {
        Some("darwin")
    } else if cfg!(target_os = "windows") {
        Some("win32")
    } else {
        None
    }
}

fn platform_name() -> &'static str {
    if cfg!(target_os = "macos") {
        "macOS"
    } else if cfg!(target_os = "windows") {
        "Windows"
    } else {
        "Unsupported platform"
    }
}

fn push_unique(candidates: &mut Vec<PathBuf>, path: PathBuf) {
    if !candidates.iter().any(|candidate| candidate == &path) {
        candidates.push(path);
    }
}

fn bundled_resource_root_candidates(app: &AppHandle, folder: &str) -> Vec<PathBuf> {
    let platform = match platform_folder() {
        Some(platform) => platform,
        None => return Vec::new(),
    };
    let mut candidates = Vec::new();

    if let Ok(resource_dir) = app.path().resource_dir() {
        for root in [
            resource_dir.clone(),
            resource_dir.join("_up_"),
            resource_dir.join("resources"),
        ] {
            push_unique(&mut candidates, root.join(folder).join(platform));
        }
    }

    let manifest_resources = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join(folder)
        .join(platform);
    push_unique(&mut candidates, manifest_resources);

    candidates
}

fn bundled_bridge_plugin_path(app: &AppHandle) -> Option<PathBuf> {
    bundled_resource_root_candidates(app, BRIDGE_PLUGIN_FOLDER)
        .into_iter()
        .find(|path| {
            if cfg!(target_os = "macos") {
                path.join("mce-obs-bridge.plugin").is_dir()
            } else {
                path.join(BRIDGE_PLUGIN_NAME)
                    .join("bin")
                    .join("64bit")
                    .join("mce-obs-bridge.dll")
                    .is_file()
            }
        })
}

fn installed_bridge_plugin_candidates() -> Vec<PathBuf> {
    let mut candidates = Vec::new();

    if cfg!(target_os = "macos") {
        if let Some(home) = dirs::home_dir() {
            push_unique(
                &mut candidates,
                home.join("Library")
                    .join("Application Support")
                    .join("obs-studio")
                    .join("plugins")
                    .join("mce-obs-bridge.plugin"),
            );
        }
    } else if cfg!(target_os = "windows") {
        if let Some(data_dir) = dirs::data_dir() {
            push_unique(
                &mut candidates,
                data_dir
                    .join("obs-studio")
                    .join("plugins")
                    .join(BRIDGE_PLUGIN_NAME),
            );
        }
        if let Some(local_data_dir) = dirs::data_local_dir() {
            push_unique(
                &mut candidates,
                local_data_dir
                    .join("obs-studio")
                    .join("plugins")
                    .join(BRIDGE_PLUGIN_NAME),
            );
        }
        if let Ok(program_data) = std::env::var("PROGRAMDATA") {
            push_unique(
                &mut candidates,
                PathBuf::from(program_data)
                    .join("obs-studio")
                    .join("plugins")
                    .join(BRIDGE_PLUGIN_NAME),
            );
        }
    }

    candidates
}

fn installed_bridge_plugin_path() -> Option<PathBuf> {
    installed_bridge_plugin_candidates()
        .into_iter()
        .find(|path| {
            if cfg!(target_os = "macos") {
                path.is_dir()
            } else {
                path.join("bin")
                    .join("64bit")
                    .join("mce-obs-bridge.dll")
                    .is_file()
            }
        })
}

fn macos_bundle_version(path: &Path) -> Option<String> {
    let contents = fs::read_to_string(path.join("Contents").join("Info.plist")).ok()?;
    let key = "<key>CFBundleShortVersionString</key>";
    let after_key = contents.split_once(key)?.1;
    after_key
        .split_once("<string>")?
        .1
        .split_once("</string>")
        .map(|(version, _)| version.trim().to_string())
}

fn installed_version(path: &Path) -> Option<String> {
    if cfg!(target_os = "macos") {
        return macos_bundle_version(path);
    }

    fs::read_to_string(path.join(".mce-version"))
        .ok()
        .map(|version| version.trim().to_string())
        .filter(|version| !version.is_empty())
}

fn build_status(app: &AppHandle) -> ObsBridgeStatus {
    let installed_path = installed_bridge_plugin_path();
    let installed = installed_path.is_some();
    let bundled = bundled_bridge_plugin_path(app).is_some();
    let version = installed_path.as_deref().and_then(installed_version);
    let message = match (installed, bundled) {
        (true, _) => format!(
            "The MakeChurchEazy OBS dock {} is installed for {}. Restart OBS if it was open during installation.",
            version.as_deref().unwrap_or(BRIDGE_PLUGIN_VERSION),
            platform_name()
        ),
        (false, true) => format!(
            "The MakeChurchEazy OBS dock {} is ready to install.",
            BRIDGE_PLUGIN_VERSION
        ),
        (false, false) => "The MakeChurchEazy OBS dock is not bundled in this build.".to_string(),
    };

    ObsBridgeStatus {
        installed,
        bundled,
        version,
        install_path: installed_path.and_then(|path| path.to_str().map(str::to_string)),
        platform: platform_name().to_string(),
        restart_required: installed,
        message,
    }
}

fn copy_tree(source: &Path, destination: &Path) -> Result<(), String> {
    if source.is_dir() {
        fs::create_dir_all(destination)
            .map_err(|error| format!("Could not create {}: {}", destination.display(), error))?;

        for entry in fs::read_dir(source)
            .map_err(|error| format!("Could not read {}: {}", source.display(), error))?
        {
            let entry = entry.map_err(|error| format!("Could not read plugin entry: {}", error))?;
            let child_source = entry.path();
            let child_destination = destination.join(entry.file_name());
            copy_tree(&child_source, &child_destination)?;
        }
        return Ok(());
    }

    fs::copy(source, destination).map_err(|error| {
        format!(
            "Could not copy {} to {}: {}",
            source.display(),
            destination.display(),
            error
        )
    })?;

    #[cfg(unix)]
    if let Ok(metadata) = fs::metadata(source) {
        use std::os::unix::fs::PermissionsExt;
        let mut permissions = metadata.permissions();
        permissions.set_mode(metadata.permissions().mode() & 0o777);
        let _ = fs::set_permissions(destination, permissions);
    }

    Ok(())
}

fn bridge_install_destination() -> Result<PathBuf, String> {
    if cfg!(target_os = "macos") {
        let home = dirs::home_dir()
            .ok_or_else(|| "Could not determine the macOS home folder.".to_string())?;
        return Ok(home
            .join("Library")
            .join("Application Support")
            .join("obs-studio")
            .join("plugins")
            .join("mce-obs-bridge.plugin"));
    }

    if cfg!(target_os = "windows") {
        let data_dir = dirs::data_dir()
            .ok_or_else(|| "Could not determine the Windows user data folder.".to_string())?;
        return Ok(data_dir
            .join("obs-studio")
            .join("plugins")
            .join(BRIDGE_PLUGIN_NAME));
    }

    Err("The MakeChurchEazy OBS dock installation is supported on macOS and Windows builds.".to_string())
}

#[tauri::command]
pub(crate) fn get_obs_bridge_status(app: AppHandle) -> Result<ObsBridgeStatus, String> {
    Ok(build_status(&app))
}

fn write_show_dock_marker() -> Result<(), String> {
    let base = if cfg!(target_os = "macos") {
        dirs::home_dir().map(|home| home.join("Library").join("Application Support"))
    } else {
        dirs::data_dir()
    }
    .ok_or_else(|| "Could not find the OBS settings folder.".to_string())?;
    let folder = base.join("obs-studio").join("plugin_config").join("mce-obs-bridge");
    fs::create_dir_all(&folder)
        .map_err(|error| format!("Could not create the OBS dock settings folder: {}", error))?;
    fs::write(folder.join("show-dock"), "1")
        .map_err(|error| format!("Could not save the OBS dock settings: {}", error))
}

/// Copies the bundled plugin into the user's OBS plugins folder, replacing any older copy.
fn install_bridge_from(bridge_source_root: &Path, show_dock: bool) -> Result<(), String> {
    let bridge_source = if cfg!(target_os = "macos") {
        bridge_source_root.join("mce-obs-bridge.plugin")
    } else {
        bridge_source_root.join(BRIDGE_PLUGIN_NAME)
    };
    let bridge_destination = bridge_install_destination()?;

    if let Some(parent) = bridge_destination.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create OBS plugin folder: {}", error))?;
    }

    // Replace any older copy completely, so no stale files stay behind.
    if bridge_destination.exists() {
        fs::remove_dir_all(&bridge_destination)
            .map_err(|error| format!("Could not replace the old OBS dock plugin: {}", error))?;
    }
    copy_tree(&bridge_source, &bridge_destination)?;
    if cfg!(target_os = "windows") {
        fs::write(
            bridge_destination.join(".mce-version"),
            format!("{}\n", BRIDGE_PLUGIN_VERSION),
        )
        .map_err(|error| format!("Could not write the OBS dock version marker: {}", error))?;
    }

    // Ask the plugin to show the dock on the next OBS start (OBS adds plugin docks hidden).
    if show_dock {
        write_show_dock_marker()?;
    }

    // Confirm it is really there before reporting success.
    if installed_bridge_plugin_path().is_none() {
        return Err("The MakeChurchEazy OBS dock was copied but could not be found in the OBS plugins folder.".to_string());
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn install_obs_bridge(
    app: AppHandle,
    show_dock: Option<bool>,
) -> Result<ObsBridgeStatus, String> {
    let bridge_source_root = bundled_bridge_plugin_path(&app)
        .ok_or_else(|| "The MakeChurchEazy OBS dock is not included in this app build.".to_string())?;
    install_bridge_from(&bridge_source_root, show_dock.unwrap_or(true))?;
    Ok(build_status(&app))
}

// ── One-click OBS setup: detect, close, configure, launch ────────────────────

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ObsInstallInfo {
    pub installed: bool,
    pub running: bool,
    pub install_path: Option<String>,
    /// Automatic setup cannot change a portable copy: its settings and plugins live elsewhere.
    pub portable: bool,
    pub platform: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ObsWebsocketSetup {
    pub port: u16,
    /// Only when OBS already had a password set; the app uses it to connect.
    pub password: Option<String>,
    pub backup_path: Option<String>,
}

/// A copy of OBS on this computer: `OBS.app` on macOS, `obs64.exe` on Windows.
#[derive(Clone, Debug, PartialEq)]
struct ObsCopy {
    path: PathBuf,
    /// A portable copy keeps its settings and plugins in its own folder.
    portable: bool,
}

/// The copy of OBS last seen running, so it can be opened again after it closes, wherever it lives.
static LAST_RUNNING_OBS: Mutex<Option<ObsCopy>> = Mutex::new(None);

/// Keeps that copy across restarts of this app, so it is still found when OBS is closed.
fn last_obs_file() -> Option<PathBuf> {
    crate::app_dir().ok().map(|dir| dir.join("last-obs.json"))
}

fn save_obs_copy(file: &Path, copy: &ObsCopy) {
    let _ = fs::write(file, serde_json::json!({ "path": copy.path, "portable": copy.portable }).to_string());
}

fn load_obs_copy(file: &Path) -> Option<ObsCopy> {
    let saved: serde_json::Value = serde_json::from_str(&fs::read_to_string(file).ok()?).ok()?;
    Some(ObsCopy {
        path: PathBuf::from(saved.get("path")?.as_str()?),
        portable: saved.get("portable").and_then(|value| value.as_bool()).unwrap_or(false),
    })
}

fn remember_running_obs(copy: ObsCopy) {
    let Ok(mut last) = LAST_RUNNING_OBS.lock() else { return };
    if last.as_ref() == Some(&copy) {
        return;
    }
    if let Some(file) = last_obs_file() {
        save_obs_copy(&file, &copy);
    }
    *last = Some(copy);
}

fn windows_obs_exe(install_dir: &Path) -> PathBuf {
    install_dir.join("bin").join("64bit").join("obs64.exe")
}

/// The app a running macOS program belongs to: `…/OBS.app/Contents/MacOS/OBS` gives `…/OBS.app`.
fn macos_app_of(executable: &Path) -> Option<PathBuf> {
    let app = executable.ancestors().find(|path| path.extension().is_some_and(|ext| ext == "app"))?;
    // macOS runs a freshly downloaded app from a temporary copy that disappears when it closes.
    if app.to_string_lossy().contains("/AppTranslocation/") {
        return None;
    }
    Some(app.to_path_buf())
}

/// Whether OBS runs in portable mode: started with `--portable` / `-p`, or marked by a file in its folder.
fn is_portable_obs(path: &Path, args: &[String]) -> bool {
    if !cfg!(target_os = "windows") {
        return false;
    }
    args.iter().any(|arg| arg == "--portable" || arg == "-p") || has_portable_marker(path)
}

/// `<folder>/bin/64bit/obs64.exe` is portable when `<folder>` holds one of OBS's marker files.
fn has_portable_marker(obs_exe: &Path) -> bool {
    obs_exe.ancestors().nth(3).is_some_and(|root| {
        ["portable_mode", "obs_portable_mode", "portable_mode.txt", "obs_portable_mode.txt"]
            .iter()
            .any(|name| root.join(name).exists())
    })
}

/// The text value in `reg query` output. The value's name is translated on some systems, its type is not.
fn parse_reg_string(output: &str) -> Option<String> {
    output
        .lines()
        .find_map(|line| line.split_once("REG_SZ"))
        .map(|(_, value)| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn registry_string(key: &str, value_args: &[&str]) -> Option<String> {
    let mut command = std::process::Command::new("reg");
    command.arg("query").arg(key).args(value_args);
    let output = hidden(&mut command).output().ok()?;
    if !output.status.success() {
        return None;
    }
    parse_reg_string(&String::from_utf8_lossy(&output.stdout))
}

/// The folders Steam installs into, from its `libraryfolders.vdf`.
fn parse_steam_libraries(vdf: &str) -> Vec<PathBuf> {
    vdf.lines()
        .filter_map(|line| {
            let mut parts = line.split('"').skip(1).step_by(2);
            if parts.next()? != "path" {
                return None;
            }
            Some(PathBuf::from(parts.next()?.replace("\\\\", "\\")))
        })
        .collect()
}

/// Where the OBS installer and Steam say they put OBS on Windows.
fn windows_registered_obs() -> Vec<PathBuf> {
    let mut found = Vec::new();
    for view in ["/reg:64", "/reg:32"] {
        if let Some(dir) = registry_string("HKLM\\SOFTWARE\\OBS Studio", &["/ve", view]) {
            push_unique(&mut found, windows_obs_exe(Path::new(&dir)));
        }
    }
    if let Some(steam) = registry_string("HKCU\\Software\\Valve\\Steam", &["/v", "SteamPath"]) {
        let steam = PathBuf::from(steam);
        let list = fs::read_to_string(steam.join("steamapps").join("libraryfolders.vdf")).unwrap_or_default();
        for library in std::iter::once(steam).chain(parse_steam_libraries(&list)) {
            let dir = library.join("steamapps").join("common").join("OBS Studio");
            push_unique(&mut found, windows_obs_exe(&dir));
        }
    }
    found
}

/// Copies of OBS that Spotlight knows about, ones on this Mac's own disk first.
fn macos_registered_obs() -> Vec<PathBuf> {
    let output = std::process::Command::new("mdfind")
        .arg("kMDItemCFBundleIdentifier == 'com.obsproject.obs-studio'")
        .output();
    let Ok(output) = output else { return Vec::new() };
    let mut found: Vec<PathBuf> = String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter(|line| !line.contains("/.Trash"))
        .map(PathBuf::from)
        .collect();
    // An open OBS installer also shows up, under /Volumes.
    found.sort_by_key(|path| path.starts_with("/Volumes"));
    found
}

fn standard_obs_paths() -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if cfg!(target_os = "macos") {
        candidates.push(PathBuf::from("/Applications/OBS.app"));
        if let Some(home) = dirs::home_dir() {
            candidates.push(home.join("Applications").join("OBS.app"));
        }
    } else if cfg!(target_os = "windows") {
        for var in ["PROGRAMFILES", "PROGRAMW6432", "PROGRAMFILES(X86)", "LOCALAPPDATA"] {
            if let Ok(base) = std::env::var(var) {
                let base = PathBuf::from(base);
                candidates.push(windows_obs_exe(&base.join("obs-studio")));
                if var == "LOCALAPPDATA" {
                    candidates.push(windows_obs_exe(&base.join("Programs").join("obs-studio")));
                }
            }
        }
        if let Some(home) = dirs::home_dir() {
            candidates.push(windows_obs_exe(&home.join("scoop").join("apps").join("obs-studio").join("current")));
        }
    }
    candidates
}

/// Finds OBS: the copy last seen running, then the usual folders, then wherever it was installed.
fn find_obs() -> Option<ObsCopy> {
    let last = LAST_RUNNING_OBS
        .lock()
        .ok()
        .and_then(|last| last.clone())
        .or_else(|| load_obs_copy(&last_obs_file()?));
    if let Some(copy) = last.filter(|copy| copy.path.exists()) {
        return Some(copy);
    }
    let existing = |paths: Vec<PathBuf>| paths.into_iter().find(|path| path.exists());
    let path = existing(standard_obs_paths()).or_else(|| {
        existing(if cfg!(target_os = "macos") {
            macos_registered_obs()
        } else if cfg!(target_os = "windows") {
            windows_registered_obs()
        } else {
            Vec::new()
        })
    })?;
    let portable = is_portable_obs(&path, &[]);
    Some(ObsCopy { path, portable })
}

/// Whether OBS is running. Also remembers which copy it is.
fn is_obs_running() -> bool {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, UpdateKind};
    let mut system = sysinfo::System::new();
    system.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing()
            .with_exe(UpdateKind::OnlyIfNotSet)
            .with_cmd(UpdateKind::OnlyIfNotSet),
    );
    let mut running = false;
    for process in system.processes().values() {
        let name = process.name().to_string_lossy().to_ascii_lowercase();
        if !matches!(name.as_str(), "obs" | "obs64.exe" | "obs64" | "obs.exe") {
            continue;
        }
        running = true;
        let path = process.exe().and_then(|exe| {
            if cfg!(target_os = "macos") { macos_app_of(exe) } else { Some(exe.to_path_buf()) }
        });
        if let Some(path) = path.filter(|path| path.exists()) {
            let args: Vec<String> = process.cmd().iter().map(|arg| arg.to_string_lossy().to_string()).collect();
            let portable = is_portable_obs(&path, &args);
            remember_running_obs(ObsCopy { path, portable });
            break;
        }
    }
    running
}

#[cfg(target_os = "windows")]
fn hidden(command: &mut std::process::Command) -> &mut std::process::Command {
    use std::os::windows::process::CommandExt;
    command.creation_flags(0x08000000)
}

#[cfg(not(target_os = "windows"))]
fn hidden(command: &mut std::process::Command) -> &mut std::process::Command {
    command
}

/// Whether OBS Studio is installed and running.
#[tauri::command(async)]
pub(crate) fn obs_detect() -> ObsInstallInfo {
    // First, because it remembers where a running OBS lives.
    let running = is_obs_running();
    let copy = find_obs();
    ObsInstallInfo {
        installed: copy.is_some(),
        running,
        portable: copy.as_ref().is_some_and(|copy| copy.portable),
        install_path: copy.map(|copy| copy.path.to_string_lossy().to_string()),
        platform: platform_name().to_string(),
    }
}

/// Asks OBS to quit the normal way (like choosing Exit) and waits until it has closed.
/// Returns true when OBS is no longer running. Never force-kills OBS.
#[tauri::command]
pub(crate) async fn obs_close_gracefully() -> Result<bool, String> {
    if !is_obs_running() {
        return Ok(true);
    }
    if cfg!(target_os = "macos") {
        let mut command = std::process::Command::new("osascript");
        command.args(["-e", "tell application \"OBS\" to quit"]);
        hidden(&mut command)
            .status()
            .map_err(|error| format!("Could not ask OBS to close: {}", error))?;
    } else if cfg!(target_os = "windows") {
        // No /F: this is a polite close request, the same as the window's close button.
        let mut command = std::process::Command::new("taskkill");
        command.args(["/IM", "obs64.exe"]);
        hidden(&mut command)
            .status()
            .map_err(|error| format!("Could not ask OBS to close: {}", error))?;
    } else {
        return Err("Closing OBS is supported on macOS and Windows.".to_string());
    }
    for _ in 0..40 {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        if !is_obs_running() {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Backs up OBS's WebSocket settings, then turns the server on. OBS must be closed.
#[tauri::command]
pub(crate) fn obs_enable_websocket() -> Result<ObsWebsocketSetup, String> {
    if is_obs_running() {
        return Err("OBS is still open. Close it, then try again.".to_string());
    }
    let path = obs_websocket_config_path()
        .ok_or_else(|| "OBS setup is supported on macOS and Windows.".to_string())?;
    let mut backup_path = None;
    if path.is_file() {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let backup = path.with_file_name(format!("config.json.mce-backup-{}", stamp));
        fs::copy(&path, &backup)
            .map_err(|error| format!("Could not back up the OBS settings: {}", error))?;
        backup_path = Some(backup.to_string_lossy().to_string());
    }
    let (port, password) = enable_obs_websocket()?;
    Ok(ObsWebsocketSetup { port, password, backup_path })
}

/// Starts OBS Studio.
#[tauri::command]
pub(crate) fn obs_launch() -> Result<(), String> {
    if is_obs_running() {
        return Ok(());
    }
    let path = find_obs()
        .map(|copy| copy.path)
        .ok_or_else(|| "OBS Studio could not be found.".to_string())?;
    if cfg!(target_os = "macos") {
        let mut command = std::process::Command::new("open");
        command.arg(&path);
        hidden(&mut command)
            .spawn()
            .map_err(|error| format!("Could not open OBS: {}", error))?;
    } else {
        // OBS must start from its own folder or it cannot find its files.
        let mut command = std::process::Command::new(&path);
        if let Some(dir) = path.parent() {
            command.current_dir(dir);
        }
        hidden(&mut command)
            .spawn()
            .map_err(|error| format!("Could not open OBS: {}", error))?;
    }
    Ok(())
}

fn obs_websocket_config_path() -> Option<PathBuf> {
    let base = if cfg!(target_os = "macos") {
        dirs::home_dir()?.join("Library").join("Application Support")
    } else if cfg!(target_os = "windows") {
        dirs::data_dir()?
    } else {
        return None;
    };
    Some(
        base.join("obs-studio")
            .join("plugin_config")
            .join("obs-websocket")
            .join("config.json"),
    )
}

/// Turns the OBS WebSocket server on (port kept if already set, else 4455). Keeps an existing
/// password. Must only run while OBS is closed.
fn enable_obs_websocket() -> Result<(u16, Option<String>), String> {
    let path = obs_websocket_config_path()
        .ok_or_else(|| "OBS setup is supported on macOS and Windows.".to_string())?;
    let mut config: serde_json::Value = fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .filter(|value: &serde_json::Value| value.is_object())
        .unwrap_or_else(|| serde_json::json!({}));
    let object = config.as_object_mut().ok_or("OBS WebSocket settings are not readable.")?;

    let port = object
        .get("server_port")
        .and_then(|value| value.as_u64())
        .filter(|port| *port > 0 && *port < 65536)
        .unwrap_or(4455) as u16;
    let auth_required = object
        .get("auth_required")
        .and_then(|value| value.as_bool())
        .unwrap_or(false);
    let password = if auth_required {
        object
            .get("server_password")
            .and_then(|value| value.as_str())
            .filter(|value| !value.is_empty())
            .map(|value| value.to_string())
    } else {
        None
    };

    object.insert("server_enabled".into(), serde_json::Value::Bool(true));
    object.insert("server_port".into(), serde_json::json!(port));
    // "first_load" makes OBS show its first-run dialog and make a new password.
    object.insert("first_load".into(), serde_json::Value::Bool(false));
    if !auth_required {
        object.insert("auth_required".into(), serde_json::Value::Bool(false));
    }
    object
        .entry("alerts_enabled".to_string())
        .or_insert(serde_json::Value::Bool(false));

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create the OBS settings folder: {}", error))?;
    }
    let text = serde_json::to_string_pretty(&config)
        .map_err(|error| format!("Could not prepare the OBS settings: {}", error))?;
    fs::write(&path, text)
        .map_err(|error| format!("Could not save the OBS WebSocket settings: {}", error))?;
    Ok((port, password))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_app_a_running_mac_program_belongs_to() {
        let app = |path: &str| macos_app_of(Path::new(path));
        assert_eq!(app("/Volumes/Media/Apps/OBS.app/Contents/MacOS/OBS"), Some(PathBuf::from("/Volumes/Media/Apps/OBS.app")));
        assert_eq!(app("/usr/local/bin/obs"), None);
        assert_eq!(app("/private/var/folders/x/AppTranslocation/1/d/OBS.app/Contents/MacOS/OBS"), None);
    }

    #[test]
    fn reads_the_install_folder_from_the_registry_in_any_language() {
        let english = "\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\OBS Studio\r\n    (Default)    REG_SZ    D:\\Church Apps\\obs-studio\r\n\r\n";
        assert_eq!(parse_reg_string(english).as_deref(), Some("D:\\Church Apps\\obs-studio"));
        let french = "    (par défaut)    REG_SZ    D:\\obs-studio\r\n";
        assert_eq!(parse_reg_string(french).as_deref(), Some("D:\\obs-studio"));
        assert_eq!(parse_reg_string("ERROR: The system was unable to find the key"), None);
    }

    #[test]
    fn reads_every_steam_library() {
        let vdf = "\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\Program Files (x86)\\\\Steam\"\n\t\t\"label\"\t\t\"\"\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"E:\\\\SteamLibrary\"\n\t}\n}\n";
        assert_eq!(
            parse_steam_libraries(vdf),
            vec![PathBuf::from("C:\\Program Files (x86)\\Steam"), PathBuf::from("E:\\SteamLibrary")]
        );
    }

    #[test]
    fn recognises_a_portable_copy_by_its_marker_file() {
        let folder = tempfile::tempdir().expect("temp folder");
        let exe = windows_obs_exe(folder.path());
        assert!(!has_portable_marker(&exe));
        fs::write(folder.path().join("portable_mode.txt"), "").expect("marker");
        assert!(has_portable_marker(&exe));
    }

    #[test]
    fn remembers_the_last_obs_across_restarts() {
        let folder = tempfile::tempdir().expect("temp folder");
        let file = folder.path().join("last-obs.json");
        assert_eq!(load_obs_copy(&file), None);
        let copy = ObsCopy { path: PathBuf::from("D:\\Église\\obs-studio\\bin\\64bit\\obs64.exe"), portable: true };
        save_obs_copy(&file, &copy);
        assert_eq!(load_obs_copy(&file), Some(copy));
        fs::write(&file, "broken").expect("write");
        assert_eq!(load_obs_copy(&file), None);
    }

    /// Looks for OBS on this computer without changing OBS: `cargo test detects_obs_here -- --ignored --nocapture`.
    #[test]
    #[ignore]
    fn detects_obs_here() {
        let info = obs_detect();
        println!("installed={} running={} portable={} path={:?}", info.installed, info.running, info.portable, info.install_path);
        println!("spotlight={:?}", macos_registered_obs());
        assert!(info.installed);
    }

    /// Runs the real one-click setup against the OBS on this computer: close OBS, install the
    /// dock plugin, turn on the WebSocket server, start OBS. It changes the local OBS install,
    /// so it only runs when asked for: `cargo test obs_one_click_setup -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn obs_one_click_setup() {
        let info = obs_detect();
        println!("detect: installed={} running={}", info.installed, info.running);
        assert!(info.installed, "OBS Studio is not installed");

        let closed = obs_close_gracefully().await.expect("close OBS");
        assert!(closed, "OBS did not close");
        println!("closed OBS");

        let source = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join(BRIDGE_PLUGIN_FOLDER)
            .join(platform_folder().expect("supported platform"));
        assert!(
            source.join(if cfg!(target_os = "macos") { "mce-obs-bridge.plugin" } else { BRIDGE_PLUGIN_NAME }).exists(),
            "bundled plugin missing at {}",
            source.display()
        );
        install_bridge_from(&source, true).expect("install plugin");
        println!("installed plugin at {:?}", installed_bridge_plugin_path());

        let websocket = obs_enable_websocket().expect("enable websocket");
        println!("websocket port={} password={} backup={:?}", websocket.port, websocket.password.is_some(), websocket.backup_path);

        obs_launch().expect("launch OBS");
        println!("launched OBS");
    }
}

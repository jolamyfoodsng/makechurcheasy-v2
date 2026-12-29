use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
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

// Stops a build whose installer would not hold the OBS dock plugin where the app looks for it.
// (4.3.24 to 4.3.27 shipped it in "win32" while the app looked in "windows", so one-click OBS setup
// always failed on Windows.) Usage: node scripts/verify-obs-bridge.cjs [win32|darwin] [resourcesDir]
const fs = require("fs");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
const tauriRoot = path.join(projectRoot, "src-tauri");

/** The folder name the app itself uses, read from its source. */
function appPlatformFolder(platform) {
  const source = fs.readFileSync(path.join(tauriRoot, "src", "obs_bridge_plugin.rs"), "utf8");
  const body = source.split("fn platform_folder()")[1]?.split("\n}")[0] ?? "";
  const targetOs = platform === "win32" ? "windows" : "macos";
  const match = body.match(new RegExp(`target_os = "${targetOs}"\\)\\s*\\{\\s*Some\\("([^"]+)"\\)`));
  if (!match) throw new Error(`Could not read the ${targetOs} plugin folder from obs_bridge_plugin.rs`);
  return match[1];
}

/** Where the app will look for the plugin file. Throws when it is missing or not bundled. */
function verifyObsBridge(platform, resourcesDir = path.join(tauriRoot, "resources")) {
  const config = JSON.parse(fs.readFileSync(path.join(tauriRoot, "tauri.conf.json"), "utf8"));
  if (!config.bundle.resources.includes("resources/obs-mce-bridge/**/*")) {
    throw new Error("tauri.conf.json does not bundle resources/obs-mce-bridge");
  }
  const inPlugin = platform === "win32"
    ? ["mce-obs-bridge", "bin", "64bit", "mce-obs-bridge.dll"]
    : ["mce-obs-bridge.plugin", "Contents", "MacOS", "mce-obs-bridge"];
  const file = path.join(resourcesDir, "obs-mce-bridge", appPlatformFolder(platform), ...inPlugin);
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    throw new Error(`The app looks for the OBS dock plugin at ${file}, but it is not there.`);
  }
  return file;
}

module.exports = { verifyObsBridge };

if (require.main === module) {
  try {
    const file = verifyObsBridge(process.argv[2] || process.platform, process.argv[3]);
    console.log(`[verify-obs-bridge] OK: ${file}`);
  } catch (error) {
    console.error(`[verify-obs-bridge] ${error.message}`);
    process.exit(1);
  }
}

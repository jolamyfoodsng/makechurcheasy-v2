import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Serve the pages built ahead of time (such as /docs) from the deployed assets. Without this the
// server renders them again on each visit, where content/docs does not exist, and they fail.
export default defineCloudflareConfig({ incrementalCache: staticAssetsIncrementalCache });

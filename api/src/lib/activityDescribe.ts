/**
 * activityDescribe.ts — turns a stored activity event into a sentence the admin can read.
 *
 * Used by the admin home feed and the user profile, so both always say the same thing. The words
 * describe what the person did, where they did it (desktop app, website, OBS, vMix, Studio) and,
 * for problems, what the app told them.
 */

export type ActivityTone = "problem" | "setup" | "use" | "account" | "money" | "info";

export interface ActivityDescription {
  /** "Signed in through the desktop app". Starts with a capital, has no full stop. */
  title: string;
  /** Extra facts, already readable. Empty when there is nothing to add. */
  detail: string;
  tone: ActivityTone;
}

type Props = Record<string, unknown>;

const text = (props: Props, key: string): string => {
  const value = props[key];
  // Anyone can post an event, so nothing longer than a sentence or two reaches the page.
  return typeof value === "string" ? value.trim().slice(0, 300) : typeof value === "number" ? String(value) : "";
};
const join = (...parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(" · ");

/** Events that mean something went wrong for the user. */
export const PROBLEM_EVENTS = ["app_problem", "payment_failed", "payment_failure", "billing_failed"] as const;

export const PROBLEM_AREA_LABELS: Record<string, string> = {
  sign_in: "Signing in",
  obs_setup: "Setting up OBS",
  obs_connect: "Connecting to OBS",
  obs_dock: "Installing the dock in OBS",
  vmix_connect: "Connecting to vMix",
  vmix_setup: "Setting up vMix",
  vmix_output: "Showing content in vMix",
  vmix_dock: "Opening the vMix Dock",
  dock: "Using the Dock",
  studio: "Using Studio",
  ndi: "NDI output from Studio",
  song_import: "Importing songs",
  app_error: "App error",
  payment: "Paying",
};

export function problemAreaLabel(area: string): string {
  return PROBLEM_AREA_LABELS[area] || "Something went wrong";
}

const LOGIN_METHOD: Record<string, string> = {
  email_code: "With a code sent to their email",
  pairing: "Approved in the browser or with a QR code",
  google: "With Google",
  password: "With email and password",
};

const PLATFORM = (value: string): string =>
  /win/i.test(value) ? "Windows" : /mac/i.test(value) ? "Mac" : /linux/i.test(value) ? "Linux" : value;

/** " from Studio", " from the Dock in vMix"... Older events say "dock" without the software. */
function from(props: Props): string {
  switch (text(props, "source")) {
    case "studio": return " from Studio";
    case "mobile_remote": return " from the phone remote";
    case "voice": return " by voice";
    case "dock":
      return text(props, "output") === "vmix" ? " in vMix from the Dock" : text(props, "output") === "obs" ? " in OBS from the Dock" : " from the Dock";
    default: return "";
  }
}

const LAYOUT = (props: Props): string => {
  const mode = text(props, "overlayMode") || text(props, "mode");
  return mode === "lower-third" ? "Lower third" : mode === "fullscreen" ? "Full screen" : "";
};

/** The theme or design it was shown with. App versions before 4.3.29 did not send it. */
const THEME = (props: Props): string => (text(props, "themeName") ? `Theme: ${text(props, "themeName")}` : "");
const DESIGN = (props: Props): string => (text(props, "themeName") ? `Design: ${text(props, "themeName")}` : "");

/** "John 3:16 (KJV)" */
const VERSE = (props: Props): string => {
  const ref = text(props, "ref");
  const version = text(props, "translation");
  return ref && version && !ref.includes(`(${version})`) ? `${ref} (${version})` : ref || version;
};

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

function duration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) return "less than a minute";
  if (minutes < 60) return plural(minutes, "minute", "minutes");
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${plural(hours, "hour", "hours")}${rest ? ` ${plural(rest, "minute", "minutes")}` : ""}`;
}

const WORKSPACE: Record<string, string> = { vmix: "vMix", studio: "Studio (no OBS or vMix)", obs: "OBS" };

const FIXED: Record<string, [string, ActivityTone]> = {
  user_logout: ["Signed out", "account"],
  device_paired: ["Linked a computer to their account", "account"],
  app_installed: ["Installed the desktop app", "setup"],
  onboarding_started: ["Started setup in the desktop app", "setup"],
  onboarding_skipped: ["Skipped setup in the desktop app", "setup"],
  obs_connected: ["Connected the desktop app to OBS", "setup"],
  obs_dock_installed: ["Installed the MakeChurchEazy dock in OBS", "setup"],
  vmix_dock_opened: ["Opened the Dock for vMix", "setup"],
  studio_opened: ["Opened Studio", "use"],
  bible_search_version: ["Switched Bible version", "use"],
  worship_song_created: ["Created a song", "use"],
  worship_presentation_created: ["Created a song presentation", "use"],
  voice_session_started: ["Started Verse AI listening", "use"],
  first_use_started: ["Started using the app for the first time", "use"],
  first_use: ["Used the app for the first time", "use"],
  first_presentation_screenshot: ["First time on screen: screenshot saved", "use"],
  paywall_viewed: ["Looked at the plans", "money"],
  trial_paywall_viewed: ["Saw the trial offer", "money"],
  upgrade_modal_viewed: ["Saw the upgrade message", "money"],
  trial_expired_upgrade_viewed: ["Saw that their trial ended", "money"],
  trial_activated: ["Free trial started", "money"],
  trial_started: ["Free trial started", "money"],
  trial_expired: ["Free trial ended", "money"],
};

export function describeActivity(event: string, rawProps?: unknown): ActivityDescription | null {
  const props: Props = rawProps && typeof rawProps === "object" ? (rawProps as Props) : {};
  const say = (title: string, tone: ActivityTone, detail = ""): ActivityDescription => ({ title, detail, tone });
  const version = text(props, "appVersion") && text(props, "appVersion") !== "unknown" ? `App version ${text(props, "appVersion")}` : "";

  switch (event) {
    // ── Account ──
    case "user_signup": {
      const via = text(props, "via");
      const method = LOGIN_METHOD[text(props, "method")] || "";
      if (via === "desktop_app") return say("Signed up through the desktop app", "account", method);
      if (via === "website") return say("Signed up on the website", "account", method);
      if (text(props, "source") === "landing_page") return say("Signed up on the website", "account", "From the download form");
      return say("Signed up", "account", method);
    }
    // Only the desktop app records sign-ins, so events without `via` are the app's too.
    case "user_login":
      return say("Signed in through the desktop app", "account", LOGIN_METHOD[text(props, "method")] || "");

    // ── App ──
    case "first_app_open":
      return say("Opened the desktop app for the first time", "setup", join(PLATFORM(text(props, "platform")), version));
    case "app_started":
      return say("Opened the desktop app", "info", join(PLATFORM(text(props, "platform")), version));
    case "app_closed": {
      const open = duration(Number(props.sessionDurationSeconds));
      return say("Closed the desktop app", "info", open ? `It was open for ${open}` : "");
    }

    // ── Setup ──
    case "onboarding_step_completed": {
      const step = text(props, "step");
      return say("Moved forward in setup", "setup", step ? `Step: ${step}` : "");
    }
    case "onboarding_completed": {
      const workspace = WORKSPACE[text(props, "workspace")];
      return workspace
        ? say(`Finished setup and chose ${workspace}`, "setup")
        : say("Finished setup with OBS", "setup");
    }
    case "obs_setup_completed": {
      const how = text(props, "how") === "manual" ? "Connected by hand" : "Automatic setup";
      return props.dockInstalled === true
        ? say("Set up OBS, and the dock is installed in OBS", "setup", how)
        : say("Set up OBS, but the dock is not in OBS yet", "setup", how);
    }
    case "obs_dock_opened":
      return say("Opened the dock inside OBS", "setup", text(props, "obsVersion") ? `OBS ${text(props, "obsVersion")}` : "");
    case "vmix_connected":
      return say("Connected to vMix", "setup", text(props, "version") ? `vMix ${join(text(props, "version"), text(props, "edition"))}` : "");
    case "vmix_setup_completed": {
      const mode = text(props, "mode") === "titles" ? "Using vMix titles" : text(props, "mode") ? "Using full themes" : "";
      if (text(props, "outcome") === "link") return say("Opened the free link for vMix", "setup");
      return text(props, "outcome") === "manual"
        ? say("Set up vMix, but had to add the input by hand", "setup", mode)
        : say("Set up vMix", "setup", mode);
    }

    // ── Studio ──
    case "studio_output_opened": {
      const what = text(props, "feed") === "alt" ? "second output" : text(props, "feed") === "preview" ? "preview" : "output";
      return say(
        text(props, "where") === "screen" ? `Opened the Studio ${what} on a projector or TV` : `Opened the Studio ${what} in a window`,
        "use",
      );
    }

    // ── On screen ──
    case "bible_search":
      return say(`Searched the Bible${from(props)}`, "use", text(props, "version") ? `Version: ${text(props, "version")}` : "");
    case "bible_present":
      return say(`Showed a Bible verse${from(props)}`, "use", join(VERSE(props), THEME(props), LAYOUT(props)));
    case "worship_song_presented":
      return say(`Showed song words${from(props)}`, "use", join(text(props, "songTitle"), text(props, "section"), THEME(props), LAYOUT(props)));
    case "media_presented": {
      const type = text(props, "type");
      const what = type === "image" ? "a picture" : type === "video" ? "a video" : type === "audio" ? "audio" : "a picture or video";
      return say(`${type === "audio" ? "Played" : "Showed"} ${what}${from(props)}`, "use", text(props, "mediaName"));
    }
    case "note_shown": return say(`Showed notes${from(props)}`, "use", join(THEME(props), LAYOUT(props)));
    case "countdown_shown": return say(`Showed a countdown${from(props)}`, "use", join(DESIGN(props), LAYOUT(props)));
    case "clock_shown": return say(`Showed a clock${from(props)}`, "use", join(DESIGN(props), LAYOUT(props)));
    case "rundown_shown": return say(`Showed a rundown timer${from(props)}`, "use", DESIGN(props));
    case "sts_push_to_live": return say("Sent a Verse AI verse to the screen", "use", join(VERSE(props), THEME(props), LAYOUT(props)));
    case "ticker_shown": return say(`Showed a ticker${from(props)}`, "use", DESIGN(props));
    case "lower_third_shown": return say(`Showed a lower third${from(props)}`, "use", DESIGN(props));
    case "broadcast_graphic_shown": return say("Showed a broadcast graphic", "use", text(props, "name"));
    case "broadcast_graphic_added_to_obs": return say("Added a broadcast graphic to the Dock", "use", text(props, "name"));
    case "first_presentation":
    case "first_presentation_milestone":
      return say(`Showed something on screen for the first time${from(props)}`, "use");
    case "overlay_mode_switched":
      return say(`Switched to ${LAYOUT(props).toLowerCase() || "another layout"}`, "use", text(props, "module") ? `For ${text(props, "module")}` : "");

    // ── Library ──
    case "worship_song_imported": {
      const count = Number(props.count) || 1;
      const format = text(props, "format");
      return say(`Imported ${plural(count, "song", "songs")}${format === "easyworship" ? " from EasyWorship" : ""}`, "use",
        format && format !== "easyworship" ? `From a ${format.toUpperCase()} file` : "");
    }
    case "media_uploaded": return say("Added media to their library", "use", text(props, "type") === "unknown" ? "" : text(props, "type"));
    case "theme_created": return say("Created a theme", "use");
    case "theme_applied": return say("Changed the theme", "use");

    // ── Voice ──
    case "voice_session_completed": {
      const long = duration(Number(props.durationSeconds));
      return say("Finished Verse AI listening", "use", long ? `Listened for ${long}` : "");
    }
    case "transcript_created": return say("Created a transcript", "use", Number(props.wordCount) > 0 ? plural(Number(props.wordCount), "word", "words") : "");
    case "transcript_exported": return say("Exported a transcript", "use", text(props, "format").toUpperCase());
    case "translation_generated": return say("Translated text", "use", text(props, "targetLang") ? `Into ${text(props, "targetLang")}` : "");

    // ── Money ──
    case "checkout_started": return say("Started paying for a plan", "money", join(text(props, "plan"), text(props, "billingCycle")));
    case "payment_completed": return say("Paid for a plan", "money", join(text(props, "plan"), text(props, "billingCycle")));
    case "payment_failed":
    case "payment_failure":
    case "billing_failed":
      return say("Payment did not go through", "problem", join(text(props, "plan"), text(props, "billingCycle"), text(props, "paymentMethod").replace(/_/g, " ")));

    // ── Problems ──
    case "app_problem": {
      const area = text(props, "area");
      const step = text(props, "step");
      const where = step ? (area === "app_error" ? `On page ${step}` : `While: ${step.replace(/[….]+$/, "")}`) : "";
      return say(`Problem: ${problemAreaLabel(area)}`, "problem", join(text(props, "reason"), where, version));
    }
  }

  const fixed = FIXED[event];
  return fixed ? say(fixed[0], fixed[1]) : null;
}

/** For lists that must always show something: "some_event" becomes "Some event". */
export function describeActivityOrName(event: string, props?: unknown): ActivityDescription {
  const known = describeActivity(event, props);
  if (known) return known;
  const words = event.replace(/_/g, " ").trim() || "activity";
  return { title: words.charAt(0).toUpperCase() + words.slice(1), detail: "", tone: "info" };
}

/** "Signed in through..." reads as "Ada signed in through..." after a name; "OBS..." keeps its capitals. */
export function afterName(title: string): string {
  if (title.startsWith("Problem: ")) return `had a problem: ${title.slice(9).charAt(0).toLowerCase()}${title.slice(10)}`;
  if (title === "Payment did not go through") return "had a payment that did not go through";
  const first = title.split(" ")[0];
  return first === first.toUpperCase() && first.length > 1 ? title : title.charAt(0).toLowerCase() + title.slice(1);
}

import i18n from "../i18n";

/**
 * Fixed English texts that live in shared data (plan feature names, the default support texts,
 * shortcut groups), with their translation keys. That data is also read by the build, the admin
 * settings or the code itself, so it stays English and is translated where it is shown.
 */
const KEYS: Record<string, string> = {
  "Songs": "ui.songs",
  "Images": "ui.images",
  "Videos": "ui.videos",
  "Themes": "ui.themes",
  "Lower Third Themes": "ui.lowerThirdThemes",
  "Devices": "ui.devices",
  "Bible Versions": "ui.bibleVersions",
  "Multiview Templates": "ui.multiviewTemplates",
  "Ticker Themes": "ui.tickerThemes",
  "Theme Presets": "ui.themePresets",
  "Cloud Storage": "ui.cloudStorage",
  "Cloud Multistream Hours": "ui.cloudMultistreamHours",
  "Multiview": "ui.multiview",
  "Tickers": "ui.tickers",
  "Mass Import": "ui.massImport",
  "EasyWorship Import": "ui.easyworshipImport",
  "ProPresenter Import": "ui.propresenterImport",
  "Translation": "ui.translation",
  "Sermon Export": "ui.sermonExport",
  "AI Features": "ui.aiFeatures",
  "Cloud Sync": "ui.cloudSync",
  "Advanced Analytics": "ui.advancedAnalytics",
  "Custom Reports": "ui.customReports",
  "Mobile Control": "ui.mobileControl",
  "Presentation Mode": "ui.presentationMode",
  "API Access": "ui.apiAccess",
  "Team Management": "ui.teamManagement",
  "Multi-Campus": "ui.multiCampus",
  "Slideshow": "ui.slideshow",
  "Countdowns": "ui.countdowns",
  "Countdown and clock designs": "ui.countdownAndClockDesigns",
  "Cloud Multistream": "ui.cloudMultistream",
  "Chat on WhatsApp": "ui.chatOnWhatsapp",
  "Message our support team directly.": "ui.messageOurSupportTeamDirectly",
  "We reply within one working day.": "ui.weReplyWithinOneWorkingDay",
  "Help videos": "ui.helpVideos",
  "Step-by-step tutorials on YouTube.": "ui.stepByStepTutorialsOnYoutube",
  "Get help": "ui.getHelp",
  "We're here to help Sunday run smoothly.": "ui.weReHereToHelpSundayRun",
  "Our team usually replies within minutes.": "ui.ourTeamUsuallyRepliesWithinMinutes",
  "Sunday emergency hotline": "ui.sundayEmergencyHotline",
  "Something stopped working during the service? Message us on WhatsApp.": "ui.somethingStoppedWorkingDuringTheServiceMessage",
  "Contact us": "ui.contactUs",
  "Email": "ui.email",
  "Go to": "ui.goTo",
  "On the screen": "ui.onTheScreen",
  "Look and content": "ui.lookAndContent",
  "Windows and app": "ui.windowsAndApp",
  "Live Translation": "ui.liveTranslation",
  "AI Summary": "ui.aiSummaryName",
  "per minute": "ui.ratePerMinute",
  "flat": "ui.rateEachTime",
  "full sermon": "ui.ratePerSermon",
  "bulletin export": "ui.ratePerBulletin",
  "key takeaways": "ui.ratePerTakeaways",
  "Starter theme: Royal Blue Glow full screen with the Navy Scripture lower third.": "ui.starterRoyalBlue",
  "Starter theme: light paper card full screen with the White Pill lower third.": "ui.starterPaper",
  "Starter theme: plain violet full screen (reference on top, verse below) with the Violet Split lower third.": "ui.starterViolet",
};

/** The text in the interface language. Anything else, such as a text an admin wrote, comes back as it is. */
export function knownText(text: string): string {
  const key = Object.prototype.hasOwnProperty.call(KEYS, text) ? KEYS[text] : "";
  return key ? i18n.t(key) : text;
}

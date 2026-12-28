{{flutter_js}}
{{flutter_build_config}}

// Keep the phone remote working with no internet: use the engine and the main
// font that ship with the app instead of fetching them from Google.
const robotoUrl = "https://fonts.gstatic.com/s/roboto/v32/KFOmCnqEu92Fr1Me4GZLCzYlKw.woff2";
const originalFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === "string" ? input : (input && input.url) || String(input);
  return url === robotoUrl ? originalFetch("fallback-fonts/roboto.woff2", init) : originalFetch(input, init);
};

// Keep the PWA cache, but never let service-worker installation block the
// first usable frame for several seconds on a fresh browser session.
_flutter.loader.load({
  config: { canvasKitBaseUrl: "canvaskit/" },
  serviceWorkerSettings: {
    serviceWorkerVersion: {{flutter_service_worker_version}},
    timeoutMillis: 800,
  },
});

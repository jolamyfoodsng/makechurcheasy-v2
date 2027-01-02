/**
 * designBridge.ts — the small script added to every uploaded design. It puts the words the app sends
 * into the page, and tells the dashboard where the cameras are.
 *
 * Talks only to the page around it:
 *   in   { type: "mce-design", values, state?, progress?, still? }    { type: "mce-design-measure" }
 *   out  { type: "mce-design-ready" }                                  { type: "mce-design-boxes", boxes }
 * Runs in OBS 28+ (Chrome 103), so keep it plain.
 */
export const DESIGN_BRIDGE = `(function () {
  var fields = [], shows = [], last = {};
  function all(selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); }
  function prepare() {
    fields = all("[data-field]").map(function (el) {
      var size = parseFloat(getComputedStyle(el).fontSize) || 16;
      // Tight lines reach past their box even when they fit, so the sample words say how far is normal.
      return { el: el, key: el.getAttribute("data-field"), size: size, text: el.textContent,
        slackX: Math.max(0, el.scrollWidth - el.clientWidth), slackY: Math.max(0, el.scrollHeight - el.clientHeight) };
    });
    shows = all("[data-show-with]");
  }
  function fit(field) {
    var el = field.el, size = field.size;
    if (el.getAttribute("data-fit") === "off" || !el.clientWidth) return;
    el.style.fontSize = "";
    while (size > field.size * 0.35 && (el.scrollWidth > el.clientWidth + field.slackX + 1 || el.scrollHeight > el.clientHeight + field.slackY + 1)) {
      size -= Math.max(1, field.size * 0.04);
      el.style.fontSize = size + "px";
    }
  }
  function put(values) {
    last = values;
    fields.forEach(function (field) {
      var text = values[field.key];
      if (typeof text !== "string") return;
      field.el.toggleAttribute("data-empty", !text);
      if (text === field.text) return;
      // Counting numbers keep their size, so only a longer or shorter text is measured.
      var steady = /^[-\\d:]+$/.test(text) && text.length === field.text.length;
      field.text = text;
      field.el.textContent = text;
      if (!steady) fit(field);
    });
    shows.forEach(function (el) { el.toggleAttribute("data-empty", values[el.getAttribute("data-show-with")] === ""); });
  }
  function rest() {
    document.getAnimations().forEach(function (animation) { try { animation.finish(); } catch (e) { animation.pause(); } });
    all("video").forEach(function (video) { video.pause(); });
  }
  function boxes() {
    return all("[data-camera]").map(function (el) {
      var box = el.getBoundingClientRect(), radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      if (/%$/.test(getComputedStyle(el).borderTopLeftRadius)) radius = radius / 100 * Math.min(box.width, box.height);
      return { label: el.getAttribute("data-camera") || "", x: box.left, y: box.top, width: box.width, height: box.height,
        radius: radius, circle: radius >= Math.min(box.width, box.height) / 2 - 1, behind: el.getAttribute("data-layer") === "behind" };
    });
  }
  window.addEventListener("message", function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data) return;
    if (data.type === "mce-design-measure") { window.parent.postMessage({ type: "mce-design-boxes", boxes: boxes() }, "*"); return; }
    if (data.type !== "mce-design") return;
    var root = document.documentElement;
    if (data.state && root.getAttribute("data-state") !== data.state) root.setAttribute("data-state", data.state);
    if (typeof data.progress === "number") root.style.setProperty("--progress", String(data.progress));
    put(data.values || {});
    if (data.still) rest();
  });
  var style = document.createElement("style");
  style.textContent = "html,body{margin:0;overflow:hidden}[data-field]{white-space:pre-line}[data-empty]{visibility:hidden!important}";
  (document.head || document.documentElement).insertBefore(style, document.head ? document.head.firstChild : null);
  function ready() {
    prepare();
    window.parent.postMessage({ type: "mce-design-ready" }, "*");
    // A font that arrives late changes what fits.
    document.fonts.ready.then(function () { fields.forEach(function (field) { if (field.key in last) fit(field); }); });
  }
  if (document.readyState === "complete") ready(); else window.addEventListener("load", ready);
})();`;

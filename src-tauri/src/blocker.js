// Masquage visuel des emplacements publicitaires. Le blocage réseau est fait en Rust (blocker.rs).
(function () {
  if (window.__wafariCss) return;
  window.__wafariCss = true;
  var css = "ins.adsbygoogle,.adsbygoogle,[id^='div-gpt-ad'],[id^='google_ads'],[id^='taboola-'],.OUTBRAIN," +
    "iframe[src*='doubleclick.net'],iframe[src*='googlesyndication.com']{display:none!important}";
  function add() {
    var root = document.head || document.documentElement;
    if (!root) return false;
    var style = document.createElement("style");
    style.id = "wafari-css";
    style.textContent = css;
    root.appendChild(style);
    return true;
  }
  if (!add()) document.addEventListener("DOMContentLoaded", add);
})();

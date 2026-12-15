/* Saisie automatique : une clé dans les champs de connexion, et le remplissage demandé par Wafari.
   Ce script ne connaît aucun mot de passe : il signale seulement un clic sur la clé. */
(function () {
  if (window !== window.top || !/^https?:$/.test(location.protocol)) return;
  var TEXT = /^(text|email|tel|)$/i, field = null, host = null, hideTimer = 0;

  function visible(e) {
    var r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 40 && r.height > 12 && s.visibility !== "hidden" && s.display !== "none";
  }
  function passwords(root) {
    return Array.prototype.filter.call((root || document).querySelectorAll("input[type=password]"), visible);
  }
  /* le champ texte qui précède le mot de passe, dans le même formulaire */
  function userFor(pw) {
    var scope = pw.form || document, prev = null;
    Array.prototype.forEach.call(scope.querySelectorAll("input"), function (i) {
      if (TEXT.test(i.type) && visible(i) && (i.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING)) prev = i;
    });
    return prev;
  }
  function candidate(e) {
    if (!(e instanceof HTMLInputElement) || !visible(e)) return false;
    if (e.type === "password") return true;
    if (!TEXT.test(e.type)) return false;
    if (/username|email/i.test(e.getAttribute("autocomplete") || "")) return true;
    var pws = passwords(e.form || document);
    return pws.length > 0 && userFor(pws[0]) === e;
  }

  function build() {
    if (host) return host;
    host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;z-index:2147483647;display:none";
    var root = host.attachShadow({ mode: "closed" });
    root.innerHTML =
      '<style>button{all:initial;display:flex;align-items:center;justify-content:center;width:30px;height:24px;border-radius:7px;color:inherit;background:color-mix(in srgb,currentColor 14%,transparent);cursor:default}' +
      'button:hover{background:color-mix(in srgb,currentColor 26%,transparent)}svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;opacity:.8}</style>' +
      '<button title="Mots de passe" aria-label="Mots de passe"><svg viewBox="0 0 24 24"><path d="M10 15a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm-1.5-2.5L20 4m-3 3 2.6 2.6M14 10l2.2 2.2"/></svg></button>';
    var b = root.querySelector("button");
    /* garde le focus dans le champ pendant le clic */
    b.addEventListener("mousedown", function (e) { e.preventDefault(); });
    b.addEventListener("click", function (e) {
      if (!e.isTrusted) return;
      var pw = field.type === "password" ? field : passwords(field.form || document)[0], us = pw && userFor(pw);
      var fresh = pw && (/new-password/i.test(pw.getAttribute("autocomplete") || "") || passwords(pw.form || document).length > 1);
      try { window.chrome.webview.postMessage("wafari-autofill:" + (fresh ? "new" : "use") + ":" + (us ? us.value.slice(0, 200) : "")); } catch (x) {}
    });
    document.documentElement.appendChild(host);
    return host;
  }
  function place() {
    if (!field || !host || host.style.display === "none") return;
    var r = field.getBoundingClientRect();
    host.style.left = Math.max(0, r.right - 38) + "px";
    host.style.top = Math.round(r.top + (r.height - 24) / 2) + "px";
    host.style.color = getComputedStyle(field).color;
  }
  function show() { build().style.display = "block"; place(); }
  function hide() { if (host) host.style.display = "none"; }

  document.addEventListener("focusin", function (e) {
    clearTimeout(hideTimer);
    if (candidate(e.target)) { field = e.target; show(); } else hide();
  }, true);
  document.addEventListener("focusout", function () { hideTimer = setTimeout(hide, 250); }, true);
  addEventListener("scroll", place, true);
  addEventListener("resize", place);

  function setValue(e, v) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, v);
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  }
  /* appelé par Wafari après le choix de l'utilisateur */
  Object.defineProperty(window, "__wafariFill", {
    value: function (user, pass) {
      var pw = field && field.type === "password" ? field : passwords((field && field.form) || document)[0] || passwords()[0];
      var us = field && field.type !== "password" ? field : pw ? userFor(pw) : null;
      if (us && user) setValue(us, user);
      if (pw && pass != null) passwords((pw.form) || document).forEach(function (e) { setValue(e, pass); });
    }
  });
})();

(function(){
  if (window.__wafari) return; window.__wafari = { blocked: 0 };
  var BAD = [
    "doubleclick.net","google-analytics.com","googletagmanager.com","googlesyndication.com","googleadservices.com",
    "adservice.google.com","adsystem.com","amazon-adsystem.com","facebook.net","connect.facebook.net","pixel.facebook.com",
    "hotjar.com","scorecardresearch.com","quantserve.com","criteo.com","criteo.net","taboola.com","outbrain.com",
    "adnxs.com","rubiconproject.com","pubmatic.com","openx.net","casalemedia.com","smartadserver.com","teads.tv",
    "moatads.com","serving-sys.com","media.net","yieldmo.com","sharethrough.com","3lift.com","indexww.com",
    "adsrvr.org","adform.net","bing.com/bat.js","clarity.ms","matomo.cloud","segment.io","segment.com",
    "mixpanel.com","amplitude.com","fullstory.com","mouseflow.com","luckyorange.com","crazyegg.com","heapanalytics.com",
    "branch.io","appsflyer.com","adjust.com","kochava.com","onesignal.com","pushengage.com","pushcrew.com",
    "zedo.com","popads.net","propellerads.com","revcontent.com","mgid.com","adcash.com","exoclick.com","juicyads.com"
  ];
  function bad(u){
    try { var h = String(u).toLowerCase(); for (var i=0;i<BAD.length;i++) if (h.indexOf(BAD[i]) !== -1) return true; } catch(e){}
    return false;
  }
  function bump(){ window.__wafari.blocked++; try { window.dispatchEvent(new Event("wafari-block")); } catch(e){} }
  var of = window.fetch;
  if (of) window.fetch = function(input, init){
    var u = (typeof input === "string") ? input : (input && input.url) || "";
    if (bad(u)) { bump(); return Promise.resolve(new Response("", {status: 204, statusText: "Blocked"})); }
    return of.apply(this, arguments);
  };
  var xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(m, u){
    if (bad(u)) { bump(); this.__wafariBlocked = true; return; }
    return xo.apply(this, arguments);
  };
  var xs = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function(){
    if (this.__wafariBlocked) { bump(); return; }
    return xs.apply(this, arguments);
  };
  if (navigator.sendBeacon) {
    var sb = navigator.sendBeacon;
    navigator.sendBeacon = function(u, d){ if (bad(u)) { bump(); return true; } return sb.apply(this, arguments); };
  }
  try {
    var d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    if (d && d.set) Object.defineProperty(HTMLImageElement.prototype, "src", { set: function(v){ if (bad(v)) { bump(); return; } d.set.call(this, v); }, get: d.get, configurable: true });
  } catch(e){}
  try {
    var css = "iframe[src*='doubleclick'],iframe[src*='googlesyndication'],iframe[src*='adservice'],[id^='google_ads'],[id^='div-gpt-ad'],.adsbygoogle{display:none!important}";
    var st = document.createElement("style"); st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  } catch(e){}
  try { window.__wafariNative = true; } catch(e){}
})();
(function(){
  if (window.__wafari) return; window.__wafari = { blocked: 0 };
  var BAD = ["doubleclick.net","google-analytics.com","googletagmanager.com","googlesyndication.com","googleadservices.com","adservice.google.com","adsystem.com","amazon-adsystem.com","facebook.net","connect.facebook.net","pixel.facebook.com","hotjar.com","scorecardresearch.com","quantserve.com","criteo.com","criteo.net","taboola.com","outbrain.com","adnxs.com","rubiconproject.com","pubmatic.com","openx.net","casalemedia.com","smartadserver.com","teads.tv","moatads.com","serving-sys.com","media.net","yieldmo.com","sharethrough.com","3lift.com","indexww.com","adsrvr.org","adform.net","bing.com/bat.js","clarity.ms","matomo.cloud","segment.io","segment.com","mixpanel.com","amplitude.com","fullstory.com","mouseflow.com","luckyorange.com","crazyegg.com","heapanalytics.com","branch.io","appsflyer.com","adjust.com","kochava.com","onesignal.com","pushengage.com","pushcrew.com","zedo.com","popads.net","propellerads.com","revcontent.com","mgid.com","adcash.com","exoclick.com","juicyads.com","googlesyndication","googletagservices","googleoptimize","googletagmanager","analytics.google","stats.g.doubleclick","adroll.com","qualtrics.com","krxd.net","demdex.net","omtrdc.net","everesttech.net","bluekai.com","exelator.com","agkn.com","mathtag.com","adsymptotic.com","tapad.com","crwdcntrl.net","teads.com","spotxchange.com","spotx.tv","tremorhub.com","innovid.com","springserve.com","undertone.com","sovrn.com","lijit.com","gumgum.com","adotmob.com","districtm.io","1rx.io","contextweb.com","conversantmedia.com","advertising.com","yieldlab.net","stickyadstv.com","360yield.com","improvedigital.com","bidswitch.net","turn.com","mediamath.com","adsafeprotected.com","doubleverify.com","moat.com","iasds01.com","ad-score.com","adledge.com","adloox.com","meetrics.net","comscore.com","nielsen.com","chartbeat.com","parsely.com","newrelic.com","nr-data.net","bugsnag.com","sentry-cdn.com","cdn.segment.com","optimizely.com","vwo.com","abtasty.com","kameleoon.com","dynamicyield.com","monetate.net","bounceexchange.com","cookiebot.com","onetrust.com","trustarc.com","quantcast.com","quantcast.mgr","adsrvr","adcolony.com","unityads.unity3d.com","applovin.com","chartboost.com","ironsrc.com","vungle.com","adrtx.net","adsafeprotected","adpushup.com","ezoic.net","mediavine.com","adthrive.com","monumetric.com","raptive.com","playwire.com","venatusmedia.com","snigelweb.com","nitropay.com","setupad.com","adsbygoogle","adfox.ru","yandex-ads","an.yandex.ru","mc.yandex.ru","top-fwz1.mail.ru","ad.mail.ru","vk.com/rtrg","target.my.com","adriver.ru","luckyads.pro","hilltopads.net","clickadu.com","adsterra.com","adsterranet.com","poptm.com","popcash.net","popmyads.com","admaven.com","a-ads.com","bitmedia.io","cointraffic.io","coinerra.com","cryptocoinsad.com","awaps.yandex","adx.opera.com","adcash","clksite.com","revenuehits.com","trafficjunky.net","juicyads","trafficfactory.biz","ero-advertising.com","adsupply.com","adnium.com","plugrush.com","exdynsrv.com","exosrv.com","tsyndicate.com","trafficstars.com","royalads.net","adxpansion.com","adnxs-simple.com","smartclip.net","nativo.com","sharethrough","triplelift.com","technoratty.com","adhigh.net","bluekai","liadm.com","pippio.com","rlcdn.com","krxd.net","ml314.com","neustar.biz","agkn","adsymptotic","moatpixel.com","px.moatads.com","secure.adnxs.com","ib.adnxs.com","googletagmanager.com/gtag","gstatic.com/gtag","adservice.google","pagead2.googlesyndication.com","partner.googleadservices","recaptcha.net","gstatic.com/recaptcha","hcaptcha.com","hotjar.io","clarity.ms/collect","statcounter.com","histats.com","wistia.com/medias","vidyard.com","jwplayer.com/libraries","vidora.com","primis.tech","unrulymedia.com","connatix.com","aniview.com","exco.com","vi.ai","seedtag.com","gumgum","insticator.com","zemanta.com","sulvo.com","bidr.io","teads.tv/","adsco.re","adkernel.com","admanmedia.com","adspirit.de","aduptech.com","adverline.com","adocean.pl","gemius.pl","gemius.com","atinternet.com","eulerian.net","xiti.com","atinternet","cedexis.com","mparticle.com","tealiumiq.com","ensighten.com","tagcommander.com","commandersact.com","didomi.io","sirdata.fr","mediarithmics.com","permutive.com","id5-sync.com","sharedid.org","pubcid.org","crwdcntrl","adscience.nl","netmng.com","yieldoptimizer.com","tribalfusion.com","specificmedia.com","adap.tv","adbrite.com","adchemy.com","adchemy","adroll","quisma.com","adtechus.com","adtech.de","247realmedia.com","atwola.com","bluelithium.com","burstnet.com","fastclick.net","falkag.net","tacoda.net","yieldmanager.com","adbureau.net","advertising.com","avenuea.com","bizrate.com","clickagy.com","convertro.com","datonics.com","dotomi.com","eloqua.com","enliven.com","estara.com","gator.com","hitbox.com","imiclk.com","insightexpress.com","kanoodle.com","linkstorms.com","mydas.mobi","navicorp.com","netflame.cc","pulse360.com","realmedia.com","reduxmedia.com","revenue.net","ru4.com","sabelasearch.com","semplice.com","serving-sys","sonobi.com","tacoda","tradedoubler.com","trafficmp.com","tribalfusion","trueffect.com","turn.com","undertone","vgchartz","vindicosuite.com","visiblemeasures.com","yieldmanager","yume.com","zango.com","zeekrewards.com","adap.tv","admeta.com","adnami.io","adnuntius.com","adotmob","adoppler.com","adpone.com","adpushup","adriver.ru","adroll.com","adsniper.ru","adspeed.net","adspirit","adssettings.google.com","adswizz.com","adthis.com","adthor.com","adtng.com","adtotal.net","adtrade.net","adtrue.com","adunity.com","adup-tech.com","adverticum.net","advertserve.com","advolution.de","adward.com","adx1.com","adxpansion","affec.tv","affili.net","affiliation-france.com","affplanet.com","afftrack.com","afy11.net","aimatch.com","ainstec.com","airpush.com","alexametrics.com"];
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
    var ic = HTMLIFrameElement.prototype.setAttribute;
    HTMLIFrameElement.prototype.setAttribute = function(n, v){ if (String(n).toLowerCase()==="src" && bad(v)) { bump(); return; } return ic.apply(this, arguments); };
  } catch(e){}
  try {
    var css = "#ad,[id^='ad-'],[id^='ad_'],[id^='div-gpt-ad'],[id^='google_ads'],[class^='ad-'],[class^='ad_'],[class*=' adsbygoogle'],.adsbygoogle,ins.adsbygoogle,[id*='taboola'],[class*='taboola'],[id*='outbrain'],[class*='outbrain'],[class*='sponsored'],[id*='banner-ad'],[class*='ad-banner'],[class*='advertisement'],iframe[src*='doubleclick'],iframe[src*='googlesyndication'],iframe[src*='adservice'],iframe[src*='adnxs'],iframe[src*='criteo'],iframe[src*='taboola'],iframe[src*='outbrain'],iframe[id^='google_ads']{display:none!important;visibility:hidden!important;height:0!important;width:0!important}";
    var st = document.createElement("style"); st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  } catch(e){}
  try { window.__wafariNative = true; window.__wafariRules = BAD.length; } catch(e){}
})();
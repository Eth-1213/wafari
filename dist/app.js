
var LS=window.localStorage;
var FAVS=[];
var TRACK=["doubleclick.net","google-analytics.com","googletagmanager.com","facebook.net","hotjar.com","scorecardresearch.com","adservice","taboola","outbrain","criteo"];
var SET=(function(){var d={engine:"ddg",theme:"auto",wall:"light"};try{var s=JSON.parse(LS.getItem("nav.set")||"{}");for(var k in s)d[k]=s[k]}catch(e){}return d})();
function applyTheme(){document.documentElement.setAttribute("data-theme",SET.theme||"auto")}
var ICONS={
 back:'<path d="M14.5 5.5 8 12l6.5 6.5"/>',
 fwd:'<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
 side:'<rect x="3.2" y="4.4" width="17.6" height="15.2" rx="4"/><path d="M9.4 4.9v14.2"/>',
 star:'<path d="m12 4.3 2.35 4.9 5.4.72-3.95 3.78.98 5.35L12 16.5l-4.78 2.55.98-5.35L4.25 9.92l5.4-.72z"/>',
 reader:'<path d="M4.5 7h15M4.5 12h10.5M4.5 17h13"/>',
 dl:'<path d="M12 4.5v9.2"/><path d="m7.9 10.1 4.1 4 4.1-4"/><path d="M4.8 19.5h14.4"/>',
 more:'<circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>',
 share:'<path d="M12 15.4V4.6"/><path d="m8 8.4 4-3.8 4 3.8"/><path d="M6.4 12.2H5.2A1.2 1.2 0 0 0 4 13.4v5.4a1.2 1.2 0 0 0 1.2 1.2h13.6a1.2 1.2 0 0 0 1.2-1.2v-5.4a1.2 1.2 0 0 0-1.2-1.2h-1.2"/>',
 tabs:'<rect x="8.4" y="8.4" width="12" height="11.6" rx="3"/><path d="M15.6 8.4V6.4A2.4 2.4 0 0 0 13.2 4H6.4A2.4 2.4 0 0 0 4 6.4v6.8a2.4 2.4 0 0 0 2.4 2.4h2"/>',
 plus:'<path d="M12 5.6v12.8M5.6 12h12.8"/>',
 reload:'<path d="M19.6 12a7.6 7.6 0 1 1-2.24-5.37"/><path d="M19.9 4.6v4.3h-4.3"/>',
 lock:'<rect x="5.4" y="10.8" width="13.2" height="9" rx="2.6"/><path d="M8.4 10.8V8.1a3.6 3.6 0 0 1 7.2 0v2.7"/>',
 shield:'<path d="M12 3.6 18.6 6v5.7c0 4.2-2.8 7.1-6.6 8.7-3.8-1.6-6.6-4.5-6.6-8.7V6z"/><path d="m9.2 11.8 2 2 3.6-3.8"/>',
 close:'<path d="M6.6 6.6l10.8 10.8M17.4 6.6 6.6 17.4"/>',
 search:'<circle cx="10.8" cy="10.8" r="6.4"/><path d="m15.6 15.6 4 4"/>',
 key:'<circle cx="8.6" cy="15.4" r="3.4"/><path d="m11 13 7.4-7.4"/><path d="m15.6 4.8 3.2 3.2"/><path d="m13.2 7.2 2.6 2.6"/>'
};
function ico(n){ return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[n]||"")+'</svg>' }
var CLOSED=[];
var SITE_SEQ=0, ACTIVE_SITE=null;
function readJSON(key,fallback){ try{ var v=JSON.parse(LS.getItem(key)||"null"); return v===null?fallback:v }catch(e){ return fallback } }
var CUSTOM=(function(){try{return JSON.parse(LS.getItem("nav.favs")||"[]")}catch(e){return []}})();
function saveFavs(){try{LS.setItem("nav.favs",JSON.stringify(CUSTOM))}catch(e){}}
var FAVIDDEN=(function(){try{var v=JSON.parse(LS.getItem("nav.favs.hidden")||"[]");return Array.isArray(v)?v:[]}catch(e){return []}})();
function saveHidden(){try{LS.setItem("nav.favs.hidden",JSON.stringify(FAVIDDEN))}catch(e){}}
function removeFav(url){
 var wasRemote=false;
 CUSTOM=CUSTOM.filter(function(v){ if(v.u===url){ wasRemote=!!v.r; return false } return true });
 if(wasRemote && FAVIDDEN.indexOf(url)<0){ FAVIDDEN.push(url); saveHidden(); }
 saveFavs(); renderTiles(); renderSide();
}
function addFavEntry(name,url){
 CUSTOM=CUSTOM.filter(function(v){return v.u!==url});
 CUSTOM.push({n:name,u:url});
 var k=FAVIDDEN.indexOf(url); if(k>=0){ FAVIDDEN.splice(k,1); saveHidden(); }
 saveFavs(); renderTiles(); renderSide();
}
function favColor(u){return "hsl("+hue(u)+",60%,52%)"}
var LASTCLEAN=null;
function toast(msg){
 var t=document.getElementById("toast");
 if(!t){ t=document.createElement("div"); t.id="toast"; document.body.appendChild(t); }
 t.textContent=msg; t.classList.add("on");
 clearTimeout(t._t); t._t=setTimeout(function(){t.classList.remove("on")},3200);
}
var state={clean:0,tabs:[],i:0,priv:false,blocked:0,hist:readJSON("nav.hist",[]),bm:readJSON("nav.bm",[]),rl:readJSON("nav.rl",[])};
function track(host){for(var k=0;k<TRACK.length;k++)if(host.indexOf(TRACK[k])>=0)return true;return false}
function parse(v){
 var q=String(v||"").trim();
 if(!q) return "";
 if(/^https?:\/\//i.test(q)) return q;
 if(/^(localhost|127(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|10(?:\.\d{1,3}){3})(?::\d+)?(?:[\/?#]\S*)?$/i.test(q)) return "http://"+q;
 if(/^((?:[\p{L}\p{N}_-]+\.)+\p{L}{2,}|(?:\d{1,3}\.){3}\d{1,3})(?::\d+)?(?:[\/?#]\S*)?$/u.test(q)) return "https://"+q;
 var engines={
  google:"https://www.google.com/search?q=",
  bing:"https://www.bing.com/search?q=",
  start:"https://www.startpage.com/sp/search?query="
 };
 return (engines[SET.engine]||"https://duckduckgo.com/?q=")+encodeURIComponent(q);
}
function clean(u){
 var at=u.indexOf("#"), frag=at>=0?u.slice(at):"", base=at>=0?u.slice(0,at):u;
 var q=base.indexOf("?");
 if(q<0) return u;
 var rx=/^(utm_[^=]*|fbclid|gclid|dclid|msclkid|yclid|twclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi|wickedid)(=|$)/i;
 var all=base.slice(q+1).split("&").filter(Boolean);
 var keep=all.filter(function(x){return !rx.test(x)});
 if(keep.length===all.length) return u;
 state.clean+=all.length-keep.length;
 return base.slice(0,q)+(keep.length?"?"+keep.join("&"):"")+frag;
}
function newSiteId(){return "tab-"+Date.now().toString(36)+"-"+(++SITE_SEQ).toString(36)}
function blankTab(priv){return {title:"Nouvel onglet",url:"",priv:!!priv,siteId:newSiteId()}}
function tab(){var t=state.tabs[state.i]||{title:"Nouvel onglet",url:""};if(!t.siteId)t.siteId=newSiteId();return t}
function save(){LS.setItem("nav.hist",JSON.stringify(state.hist.slice(0,200)));LS.setItem("nav.bm",JSON.stringify(state.bm));try{LS.setItem("nav.rl",JSON.stringify(state.rl||[]))}catch(e){}}
function addRead(t){if(!t||!t.url)return;var k=-1;for(var i=0;i<state.rl.length;i++)if(state.rl[i].u===t.url)k=i;if(k>=0){state.rl.splice(k,1);toast("Retiré de la liste de lecture")}else{state.rl.unshift({u:t.url,t:(t.title||t.url).slice(0,60)});toast("Ajouté à la liste de lecture")}save();show()}
function saveSet(){try{LS.setItem("nav.set",JSON.stringify(SET))}catch(e){}}
function saveTabs(){
 var keep=state.tabs.filter(function(t){return t.url&&!t.priv});
 try {
  LS.setItem("nav.tabs", JSON.stringify(keep.map(function(t){return {title:t.title,url:t.url,pin:!!t.pin}})));
  LS.setItem("nav.active", String(Math.max(0,keep.indexOf(state.tabs[state.i]))));
 } catch(e){}
}
function isBm(u){for(var k=0;k<state.bm.length;k++)if(state.bm[k].u===u)return k;return -1}
function toggleBm(){
 var t=tab(); if(!t.url) return;
 var k=isBm(t.url);
 if(k>=0) state.bm.splice(k,1);
 else state.bm.unshift({u:t.url,t:(t.title||t.url).slice(0,40)});
 save(); show();
}
function updateStar(){var s=document.getElementById("star");if(!s)return;var t=tab();var on=!!(t.url&&isBm(t.url)>=0);s.innerHTML=ico("star");s.classList.toggle("on",on);s.title=on?"Retirer des signets":"Ajouter aux signets"}
function hue(s){var h=0;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))%360;return h}
var FAVFAIL={};
function paintIcon(box,host,letter,white){
 box.textContent=""; box.style.background=white?"#fff":"hsl("+hue(host)+",62%,52%)"; box.style.color=white?"hsl("+hue(host)+",62%,42%)":"#fff";
 if(FAVFAIL[host]){ box.textContent=letter; return; }
 var im=document.createElement("img");
 im.alt=""; im.src="https://"+host+"/favicon.ico";
 im.onload=function(){ box.textContent=""; box.appendChild(im); box.style.background="transparent"; };
 im.onerror=function(){ FAVFAIL[host]=1; box.textContent=letter; };
}
function renderTabs(){
 var t=document.getElementById("tabs"); t.innerHTML="";
 state.tabs.forEach(function(x,n){
  var d=document.createElement("div"); d.className="tab"+(n===state.i?" on":"")+(x.pin?" pin":"");
  d.innerHTML='<b></b><span></span><u>'+ico("close")+'</u>';
  d.querySelector("span").textContent=x.title;
  var hst=""; try{ hst=new URL(x.url||"about:blank").hostname }catch(e){}
  var b0=d.querySelector("b");
  if(x.loading){ b0.className="spin"; b0.style.background="transparent"; }
  else if(x.url&&hst){ b0.className=""; paintIcon(b0,hst,(hst.replace(/^www\./,"")[0]||"?").toUpperCase()); }
  else { b0.style.background="transparent"; }
  d.onclick=function(e){ if(e.target.closest("u")){closeTab(n)} else {state.i=n;show()} };
  d.oncontextmenu=function(e){ e.preventDefault(); tabMenu(e.clientX,e.clientY,n); };
  t.appendChild(d);
 });
}
function overview(){
 var o=document.getElementById("ov"); if(!o) return;
 var g=document.getElementById("ovg"); g.innerHTML="";
 state.tabs.forEach(function(x,n){
  var c=document.createElement("div"); c.className="card"+(n===state.i?" on":"");
  var th=document.createElement("div"); th.className="thumb";
  var hst=""; try{ hst=new URL(x.url||"about:blank").hostname }catch(e){}
  var hh=hue(hst||"wafari");
  th.style.background="linear-gradient(150deg, hsl("+hh+",66%,72%), hsl("+((hh+38)%360)+",62%,54%))";
  th.innerHTML='<span class="tt"></span><span class="x">\u00d7</span>';
  th.querySelector(".tt").textContent=(hst?(hst.replace(/^www\./,"")[0]||"?"):"W").toUpperCase();
  th.querySelector(".x").onclick=function(ev){ ev.stopPropagation(); closeTab(n); overview(); };
  var b1=document.createElement("b"); b1.textContent=(x.title||"Page de depart").slice(0,48);
  var i1=document.createElement("i"); i1.textContent=hst||"page de depart";
  c.appendChild(th); c.appendChild(b1); c.appendChild(i1);
  c.onclick=function(){ state.i=n; o.classList.remove("on"); show(); };
  g.appendChild(c);
 });
 var add=document.createElement("div"); add.className="card add";
 var th2=document.createElement("div"); th2.className="thumb"; th2.textContent="+";
 var b2=document.createElement("b"); b2.textContent="Nouvel onglet";
 add.appendChild(th2); add.appendChild(b2);
 add.onclick=function(){ o.classList.remove("on"); var nb=document.getElementById("newtab"); if(nb) nb.click(); };
 g.appendChild(add);
 o.classList.add("on");
}
var RD={size:1, theme:"light"};
function esc0(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;") }
function readerShow(t, html){
 var doc=new DOMParser().parseFromString(String(html),"text/html");
 Array.prototype.forEach.call(doc.querySelectorAll("script,style,nav,header,footer,aside,form,noscript,svg,iframe,nav,button"),function(n){ n.remove(); });
 var cand=null, best=0;
 Array.prototype.forEach.call(doc.querySelectorAll("article,main,[role=main],.post,.article,.content,#content"),function(n){ var l=(n.textContent||"").trim().length; if(l>best){ best=l; cand=n; } });
 if(!cand) cand=doc.body;
 var title=((doc.querySelector("h1")||{}).textContent||doc.title||t.title||"").replace(/\s+/g," ").trim().slice(0,140);
 var host=""; try{ host=new URL(t.url).hostname.replace(/^www\./,"") }catch(e){}
 var paras=[];
 if(cand){
  Array.prototype.forEach.call(cand.querySelectorAll("p,h2,h3,blockquote,li"),function(p){
   var tx=(p.textContent||"").replace(/\s+/g," ").trim();
   if(tx.length<55) return;
   paras.push({t:p.tagName.toLowerCase(), x:tx});
  });
 }
 var old=document.getElementById("rdr"); if(old) old.remove();
 var d=document.createElement("div"); d.id="rdr"; d.className="rdr th-"+RD.theme;
 var head=document.createElement("div"); head.className="rdrbar";
 head.innerHTML='<button class="i" id="rdrClose">'+ico("close")+'</button><div class="rdrt">'+esc0(title)+'<small>'+esc0(host)+' · mode lecture</small></div>'+
  '<div class="rdrc"><button id="rdrMinus">A-</button><button id="rdrPlus">A+</button><button id="rdrTheme">Aa</button></div>';
 var body=document.createElement("div"); body.className="rdrbody";
 var art=document.createElement("article"); art.className="rdrart"; art.style.fontSize=(19*RD.size)+"px";
 var h1=document.createElement("h1"); h1.textContent=title||host; art.appendChild(h1);
 if(paras.length<3){ var only=(cand?cand.textContent:"").replace(/\s+/g," ").trim(); if(only){ paras=[{t:"p",x:only.slice(0,4000)}]; } }
 paras.slice(0,140).forEach(function(pp){ var el=document.createElement(pp.t==="h2"||pp.t==="h3"?"h2":"p"); el.textContent=pp.x; art.appendChild(el); });
 body.appendChild(art); d.appendChild(head); d.appendChild(body); document.body.appendChild(d);
 document.getElementById("rdrClose").onclick=function(){ d.remove(); };
 document.getElementById("rdrPlus").onclick=function(){ RD.size=Math.min(1.7,RD.size+0.1); art.style.fontSize=(19*RD.size)+"px"; };
 document.getElementById("rdrMinus").onclick=function(){ RD.size=Math.max(0.7,RD.size-0.1); art.style.fontSize=(19*RD.size)+"px"; };
 document.getElementById("rdrTheme").onclick=function(){ RD.theme=RD.theme==="light"?"sepia":(RD.theme==="sepia"?"dark":"light"); d.className="rdr th-"+RD.theme; };
}
function readerOpen(){
 var t=tab(); if(!t||!t.url){ toast("Ouvrez une page d'abord"); return; }
 var inv=window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke;
 if(!inv){ toast("Mode lecture indisponible"); return; }
 toast("Préparation du mode lecture…");
 inv("read_page",{url:t.url}).then(function(html){ readerShow(t,html); }).catch(function(){ toast("Impossible de lire cette page"); });
}
function applyWall(){ var s=document.getElementById("start"); if(!s) return; s.className="start wall-"+(SET.wall||"light"); }
function bgSheet(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Arrière-plan</h3><div class="walls">'+
  '<button class="w light" data-w="light" title="Clair"></button>'+
  '<button class="w dark" data-w="dark" title="Sombre"></button>'+
  '<button class="w grad" data-w="grad" title="Dégradé"></button></div>'+
  '<div class="acts"><button id="bgClose" class="pri">Terminé</button></div></div>';
 document.body.appendChild(d);
 Array.prototype.forEach.call(d.querySelectorAll(".w"),function(b){ b.onclick=function(){ SET.wall=b.getAttribute("data-w"); saveSet(); applyWall(); }; });
 d.querySelector("#bgClose").onclick=function(){ d.remove(); };
 d.onclick=function(ev){ if(ev.target===d) d.remove(); };
}
function sharePage(){ var t=tab(); if(!t||!t.url){ toast("Rien à partager"); return; } try{ navigator.clipboard.writeText(t.url); toast("Adresse copiée"); }catch(e){ toast(t.url); } }
function closeOv(){ var o=document.getElementById("ov"); if(o) o.classList.remove("on"); }
function closeTabMenu(){ var m=document.getElementById("tabmenu"); if(m) m.remove(); }
function tabMenu(x,y,n){
 closeTabMenu();
 var t=state.tabs[n]; if(!t) return;
 var m=document.createElement("div"); m.id="tabmenu";
 var items=[
  ["Ajouter à la liste de lecture",function(){ addRead(t); }],
  ["Épingler l'onglet",function(){ t.pin=!t.pin; saveTabs(); show(); toast(t.pin?"Onglet épinglé":"Onglet détaché"); }],
  ["Dupliquer l'onglet",function(){ var c={title:t.title,url:t.url,priv:t.priv,siteId:newSiteId(),pin:!!t.pin}; state.tabs.splice(n+1,0,c); state.i=n+1; show(); }],
  ["Recharger",function(){ state.i=n; show(); reload(); }],
  ["Nouvel onglet privé",function(){ setPriv(true); }],
  ["Fermer l'onglet",function(){ closeTab(n); }],
  ["Fermer les autres",function(){ state.tabs.forEach(function(x,i){if(i!==n)dropSite(x)}); state.tabs=[t]; state.i=0; show(); saveTabs(); }],
  ["Fermer ceux à droite",function(){ state.tabs.slice(n+1).forEach(dropSite); state.tabs=state.tabs.slice(0,n+1); state.i=Math.min(state.i,n); show(); saveTabs(); }]
 ];
 items.forEach(function(it){
  var b=document.createElement("button"); b.textContent=it[0];
  b.onclick=function(){ closeTabMenu(); it[1](); };
  m.appendChild(b);
 });
 document.body.appendChild(m);
 var w=m.offsetWidth, h=m.offsetHeight;
 m.style.left=Math.min(x,window.innerWidth-w-8)+"px";
 m.style.top=Math.min(y,window.innerHeight-h-8)+"px";
 setTimeout(function(){ document.addEventListener("mousedown",closeTabMenu,{once:true}); },0);
}
var SIDEQ="";
function sideMatch(s){var q=SIDEQ.trim().toLowerCase();return !q||String(s||"").toLowerCase().indexOf(q)>=0;}
function freqList(){
 var c={},order=[];
 (state.hist||[]).forEach(function(u){ var h=""; try{ h=new URL(u).hostname.replace(/^www\./,"") }catch(e){ return } if(!h) return; if(!c[h]){ c[h]={n:0,u:u}; order.push(h); } c[h].n++; });
 order.sort(function(a,b){ return c[b].n-c[a].n });
 return order.slice(0,6).map(function(h){ return {h:h,u:c[h].u,n:c[h].n} });
}
var DISC=[["fr.wikipedia.org","Wikipédia"],["lemonde.fr","Le Monde"],["youtube.com","YouTube"],["github.com","GitHub"],["meteosuisse.admin.ch","Météo"],["news.ycombinator.com","Hacker News"]];
function renderDisc(){
 var g=document.getElementById("disc"); if(!g) return; g.innerHTML="";
 DISC.forEach(function(x){
  var a=document.createElement("a"); a.className="tile"; a.href="#";
  a.innerHTML='<i></i><span></span><small></small>';
  var ic=a.querySelector("i"); ic.style.background=favColor(x[0]); ic.textContent=(x[1].charAt(0)||"?").toUpperCase();
  a.querySelector("span").textContent=x[1];
  a.querySelector("small").textContent=x[0];
  a.onclick=function(e){ e.preventDefault(); go("https://"+x[0]); };
  g.appendChild(a);
 });
}
function renderFreq(){
 var g=document.getElementById("freq"); if(!g) return; g.innerHTML="";
 var f=freqList();
 if(!f.length){ var e=document.createElement("div"); e.className="empty"; e.style.cssText="grid-column:1/-1;text-align:center;color:var(--dim);font-size:12px"; e.textContent="Aucune visite pour le moment"; g.appendChild(e); return; }
 f.forEach(function(x){
  var a=document.createElement("a"); a.className="tile"; a.href="#";
  a.innerHTML='<i></i><span></span><small></small>';
  var ic=a.querySelector("i"); ic.style.background=favColor(x.h); ic.textContent=(x.h.charAt(0)||"?").toUpperCase();
  a.querySelector("span").textContent=x.h;
  a.querySelector("small").textContent=x.n+" visite"+(x.n>1?"s":"");
  a.onclick=function(e){ e.preventDefault(); go(x.u) };
  g.appendChild(a);
 });
}
function renderSide(){
 var st=document.getElementById("stab");
 if(st){
  st.innerHTML="";
  state.tabs.forEach(function(x,n){
   var a=document.createElement("a"); a.className="stabit"+(n===state.i?" on":""); a.href="#";
   a.innerHTML='<b class="dot"></b><span></span><u>\u00d7</u>';
   a.querySelector("span").textContent=x.title||x.url||"Nouvel onglet";
   var hh=""; try{ hh=new URL(x.url||"about:blank").hostname }catch(e){}
   a.querySelector(".dot").style.background=hh?"hsl("+hue(hh)+",62%,52%)":"#c7c7cc";
   a.onclick=function(e){ e.preventDefault(); state.i=n; show(); };
   a.querySelector("u").onclick=function(e){ e.preventDefault(); e.stopPropagation(); closeTab(n); };
   st.appendChild(a);
  });
 }
 var m=document.getElementById("bms"); if(m){ m.innerHTML=""; if(!state.bm.length){ var e=document.createElement("div"); e.className="empty"; e.textContent="Aucun signet"; m.appendChild(e); } }
 (state.bm||[]).filter(function(x){return sideMatch(x.t)}).slice(0,12).forEach(function(x){var a=document.createElement("a");a.className="bm";a.href="#";a.textContent=x.t;a.title=x.u;a.onclick=function(e){e.preventDefault();go(x.u)};m.appendChild(a)});
 var f=document.getElementById("favs"); f.innerHTML="";
 var fv=CUSTOM.filter(function(x){return sideMatch(x.n)});
 if(!fv.length){ var fe=document.createElement("div"); fe.className="empty"; fe.textContent="Aucun favori"; f.appendChild(fe); }
 fv.forEach(function(x){
  var row=document.createElement("div"); row.className="siderow";
  var a=document.createElement("a"); a.href="#"; a.textContent=x.n; a.title=x.u;
  a.onclick=function(e){e.preventDefault();go(x.u)};
  var b=document.createElement("b"); b.className="sidedel"; b.title="Retirer des favoris"; b.textContent="\u00d7";
  b.onclick=function(e){e.preventDefault();e.stopPropagation();removeFav(x.u)};
  row.appendChild(a); row.appendChild(b); f.appendChild(row);
 });
 FAVS.filter(function(x){return sideMatch(x[0])}).forEach(function(x){var a=document.createElement("a");a.href="#";a.textContent=x[0];a.onclick=function(e){e.preventDefault();go(x[1])};f.appendChild(a)});
 var fa=document.createElement("a"); fa.href="#"; fa.className="addfav"; fa.textContent="+ Ajouter un favori";
 fa.onclick=function(e){e.preventDefault();addFav()}; f.appendChild(fa);
 var rl=document.getElementById("readlist"); if(rl){ rl.innerHTML=""; var list=(state.rl||[]).filter(function(x){return sideMatch(x.t)}); if(!list.length){ var re=document.createElement("div"); re.className="empty"; re.textContent="Rien en attente"; rl.appendChild(re); } list.slice(0,20).forEach(function(x){ var a=document.createElement("a"); a.className="bm"; a.href="#"; a.textContent=x.t; a.title=x.u; a.onclick=function(e){e.preventDefault();go(x.u)}; rl.appendChild(a); }); }
 var hh=document.getElementById("histH"); if(hh) hh.onclick=historyView;
 var h=document.getElementById("hist"); h.innerHTML="";
 state.hist.filter(function(u){return sideMatch(u)}).slice(0,20).forEach(function(u){var a=document.createElement("a");a.href="#";a.textContent=u.replace(/^https?:\/\//,"").slice(0,34);a.title=u;a.onclick=function(e){e.preventDefault();go(u)};h.appendChild(a)});
}
function renderTiles(){
 var g=document.getElementById("tiles"); g.innerHTML="";
 (state.bm||[]).slice(0,4).forEach(function(x){var a=document.createElement("a");a.className="tile";a.href="#";
  a.innerHTML='<i style="background:#fff;color:#8e8e93">★</i><span></span><small></small>';
  a.querySelector("span").textContent=x.t; a.querySelector("small").textContent=x.u.replace(/^https?:\/\//,"").split("/")[0];
  a.onclick=function(e){e.preventDefault();go(x.u)}; g.appendChild(a)});
 CUSTOM.forEach(function(x){var a=document.createElement("a");a.className="tile";a.href="#";
  a.innerHTML='<i><span></span></i><b class="del" title="Retirer">×</b><span class="nm"></span><small></small>';
  var ic=a.querySelector("i"); var hh=""; try{ hh=new URL(x.u).hostname }catch(e){}
  if(hh){ paintIcon(ic,hh,(x.n||"?").trim()[0].toUpperCase(),true); }
  else { ic.style.background=favColor(x.u); ic.firstChild.textContent=(x.n||"?").trim()[0].toUpperCase(); }
  a.querySelector(".nm").textContent=x.n; a.querySelector("small").textContent=x.u.replace(/^https?:\/\//,"").split("/")[0];
  a.querySelector(".del").onclick=function(e){e.preventDefault();e.stopPropagation();removeFav(x.u)};
  a.onclick=function(e){e.preventDefault();go(x.u)}; g.appendChild(a)});
 FAVS.forEach(function(x){var a=document.createElement("a");a.className="tile";a.href="#";
  a.innerHTML='<i style="background:#fff;color:'+x[2]+'">'+x[3]+'</i><span></span><small></small>';
  a.querySelector("span").textContent=x[0]; a.querySelector("small").textContent=x[1].replace(/^https?:\/\//,"").split("/")[0];
  a.onclick=function(e){e.preventDefault();go(x[1])}; g.appendChild(a)});
 var add=document.createElement("a"); add.className="tile add"; add.href="#"; add.title="Ajouter un favori";
 add.innerHTML='<i>+</i><span>Ajouter</span><small>un favori</small>';
 add.onclick=function(e){e.preventDefault();addFav()}; g.appendChild(add);
 var fh=document.getElementById("favhint"); if(fh) fh.hidden=!!(CUSTOM.length||FAVS.length);
}
function liveBlocked(){ try { return (window.__wafari && window.__wafari.blocked) || 0; } catch(e){ return 0; } }
function updateShield(){
  var n = state.blocked + liveBlocked();
  document.getElementById("shield").innerHTML = ico("shield") + "<b>" + n + "</b>";
}
function clearData(){
  try { localStorage.removeItem("nav.hist"); } catch(e){}
  state.hist = []; state.blocked = 0;
  try { window.__wafari && (window.__wafari.blocked = 0); } catch(e){}
  renderSide(); updateShield();
}
function clock(){
 var e=document.getElementById("clock"); if(!e) return;
 var d=new Date(); var h=d.getHours();
 var g=h<6?"Bonne nuit":h<12?"Bonjour":h<18?"Bon après-midi":"Bonsoir";
 var hh=document.getElementById("hello"); if(hh) hh.textContent=g;
 e.textContent=d.toLocaleDateString("fr-CH",{weekday:"long",day:"numeric",month:"long"})+" · "+d.toLocaleTimeString("fr-CH",{hour:"2-digit",minute:"2-digit"});
}
function bindSearch(){
 var q=document.getElementById("q"); if(!q) return;
 q.addEventListener("keydown",function(ev){ if(ev.key==="Enter"){ go(this.value); this.value=""; } });
}

var PALV=0, PALROWS=[];
function palOpen(){
 var d=document.getElementById("pal");
 if(!d){
  d=document.createElement("div"); d.id="pal"; d.className="pal"; d.hidden=true;
  d.innerHTML='<div class="palbox"><div class="palrow"><span class="pali"></span><input id="palin" placeholder="Onglets, signets, historique ou recherche Web" spellcheck="false"></div><div class="pallist" id="pallist"></div><div class="palfoot">fleches pour choisir · Entree pour ouvrir · Echap pour fermer</div></div>';
  document.body.appendChild(d);
  d.onclick=function(ev){ if(ev.target===d) palClose(); };
  d.querySelector(".pali").innerHTML=ico("search");
  var inp=d.querySelector("#palin");
  inp.addEventListener("input",function(){ PALV=0; palRender(); });
  inp.addEventListener("keydown",function(ev){
   if(ev.key==="ArrowDown"){ ev.preventDefault(); palMove(1); }
   else if(ev.key==="ArrowUp"){ ev.preventDefault(); palMove(-1); }
   else if(ev.key==="Enter"){ ev.preventDefault(); if(PALROWS[PALV]) PALROWS[PALV].act(); }
   else if(ev.key==="Escape"){ ev.preventDefault(); palClose(); }
  });
 }
 d.hidden=false; PALV=0; palRender();
 var i2=d.querySelector("#palin"); i2.value="";
 setTimeout(function(){ try{ i2.focus() }catch(e){} },20);
}
function palClose(){ var d=document.getElementById("pal"); if(d) d.hidden=true; }
function palMove(d){ if(!PALROWS.length) return; PALV=(PALV+d+PALROWS.length)%PALROWS.length; palPaint(); }
function palPaint(){ var l=document.getElementById("pallist"); if(!l) return; Array.prototype.forEach.call(l.children,function(c,n){ if(c.className.indexOf("palit")===0) c.className="palit"+(n===PALV?" on":"") }); }
function palRender(){
 var inp=document.getElementById("palin"); var q=(inp?inp.value:"").trim().toLowerCase();
 var rows=[];
 function push(kind,label,sub,act){ rows.push({kind:kind,label:label,sub:sub,act:act}) }
 function hit(a,b){ return !q || (a||"").toLowerCase().indexOf(q)>=0 || (b||"").toLowerCase().indexOf(q)>=0 }
 state.tabs.forEach(function(t,n){
  var lab=t.title||t.url||"Nouvel onglet";
  if(hit(lab,t.url)) push("Onglet",lab,t.url||"page de depart",function(){ palClose(); state.i=n; show(); });
 });
 (state.bm||[]).forEach(function(b){ if(hit(b.t,b.u)) push("Signet",b.t||b.u,b.u,function(){ palClose(); go(b.u) }) });
 CUSTOM.forEach(function(f){ if(hit(f.n,f.u)) push("Favori",f.n,f.u,function(){ palClose(); go(f.u) }) });
 (state.rl||[]).forEach(function(x){ if(hit(x.t,x.u)) push("A lire",x.t,x.u,function(){ palClose(); go(x.u) }) });
 (state.hist||[]).slice(0,40).forEach(function(u){
  var lab=u; try{ var uu=new URL(u); lab=uu.hostname.replace(/^www\./,"")+uu.pathname }catch(e){}
  if(hit(lab,u)) push("Historique",lab,u,function(){ palClose(); go(u) });
 });
 if(q) push("Web","Rechercher « "+q+" »",SET.engine==="google"?"google.ch":"duckduckgo.com",function(){ palClose(); go(q) });
 var seen={}, out=[];
 rows.forEach(function(r){ var k=r.kind+"|"+r.sub; if(seen[k]) return; seen[k]=1; out.push(r) });
 PALROWS=out.slice(0,10);
 var l=document.getElementById("pallist"); if(!l) return; l.innerHTML="";
 PALROWS.forEach(function(r,n){
  var b=document.createElement("button"); b.className="palit"+(n===PALV?" on":"");
  b.innerHTML='<span class="pk"></span><span class="pl"></span><small></small>';
  b.querySelector(".pk").textContent=r.kind;
  b.querySelector(".pl").textContent=r.label;
  b.querySelector("small").textContent=r.sub||"";
  b.onclick=function(){ r.act() };
  l.appendChild(b);
 });
 if(!PALROWS.length){ var e=document.createElement("div"); e.className="palempty"; e.textContent="Aucun resultat"; l.appendChild(e); }
 palPaint();
}
var VAULT=(function(){try{return JSON.parse(LS.getItem("nav.vault")||"[]")}catch(e){return []}})();
function saveVault(){ try{ LS.setItem("nav.vault",JSON.stringify(VAULT.slice(0,200))) }catch(e){} }
function genPw(n){ var a="abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*+-",o=""; n=n||18; var r=new Uint32Array(1), max=4294967296-(4294967296%a.length); while(o.length<n){ crypto.getRandomValues(r); if(r[0]<max) o+=a.charAt(r[0]%a.length) } return o }
function vaultSite(){ var t=tab(); try{ return new URL(t.url||"").hostname.replace(/^www\./,"") }catch(e){ return "" } }
function vaultView(pre){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet wide"><h3>Mots de passe</h3>'+'<p class="note small">Enregistres sur cet ordinateur uniquement. Aucune synchronisation, aucun envoi.</p>'+'<input id="vq" placeholder="Rechercher un site" spellcheck="false">'+'<div class="vlist" id="vlist"></div>'+'<div class="vadd"><input id="vs" placeholder="Site, ex. lemonde.fr"><input id="vu" placeholder="Identifiant"><input id="vp" placeholder="Mot de passe"><button id="vg">Suggerer</button><button id="va" class="pri">Enregistrer</button></div>'+'<div class="acts"><button id="vClose" class="pri">Termine</button></div></div>';
 document.body.appendChild(d);
 var q=d.querySelector("#vq"), vs=d.querySelector("#vs"), vu=d.querySelector("#vu"), vp=d.querySelector("#vp");
 q.value=pre||""; vs.value=pre||"";
 function paint(){
  var t=(q.value||"").trim().toLowerCase(), l=d.querySelector("#vlist"); l.innerHTML="";
  var rows=VAULT.filter(function(x){ return !t || (x.s||"").toLowerCase().indexOf(t)>=0 || (x.u||"").toLowerCase().indexOf(t)>=0 });
  if(!rows.length){ var e=document.createElement("div"); e.className="vempty"; e.textContent="Aucun mot de passe enregistre"; l.appendChild(e); return }
  rows.forEach(function(x){
   var r=document.createElement("div"); r.className="vrow";
   r.innerHTML='<div class="vinfo"><b></b><small></small><em></em></div><div class="vact"><button data-a="show">Voir</button><button data-a="user">Copier l identifiant</button><button data-a="pass">Copier</button><button data-a="del">Supprimer</button></div>';
   r.querySelector("b").textContent=x.s; r.querySelector("small").textContent=x.u||"sans identifiant";
   var em=r.querySelector("em"); em.textContent="\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";
   r.querySelectorAll("button").forEach(function(b){
    b.onclick=function(){
     var a=b.getAttribute("data-a");
     if(a==="show"){ em.textContent=(em.textContent.indexOf("\u2022")===0)?x.p:"\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"; return }
     if(a==="user"){ try{ navigator.clipboard.writeText(x.u||""); toast("Identifiant copie") }catch(e){} return }
     if(a==="pass"){ try{ navigator.clipboard.writeText(x.p||""); toast("Mot de passe copie") }catch(e){} return }
     if(a==="del"){ VAULT=VAULT.filter(function(y){ return y!==x }); saveVault(); paint(); toast("Supprime") }
    };
   });
   l.appendChild(r);
  });
 }
 paint();
 q.oninput=paint;
 d.querySelector("#vg").onclick=function(){ vp.value=genPw(18); vp.focus() };
 d.querySelector("#va").onclick=function(){
  if(!vs.value.trim()){ toast("Indique le site"); return }
  VAULT.unshift({s:vs.value.trim().replace(/^https?:\/\//,""),u:vu.value.trim(),p:vp.value,t:Date.now()});
  saveVault(); vs.value=vaultSite(); vu.value=""; vp.value=""; paint(); toast("Mot de passe enregistre");
 };
 d.querySelector("#vClose").onclick=function(){ d.remove() };
 d.onclick=function(ev){ if(ev.target===d) d.remove() };
}
function startClock(){ clock(); bindSearch(); setInterval(clock,30000); }
function siteReport(){
 var t=tab(), h="", https="", ex="";
 try{ var u=new URL(t.url||""); h=u.hostname.replace(/^www\./,""); https=(u.protocol==="https:"); }catch(e){}
 if(!h) return "";
 var hs=[]; try{ hs=Object.keys(DARK||{}) }catch(e){}
 var dk=false; try{ dk=!!(DARK[h]||DARK["www."+h]) }catch(e){}
 var z=1; try{ z=(SITEZOOM&&SITEZOOM[h])||1 }catch(e){}
 var sb=shieldOn(h)?"actif":"désactivé";
 var pend=state.blocked;
 return '<div class="srep"><div class="srhead"><b>'+h+'</b><span>'+(https?"Connexion chiffrée":"Connexion non chiffrée")+'</span></div>'+
 '<div class="srg">'+
 '<div><i>Traqueurs bloqués</i><b>'+pend+'</b></div>'+
 '<div><i>Paramètres retirés</i><b>'+state.clean+'</b></div>'+
 '<div><i>Mode nuit</i><b>'+(dk?"activé":"désactivé")+'</b></div>'+
 '<div><i>Zoom</i><b>'+Math.round(z*100)+' %</b></div>'+
 '<div><i>Bloqueur</i><b>'+sb+'</b></div>'+
 '<div><i>Navigation privée</i><b>'+(state.priv?"oui":"non")+'</b></div>'+
 '</div></div>';
}
function panel(){
 var p=document.getElementById("panel"); p.classList.toggle("on");
 var items=[["Blocage des pubs et traqueurs",shieldOn(curHost())?"actif":"désactivé"],["HTTPS par défaut","actif"],["Paramètres de suivi retirés",state.clean],["Navigation privée",state.priv?"activée":"désactivée"]];
 document.getElementById("plist").innerHTML=(siteReport())+items.map(function(x){return '<div class="row"><span>'+x[0]+'</span><b>'+x[1]+'</b></div>'}).join("") + '<button id="wipe" style="margin-top:12px;width:100%;background:var(--chrome2);color:var(--txt);border:1px solid var(--line);border-radius:8px;padding:7px;cursor:pointer;font:inherit">Effacer mes données</button>';
 var wb=document.getElementById("wipe"); if(wb) wb.onclick=clearDialog;
}
function nativeInvoke(name,args){
 var api=window.__TAURI__&&window.__TAURI__.core;
 if(!api||!api.invoke)return Promise.reject(new Error("WebView native indisponible"));
 return api.invoke(name,args);
}
function nativeFailure(e){console.error("Wafari native WebView error:",e)}
function siteRect(){
 var r=document.querySelector(".view").getBoundingClientRect();
 return {x:r.left,y:r.top,width:r.width,height:r.height};
}
function siteArgs(t){
 var b=siteRect();
 return {tabId:t.siteId,x:b.x,y:b.y,width:b.width,height:b.height};
}
function overlayOpen(){
 if(document.querySelector("#sheet,#tabmenu,#pmenu,#rdr,#ov.on,#panel.on,#sugg.on")) return true;
 var pal=document.getElementById("pal"); return !!(pal&&!pal.hidden);
}
function setVisible(id,visible){
 var b=siteRect();
 nativeInvoke("set_site_state",{tabId:id,visible:visible,x:b.x,y:b.y,width:b.width,height:b.height}).catch(nativeFailure);
}
function syncSite(){
 var t=tab(), next=t.url?t.siteId:null;
 if(ACTIVE_SITE&&ACTIVE_SITE!==next) setVisible(ACTIVE_SITE,false);
 ACTIVE_SITE=next;
 // Les WebViews natifs se dessinent au-dessus du HTML : on les masque sous un menu ou une fiche.
 if(next&&t.created) setVisible(next,!overlayOpen());
}
function openFailed(t,e){ t.loading=false; progEnd(); renderTabs(); if(tab()===t) toast("Impossible d'ouvrir le site : "+(e&&e.message?e.message:String(e))); }
function createSite(t){
 if(t.created||t.creating) return;
 t.creating=true;
 var asked=t.url;
 nativeInvoke("open_site",Object.assign({url:asked,private:!!t.priv},siteArgs(t))).then(function(){
  t.creating=false;
  if(state.tabs.indexOf(t)<0){ nativeInvoke("close_site",{tabId:t.siteId}).catch(nativeFailure); return; }
  t.created=true;
  if(t.url!==asked) navigateSite(t);
  if(tab()===t){ syncSite(); applySiteAppearance(); } else setVisible(t.siteId,false);
 }).catch(function(e){ t.creating=false; openFailed(t,e); });
}
function navigateSite(t){
 if(!t.created){ createSite(t); return; }
 nativeInvoke("open_site",Object.assign({url:t.url,private:!!t.priv},siteArgs(t))).catch(function(e){ openFailed(t,e); });
}
function dropSite(t){
 if(t.created||t.creating) nativeInvoke("close_site",{tabId:t.siteId}).catch(nativeFailure);
 t.created=false;
}
function findTab(id){ for(var i=0;i<state.tabs.length;i++) if(state.tabs[i].siteId===id) return state.tabs[i]; return null; }
function hostName(u){ try{ return new URL(u).hostname.replace(/^www\./,"") }catch(e){ return u } }
function visit(u){ if(state.hist[0]!==u){ state.hist=[u].concat(state.hist).slice(0,200); save(); } }
function siteState(p){
 var t=p&&findTab(p.tabId); if(!t||!/^https?:/i.test(p.url)) return;
 var moved=t.url!==p.url;
 t.url=p.url; t.canBack=p.canBack; t.canFwd=p.canForward;
 if(moved){ if(hostName(t.url)!==t.titleHost) t.title=hostName(t.url); if(!t.priv) visit(t.url); saveTabs(); }
 if(tab()===t) show(); else renderTabs();
}
function siteTitle(p){
 var t=p&&findTab(p.tabId); if(!t||!p.text) return;
 t.title=p.text.slice(0,120); t.titleHost=hostName(t.url); saveTabs(); renderTabs(); renderSide();
}
function siteLoading(p){
 var t=p&&findTab(p.tabId); if(!t) return;
 t.loading=p.loading;
 if(tab()===t){ if(p.loading) progStart(); else { progEnd(); applySiteAppearance(); } }
 renderTabs();
}
function listenToSites(){
 var events=window.__TAURI__&&window.__TAURI__.event;
 if(!events||!events.listen)return;
 function on(name,fn){ events.listen(name,function(e){fn(e.payload)}).catch(function(e){console.error(e)}); }
 on("wafari-site-state",siteState);
 on("wafari-site-title",siteTitle);
 on("wafari-site-loading",siteLoading);
 on("wafari-blocked",function(){ state.blocked++; updateShield(); });
 on("wafari-new-tab",function(p){ var from=findTab(p.tabId); newTab(from&&from.priv,p.text); });
 on("wafari-shortcut",function(p){ document.dispatchEvent(new KeyboardEvent("keydown",{key:p.key,ctrlKey:p.ctrl,shiftKey:p.shift,altKey:p.alt,bubbles:true,cancelable:true})); });
}
var SHOWN=null;
function show(){
 var t=tab();
 state.priv=!!t.priv;
 state.tabs.forEach(function(x){if(!x.siteId)x.siteId=newSiteId()});
 renderTabs(); renderSide(); renderFreq(); renderDisc();
 try{ var pc=document.getElementById("pcount"); if(pc) pc.textContent=state.blocked+" requêtes bloquées sur cette session"; }catch(e){}
 try{ var pl=document.getElementById("privline"); if(pl) pl.textContent=(state.clean||0)==1?"1 paramètre de suivi retiré":(state.clean||0)+" paramètres de suivi retirés"; }catch(e){}
 var url=document.getElementById("url");
 if(SHOWN!==t||document.activeElement!==url) url.value=t.url||"";
 if(SHOWN!==t){ SHOWN=t; closeFind(); if(t.loading) progStart(); else progStop(); }
 document.getElementById("back").disabled=!t.canBack;
 document.getElementById("fwd").disabled=!t.canFwd;
 document.body.classList.toggle("priv",state.priv);
 applySiteZoom();
 var pv=document.getElementById("priv"); if(pv) pv.hidden=!state.priv;
 var s=document.getElementById("start"), b=document.getElementById("blocked");
 s.hidden=!!t.url; s.style.display=""; b.hidden=true;
 var lock=document.getElementById("lock"); lock.innerHTML=ico("lock"); lock.className=/^http:/i.test(t.url)?"insecure":""; lock.title=/^http:/i.test(t.url)?"Connexion non chiffrée":""; lock.style.visibility=t.url?"visible":"hidden";
 if(t.url&&!t.created) createSite(t);
 syncSite();
 updateShield(); updateStar();
}
function go(v){
 var before=parse(v), u=clean(before); if(!u) return;
 try{ before=new URL(before).href; u=new URL(u).href }catch(e){ toast("Adresse invalide"); return }
 if(u!==before){ var n=(before.match(/&/g)||[]).length-(u.match(/&/g)||[]).length||1; LASTCLEAN={host:hostName(u),n:n}; toast("Paramètres de suivi retirés · "+hostName(u)); }
 var t=tab(); if(!state.tabs.length){ state.tabs.push(t); state.i=0; }
 t.url=u; t.title=hostName(u); t.titleHost=null; t.loading=true;
 if(!t.priv) visit(u);
 saveTabs();
 if(t.created){ show(); navigateSite(t); } else show();
 progStart();
}
var PROGT=null;
function progStart(){var p=document.getElementById("prog");if(!p)return;var b=p.querySelector("i");if(!b)return;clearInterval(PROGT);p.classList.add("on");b.style.width="8%";var w=8;PROGT=setInterval(function(){w+=(88-w)*0.12;b.style.width=w+"%";},160);}
function progStop(){var p=document.getElementById("prog");if(!p)return;clearInterval(PROGT);p.classList.remove("on");p.querySelector("i").style.width="0";}
function progEnd(){var p=document.getElementById("prog");if(!p)return;var b=p.querySelector("i");if(!b)return;clearInterval(PROGT);b.style.width="100%";setTimeout(function(){p.classList.remove("on");setTimeout(function(){b.style.width="0"},240)},260);}
function closeTab(n){
 var t0=state.tabs[n]; if(!t0) return;
 if(t0.url&&!t0.priv) CLOSED.push({title:t0.title,url:t0.url,pin:!!t0.pin});
 dropSite(t0);
 state.tabs.splice(n,1);
 if(n<state.i) state.i--;
 if(!state.tabs.length) state.tabs.push(blankTab(false));
 state.i=Math.max(0,Math.min(state.i,state.tabs.length-1));
 show(); saveTabs();
}
function reopenTab(){
 if(!CLOSED.length) return;
 var t0=CLOSED.pop(); state.tabs.push({title:t0.title,url:t0.url,pin:t0.pin,siteId:newSiteId()}); state.i=state.tabs.length-1; show(); saveTabs();
}
function siteAction(action){ var t=tab(); if(t.url&&t.created) nativeInvoke("site_action",{tabId:t.siteId,action:action}).catch(nativeFailure); }
function goBack(){ siteAction("back") }
function goForward(){ siteAction("forward") }
function reload(){ var t=tab(); if(!t.url) return; if(t.created) siteAction("reload"); else createSite(t); }
function cycleTab(d){ if(state.tabs.length<2) return; state.i=(state.i+d+state.tabs.length)%state.tabs.length; show(); }
function newTab(priv,url){
 var p=typeof priv==="boolean"?priv:!!(state.tabs[state.i]&&state.tabs[state.i].priv&&url);
 state.tabs.push(blankTab(p)); state.i=state.tabs.length-1;
 if(url){ go(url); return; }
 show(); document.getElementById("url").focus();
}
function setPriv(v){
 if(v){ newTab(true); toast("Navigation privée : rien n'est enregistré"); return; }
 state.tabs.filter(function(t){return t.priv}).forEach(dropSite);
 state.tabs=state.tabs.filter(function(t){return !t.priv});
 if(!state.tabs.length) state.tabs.push(blankTab(false));
 state.i=state.tabs.length-1; show();
}
document.getElementById("priv").onclick=function(){setPriv(false)};
var ZOOM=(function(){var z=parseFloat(SET.zoom);return (z>=0.5&&z<=2.5)?z:1})();
var SITEZOOM=(function(){try{return JSON.parse(LS.getItem("nav.zoom")||"{}")}catch(e){return {}}})();
function saveSiteZoom(){try{LS.setItem("nav.zoom",JSON.stringify(SITEZOOM))}catch(e){}}
function curHost(){ var t=tab(); try{ return new URL(t.url).hostname.replace(/^www\./,"") }catch(e){ return "" } }
function applySiteZoom(){ var h=curHost(); ZOOM=(h&&SITEZOOM[h])?SITEZOOM[h]:1; applyZoom(); }
function siteZoom(z){ var h=curHost(); if(!h) return; ZOOM=Math.min(2.5,Math.max(0.5,Math.round(z*10)/10)); SITEZOOM[h]=ZOOM; if(!state.priv) saveSiteZoom(); applyZoom(); }
var DARK=(function(){try{return JSON.parse(LS.getItem("nav.dark")||"{}")}catch(e){return {}}})();
function saveDark(){ try{ LS.setItem("nav.dark",JSON.stringify(DARK)) }catch(e){} }
function darkOn(){ var h=curHost(); return !!(h&&DARK[h]) }
function applySiteDark(){ applySiteAppearance() }
function applySiteAppearance(){ var t=tab(); if(t.url&&t.created) nativeInvoke("site_appearance",{tabId:t.siteId,zoom:ZOOM,dark:darkOn()}).catch(nativeFailure); }
function toggleDark(){ var h=curHost(); if(!h){ toast("Aucun site affiche"); return } if(DARK[h]) delete DARK[h]; else DARK[h]=1; saveDark(); applySiteDark(); toast(DARK[h]?"Mode nuit actif pour "+h:"Mode nuit desactive pour "+h) }
var SHIELDOFF=readJSON("nav.shieldoff",{});
function shieldOn(h){ return SET.shield!==false&&!(h&&SHIELDOFF[h]) }
function pushShield(){
 try{ LS.setItem("nav.shieldoff",JSON.stringify(SHIELDOFF)) }catch(e){}
 nativeInvoke("set_shield",{enabled:SET.shield!==false,allowed:Object.keys(SHIELDOFF)}).catch(nativeFailure);
}
function siteSheet(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var h=curHost()||"page locale";
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Reglages du site</h3>'+'<p class="note small">'+h+'</p>'+'<div class="fld"><span>Zoom de la page</span><span class="zctl"><button id="ssOut">-</button><b id="ssV">100%</b><button id="ssIn">+</button></span></div>'+'<div class="fld"><span>Mode nuit</span><button id="ssDark" class="sw"></button></div>'+'<div class="fld"><span>Bloquer pubs et traqueurs</span><button id="ssPop" class="sw"></button></div>'+'<div class="acts"><button id="ssReset">Oublier ce site</button><button id="ssClose" class="pri">Termine</button></div></div>';
 document.body.appendChild(d);
 var v=d.querySelector("#ssV"), dk=d.querySelector("#ssDark"), pp=d.querySelector("#ssPop");
 function paint(){ v.textContent=Math.round(ZOOM*100)+"%"; dk.textContent=darkOn()?"Active":"Desactive"; dk.className="sw"+(darkOn()?" on":""); pp.textContent=shieldOn(curHost())?"Active":"Desactive"; pp.className="sw"+(shieldOn(curHost())?" on":""); }
 paint();
 d.querySelector("#ssOut").onclick=function(){ siteZoom(ZOOM-0.1); paint() };
 d.querySelector("#ssIn").onclick=function(){ siteZoom(ZOOM+0.1); paint() };
 dk.onclick=function(){ toggleDark(); paint() };
 pp.onclick=function(){ var hh=curHost(); if(!hh){ toast("Aucun site affiche"); return } if(SHIELDOFF[hh]) delete SHIELDOFF[hh]; else SHIELDOFF[hh]=1; pushShield(); paint(); reload(); toast(SHIELDOFF[hh]?"Bloqueur désactivé sur "+hh:"Bloqueur activé sur "+hh) };
 d.querySelector("#ssReset").onclick=function(){ var hh=curHost(); if(!hh) return; delete SITEZOOM[hh]; delete DARK[hh]; delete SHIELDOFF[hh]; saveSiteZoom(); saveDark(); pushShield(); ZOOM=1; applyZoom(); applySiteDark(); paint(); toast("Reglages du site oublies") };
 d.querySelector("#ssClose").onclick=function(){ d.remove() };
 d.onclick=function(ev){ if(ev.target===d) d.remove() };
}
function pageMenu(){
 var old=document.getElementById("pmenu"); if(old){ old.remove(); return; }
 var b=document.getElementById("pag"); if(!b) return;
 var d=document.createElement("div"); d.id="pmenu"; d.className="pmenu";
 d.innerHTML='<div class="zrow"><button id="zm">\u2212</button><b id="zv">'+Math.round(ZOOM*100)+'%</b><button id="zp">+</button></div>'+
  '<button class="mi icon-action" id="mr" title="Recharger la page" aria-label="Recharger la page">'+ico("reload")+'</button>'+
  '<button class="mi" id="mc">Copier l\'adresse</button>'+
  '<button class="mi" id="mf">Rechercher dans la page</button>'+'<button class="mi" id="mpw"></button>'+'<button class="mi" id="mdk"></button>'+'<button class="mi" id="msite">Reglages du site...</button>';
 document.body.appendChild(d);
 var r=b.getBoundingClientRect();
 d.style.left=Math.round(Math.min(r.left, innerWidth-220))+"px"; d.style.top=Math.round(r.bottom+8)+"px";
 d.querySelector("#zm").onclick=function(e){ e.stopPropagation(); siteZoom(ZOOM-0.1); d.querySelector("#zv").textContent=Math.round(ZOOM*100)+"%"; };
 d.querySelector("#zp").onclick=function(e){ e.stopPropagation(); siteZoom(ZOOM+0.1); d.querySelector("#zv").textContent=Math.round(ZOOM*100)+"%"; };
 d.querySelector("#mr").onclick=function(){ reload(); d.remove(); };
 d.querySelector("#mc").onclick=function(){ var t=tab(); if(t&&t.url){ try{ navigator.clipboard.writeText(t.url); toast("Adresse copiée") }catch(e){} } d.remove(); };
 d.querySelector("#mf").onclick=function(){ d.remove(); openFind(); };
 var ms=d.querySelector("#msite"); if(ms) ms.onclick=function(){ d.remove(); siteSheet() };
 var mdk=d.querySelector("#mdk"); if(mdk){ mdk.textContent=darkOn()?"Desactiver le mode nuit":"Mode nuit pour ce site"; mdk.onclick=function(){ toggleDark(); d.remove(); }; }
 var mpw=d.querySelector("#mpw"); if(mpw){ var hs=vaultSite(); mpw.textContent=hs?"Mots de passe pour "+hs:"Mots de passe enregistres"; mpw.onclick=function(){ d.remove(); vaultView(hs) }; }
 setTimeout(function(){ document.addEventListener("mousedown",function h(ev){ if(!d.contains(ev.target)&&ev.target!==b){ d.remove(); document.removeEventListener("mousedown",h); } }); },0);
}
function applyZoom(){
 applySiteAppearance();
 var b=document.getElementById("zoom");
 if(b){ b.hidden=(ZOOM===1); b.textContent=Math.round(ZOOM*100)+"%"; }
}
function setZoom(z){ siteZoom(z) }
function closeFind(){ var f=document.getElementById("findbar"); if(f) f.hidden=true; }
function openFind(){
 var t=tab(); if(!t.url){ palOpen(); return; }
 var f=document.getElementById("findbar"); f.hidden=false;
 var i=document.getElementById("findq"); i.focus(); i.select();
}
function findNext(backwards){
 var t=tab(), q=document.getElementById("findq").value;
 if(t.created&&q) nativeInvoke("find_in_page",{tabId:t.siteId,query:q,backwards:!!backwards}).catch(nativeFailure);
}
document.getElementById("findq").addEventListener("keydown",function(e){ if(e.key==="Enter"){ e.preventDefault(); findNext(e.shiftKey) } if(e.key==="Escape") closeFind(); });
document.getElementById("findPrev").onclick=function(){ findNext(true) };
document.getElementById("findNext").onclick=function(){ findNext(false) };
document.getElementById("findClose").onclick=closeFind;
document.getElementById("newtab").onclick=function(){ newTab(false) };
document.getElementById("back").onclick=goBack;
document.getElementById("fwd").onclick=goForward;
document.getElementById("sideBtn").onclick=function(){document.getElementById("side").classList.toggle("open")};
document.getElementById("shield").onclick=panel;
document.getElementById("star").onclick=toggleBm;
document.getElementById("menu").onclick=settings;
try{var _sq=document.getElementById("sideq");if(_sq)_sq.oninput=function(){SIDEQ=_sq.value;renderSide()};}catch(e){}
document.getElementById("reader").onclick=function(){document.documentElement.classList.toggle("reader")};
document.getElementById("dl").onclick=function(){downloads()};
document.getElementById("openExt").onclick=function(){ var t=tab(); if(t.url) newTab(t.priv,t.url) };
var SUGGI=0;
function suggList(q){
 var out=[], seen={}, s=(q||"").trim().toLowerCase();
 if(!s) return out;
 function add(name,url){
  if(!url||seen[url.toLowerCase()]) return; seen[url.toLowerCase()]=1;
  out.push({n:name,u:url});
 }
 (CUSTOM||[]).forEach(function(x){ if((x.n+" "+x.u).toLowerCase().indexOf(s)>=0) add(x.n,x.u) });
 FAVS.forEach(function(x){ if((x[0]+" "+x[1]).toLowerCase().indexOf(s)>=0) add(x[0],x[1]) });
 (state.bm||[]).forEach(function(x){ if((x.t+" "+x.u).toLowerCase().indexOf(s)>=0) add(x.t,x.u) });
 (state.hist||[]).forEach(function(u){ if(u.toLowerCase().indexOf(s)>=0) add(u.replace(/^https?:\/\//,""),u) });
 return out.slice(0,6);
}
function suggRender(){
 var box=document.getElementById("sugg"), inp=document.getElementById("url");
 if(!box||!inp) return;
 var items=suggList(inp.value);
 SUGGI=0; box.innerHTML="";
 if(!items.length || document.activeElement!==inp){ box.classList.remove("on"); return; }
 items.forEach(function(it,n){
  var d=document.createElement("div"); d.className="sg"; d.dataset.u=it.u;
  d.innerHTML='<b></b><small></small>';
  d.querySelector("b").textContent=it.n; d.querySelector("small").textContent=it.u.replace(/^https?:\/\//,"").split("/")[0];
  d.onmousedown=function(ev){ev.preventDefault();box.classList.remove("on");inp.value="";go(it.u)};
  d.onmouseenter=function(){suggPick(n)};
  box.appendChild(d);
 });
 box.classList.add("on");
}
function suggPick(n){
 var box=document.getElementById("sugg"); if(!box) return;
 var rows=box.querySelectorAll(".sg");
 for(var i=0;i<rows.length;i++) rows[i].classList.toggle("on",i===n);
 SUGGI=n;
}
document.getElementById("url").addEventListener("input",suggRender);
document.getElementById("url").addEventListener("blur",function(){setTimeout(function(){var b=document.getElementById("sugg");if(b)b.classList.remove("on")},120)});
document.getElementById("url").addEventListener("keydown",function(e){
 var box=document.getElementById("sugg");
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){
  if(box&&box.classList.contains("on")){
   e.preventDefault();
   var n=box.querySelectorAll(".sg").length; if(!n) return;
   suggPick((SUGGI+(e.key==="ArrowDown"?1:n-1))%n);
   return;
  }
 }
 if(e.key==="Enter"){
  var sel=box&&box.classList.contains("on")?box.querySelector(".sg.on"):null;
  var v=sel?sel.dataset.u:this.value;
  if(box) box.classList.remove("on");
  this.blur(); go(v); return;
 }
 if(e.key==="Escape"){ if(box) box.classList.remove("on"); this.value=tab().url; this.blur() }
});
document.addEventListener("keydown",function(e){
 var m=e.ctrlKey||e.metaKey, k=(e.key||"").toLowerCase();
 if(m&&e.key==="/"){e.preventDefault();help();return;}
 if(e.key==="F6"){e.preventDefault();var ub=document.getElementById("url");ub.focus();ub.select();return;}
 if(e.altKey&&e.key==="Home"){e.preventDefault();newTab(false);return;}
 if(m&&e.shiftKey&&k==="r"){e.preventDefault();reload();return;}
 if(m&&k==="j"){e.preventDefault();downloads();return;}
 if(m&&(k==="+"||k==="=")){e.preventDefault();setZoom(ZOOM+0.1);return;}
 if(m&&(k==="-"||k==="_")){e.preventDefault();setZoom(ZOOM-0.1);return;}
 if(m&&k==="0"){e.preventDefault();setZoom(1);return;}
 if(e.key==="F5"){e.preventDefault();reload();return;}
 if(m&&k==="r"){e.preventDefault();reload();return;}
 if(m&&e.shiftKey&&k==="t"){e.preventDefault();reopenTab();return;}
 if(m&&k==="t"){e.preventDefault();newTab(false);return;}
 if(m&&k==="w"){e.preventDefault();closeTab(state.i);return;}
 if(m&&k==="l"){e.preventDefault();var u=document.getElementById("url");u.focus();u.select();return;}
 if(m&&k==="d"){e.preventDefault();toggleBm();return;}
 if(m&&k==="h"){e.preventDefault();historyView();return;}
 if(m&&k==="n"&&e.shiftKey){e.preventDefault();setPriv(true);return;}
 if(m&&e.key==="Tab"){e.preventDefault();cycleTab(e.shiftKey?-1:1);return;}
 if(m&&/^[1-9]$/.test(e.key)){e.preventDefault();var n=parseInt(e.key,10)-1;if(n<state.tabs.length){state.i=n;show()}return;}
 if(m&&e.shiftKey&&(k==="delete"||k==="backspace")){e.preventDefault();clearDialog();return;}
 if(e.key==="Escape"){closeTabMenu();}
 if(e.altKey&&e.key==="ArrowLeft"){e.preventDefault();goBack();return;}
 if(e.altKey&&e.key==="ArrowRight"){e.preventDefault();goForward();return;}
});
renderTiles();
document.addEventListener("mousemove",function(e){
 var a=e.target&&e.target.closest?e.target.closest(".grid a"):null;
 if(!a) return;
 var r=a.getBoundingClientRect();
 a.style.setProperty("--mx",(e.clientX-r.left)+"px");
 a.style.setProperty("--my",(e.clientY-r.top)+"px");
});
function winCtl(a){ try{ var W=window.__TAURI__&&window.__TAURI__.window; if(!W) return; var w=W.getCurrentWindow(); if(a==="close") w.close(); else if(a==="min") w.minimize(); else if(a==="max") w.toggleMaximize(); }catch(e){} }
(function traffic(){
 var c=document.getElementById("lClose"), m=document.getElementById("lMin"), x=document.getElementById("lMax");
 if(c) c.onclick=function(){winCtl("close")};
 if(m) m.onclick=function(){winCtl("min")};
 if(x) x.onclick=function(){winCtl("max")};
 var bar=document.querySelector(".bar");
 if(bar) bar.addEventListener("dblclick",function(e){ if(e.target===bar) winCtl("max"); });
})();
listenToSites();
(function boot(){
 pushShield();
 var saved=SET.restore!==false?readJSON("nav.tabs",[]):[];
 saved=(Array.isArray(saved)?saved:[]).filter(function(t){return t&&/^https?:/i.test(t.url)});
 if(!saved.length){ newTab(false); return; }
 state.tabs=saved.map(function(t){return {title:t.title||"Onglet",url:t.url,pin:!!t.pin,siteId:newSiteId()}});
 state.i=Math.max(0,Math.min(state.tabs.length-1,parseInt(LS.getItem("nav.active"),10)||0));
 show();
})();
setInterval(updateShield, 1200);
(function(){ var r=document.getElementById("errRetry"); if(r) r.onclick=reload; })();
(function(){
 var v=document.querySelector(".view");
 if(window.ResizeObserver&&v)new ResizeObserver(function(){syncSite()}).observe(v);
 addEventListener("resize",syncSite);
 var covered=false;
 new MutationObserver(function(){ var now=overlayOpen(); if(now!==covered){ covered=now; syncSite(); } })
  .observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden"]});
})();

function dlWhen(ms){ if(!ms) return ""; var t=Number(ms); if(!t) return ""; var d=new Date(t); try{ return d.toLocaleDateString()+" "+d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}); }catch(e){ return ""; } }
function downloads(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet wide"><h3>Téléchargements</h3><div class="hlist" id="dlList"><div class="hempty">Chargement…</div></div>'+
  '<div class="acts"><button id="dlClose" class="pri">Termine</button></div>'+
  '<p class="note">Fichiers du dossier Téléchargements, du plus récent au plus ancien.</p></div>';
 document.body.appendChild(d);
 var list=d.querySelector("#dlList");
 d.querySelector("#dlClose").onclick=function(){d.remove()};
 d.onclick=function(ev){if(ev.target===d)d.remove()};
 var core=window.__TAURI__&&window.__TAURI__.core;
 var inv=core&&core.invoke;
 if(!inv){ list.innerHTML='<div class="hempty">Liste locale indisponible</div>'; return; }
 inv("recents").then(function(rows){
  list.innerHTML="";
  if(!rows||!rows.length){ list.innerHTML='<div class="hempty">Aucun fichier dans Téléchargements</div>'; return; }
  rows.forEach(function(r){
   var row=document.createElement("div"); row.className="hrow";
   var a=document.createElement("a"); a.href="#"; a.textContent=r[0]; a.title=r[3];
   a.onclick=function(e){ e.preventDefault(); toast(r[3]); };
   var s=document.createElement("small"); s.textContent=r[1]+" · "+dlWhen(r[2]);
   row.appendChild(a); row.appendChild(s); list.appendChild(row);
  });
 }).catch(function(){ list.innerHTML='<div class="hempty">Liste locale indisponible</div>'; });
}

function bkExport(){
 try{
  var payload=JSON.stringify({bm:state.bm,favs:CUSTOM},null,1);
  var c=window.__TAURI__&&window.__TAURI__.core;
  if(!c||!c.invoke){ toast("Export indisponible"); return; }
  c.invoke("export_bookmarks",{json:payload}).then(function(p){ toast(p?"Exporte vers "+p:"Echec de l'export"); }).catch(function(){ toast("Echec de l'export"); });
 }catch(e){ toast("Echec de l'export"); }
}
function bkImport(){
 try{
  var c=window.__TAURI__&&window.__TAURI__.core;
  if(!c||!c.invoke){ toast("Import indisponible"); return; }
  c.invoke("import_bookmarks").then(function(txt){
   if(!txt){ toast("Aucun fichier wafari-signets.json"); return; }
   var d=JSON.parse(txt);
   if(d&&d.bm){ state.bm=d.bm; save(); }
   if(d&&d.favs){ CUSTOM=d.favs; saveFavs(); }
   renderSide(); renderTiles(); toast("Signets importes");
  }).catch(function(){ toast("Fichier illisible"); });
 }catch(e){ toast("Fichier illisible"); }
}

function clearDialog(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Effacer mes données</h3>'+
  '<label class="chk"><input type="checkbox" id="cH" checked><span>Historique</span><b>'+state.hist.length+'</b></label>'+
  '<label class="chk"><input type="checkbox" id="cB"><span>Signets</span><b>'+(state.bm||[]).length+'</b></label>'+
  '<label class="chk"><input type="checkbox" id="cF"><span>Favoris ajoutés</span><b>'+(CUSTOM||[]).length+'</b></label>'+
  '<label class="chk"><input type="checkbox" id="cT"><span>Onglets enregistrés</span><b>—</b></label>'+
  '<label class="chk"><input type="checkbox" id="cS"><span>Réglages (moteur, thème, zoom)</span><b>—</b></label>'+
  '<div class="acts"><button id="dCancel">Annuler</button><button id="dOk" class="pri">Effacer</button></div></div>';
 document.body.appendChild(d);
 d.querySelector("#dCancel").onclick=function(){d.remove()};
 d.onclick=function(ev){if(ev.target===d)d.remove()};
 d.querySelector("#dOk").onclick=function(){
  var picked=[];
  if(d.querySelector("#cH").checked){ state.hist=[]; try{LS.removeItem("nav.hist")}catch(e){} picked.push("historique"); }
  if(d.querySelector("#cB").checked){ state.bm=[]; try{LS.removeItem("nav.bm")}catch(e){} picked.push("signets"); }
  if(d.querySelector("#cF").checked){ CUSTOM.forEach(function(v){ if(v.r && FAVIDDEN.indexOf(v.u)<0) FAVIDDEN.push(v.u) }); saveHidden(); CUSTOM=[]; saveFavs(); picked.push("favoris"); }
  if(d.querySelector("#cT").checked){ try{LS.removeItem("nav.tabs")}catch(e){} picked.push("onglets"); }
  if(d.querySelector("#cS").checked){ try{LS.removeItem("nav.set")}catch(e){} SET.engine="ddg"; SET.theme="auto"; SET.restore=true; ZOOM=1; applyZoom(); applyTheme(); picked.push("réglages"); }
  state.blocked=0; try{ window.__wafari && (window.__wafari.blocked=0); }catch(e){}
  d.remove(); renderSide(); renderTiles(); updateShield(); updateStar();
  toast(picked.length?"Effacé : "+picked.join(", "):"Rien de sélectionné");
 };
}

function addFav(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Ajouter un favori</h3>'+
  '<label class="fld"><span>Nom</span><input id="fName" placeholder="Mon site" spellcheck="false"></label>'+
  '<label class="fld"><span>Adresse</span><input id="fUrl" placeholder="exemple.ch" spellcheck="false"></label>'+
  '<div class="acts"><button id="fCancel">Annuler</button><button id="fOk" class="pri">Ajouter</button></div></div>';
 document.body.appendChild(d);
 var n=d.querySelector("#fName"), u=d.querySelector("#fUrl");
 try{ var ct=tab(); if(ct && /^https?:/i.test(ct.url||"")){ u.value=ct.url; if(ct.title && ct.title!=="Nouvel onglet") n.value=ct.title; } }catch(e){}
 n.focus();
 function ok(){
  var url=(u.value||"").trim(); if(!url) {u.focus();return;}
  if(!/^https?:\/\//i.test(url)) url="https://"+url;
  var name=(n.value||"").trim()||url.replace(/^https?:\/\//,"").split("/")[0];
  addFavEntry(name,url); d.remove();
 }
 d.querySelector("#fOk").onclick=ok;
 d.querySelector("#fCancel").onclick=function(){d.remove()};
 [n,u].forEach(function(el){el.addEventListener("keydown",function(ev){if(ev.key==="Enter")ok();if(ev.key==="Escape")d.remove()})});
 d.onclick=function(ev){if(ev.target===d)d.remove()};
}

function historyView(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet wide"><h3>Historique</h3>'+
  '<input id="hSearch" placeholder="Rechercher dans l\'historique" spellcheck="false">'+
  '<div class="hlist" id="hList"></div>'+
  '<div class="acts"><button id="hClear">Tout effacer</button><button id="sClose" class="pri">Termine</button></div></div>';
 document.body.appendChild(d);
 var list=d.querySelector("#hList"), inp=d.querySelector("#hSearch");
 function paint(){
  var q=(inp.value||"").toLowerCase();
  var rows=state.hist.filter(function(u){return !q||u.toLowerCase().indexOf(q)>=0});
  list.innerHTML="";
  if(!rows.length){ list.innerHTML='<div class="hempty">Aucune visite</div>'; return; }
  rows.forEach(function(u){
   var row=document.createElement("div"); row.className="hrow";
   var a=document.createElement("a"); a.href="#"; a.textContent=u.replace(/^https?:\/\//,""); a.title=u;
   a.onclick=function(e){e.preventDefault();d.remove();go(u)};
   var x=document.createElement("button"); x.textContent="×"; x.title="Retirer";
   x.onclick=function(){state.hist=state.hist.filter(function(v){return v!==u});save();renderSide();paint()};
   row.appendChild(a); row.appendChild(x); list.appendChild(row);
  });
 }
 inp.addEventListener("input",paint); paint(); inp.focus();
 d.querySelector("#hClear").onclick=function(){state.hist=[];save();renderSide();paint()};
 d.querySelector("#sClose").onclick=function(){d.remove()};
 d.onclick=function(ev){if(ev.target===d)d.remove()};
}

function help(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var rows=[["Ctrl+T","Nouvel onglet"],["Ctrl+W","Fermer l'onglet"],["Ctrl+Maj+T","Rouvrir l'onglet ferme"],
  ["Ctrl+Tab / Ctrl+Maj+Tab","Onglet suivant / precedent"],["Ctrl+1 a Ctrl+9","Aller a l'onglet"],
  ["Ctrl+L ou F6","Barre d'adresse"],["Ctrl+D","Ajouter aux signets"],["Ctrl+F","Rechercher dans la page"],["Ctrl+J","Téléchargements"],["Ctrl+R ou F5","Recharger"],
  ["Ctrl+Maj+R","Rechargement complet"],["Ctrl+Maj+N","Navigation privee"],["Ctrl++ / Ctrl+- / Ctrl+0","Zoom de page"],
  ["Alt+Gauche / Alt+Droite","Precedent / suivant"],["Alt+Accueil","Page de depart"],
  ["Ctrl+Maj+Suppr","Effacer mes donnees"],["Ctrl+/","Cette liste"],["Echap","Fermer"]];
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Raccourcis clavier</h3><div class="keys">'+
  rows.map(function(r){return '<div class="krow"><kbd>'+r[0]+'</kbd><span>'+r[1]+'</span></div>'}).join("")+
  '</div><div class="acts"><button id="sClose" class="pri">Termine</button></div></div>';
 document.body.appendChild(d);
 d.querySelector("#sClose").onclick=function(){d.remove()};
 d.onclick=function(ev){if(ev.target===d)d.remove()};
}

function settings(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Reglages</h3>'+
  '<label class="fld"><span>Moteur de recherche</span><select id="sEngine">'+
   '<option value="ddg">DuckDuckGo</option><option value="google">Google</option><option value="bing">Bing</option><option value="start">Startpage</option></select></label>'+
  '<label class="fld"><span>Apparence</span><select id="sTheme">'+
   '<option value="auto">Automatique</option><option value="light">Clair</option><option value="dark">Sombre</option></select></label>'+
  '<div class="fld"><span>Navigation privee</span><button id="sPriv" class="sw"></button></div>'+
  '<div class="fld"><span>Restaurer les onglets</span><button id="sRestore" class="sw"></button></div>'+
  '<div class="fld"><span>Zoom de la page</span><span class="zctl"><button id="zOut">-</button><b id="zVal">100%</b><button id="zIn">+</button></span></div>'+
  '<div class="fld"><span>Raccourcis claviers</span><button id="sKeys" class="sw">Voir</button></div>'+
  '<div class="fld"><span>Signets</span><span class="zctl"><button id="sExport">Exporter</button><button id="sImport">Importer</button></span></div>'+
  '<div class="fld"><span>Protections</span><b id="sShield">0</b></div>'+'<div class="fld"><span>Mots de passe</span><button id="sVault" class="sw">Gerer</button></div>'+
  '<div class="acts"><button id="sClear">Effacer mes donnees</button><button id="sClose" class="pri">Termine</button></div>'+
  '<p class="note">Wafari - glissez la fenetre par la barre du haut.</p>'+'<div class="credits"><b>Cr&eacute;dits</b>'+
   '<p>Wafari est un projet ind&eacute;pendant, non affili&eacute; &agrave; Apple ni &agrave; Safari.</p>'+
   '<p>Interface et code : Gabriel. Moteur de rendu : WebView2 (Microsoft).</p></div></div>';
 document.body.appendChild(d);
 var eS=d.querySelector("#sEngine"), tS=d.querySelector("#sTheme"), pB=d.querySelector("#sPriv");
 eS.value=SET.engine; tS.value=SET.theme;
 function paintPriv(){pB.textContent=state.priv?"Activee":"Desactivee";pB.className="sw"+(state.priv?" on":"")}
 paintPriv();
 d.querySelector("#sShield").textContent=(state.blocked+liveBlocked())+" bloques";
 var sV=d.querySelector("#sVault"); if(sV) sV.onclick=function(){ d.remove(); vaultView("") };
 var xE=d.querySelector("#sExport"), xI=d.querySelector("#sImport");
 if(xE) xE.onclick=bkExport;
 if(xI) xI.onclick=bkImport;
 var rB=d.querySelector("#sRestore"), zV=d.querySelector("#zVal");
 function paintRestore(){rB.textContent=(SET.restore!==false)?"Activee":"Desactivee";rB.className="sw"+((SET.restore!==false)?" on":"")}
 function paintZoom(){zV.textContent=Math.round(ZOOM*100)+"%"}
 paintRestore(); paintZoom();
 rB.onclick=function(){SET.restore=(SET.restore===false);saveSet();paintRestore()};
 d.querySelector("#zOut").onclick=function(){setZoom(ZOOM-0.1);paintZoom()};
 d.querySelector("#zIn").onclick=function(){setZoom(ZOOM+0.1);paintZoom()};
 d.querySelector("#sKeys").onclick=function(){d.remove();help()};
 eS.onchange=function(){SET.engine=eS.value;saveSet()};
 tS.onchange=function(){SET.theme=tS.value;saveSet();applyTheme()};
 pB.onclick=function(){setPriv(!state.priv);paintPriv();};
 d.querySelector("#sClear").onclick=function(){d.remove();clearDialog()};
 d.querySelector("#sClose").onclick=function(){d.remove()};
 d.onclick=function(ev){if(ev.target===d)d.remove()};
}
startClock();
try{
 var _map={back:"back",fwd:"fwd",sideBtn:"side",star:"star",reader:"reader",dl:"dl",menu:"more",reloadBtn:"reload",newtab:"plus",ovBtn:"tabs",share:"share",bgbtn:"more",find:"search"};
 for(var _k in _map){ var _e=document.getElementById(_k); if(_e) _e.innerHTML=ico(_map[_k]); }
 var _lk=document.getElementById("lock"); if(_lk) _lk.innerHTML=ico("lock");
 var _pico=document.getElementById("pico"); if(_pico) _pico.innerHTML=ico("shield");
 var _sh=document.getElementById("shield"); if(_sh) _sh.innerHTML=ico("shield")+"<b>0</b>";
 var _sb=document.getElementById("share"); if(_sb) _sb.onclick=sharePage;
 var _bb=document.getElementById("bgbtn"); if(_bb) _bb.onclick=bgSheet;
 var _pg=document.getElementById("pag"); if(_pg) _pg.onclick=pageMenu;
 var _rd=document.getElementById("reader"); if(_rd) _rd.onclick=readerOpen;
 var _fn=document.getElementById("find"); if(_fn) _fn.onclick=palOpen;
 applyWall();
}catch(e){}
try{var _rl=document.getElementById("reloadBtn"); if(_rl) _rl.onclick=reload;}catch(e){}
try{var _ob=document.getElementById("ovBtn"); if(_ob) _ob.onclick=overview; var _ov=document.getElementById("ov"); if(_ov) _ov.onclick=function(e){ if(e.target.id==="ov") closeOv(); };}catch(e){}
addEventListener("keydown",function(e){ if(e.key==="Escape") closeOv(); if(e.ctrlKey&&e.shiftKey&&(e.key==="O"||e.key==="o")){ e.preventDefault(); overview(); }
 if((e.ctrlKey||e.metaKey)&&(e.key==="k"||e.key==="K")){ e.preventDefault(); palOpen(); }
 if((e.ctrlKey||e.metaKey)&&(e.key==="f"||e.key==="F")){ e.preventDefault(); openFind(); }
 if((e.ctrlKey||e.metaKey)&&e.shiftKey&&(e.key==="e"||e.key==="E")){ e.preventDefault(); vaultView(""); }
 if(e.key==="Escape") palClose(); });
function paintChrome(){
 var m={back:"back",fwd:"fwd",sideBtn:"side",find:"search",share:"share",reader:"reader",reloadBtn:"reload",newtab:"plus",ovBtn:"tabs",pag:null};
 for(var k in m){ if(!m[k]) continue; var el=document.getElementById(k); if(el) el.innerHTML=ico(m[k]); }
 var lk=document.getElementById("lock"); if(lk) lk.innerHTML=ico("lock");
 var st=document.getElementById("star"); if(st&&!st.querySelector("svg")) st.innerHTML=ico("star");
 updateShield();
}
paintChrome();
applyZoom();
applyTheme();

/* ---- favoris : liste unique, tenue par le depot ---- */
var FAVSRC="https://raw.githubusercontent.com/Gmo657/wafari/main/favoris.json";
function favSync(done){
 if(SET && SET.favsync===false){ if(done) done(); return; }
 var fin=function(){ if(done){ var f=done; done=null; f(); } };
 try{
  fetch(FAVSRC+"?v="+Math.floor(Date.now()/60000)).then(function(r){ return r.json(); }).then(function(data){
   var list=(data && data.favorites) || [];
   if(!Array.isArray(list)){ fin(); return; }
   var keep={}, added=0;
   list.forEach(function(f){
    if(!f || typeof f.url!=="string" || !/^https?:\/\//i.test(f.url)) return;
    keep[f.url]=1;
    if(FAVIDDEN.indexOf(f.url)>=0) return;
    var ex=null, k;
    for(k=0;k<CUSTOM.length;k++){ if(CUSTOM[k].u===f.url){ ex=CUSTOM[k]; break; } }
    if(ex){ ex.n=f.name||ex.n; ex.r=1; }
    else { CUSTOM.push({n:f.name||f.url.replace(/^https?:\/\//,""),u:f.url,r:1}); added++; }
   });
   var changed=added>0;
   CUSTOM=CUSTOM.filter(function(v){ if(v.r && !keep[v.u]){ changed=true; return false } return true });
   if(changed){ saveFavs(); renderTiles(); renderSide(); }
   fin();
  }).catch(fin);
 }catch(e){ fin(); }
}
function favManager(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Favoris</h3><div class="fave" id="fList"></div>'+
  '<p class="note">La liste du depot (favoris.json) arrive toute seule au demarrage.</p>'+
  '<div class="acts"><button id="mAdd" class="pri">Ajouter</button><button id="mClose">Termine</button></div></div>';
 document.body.appendChild(d);
 var list=d.querySelector("#fList");
 function paint(){
  list.innerHTML="";
  if(!CUSTOM.length){ list.innerHTML='<div class="favempty">Aucun favori</div>'; return; }
  CUSTOM.forEach(function(x,i){
   var row=document.createElement("div"); row.className="favrow";
   var t=document.createElement("div"); t.className="fn";
   var b=document.createElement("b"); b.textContent=x.n;
   var s=document.createElement("small"); s.textContent=x.u.replace(/^https?:\/\//,"");
   t.appendChild(b); t.appendChild(s);
   var up=document.createElement("button"); up.textContent="\u2191"; up.title="Monter";
   up.onclick=function(){ if(i>0){ var e=CUSTOM.splice(i,1)[0]; CUSTOM.splice(i-1,0,e); saveFavs(); paint(); renderTiles(); renderSide(); } };
   var dn=document.createElement("button"); dn.textContent="\u2193"; dn.title="Descendre";
   dn.onclick=function(){ if(i<CUSTOM.length-1){ var e=CUSTOM.splice(i,1)[0]; CUSTOM.splice(i+1,0,e); saveFavs(); paint(); renderTiles(); renderSide(); } };
   var rm=document.createElement("button"); rm.className="rm"; rm.textContent="\u00d7"; rm.title="Retirer";
   rm.onclick=function(){ removeFav(x.u); paint(); };
   row.appendChild(t); row.appendChild(up); row.appendChild(dn); row.appendChild(rm);
   list.appendChild(row);
  });
 }
 paint();
 d.querySelector("#mAdd").onclick=function(){ d.remove(); addFav(); };
 d.querySelector("#mClose").onclick=function(){ d.remove(); };
 d.onclick=function(ev){ if(ev.target===d) d.remove(); };
}
try{ ["manageFavs","manageFavs2"].forEach(function(id){ var b=document.getElementById(id); if(b) b.onclick=favManager; }); }catch(e){}
try{ renderTiles(); renderSide(); }catch(e){}
setTimeout(function(){ favSync(); }, 900);

/* ---- barre unique : lecture et telechargements dans le menu de page ---- */
(function(){
 var basePageMenu=pageMenu;
 pageMenu=function(){
  var was=document.getElementById("pmenu");
  basePageMenu.apply(null,arguments);
  if(was) return;
  var m=document.getElementById("pmenu"); if(!m) return;
  var r=document.createElement("button"); r.className="mi"; r.textContent="Mode lecture";
  r.onclick=function(){ m.remove(); readerOpen(); };
  var d=document.createElement("button"); d.className="mi"; d.textContent="Téléchargements";
  d.onclick=function(){ m.remove(); downloads(); };
  var anchor=m.querySelector("#msite");
  if(anchor){ m.insertBefore(r,anchor); m.insertBefore(d,anchor); } else { m.appendChild(r); m.appendChild(d); }
 };
})();

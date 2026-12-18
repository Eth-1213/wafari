/* Dispositions et valeurs par défaut calquées sur Safari (macOS). Chargé après app.js. */
var LAYOUTS=[["separate","Séparée"],["compact","Compacte"],["vertical","Verticale"]];
var START_SECTIONS=[["favs","Favoris"],["priv","Rapport de confidentialité"],["reading","Liste de lecture"],["recent","Onglets fermés récemment"]];
var HIST_DAYS=[[1,"après un jour"],[7,"après une semaine"],[14,"après deux semaines"],[31,"après un mois"],[365,"après un an"],[0,"manuellement"]];

function setOption(key,value){ SET[key]=value; saveSet(); show(); }

/* appelé à la fin de show() */
function safariSync(){
 var t=tab(), b=document.body, layout=SET.layout||"separate";
 b.dataset.layout=layout;
 b.classList.toggle("multi",state.tabs.length>1);
 b.classList.toggle("onstart",!t.url);
 b.classList.toggle("blankpage",!t.url&&!!t.blank);
 b.classList.toggle("nohistory",!t.canBack&&!t.canFwd);
 b.classList.toggle("favbar-on",!!SET.favbar);
 var u=document.getElementById("url");
 if(document.activeElement!==u) u.value=shownAddress(t.url);
 renderFavbar(); renderRecent(); renderStartRead(); renderPrivacy(); paintSections(); paintToolbar();
 document.getElementById("privIntro").hidden=!t.priv;
 document.getElementById("welcome").hidden=!!SET.welcomed||!!t.priv;
 if(t.priv) document.querySelector('[data-sect="recent"]').hidden=document.querySelector('[data-sect="reading"]').hidden=true;
}
function shownAddress(url){ return (!url||SET.fullurl) ? (url||"") : hostName(url); }

function renderFavbar(){
 var bar=document.getElementById("favbar"); bar.innerHTML="";
 CUSTOM.forEach(function(x){
  var a=document.createElement("a"); a.href="#"; a.textContent=x.n; a.title=x.u;
  a.onclick=function(e){ e.preventDefault(); go(x.u); };
  bar.appendChild(a);
 });
}
function card(x){
 var a=document.createElement("a"); a.href="#"; a.className="rcard";
 a.innerHTML="<i></i><b></b><small></small>";
 a.querySelector("i").textContent=(hostName(x.url)[0]||"?").toUpperCase();
 a.querySelector("b").textContent=x.title||hostName(x.url);
 a.querySelector("small").textContent=hostName(x.url);
 a.onclick=function(e){ e.preventDefault(); go(x.url); };
 return a;
}
function renderRecent(){
 var g=document.getElementById("recent"); g.innerHTML="";
 CLOSED.slice(-4).reverse().forEach(function(x){ g.appendChild(card(x)); });
 if(!CLOSED.length) g.innerHTML='<p class="empty">Les onglets récemment fermés apparaîtront ici.</p>';
 document.getElementById("clearClosed").hidden=!CLOSED.length;
}
function renderStartRead(){
 var g=document.getElementById("startread"); g.innerHTML="";
 (state.rl||[]).slice(0,4).forEach(function(x){ g.appendChild(card({url:x.u,title:x.t})); });
}
function renderPrivacy(){
 var n=state.blocked+liveBlocked(), c=state.clean||0;
 document.getElementById("ptitle").textContent=n?"Wafari a empêché des traqueurs d’établir votre profil.":"Wafari n’a rencontré aucun traqueur pendant cette session.";
 document.getElementById("pcount").textContent=n+(n>1?" requêtes bloquées":" requête bloquée")+" pendant cette session";
 document.getElementById("privline").textContent=c?c+(c>1?" paramètres de suivi retirés":" paramètre de suivi retiré"):"";
}
function paintSections(){
 var off=SET.hide||{};
 START_SECTIONS.forEach(function(s){
  var el=document.querySelector('[data-sect="'+s[0]+'"]');
  el.hidden=!!off[s[0]] || (s[0]==="reading"&&!(state.rl||[]).length);
 });
 document.getElementById("start").classList.toggle("nowall",!!off.wall);
}

/* petit menu flottant : mêmes règles que le menu de page (masque la WebView) */
function popMenu(anchor,items){
 var old=document.getElementById("pmenu"); if(old){ old.remove(); syncSite(); return; }
 var d=document.createElement("div"); d.id="pmenu"; d.className="pmenu";
 items.forEach(function(it){
  if(!it){ d.appendChild(document.createElement("hr")); return; }
  var b=document.createElement("button"); b.className="mi";
  b.textContent=(it[1]?"✓ ":"  ")+it[0];
  b.onclick=function(){ d.remove(); it[2](); syncSite(); };
  d.appendChild(b);
 });
 document.body.appendChild(d);
 var r=anchor.getBoundingClientRect(), box=d.getBoundingClientRect();
 d.style.left=Math.round(Math.max(8,Math.min(r.left,innerWidth-box.width-8)))+"px";
 d.style.top=Math.round(Math.max(8,Math.min(r.bottom+6,innerHeight-box.height-8)))+"px";
 syncSite();
 setTimeout(function(){ document.addEventListener("mousedown",function h(ev){
  if(!d.contains(ev.target)){ d.remove(); document.removeEventListener("mousedown",h); syncSite(); } }); },0);
}
/* groupes d'onglets */
var GROUPS=readJSON("nav.groups",[]), GROUP=-1, HOME={};
var baseSaveTabs=saveTabs;
function savedTab(t){ return {title:t.title,url:t.url,pin:!!t.pin}; }
function saveGroups(){
 try{ LS.setItem("nav.groups",JSON.stringify(GROUPS.map(function(g){ return {name:g.name,tabs:g.tabs||[]}; }))); }catch(e){}
}
saveTabs=function(){
 if(GROUP<0) return baseSaveTabs();
 GROUPS[GROUP].tabs=state.tabs.filter(function(t){ return t.url&&!t.priv; }).map(savedTab);
 saveGroups();
};
function leaveGroup(){
 var cur=GROUP<0?HOME:GROUPS[GROUP];
 saveTabs(); state.tabs.forEach(dropSite); cur.live=state.tabs; cur.i=state.i;
}
function enterGroup(k){
 GROUP=k; var g=k<0?HOME:GROUPS[k];
 state.tabs=g.live||(g.tabs||[]).map(function(x){ return {title:x.title,url:x.url,pin:x.pin,siteId:newSiteId()}; });
 if(!state.tabs.length) state.tabs=[blankTab(false)];
 state.i=Math.max(0,Math.min(g.i||0,state.tabs.length-1));
 show(); saveTabs();
}
function switchGroup(k){ if(k===GROUP) return; leaveGroup(); enterGroup(k); }
function newGroup(){
 var n=GROUPS.length+1; leaveGroup();
 GROUPS.push({name:n>1?"Sans titre "+n:"Sans titre",tabs:[]}); saveGroups(); enterGroup(GROUPS.length-1);
}
function deleteGroup(){
 if(GROUP<0) return;
 state.tabs.forEach(dropSite); GROUPS.splice(GROUP,1); saveGroups(); enterGroup(-1);
}
function renameGroup(){
 var g=GROUPS[GROUP]; if(!g) return;
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Renommer le groupe d’onglets</h3><input id="gname"><div class="acts"><button>Annuler</button><button class="pri">OK</button></div></div>';
 document.body.appendChild(d);
 var inp=d.querySelector("#gname"), b=d.querySelectorAll("button");
 inp.value=g.name; inp.focus(); inp.select();
 function close(){ d.remove(); syncSite(); }
 function ok(){ g.name=inp.value.trim()||g.name; saveGroups(); close(); }
 b[0].onclick=close; b[1].onclick=ok; inp.onkeydown=function(e){ if(e.key==="Enter") ok(); if(e.key==="Escape") close(); };
 syncSite();
}
function viewMenu(anchor){
 var first=GROUP<0?state.tabs:(HOME.live||[]);
 var label=first.length>1?first.length+" onglets":(first[0]&&first[0].url?first[0].title:"Page de démarrage");
 var items=[[label,GROUP<0,function(){ switchGroup(-1); }]];
 GROUPS.forEach(function(g,k){ items.push([g.name,GROUP===k,function(){ switchGroup(k); }]); });
 items.push(null,["Nouveau groupe d’onglets vide",false,newGroup]);
 if(GROUP>=0) items.push(["Renommer le groupe…",false,renameGroup],["Supprimer le groupe d’onglets",false,deleteGroup]);
 popMenu(anchor,items);
}
function toggleSide(){ document.getElementById("side").classList.toggle("open"); }
function startMenu(anchor){
 var off=SET.hide||{};
 var items=START_SECTIONS.map(function(s){ return [s[1],!off[s[0]],function(){
  var h=SET.hide||{}; h[s[0]]=!h[s[0]]; setOption("hide",h); }]; });
 items.push(null,["Image d’arrière-plan",!off.wall,function(){ var h=SET.hide||{}; h.wall=!h.wall; setOption("hide",h); }],["Arrière-plan…",false,bgSheet],["Gérer les favoris…",false,favManager],["Ajouter un favori…",false,addFav]);
 popMenu(anchor,items);
}

/* Historique et Signets : un tableau plein cadre sous la barre d'outils */
function libraryView(title,action,rows){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet"; d.className="lib";
 d.innerHTML='<header><h2></h2><button class="act"></button><input placeholder="Rechercher" spellcheck="false"><button class="done">Terminé</button></header>'+
  '<div class="thead"><span>Site web</span><span>Adresse</span></div><div class="tbody"></div>';
 d.querySelector("h2").textContent=title;
 var act=d.querySelector(".act"), inp=d.querySelector("input"), body=d.querySelector(".tbody");
 function close(){ d.remove(); syncSite(); }
 function paint(){
  var q=inp.value.trim().toLowerCase(); body.innerHTML="";
  rows().forEach(function(r){
   if(q&&(r.name+" "+r.url).toLowerCase().indexOf(q)<0) return;
   var el=document.createElement("div"); el.className="tr"+(r.child?" child":"");
   var a=document.createElement("span"), b=document.createElement("span");
   a.textContent=r.name; b.textContent=r.info||r.url; el.appendChild(a); el.appendChild(b);
   el.onclick=function(){ if(r.toggle){ r.toggle(); paint(); } else { close(); go(r.url); } };
   if(r.remove){ var x=document.createElement("button"); x.textContent="×"; x.title="Retirer";
    x.onclick=function(e){ e.stopPropagation(); r.remove(); save(); renderSide(); paint(); }; el.appendChild(x); }
   body.appendChild(el);
  });
 }
 act.textContent=action[0]; act.disabled=!action[1]; act.onclick=function(){ close(); if(action[1]) action[1](); };
 d.querySelector(".done").onclick=close;
 d.onkeydown=function(e){ if(e.key==="Escape") close(); };
 inp.oninput=paint; document.body.appendChild(d); paint(); inp.focus(); syncSite();
}
function historyView(){
 libraryView("Historique",["Effacer l’historique…",state.hist.length?clearDialog:null],function(){
  return state.hist.map(function(u){ return {name:hostName(u),url:u,remove:function(){ state.hist=state.hist.filter(function(v){ return v!==u; }); }}; });
 });
}
var FAVS_OPEN=false;
function bookmarksView(){
 libraryView("Signets",["Gérer les favoris…",favManager],function(){
  var n=CUSTOM.length;
  var out=[{name:(FAVS_OPEN?"▾ ":"▸ ")+"☆ Favoris",url:"",info:n+(n>1?" éléments":" élément"),toggle:function(){ FAVS_OPEN=!FAVS_OPEN; }}];
  if(FAVS_OPEN) CUSTOM.forEach(function(x){ out.push({name:x.n,url:x.u,child:true}); });
  state.bm.forEach(function(x){ out.push({name:x.t,url:x.u,remove:function(){ state.bm=state.bm.filter(function(v){ return v!==x; }); }}); });
  return out;
 });
}

/* barre d'outils personnalisable */
var TB_ITEMS=[
 ["side","Barre latérale",true,"#sideBtn"],["nav","Précédent/Suivant",true,".bar .nav"],
 ["home","Accueil",false,"M4 11 12 4l8 7v9h-5v-6H9v6H4z",function(){ if(SET.home) go(SET.home); }],
 ["history","Historique",false,"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2",historyView],
 ["bookmarks","Signets",false,"m12 4 2.4 5 5.6.7-4 3.9 1 5.4-5-2.7-5 2.7 1-5.4-4-3.9 5.6-.7z",bookmarksView],
 ["downloads","Téléchargements",false,"M12 4v11m-5-4 5 5 5-5M5 20h14",function(){ downloads(); }],
 ["zoom","Réduire/agrandir",false,"M3 18 8 6l5 12M5 14h6M15 18l3-7 3 7m-5-2h4",function(b){ popMenu(b,[["Agrandir",false,function(){ setZoom(ZOOM+0.1); }],["Taille réelle",false,function(){ setZoom(1); }],["Réduire",false,function(){ setZoom(ZOOM-0.1); }]]); }],
 ["vault","Mots de passe",true,"M10 15a4 4 0 1 1-8 0 4 4 0 0 1 8 0zm-1.5-2.5L20 4m-3 3 2.6 2.6M14 10l2.2 2.2",function(){ vaultView(""); }],
 ["report","Rapport de confidentialité",false,"M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM12 3v18",function(){ panel(); }],
 ["share","Partager",true,"#share"],["newtab","Nouvel onglet",true,"#newtab"],["overview","Aperçu des onglets",true,"#ovBtn"]];
function tbOn(it){ var v=(SET.tb||{})[it[0]]; return v===undefined?it[2]:v; }
function paintToolbar(){
 var end=document.querySelector(".tb-end");
 TB_ITEMS.forEach(function(it){
  if(!it[4]){ var el=document.querySelector(it[3]); if(el) el.classList.toggle("tb-off",!tbOn(it)); return; }
  var b=document.getElementById("tb-"+it[0]);
  if(!b){ b=document.createElement("button"); b.className="i"; b.id="tb-"+it[0]; b.title=it[1];
   b.innerHTML='<svg viewBox="0 0 24 24"><path d="'+it[3]+'"/></svg>'; b.onclick=function(){ it[4](b); }; end.insertBefore(b,document.getElementById("share")); }
  b.classList.toggle("tb-off",!tbOn(it));
 });
}
function customizeToolbar(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet wide"><h3>Cliquez sur un élément pour l’ajouter à la barre d’outils ou le retirer.</h3><div class="tbgrid"></div><div class="acts"><button>Ensemble par défaut</button><button class="pri">Terminé</button></div></div>';
 document.body.appendChild(d);
 var g=d.querySelector(".tbgrid"), b=d.querySelectorAll(".acts button");
 function paint(){
  g.innerHTML="";
  TB_ITEMS.forEach(function(it){
   var x=document.createElement("button"); x.textContent=it[1]; x.className=tbOn(it)?"on":"";
   x.onclick=function(){ var v=SET.tb||{}; v[it[0]]=!tbOn(it); setOption("tb",v); paintToolbar(); paint(); };
   g.appendChild(x);
  });
 }
 b[0].onclick=function(){ setOption("tb",{}); paintToolbar(); paint(); };
 b[1].onclick=function(){ d.remove(); syncSite(); };
 paint(); syncSite();
}

/* Sites web : réglages retenus site par site */
function siteRows(pane){
 var lists=[["Zoom de la page",SITEZOOM,saveSiteZoom,function(v){ return Math.round(v*100)+" %"; }],
  ["Mode sombre forcé",DARK,saveDark,function(){ return "Activé"; }],
  ["Bloqueur désactivé",SHIELDOFF,function(){ try{ LS.setItem("nav.shieldoff",JSON.stringify(SHIELDOFF)); }catch(e){} pushShield(); },function(){ return "Autorisé"; }]];
 lists.forEach(function(l){
  var h=document.createElement("b"); h.className="shead"; h.textContent=l[0]; pane.appendChild(h);
  var keys=Object.keys(l[1]).filter(function(k){ return l[1][k]; });
  if(!keys.length){ var p=document.createElement("p"); p.className="snone"; p.textContent="Aucun site web configuré"; pane.appendChild(p); return; }
  keys.forEach(function(k){
   var r=document.createElement("div"); r.className="fld"; var s=document.createElement("span"); s.textContent=k+" — "+l[3](l[1][k]);
   var x=document.createElement("button"); x.className="sw"; x.textContent="Supprimer";
   x.onclick=function(){ delete l[1][k]; l[2](); applySiteZoom(); pane.innerHTML=""; siteRows(pane); };
   r.appendChild(s); r.appendChild(x); pane.appendChild(r);
  });
 });
}

/* Réglages, rangés comme ceux de Safari */
var SPANE="general";
function settings(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet wide"><nav class="stabs"></nav><div class="spane"></div><div class="acts"><button class="pri">Terminé</button></div></div>';
 document.body.appendChild(d);
 var nav=d.querySelector(".stabs"), pane=d.querySelector(".spane");
 function row(label,control){
  var r=document.createElement("div"); r.className="fld";
  var s=document.createElement("span"); s.textContent=label; r.appendChild(s); r.appendChild(control); pane.appendChild(r);
 }
 function select(label,options,value,change){
  var e=document.createElement("select");
  options.forEach(function(o){ var x=document.createElement("option"); x.value=o[0]; x.textContent=o[1]; e.appendChild(x); });
  e.value=value; e.onchange=function(){ change(e.value); }; row(label,e);
 }
 function check(label,value,change){
  var e=document.createElement("input"); e.type="checkbox"; e.checked=value; e.onchange=function(){ change(e.checked); }; row(label,e);
 }
 function button(label,text,click){
  var e=document.createElement("button"); e.className="sw"; e.textContent=text; e.onclick=function(){ click(e); }; row(label,e);
 }
 var panes={
  general:["Général",function(){
   select("Au démarrage, Wafari ouvre",[["1","les onglets de la dernière session"],["0","une nouvelle fenêtre"]],SET.restore===false?"0":"1",function(v){ setOption("restore",v==="1"); });
   select("Les nouveaux onglets ouvrent",[["start","la page de démarrage"],["home","la page d’accueil"],["blank","une page vide"]],SET.newtab||"start",function(v){ setOption("newtab",v); });
   var home=document.createElement("input"); home.placeholder="https://"; home.value=SET.home||"";
   home.onchange=function(){ setOption("home",home.value.trim()); }; row("Page d’accueil",home);
   button("","Utiliser la page active",function(){ if(tab().url){ setOption("home",tab().url); open("general"); } });
   select("Supprimer les éléments de l’historique",HIST_DAYS,String(SET.histdays===undefined?365:SET.histdays),function(v){ setOption("histdays",Number(v)); pruneHistory(); renderSide(); });
   select("Apparence",[["auto","Automatique"],["light","Clair"],["dark","Sombre"]],SET.theme,function(v){ setOption("theme",v); applyTheme(); });
  }],
  tabs:["Onglets",function(){
   select("Disposition des onglets",LAYOUTS,SET.layout||"separate",function(v){ setOption("layout",v); });
   check("Ctrl + 1 à 9 pour changer d’onglet",SET.numkeys!==false,function(v){ setOption("numkeys",v); });
  }],
  search:["Recherche",function(){
   select("Moteur de recherche",[["google","Google"],["bing","Bing"],["ddg","DuckDuckGo"],["start","Startpage"]],SET.engine,function(v){ setOption("engine",v); });
  }],
  privacy:["Confidentialité",function(){
   check("Bloquer les traqueurs et les publicités",SET.shield!==false,function(v){ setOption("shield",v); pushShield(); });
   var lst=document.createElement("span"); lst.textContent="…"; row("Listes de filtres",lst);
   function paintLists(st){ lst.textContent=st&&st.rules?st.rules.toLocaleString("fr-CH")+" règles, du "+new Date(st.updated*1000).toLocaleDateString("fr-CH"):"pas encore téléchargées (liste réduite active)"; }
   nativeInvoke("filters_status").then(paintLists).catch(function(){ lst.textContent="indisponibles"; });
   button("","Mettre à jour les listes",function(b){
    b.disabled=true; b.textContent="Téléchargement…";
    nativeInvoke("update_filters").then(function(st){ paintLists(st); toast("Listes à jour"); }).catch(function(){ toast("Mise à jour impossible"); }).then(function(){ b.disabled=false; b.textContent="Mettre à jour les listes"; });
   });
   button("Navigation privée","Nouvel onglet privé",function(){ d.remove(); setPriv(true); });
   button("Mots de passe","Gérer…",function(){ d.remove(); vaultView(""); });
   button("Données de navigation","Effacer…",function(){ d.remove(); clearDialog(); });
  }],
  sites:["Sites web",function(){ siteRows(pane); }],
  advanced:["Avancées",function(){
   check("Afficher l’adresse complète du site web",!!SET.fullurl,function(v){ setOption("fullurl",v); });
   check("Afficher la barre des favoris",!!SET.favbar,function(v){ setOption("favbar",v); });
   select("Zoom de la page",[0.5,0.8,0.9,1,1.1,1.2,1.5,2].map(function(z){ return [String(z),Math.round(z*100)+" %"]; }),String(ZOOM),function(v){ setZoom(Number(v)); });
   button("Barre d’outils","Personnaliser…",function(){ d.remove(); customizeToolbar(); });
   button("Exporter les signets","Exporter",bkExport);
   button("Importer des signets","Importer",bkImport);
   button("Raccourcis clavier","Voir",function(){ d.remove(); help(); });
   if(window.wafariMaj){
    var ver=document.createElement("span"); ver.textContent="…"; row("Version de Wafari",ver);
    window.wafariMaj.version().then(function(v){ ver.textContent=v||"version de test"; });
    button("Mises à jour","Rechercher",function(){ d.remove(); window.wafariMaj.cherche(); });
   }
   var c=document.createElement("div"); c.className="credits";
   c.innerHTML="<b>Crédits</b><p>Wafari est un projet indépendant, non affilié à Apple ni à Safari.</p><p>Interface et code : Gabriel et Ethan. Moteur de rendu : WebView2 (Microsoft).</p>";
   pane.appendChild(c);
  }]
 };
 function open(key){
  SPANE=key; pane.innerHTML="";
  Array.prototype.forEach.call(nav.children,function(b){ b.classList.toggle("on",b.dataset.p===key); });
  panes[key][1]();
 }
 Object.keys(panes).forEach(function(k){
  var b=document.createElement("button"); b.textContent=panes[k][0]; b.dataset.p=k; b.onclick=function(){ open(k); }; nav.appendChild(b);
 });
 open(SPANE);
 d.querySelector(".pri").onclick=function(){ d.remove(); syncSite(); };
 d.onclick=function(ev){ if(ev.target===d){ d.remove(); syncSite(); } };
 syncSite();
}

document.getElementById("menu").onclick=settings;
document.getElementById("sideMenu").onclick=function(){ viewMenu(this); };
document.getElementById("editStart").onclick=function(){ startMenu(this); };
document.getElementById("sideMenu").innerHTML='<svg viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg>';
document.getElementById("reloadBtn").onclick=function(){
 if(document.body.classList.contains("loading")){ siteAction("stop"); tab().loading=false; progStop(); renderTabs(); } else reload();
};
document.getElementById("welcomeX").onclick=function(){ setOption("welcomed",true); };
document.getElementById("welcomeGo").onclick=function(e){ e.stopPropagation(); startMenu(document.getElementById("editStart")); };
document.querySelector(".bar").addEventListener("contextmenu",function(e){
 if(e.target.closest(".tab,input")) return;
 e.preventDefault();
 var x=e.clientX, y=e.clientY;
 popMenu({getBoundingClientRect:function(){ return {left:x,bottom:y}; }},
  [["Barre des favoris",!!SET.favbar,function(){ setOption("favbar",!SET.favbar); }],["Personnaliser la barre d’outils…",false,customizeToolbar]]);
});
document.addEventListener("keydown",function(e){
 if((e.ctrlKey||e.metaKey)&&e.altKey&&(e.code==="KeyB")){ e.preventDefault(); e.stopImmediatePropagation(); bookmarksView(); }
},true);
document.getElementById("clearClosed").onclick=function(){ CLOSED.length=0; show(); };
(function(){
 var u=document.getElementById("url");
 u.addEventListener("focus",function(){ u.value=tab().url||""; u.select(); });
 u.addEventListener("blur",function(){ setTimeout(function(){ if(document.activeElement!==u) u.value=shownAddress(tab().url); },150); });
})();
document.addEventListener("keydown",function(e){
 if(!(e.ctrlKey||e.metaKey)||!e.shiftKey) return;
 var k=(e.key||"").toLowerCase();
 if(k==="b"){ e.preventDefault(); setOption("favbar",!SET.favbar); }
 if(k==="l"){ e.preventDefault(); e.stopImmediatePropagation(); toggleSide(); }
},true);
pruneHistory();
show();

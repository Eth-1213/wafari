/* Finitions : suggestions, onglets et raccourcis. Chargé en dernier. */

/* suggestions d'adresse, rangées comme dans Safari : meilleur résultat, recherche, signets et historique */
var ENGINE_NAMES={google:"Google",bing:"Bing",ddg:"DuckDuckGo",start:"Startpage"};
/* texte fantôme après la saisie : « — Rechercher dans Google » */
function paintGhost(suffix){
 var g=document.getElementById("ghost"), inp=document.getElementById("url");
 if(!g) return;
 if(!suffix||document.activeElement!==inp||inp.scrollWidth>inp.clientWidth){ g.classList.remove("on"); return; }
 var cs=getComputedStyle(inp);
 g.style.font=cs.font; g.style.left=inp.offsetLeft+"px";
 g.firstChild.textContent=inp.value; g.lastChild.textContent=suffix; g.classList.add("on");
}
var TYPED="", DELETING=false, baseSuggRender=suggRender;
function bareUrl(u){ return u.replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,""); }
suggRender=function(){
 var box=document.getElementById("sugg"), inp=document.getElementById("url");
 if(!box||!inp) return;
 var q=inp.value; TYPED=q; box.innerHTML=""; SUGGI=0;
 if(!q.trim()||document.activeElement!==inp){ box.classList.remove("on"); return; }
 var items=suggList(q), low=q.trim().toLowerCase();
 var top=null;
 for(var i=0;i<items.length;i++){
  var b=bareUrl(items[i].u).toLowerCase();
  if(b.indexOf(low)===0||items[i].n.toLowerCase().indexOf(low)===0){ top=items[i]; break; }
 }
 function head(text){ var h=document.createElement("h6"); h.textContent=text; box.appendChild(h); }
 function row(icon,name,detail,value){
  var d=document.createElement("div"); d.className="sg"+(detail?" two":""); d.dataset.u=value;
  d.innerHTML='<i>'+ico(icon)+'</i><span class="t"><b></b><small></small></span>';
  d.querySelector("b").textContent=name; d.querySelector("small").textContent=detail;
  d.onmousedown=function(ev){ ev.preventDefault(); box.classList.remove("on"); inp.blur(); go(value); };
  d.onmouseenter=function(){ suggPick(Array.prototype.indexOf.call(box.querySelectorAll(".sg"),d)); };
  box.appendChild(d); return d;
 }
 var eng=ENGINE_NAMES[SET.engine]||"Google";
 if(top) row("globe",top.n,bareUrl(top.u),top.u);
 head("Suggestions "+eng);
 row("search",q,"",q);
 var rest=items.filter(function(x){ return x!==top; }).slice(0,5);
 if(rest.length){ head("Signets et historique"); rest.forEach(function(x){ row(isBm(x.u)>=0?"book":"clock",x.n,bareUrl(x.u),x.u); }); }
 box.classList.add("on"); suggPick(0);
 /* complétion dans le champ : la partie proposée reste sélectionnée, taper l'écrase */
 var suffix=" — Rechercher dans "+eng;
 if(top){
  suffix=" — "+top.n;
  if(!DELETING&&inp.selectionStart===q.length){
   var full=bareUrl(top.u);
   if(full.toLowerCase().indexOf(q.toLowerCase())===0&&full.length>q.length){
    inp.value=q+full.slice(q.length); inp.setSelectionRange(q.length,inp.value.length);
   }
  }
 }
 paintGhost(suffix);
};
(function(){
 var u=document.getElementById("url");
 u.removeEventListener("input",baseSuggRender);
 u.addEventListener("input",function(e){ DELETING=/^delete/.test(e.inputType||""); suggRender(); paintAddr(); });
})();

/* une liste restée ouverte masquerait la page native */
var baseSync=safariSync;
safariSync=function(){
 baseSync();
 if(document.activeElement!==document.getElementById("url")) document.getElementById("sugg").classList.remove("on");
};

/* la liste suit le champ d'adresse, sans jamais sortir de la fenêtre */
function placeSugg(){
 var box=document.getElementById("sugg"), a=document.querySelector(".addr").getBoundingClientRect();
 var w=Math.min(Math.max(a.width*1.28,380),innerWidth-16);
 box.style.width=w+"px";
 box.style.left=Math.round(Math.max(8,Math.min(a.left+a.width/2-w/2,innerWidth-w-8)))+"px";
 box.style.top=Math.round(a.bottom+6)+"px";
}
var sectioned=suggRender;
suggRender=function(){ sectioned(); if(document.getElementById("sugg").classList.contains("on")) placeSugg(); };
addEventListener("resize",function(){ if(document.getElementById("sugg").classList.contains("on")) placeSugg(); });

/* onglets : épinglés à gauche, glisser pour réordonner, clic molette pour fermer */
function pinnedFirst(){
 var cur=state.tabs[state.i];
 var sorted=state.tabs.filter(function(t){ return t.pin; }).concat(state.tabs.filter(function(t){ return !t.pin; }));
 var moved=sorted.some(function(t,i){ return t!==state.tabs[i]; });
 if(moved){ state.tabs=sorted; state.i=Math.max(0,sorted.indexOf(cur)); }
}
function moveTab(from,to){
 var cur=state.tabs[state.i], t=state.tabs.splice(from,1)[0];
 state.tabs.splice(to,0,t); state.i=state.tabs.indexOf(cur);
 show(); saveTabs();
}
var DRAGGED=false;
function dragTab(el,e){
 if(e.button!==0||e.target.closest("u")) return;
 var all=Array.prototype.slice.call(document.querySelectorAll("#tabs .tab"));
 var from=all.indexOf(el), vertical=SET.layout==="vertical", start=vertical?e.clientY:e.clientX, to=from, live=false;
 var boxes=all.map(function(x){ var r=x.getBoundingClientRect(); return {mid:vertical?r.top+r.height/2:r.left+r.width/2,size:(vertical?r.height:r.width)}; });
 function shift(x,d){ x.style.transform=d?(vertical?"translateY(":"translateX(")+d+"px)":""; }
 function move(ev){
  var delta=(vertical?ev.clientY:ev.clientX)-start;
  if(!live&&Math.abs(delta)<6) return;
  live=true; el.classList.add("drag"); shift(el,delta);
  var mid=boxes[from].mid+delta; to=from;
  all.forEach(function(x,i){
   if(i===from||!boxes[i].size) return;
   var same=!state.tabs[i].pin===!state.tabs[from].pin, d=0;
   if(same&&i>from&&mid>boxes[i].mid){ d=-boxes[from].size-4; to=Math.max(to,i); }
   else if(same&&i<from&&mid<boxes[i].mid){ d=boxes[from].size+4; to=Math.min(to,i); }
   shift(x,d);
  });
 }
 function up(){
  document.removeEventListener("pointermove",move); document.removeEventListener("pointerup",up); document.removeEventListener("pointercancel",up);
  all.forEach(function(x){ shift(x,0); }); el.classList.remove("drag");
  if(!live) return;
  DRAGGED=true; setTimeout(function(){ DRAGGED=false; },0);
  if(to!==from) moveTab(from,to);
 }
 document.addEventListener("pointermove",move); document.addEventListener("pointerup",up); document.addEventListener("pointercancel",up);
}
var drawnTabs=renderTabs;
renderTabs=function(){
 pinnedFirst(); drawnTabs();
 Array.prototype.forEach.call(document.querySelectorAll("#tabs .tab"),function(el,n){
  var t=state.tabs[n]; if(!t) return;
  el.title=t.url?t.title+"\n"+t.url:t.title;
  if(t.pin){ var u=el.querySelector("u"); if(u) u.remove(); }
  el.addEventListener("pointerdown",function(e){ dragTab(el,e); });
  el.addEventListener("mousedown",function(e){ if(e.button===1) e.preventDefault(); });
  el.addEventListener("auxclick",function(e){ if(e.button===1&&!t.pin){ e.preventDefault(); closeTab(state.tabs.indexOf(t)); } });
 });
};
document.addEventListener("click",function(e){ if(DRAGGED&&e.target.closest(".tab")){ e.stopPropagation(); e.preventDefault(); } },true);
document.getElementById("tabbar").addEventListener("dblclick",function(e){ if(!e.target.closest(".tab")) newTab(false); });

/* aperçu de tous les onglets : une vignette de page avec l'icône du site */
var baseOverview=overview;
overview=function(){
 baseOverview();
 Array.prototype.forEach.call(document.querySelectorAll("#ovg .card:not(.add)"),function(c,n){
  var t=state.tabs[n]; if(!t) return;
  var th=c.querySelector(".thumb"), letter=th.querySelector(".tt"), host="";
  try{ host=new URL(t.url).hostname; }catch(e){}
  var page=document.createElement("span"); page.className="mini";
  page.innerHTML='<em></em><s></s><s></s><s></s>';
  if(host){ paintIcon(page.querySelector("em"),host,(host.replace(/^www\./,"")[0]||"?").toUpperCase(),true); }
  else { page.querySelector("em").innerHTML=ico("star"); page.classList.add("home"); }
  if(letter) letter.remove();
  th.appendChild(page);
  c.classList.toggle("priv",!!t.priv);
  c.addEventListener("auxclick",function(e){ if(e.button===1){ e.preventDefault(); closeTab(n); overview(); } });
 });
};

/* raccourcis repris de Safari (Ctrl à la place de ⌘). En capture : avant les raccourcis d'origine.
   Quand une page a le focus, Windows ne transmet que la touche (pas e.code) : on accepte les deux. */
document.addEventListener("keydown",function(e){
 if(!(e.ctrlKey||e.metaKey)||e.altKey) return;
 var k=e.key, low=(k||"").toLowerCase(), c=e.code;
 function done(){ e.preventDefault(); e.stopImmediatePropagation(); }
 if(k===","){ done(); settings(); }
 else if(e.shiftKey&&(c==="BracketRight"||k==="}")){ done(); cycleTab(1); }
 else if(e.shiftKey&&(c==="BracketLeft"||k==="{")){ done(); cycleTab(-1); }
 else if(e.shiftKey&&(c==="Backslash"||k==="|")){ done(); overview(); }
 else if(!e.shiftKey&&k==="["){ done(); goBack(); }
 else if(!e.shiftKey&&k==="]"){ done(); goForward(); }
 else if(e.shiftKey&&low==="h"){ done(); if(SET.home) go(SET.home); }
 else if(e.shiftKey&&low==="d"){ done(); if(tab().url) addRead(tab()); }
},true);
show();

/* icônes dans le menu de page, comme dans Safari */
var basePageMenu=pageMenu;
pageMenu=function(){
 basePageMenu();
 var m=document.getElementById("pmenu"); if(!m) return;
 var icons={mr:"reload",mrl:"glasses",mc:"tabs",mf:"search",mdk:"moon",msite:"gear"};
 for(var id in icons){ var b=m.querySelector("#"+id); if(!b) continue;
  if(id==="mr"){ b.innerHTML=ico("reload")+"<span>Recharger la page</span>"; b.classList.remove("icon-action"); }
  else b.insertAdjacentHTML("afterbegin",ico(icons[id]));
 }
};
ICONS.moon='<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>';
document.getElementById("pag").onclick=function(){ pageMenu(); };

/* barre latérale : icônes de site, et les rubriques de Safari avec leur symbole */
ICONS.people='<circle cx="9" cy="8.6" r="3.2"/><path d="M3.4 19c.4-3.4 2.6-5.2 5.6-5.2s5.2 1.8 5.6 5.2M15.4 6a3 3 0 0 1 0 5.4M17 14.2c2.100.6 3.400 2.300 3.600 4.800"/>';
var drawnSide=renderSide;
renderSide=function(){
 drawnSide();
 Array.prototype.forEach.call(document.querySelectorAll("#stab .stabit"),function(a,n){
  var t=state.tabs[n]; if(!t) return;
  var dot=a.querySelector(".dot"), host=""; try{ host=new URL(t.url).hostname; }catch(e){}
  if(host){ paintIcon(dot,host,(host.replace(/^www\./,"")[0]||"?").toUpperCase()); }
  else { dot.style.background="transparent"; dot.innerHTML=ico("star"); }
  a.title=t.url||"Page de démarrage";
  a.addEventListener("contextmenu",function(e){ e.preventDefault(); tabMenu(e.clientX,e.clientY,n); });
 });
 var head=document.querySelector("#stabwrap h4");
 if(head) head.textContent=GROUP<0?"Onglets":GROUPS[GROUP].name;
};
(function(){
 var side=document.getElementById("side");
 var subs=side.querySelectorAll("h4.sub");
 var rows=[[subs[0],"book",bookmarksView],[subs[1],"glasses",null]];
 rows.forEach(function(r){
  var h=r[0]; if(!h) return;
  h.insertAdjacentHTML("afterbegin",ico(r[1]));
  if(r[2]){ h.classList.add("clk"); h.onclick=function(){ r[2](); }; }
 });
 var hist=document.createElement("h4"); hist.className="sub clk"; hist.innerHTML=ico("clock")+"Historique";
 hist.onclick=function(){ historyView(); };
 document.getElementById("readlist").insertAdjacentElement("afterend",hist);
 var add=document.createElement("button"); add.className="newgroup"; add.innerHTML=ico("plus")+"<span>Nouveau groupe d’onglets</span>";
 add.onclick=function(){ newGroup(); };
 side.appendChild(add);
})();
show();

/* Échap ferme ce qui est ouvert, comme partout sur Mac */
document.addEventListener("keydown",function(e){
 if(e.key!=="Escape") return;
 var el=document.getElementById("sheet")||document.getElementById("pmenu")||document.getElementById("tabmenu")||document.getElementById("rdr");
 var p=document.getElementById("panel"), o=document.getElementById("ov");
 if(el){ el.remove(); }
 else if(p&&p.classList.contains("on")){ p.classList.remove("on"); }
 else if(o&&o.classList.contains("on")){ closeOv(); }
 else return;
 e.preventDefault(); e.stopImmediatePropagation();
},true);

/* sur une image claire, le texte passe en foncé */
var LIGHT_WALLS={nacre:1};
var drawnWall=applyWall;
applyWall=function(){
 drawnWall();
 var s=document.getElementById("start"); if(!s) return;
 s.classList.toggle("lightpic",!!LIGHT_WALLS[SET.wall]);
 if(SET.wall!=="custom") return;
 var src=LS.getItem("nav.wallimg"); if(!src) return;
 var img=new Image();
 img.onload=function(){
  if(SET.wall!=="custom") return;
  var c=document.createElement("canvas"); c.width=16; c.height=10;
  var x=c.getContext("2d"); x.drawImage(img,0,0,16,10);
  var d=x.getImageData(0,0,16,10).data, sum=0;
  for(var i=0;i<d.length;i+=4) sum+=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];
  s.classList.toggle("lightpic",sum/160>165);
 };
 img.src=src;
};
applyWall();

/* favoris : clic droit comme dans Safari, et glisser pour les ranger */
function itemMenu(x,y,items){
 var old=document.getElementById("pmenu"); if(old) old.remove();
 popMenu({getBoundingClientRect:function(){ return {left:x,bottom:y-6}; }},items);
}
function renameFav(fav){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<form class="sheet"><h3>Modifier le favori</h3><label class="fld"><span>Nom</span><input id="rfN" spellcheck="false"></label><label class="fld"><span>Adresse</span><input id="rfU" spellcheck="false"></label><div class="acts"><button type="button" id="rfNo">Annuler</button><button class="pri">Enregistrer</button></div></form>';
 document.body.appendChild(d);
 var n=d.querySelector("#rfN"), u=d.querySelector("#rfU"); n.value=fav.n; u.value=fav.u; n.select();
 function close(){ d.remove(); syncSite(); }
 d.querySelector("#rfNo").onclick=close;
 d.onclick=function(e){ if(e.target===d) close(); };
 d.querySelector("form").onsubmit=function(e){
  e.preventDefault();
  var url=u.value.trim(); if(!n.value.trim()||!url) return;
  fav.n=n.value.trim(); fav.u=/^[a-z]+:\/\//i.test(url)?url:"https://"+url;
  saveFavs(); close(); renderTiles(); renderSide(); if(typeof favbar==="function") show();
 };
 syncSite();
}
function linkItems(url){
 return [["Ouvrir",false,function(){ go(url); }],
  ["Ouvrir dans un nouvel onglet",false,function(){ newTab(false,url); }],
  ["Ouvrir dans un onglet privé",false,function(){ newTab(true,url); }],
  ["Copier le lien",false,function(){ try{ navigator.clipboard.writeText(url); toast("Lien copié"); }catch(e){} }]];
}
function dragFav(tile,fav,e){
 if(e.button!==0) return;
 var sx=e.clientX, sy=e.clientY, live=false, over=null;
 function move(ev){
  var dx=ev.clientX-sx, dy=ev.clientY-sy;
  if(!live&&Math.hypot(dx,dy)<6) return;
  live=true; tile.classList.add("drag"); tile.style.transform="translate("+dx+"px,"+dy+"px) scale(1.06)";
  var el=document.elementFromPoint(ev.clientX,ev.clientY), t=el&&el.closest("#tiles .tile");
  if(over&&over!==t) over.classList.remove("over");
  over=t&&t!==tile&&t.favRef?t:null; if(over) over.classList.add("over");
 }
 function up(){
  document.removeEventListener("pointermove",move); document.removeEventListener("pointerup",up); document.removeEventListener("pointercancel",up);
  tile.classList.remove("drag"); tile.style.transform="";
  if(!live) return;
  DRAGGED=true; setTimeout(function(){ DRAGGED=false; },0);
  if(!over) return;
  var from=CUSTOM.indexOf(fav), to=CUSTOM.indexOf(over.favRef);
  if(from<0||to<0) return;
  CUSTOM.splice(from,1); CUSTOM.splice(to,0,fav); saveFavs(); renderTiles(); renderSide(); show();
 }
 document.addEventListener("pointermove",move); document.addEventListener("pointerup",up); document.addEventListener("pointercancel",up);
}
var drawnTiles=renderTiles;
renderTiles=function(){
 drawnTiles();
 var mine=Array.prototype.filter.call(document.querySelectorAll("#tiles .tile"),function(a){ return a.querySelector(".del"); });
 mine.forEach(function(a,n){
  var fav=CUSTOM[n]; if(!fav) return;
  a.favRef=fav; a.draggable=false; a.title=fav.u;
  a.addEventListener("pointerdown",function(e){ dragFav(a,fav,e); });
  a.addEventListener("dragstart",function(e){ e.preventDefault(); });
  a.addEventListener("contextmenu",function(e){
   e.preventDefault(); e.stopPropagation();
   itemMenu(e.clientX,e.clientY,linkItems(fav.u).concat([null,["Modifier…",false,function(){ renameFav(fav); }],["Supprimer",false,function(){ removeFav(fav.u); }]]));
  });
 });
};
document.addEventListener("click",function(e){ if(DRAGGED&&e.target.closest("#tiles .tile")){ e.stopPropagation(); e.preventDefault(); } },true);

/* section « Fréquemment visités » */
(function(){
 var favs=document.querySelector('[data-sect="favs"]');
 favs.insertAdjacentHTML("afterend",'<section data-sect="freq"><h2>Fréquemment visités</h2><div class="grid" id="freq"></div></section>');
 START_SECTIONS.splice(1,0,["freq","Fréquemment visités"]);
})();
var drawnSections=paintSections;
paintSections=function(){
 drawnSections();
 var sec=document.querySelector('[data-sect="freq"]'), list=freqList();
 if(!list.length) sec.hidden=true;
 if(sec.hidden) return;
 renderFreq();
 Array.prototype.forEach.call(sec.querySelectorAll(".tile"),function(a,n){
  var x=list[n]; if(!x) return;
  paintIcon(a.querySelector("i"),x.h,x.h.charAt(0).toUpperCase(),true);
  a.querySelector("span").textContent=x.h.replace(/^(fr|en|m)\./,"").split(".")[0].replace(/^./,function(c){ return c.toUpperCase(); });
  a.addEventListener("contextmenu",function(e){
   e.preventDefault();
   itemMenu(e.clientX,e.clientY,linkItems(x.u).concat([null,["Ajouter aux favoris",false,function(){ addFavEntry(x.h,x.u); }],
    ["Supprimer",false,function(){ state.hist=state.hist.filter(function(u){ try{ return new URL(u).hostname.replace(/^www\./,"")!==x.h; }catch(err){ return true; } }); save(); show(); }]]));
  });
 });
};

/* menu Partager */
sharePage=function(){
 var t=tab(); if(!t||!t.url){ toast("Rien à partager"); return; }
 popMenu(document.getElementById("share"),[
  ["Copier le lien",false,function(){ try{ navigator.clipboard.writeText(t.url); toast("Adresse copiée"); }catch(e){ toast(t.url); } }],
  null,
  ["Ajouter à la liste de lecture",false,function(){ addRead(t); }],
  [isBm(t.url)>=0?"Retirer des signets":"Ajouter un signet",false,function(){ toggleBm(); toast(isBm(t.url)>=0?"Signet ajouté":"Signet retiré"); }],
  ["Ajouter aux favoris",false,function(){ addFavEntry((t.title||t.url).slice(0,30),t.url); toast("Ajouté aux favoris"); }],
  null,
  ["Épingler l’onglet",!!t.pin,function(){ t.pin=!t.pin; saveTabs(); show(); }]
 ]);
};
document.getElementById("share").onclick=function(){ sharePage(); };

/* mode lecture : un seul bouton « Aa » avec taille, fond et police, comme Safari */
var READER_FONTS=[["Sérif","Charter,Georgia,'Times New Roman',serif"],["Système","-apple-system,'Segoe UI',system-ui,sans-serif"],["Palatino","'Palatino Linotype',Palatino,'Book Antiqua',serif"],["Times","'Times New Roman',Times,serif"]];
var READER_THEMES=[["light","Blanc"],["sepia","Sépia"],["gray","Gris"],["dark","Noir"]];
try{ var keptReader=JSON.parse(LS.getItem("nav.reader")||"null"); if(keptReader) RD=keptReader; }catch(e){}
var drawnReader=readerShow;
readerShow=function(t,html){
 drawnReader(t,html);
 var d=document.getElementById("rdr"); if(!d) return;
 var art=d.querySelector(".rdrart"), box=d.querySelector(".rdrc");
 function paint(){
  d.className="rdr th-"+RD.theme;
  art.style.fontSize=(19*RD.size)+"px"; art.style.fontFamily=READER_FONTS[RD.font||0][1];
  Array.prototype.forEach.call(pop.querySelectorAll("[data-th]"),function(b){ b.classList.toggle("on",b.dataset.th===RD.theme); });
  Array.prototype.forEach.call(pop.querySelectorAll("[data-ft]"),function(b){ b.classList.toggle("on",+b.dataset.ft===(RD.font||0)); });
  try{ LS.setItem("nav.reader",JSON.stringify(RD)); }catch(e){}
 }
 box.innerHTML='<button id="rdrAa" title="Apparence">Aa</button>';
 var pop=document.createElement("div"); pop.className="rdrpop"; pop.hidden=true;
 pop.innerHTML='<div class="rdrsize"><button data-sz="-1">A</button><button data-sz="1">A</button></div><div class="rdrdots">'+
  READER_THEMES.map(function(x){ return '<button data-th="'+x[0]+'" title="'+x[1]+'" aria-label="'+x[1]+'"></button>'; }).join("")+'</div><div class="rdrfonts">'+
  READER_FONTS.map(function(x,n){ return '<button data-ft="'+n+'" style="font-family:'+x[1].replace(/"/g,"'")+'">'+x[0]+'</button>'; }).join("")+'</div>';
 d.appendChild(pop);
 box.firstChild.onclick=function(){ pop.hidden=!pop.hidden; };
 d.querySelector(".rdrbody").addEventListener("mousedown",function(){ pop.hidden=true; });
 pop.onclick=function(e){
  var b=e.target.closest("button"); if(!b) return;
  if(b.dataset.sz) RD.size=Math.max(.7,Math.min(1.7,RD.size+b.dataset.sz*.1));
  if(b.dataset.th) RD.theme=b.dataset.th;
  if(b.dataset.ft) RD.font=+b.dataset.ft;
  paint();
 };
 paint();
};
show();
renderTiles();

/* historique rangé par jour, comme dans Safari */
var closedDays={};
function dayName(when){
 var d=new Date(when), today=new Date(), y=new Date(Date.now()-864e5);
 var full=d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
 if(d.toDateString()===today.toDateString()) return "Aujourd’hui, "+full;
 if(d.toDateString()===y.toDateString()) return "Hier, "+full;
 return full.charAt(0).toUpperCase()+full.slice(1);
}
historyView=function(){
 libraryView("Historique",["Effacer l’historique…",state.hist.length?clearDialog:null],function(){
  var at=histTimes(), now=Date.now(), seen={}, rows=[];
  var list=state.hist.filter(function(u){ if(seen[u]) return false; seen[u]=1; return true; }).sort(function(a,b){ return (at[b]||now)-(at[a]||now); });
  var day="", searching=!!(document.querySelector("#sheet.lib input")||{}).value;
  list.forEach(function(u){
   var when=at[u]||now, name=dayName(when);
   if(name!==day){ day=name; if(!searching) rows.push({name:(closedDays[name]?"▸ ":"▾ ")+name,url:"",toggle:(function(n){ return function(){ closedDays[n]=!closedDays[n]; }; })(name)}); }
   if(closedDays[name]&&!searching) return;
   rows.push({name:hostName(u),url:u,child:true,info:u+"  —  "+new Date(when).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}),
    remove:function(){ state.hist=state.hist.filter(function(v){ return v!==u; }); }});
  });
  return rows;
 });
};

/* personnalisation de la barre d’outils : chaque élément avec son icône */
var baseCustomize=customizeToolbar;
customizeToolbar=function(){
 baseCustomize();
 var g=document.querySelector("#sheet .tbgrid"); if(!g) return;
 var mine={side:"side",nav:"back",share:"share",newtab:"plus",overview:"tabs"};
 function decorate(){
  Array.prototype.forEach.call(g.children,function(b,n){
   var it=TB_ITEMS[n]; if(!it||b.querySelector("svg")) return;
   b.insertAdjacentHTML("afterbegin",mine[it[0]]?ico(mine[it[0]]):'<svg viewBox="0 0 24 24"><path d="'+it[3]+'"/></svg>');
  });
 }
 g.addEventListener("click",decorate); decorate();
};

/* quand tout ne tient pas : l'adresse reste lisible, l'onglet actif reste visible */
var fitHidden=[];
function fitTabs(){
 var tabs=Array.prototype.slice.call(document.querySelectorAll("#tabs .tab"));
 tabs.forEach(function(el){ el.classList.remove("tb-off"); });
 var strip=document.getElementById("tabs");
 if(SET.layout==="vertical"){
  var rail=document.getElementById("rail"), on=tabs[state.i];
  if(on&&(on.offsetTop<rail.scrollTop||on.offsetTop+on.offsetHeight>rail.scrollTop+rail.clientHeight)) rail.scrollTop=on.offsetTop-rail.clientHeight/2;
  return;
 }
 if(SET.layout!=="compact"){
  var act=tabs[state.i];
  if(act){ var s=strip.getBoundingClientRect(), r=act.getBoundingClientRect();
   if(r.left<s.left) strip.scrollLeft-=s.left-r.left+4; else if(r.right>s.right) strip.scrollLeft+=r.right-s.right+4; }
  return;
 }
 /* compacte : on retire de la barre les onglets les plus éloignés (ils restent dans l'aperçu) */
 var bar=document.querySelector(".bar"), order=tabs.map(function(_,n){ return n; }).filter(function(n){ return n!==state.i; })
  .sort(function(a,b){ return Math.abs(b-state.i)-Math.abs(a-state.i); });
 for(var k=0;k<order.length&&bar.scrollWidth>bar.clientWidth+1;k++) tabs[order[k]].classList.add("tb-off");
}
function fitToolbar(){
 var more=document.getElementById("tb-more");
 if(!more){
  more=document.createElement("button"); more.className="i tb-off"; more.id="tb-more"; more.title="Plus d’éléments";
  more.innerHTML='<svg viewBox="0 0 24 24"><path d="m6 7 5 5-5 5m7-10 5 5-5 5"/></svg>';
  more.onclick=function(){ popMenu(more,fitHidden.map(function(it){ return [it[1],false,function(){ if(it[4]) it[4](more); else document.querySelector(it[3]).click(); }]; })); };
  document.querySelector(".tb-end").appendChild(more);
 }
 var addr=document.querySelector(".addr");
 fitHidden.forEach(function(it){ var el=it[4]?document.getElementById("tb-"+it[0]):document.querySelector(it[3]); if(el) el.classList.toggle("tb-off",!tbOn(it)); });
 fitHidden=[]; more.classList.add("tb-off");
 var bar=document.querySelector(".bar"), want=Math.min(200,innerWidth*.34);
 for(var n=TB_ITEMS.length-1;n>=0;n--){
  if(addr.offsetWidth>=want&&bar.scrollWidth<=bar.clientWidth+1) break;
  var it=TB_ITEMS[n]; if(!tbOn(it)||it[0]==="nav"||it[0]==="side") continue;
  var el=it[4]?document.getElementById("tb-"+it[0]):document.querySelector(it[3]); if(!el) continue;
  el.classList.add("tb-off"); fitHidden.unshift(it); more.classList.remove("tb-off");
 }
}
function fitBar(){
 if(SET.layout==="compact"){ /* on garde la place de trois onglets voisins avant de replier les outils */
  Array.prototype.forEach.call(document.querySelectorAll("#tabs .tab"),function(el,n){ el.classList.toggle("tb-off",Math.abs(n-state.i)>2); });
 }
 fitToolbar(); fitTabs();
}
var drawnToolbar=paintToolbar;
paintToolbar=function(){ drawnToolbar(); fitBar(); };
var shownFit=show;
show=function(){ var r=shownFit.apply(this,arguments); fitBar(); return r; };
addEventListener("resize",fitBar);
fitBar();
var tabsFit=renderTabs;
renderTabs=function(){ tabsFit(); if(document.getElementById("tb-more")) fitBar(); };

/* à la réouverture, on revient dans le groupe d’onglets qu’on avait laissé */
var lastGroup=+(LS.getItem("nav.group")||-1);
var entered=enterGroup;
enterGroup=function(k){ entered(k); LS.setItem("nav.group",String(k)); };
if(SET.restore&&lastGroup>=0&&GROUPS[lastGroup]) switchGroup(lastGroup);

/* menus comme sur Mac : une icône par action, flèches du clavier, clignotement au choix */
ICONS.check='<path d="m5 12.500 4.500 4.500L19 7.500"/>';
ICONS.copy='<rect x="9" y="9" width="11" height="11" rx="2.500"/><path d="M5.500 15H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v.500"/>';
ICONS.trash='<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>';
ICONS.pen='<path d="m4 20 1-4L16 5l3 3L8 19z"/>';
ICONS.pin='<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6"/>';
ICONS.lockdot='<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>';
var MENU_ICONS=[[/^Ouvrir dans un onglet privé/,"lockdot"],[/^Ouvrir dans un nouvel|^Nouvel onglet/,"plus"],[/^Ouvrir/,"fwd"],[/^Copier/,"copy"],[/^Modifier|^Renommer/,"pen"],[/^Supprimer|^Fermer/,"close"],
 [/épingl|^Détacher/i,"pin"],[/^Dupliquer/,"tabs"],[/liste de lecture|^Liste de lecture/i,"glasses"],[/signet/i,"book"],[/favori/i,"star"],[/^Historique/,"clock"],[/^Téléchargements/,"dl"],
 [/^Partager/,"share"],[/confidentialité/i,"hand"],[/^Accueil/,"star"],[/Arrière-plan|arrière-plan/,"tabs"],[/fermés récemment/i,"clock"]];
function dressMenu(m){
 if(!m||m.dataset.dressed) return;
 m.dataset.dressed="1";
 Array.prototype.forEach.call(m.querySelectorAll(":scope > button"),function(b){
  if(b.querySelector("svg")) return;
  var label=b.textContent.replace(/^[✓\s]+/,""), checked=/^✓/.test(b.textContent), icon=null;
  for(var i=0;i<MENU_ICONS.length;i++) if(MENU_ICONS[i][0].test(label)){ icon=MENU_ICONS[i][1]; break; }
  b.textContent="";
  var mark=document.createElement("span"); mark.className="mmark"; mark.innerHTML=checked?ico("check"):(icon&&ICONS[icon]?ico(icon):"");
  var txt=document.createElement("span"); txt.textContent=label;
  b.appendChild(mark); b.appendChild(txt); b.classList.add("dressed");
 });
}
new MutationObserver(function(list){
 list.forEach(function(rec){ Array.prototype.forEach.call(rec.addedNodes,function(n){ if(n.id==="pmenu"||n.id==="tabmenu") dressMenu(n); }); });
}).observe(document.body,{childList:true});
document.addEventListener("keydown",function(e){
 var m=document.getElementById("tabmenu")||document.getElementById("pmenu"); if(!m) return;
 if(e.key!=="ArrowDown"&&e.key!=="ArrowUp") return;
 var all=Array.prototype.filter.call(m.querySelectorAll("button"),function(b){ return !b.disabled; });
 if(!all.length) return;
 var at=all.indexOf(document.activeElement), next=e.key==="ArrowDown"?at+1:(at<0?all.length-1:at-1);
 all[(next+all.length)%all.length].focus();
 e.preventDefault(); e.stopImmediatePropagation();
},true);

/* fenêtre en arrière-plan : les trois pastilles deviennent grises, comme sur Mac */
addEventListener("blur",function(){ document.body.classList.add("inactive"); });
addEventListener("focus",function(){ document.body.classList.remove("inactive"); });

/* la barre latérale glisse, puis la page se recale */
document.getElementById("side").addEventListener("transitionend",function(e){ if(e.propertyName==="width"){ syncSite(); fitBar(); } });

/* « Automatique » : on écrit le thème réellement affiché, pour que toutes les règles sombres s'appliquent */
var darkQuery=matchMedia("(prefers-color-scheme: dark)");
applyTheme=function(){
 var t=SET.theme;
 document.documentElement.setAttribute("data-theme",t==="dark"||t==="light"?t:(darkQuery.matches?"dark":"light"));
};
darkQuery.addEventListener("change",applyTheme);
applyTheme();

/* aperçu des onglets au clavier : flèches pour choisir, Entrée pour ouvrir */
document.addEventListener("keydown",function(e){
 var o=document.getElementById("ov");
 if(!o||!o.classList.contains("on")||e.ctrlKey||e.metaKey||e.altKey) return;
 var cards=Array.prototype.filter.call(document.querySelectorAll("#ovg .card"),function(c){ return c.offsetParent; });
 if(!cards.length) return;
 var cur=cards.indexOf(document.querySelector("#ovg .card.sel")); if(cur<0) cur=cards.indexOf(document.querySelector("#ovg .card.on"));
 if(e.key==="Enter"){ e.preventDefault(); e.stopImmediatePropagation(); cards[Math.max(0,cur)].click(); return; }
 var perRow=cards.filter(function(c){ return c.offsetTop===cards[0].offsetTop; }).length;
 var step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-perRow,ArrowDown:perRow}[e.key];
 if(!step) return;
 e.preventDefault(); e.stopImmediatePropagation();
 var next=Math.max(0,Math.min(cards.length-1,(cur<0?0:cur)+step));
 cards.forEach(function(c,n){ c.classList.toggle("sel",n===next); });
 cards[next].scrollIntoView({block:"nearest"});
},true);

/* la barre latérale s'élargit en tirant son bord, et la largeur est retenue */
(function(){
 var side=document.getElementById("side");
 var grip=document.createElement("div"); grip.id="sideGrip"; grip.setAttribute("aria-hidden","true");
 side.insertAdjacentElement("afterend",grip);
 function setWidth(w){ document.documentElement.style.setProperty("--sidew",Math.max(200,Math.min(360,w))+"px"); }
 setWidth(+LS.getItem("nav.sidew")||240);
 grip.addEventListener("pointerdown",function(e){
  e.preventDefault();
  var left=side.getBoundingClientRect().left, w=side.offsetWidth;
  document.body.classList.add("sizing");
  function move(ev){ w=ev.clientX-left; setWidth(w); }
  function up(){
   document.removeEventListener("pointermove",move); document.removeEventListener("pointerup",up);
   document.body.classList.remove("sizing"); LS.setItem("nav.sidew",String(Math.max(200,Math.min(360,Math.round(w))))); syncSite(); fitBar();
  }
  document.addEventListener("pointermove",move); document.addEventListener("pointerup",up);
 });
})();

/* « En afficher plus » ouvre le rapport de confidentialité */
(function(){ var m=document.getElementById("privMore"); if(m) m.addEventListener("click",function(e){ e.preventDefault(); panel(); }); })();

/* Mica (Windows 11) : si Windows a appliqué l'effet, on laisse transparaître le fond */
(function(){
  try{
    var inv=window.__TAURI__&&window.__TAURI__.core&&window.__TAURI__.core.invoke;
    if(inv) inv("mica_enabled").then(function(ok){ if(ok) document.documentElement.classList.add("mica"); }).catch(function(){});
  }catch(e){}
})();


/* ── Barre d'adresse : icône, largeur au repos, croix, fantôme ── */
(function(){
 var u=document.getElementById("url"), addr=document.querySelector(".addr"), lock=document.getElementById("lock"), clr=document.getElementById("urlClr");
 var cv=document.createElement("canvas").getContext("2d");
 window.paintAddr=function(){
  var f=document.activeElement===u, t=tab(), hasUrl=!!(t&&t.url), insecure=hasUrl&&/^http:/i.test(t.url);
  addr.classList.toggle("editing",f);
  var icon=null;
  if(f) icon=u.value?"globe":"search";
  else if(!hasUrl) icon="search";
  else if(insecure) icon="lock";
  lock.innerHTML=icon?ico(icon):""; lock.style.visibility=icon?"visible":"hidden"; lock.style.display=icon?"":"none";
  lock.className=icon==="lock"?"insecure":"";
  clr.hidden=!(f&&u.value);
  /* au repos, le champ prend la largeur de son texte pour que icône + texte restent centrés */
  if(f){ u.style.width=""; u.style.flex=""; }
  else{
   var cs=getComputedStyle(u); cv.font=cs.font;
   var w=Math.ceil(cv.measureText(u.value||u.placeholder).width)+6;
   u.style.flex="0 1 auto"; u.style.width=w+"px";
  }
  if(!f) paintGhost("");
 };
 /* clic : le domaine glisse du centre vers la gauche, puis l'adresse complète apparaît, sélectionnée */
 /* fondu enchaîné : l'ancien texte s'efface pendant que le nouveau apparaît, au même endroit */
 function crossfade(next){
  var ghostOld=document.createElement("span"), cs=getComputedStyle(u);
  ghostOld.textContent=u.value;
  ghostOld.style.cssText="position:absolute;top:0;bottom:0;display:flex;align-items:center;white-space:pre;pointer-events:none;letter-spacing:.1px;color:var(--txt);left:"+u.offsetLeft+"px;font:"+cs.font;
  addr.appendChild(ghostOld);
  u.value=next; u.select(); paintAddr();
  var o={duration:200,easing:"ease-out"};
  try{
   u.animate([{opacity:0},{opacity:1}],o);
   var a=ghostOld.animate([{opacity:1},{opacity:0}],o);
   a.onfinish=function(){ ghostOld.remove(); };
  }catch(e){ ghostOld.remove(); }
  setTimeout(function(){ if(ghostOld.parentNode) ghostOld.remove(); },320);
 }
 var typed=false, revealTimer=0;
 u.addEventListener("input",function(){ typed=true; });
 u.addEventListener("focus",function(){
  typed=false; clearTimeout(revealTimer);
  var t=tab(), full=(t&&t.url)||"";
  var l0=lock.getBoundingClientRect().left, i0=u.getBoundingClientRect().left, lv=lock.style.visibility!=="hidden"&&lock.style.display!=="none";
  u.value=full; u.select(); paintAddr();
  var l1=lock.getBoundingClientRect().left, i1=u.getBoundingClientRect().left;
  var opt={duration:240,easing:"cubic-bezier(.2,.8,.2,1)"};
  try{
   if(i0!==i1) u.animate([{transform:"translateX("+(i0-i1)+"px)"},{transform:"none"}],opt);
   if(lv&&l0!==l1) lock.animate([{transform:"translateX("+(l0-l1)+"px)"},{transform:"none"}],opt);
  }catch(e){}

 });
 /* perte du focus : le domaine glisse de la gauche vers le centre, même mouvement qu'à l'aller */
 u.addEventListener("blur",function(){
  clearTimeout(revealTimer);
  var lv0=lock.style.display!=="none", l0=lock.getBoundingClientRect().left, i0=u.getBoundingClientRect().left;
  u.value=shownAddress((tab()&&tab().url)||""); paintAddr();
  var l1=lock.getBoundingClientRect().left, i1=u.getBoundingClientRect().left;
  var opt={duration:240,easing:"cubic-bezier(.2,.8,.2,1)"};
  try{
   if(i0!==i1) u.animate([{transform:"translateX("+(i0-i1)+"px)"},{transform:"none"}],opt);
   if(lv0&&lock.style.display!=="none"&&l0!==l1) lock.animate([{transform:"translateX("+(l0-l1)+"px)"},{transform:"none"}],opt);
   else if(lock.style.display!=="none") lock.animate([{opacity:0},{opacity:1}],opt);
  }catch(e){}
 });
 /* un clic n'importe où sur la capsule (hors boutons) active la saisie, comme dans Safari */
 addr.addEventListener("mousedown",function(e){
  if(e.target.closest("button")) return;
  if(document.activeElement!==u){ e.preventDefault(); u.focus(); u.select(); }   /* 1er clic : tout sélectionner, sans caret */
  else if(e.target!==u) e.preventDefault();                                       /* déjà actif : clic sur le bord = garder le focus */
 });
 clr.addEventListener("mousedown",function(e){ e.preventDefault(); });
 clr.addEventListener("click",function(){ u.value=""; u.focus(); suggRender(); paintAddr(); });
 var prevSync=safariSync;
 safariSync=function(){ prevSync(); paintAddr(); };
 addEventListener("resize",paintAddr);
 paintAddr();
})();

/* ── La page reste visible sous les menus ──
   Un WebView natif se dessine au-dessus du HTML : on le masque sous un menu, mais on affiche
   à sa place une capture de la page prise juste avant. */
(function(){
 var snap=document.createElement("img"); snap.id="siteSnap"; snap.alt=""; snap.hidden=true; document.body.appendChild(snap);
 var SNAPPED=null, PENDING=null, WAIT=0, DATA={};
 function place(){ var b=siteRect(); snap.style.cssText="left:"+b.x+"px;top:"+b.y+"px;width:"+b.width+"px;height:"+b.height+"px"; }
 function showSnap(id){ if(!DATA[id]) return false; snap.src=DATA[id]; place(); snap.hidden=false; SNAPPED=id; return true; }
 function hideSnap(){ snap.hidden=true; SNAPPED=null; }
 try{
  var ev=window.__TAURI__&&window.__TAURI__.event;
  if(ev&&ev.listen) ev.listen("wafari-site-snapshot",function(e){
   var p=e.payload; if(!p||!p.data) return; DATA[p.tabId]=p.data;
   if(PENDING===p.tabId){ var id=PENDING; PENDING=null; clearTimeout(WAIT); finish(id); }
  });
 }catch(e){}
 var baseSync=syncSite;
 function finish(id){
  if(!overlayOpen()){ baseSync(); return; }   /* le menu s'est refermé entre-temps */
  showSnap(id); baseSync();
 }
 syncSite=function(){
  var t=tab(), id=t.url?t.siteId:null;
  if(!overlayOpen()){ hideSnap(); PENDING=null; baseSync(); return; }
  if(!id||!t.created||SNAPPED===id||PENDING===id){ baseSync(); return; }
  /* un menu vient de s'ouvrir sur une page : capture d'abord, masquage ensuite */
  PENDING=id;
  nativeInvoke("capture_site",{tabId:id}).catch(function(){ PENDING=null; baseSync(); });
  clearTimeout(WAIT);
  WAIT=setTimeout(function(){ if(PENDING===id){ PENDING=null; finish(id); } },400);   /* sans capture : on masque quand même */
 };
 addEventListener("resize",function(){ if(!snap.hidden) place(); });
})();

/* un second clic sur le bouton qui a ouvert un menu le referme, au lieu de le rouvrir */
(function(){
 var TRIG="#pag,#share,#sideMenu,#tb-more", OWNER="", DOWN=null;
 document.addEventListener("mousedown",function(e){
  var b=e.target.closest&&e.target.closest(TRIG);
  var open=document.getElementById("pmenu")||document.getElementById("tabmenu");
  DOWN=b&&open&&OWNER===b.id?b:null;     /* ce bouton a ouvert le menu actuellement affiché */
  if(b&&!open) OWNER=b.id;
 },true);
 document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest(TRIG);
  if(!b||b!==DOWN) return;
  DOWN=null; OWNER="";
  e.stopImmediatePropagation(); e.preventDefault();
  var m=document.getElementById("pmenu")||document.getElementById("tabmenu"); if(m) m.remove();
  syncSite();
 },true);
})();

/* la liste de suggestions sort de la barre : un parent flouté empêche de flouter la page derrière */
(function(){ var s=document.getElementById("sugg"); if(s&&s.parentElement!==document.body) document.body.appendChild(s); })();

/* fenêtre agrandie ou plein écran : plus d'arrondi ni de liseré */
(function(){
 function sync(){
  var big=innerWidth>=screen.availWidth-16&&innerHeight>=screen.availHeight-16;
  document.documentElement.classList.toggle("maxed",big||!!document.fullscreenElement);
 }
 addEventListener("resize",sync); document.addEventListener("fullscreenchange",sync); sync();
})();

/* coffre de mots de passe : masque la vue native pendant l'affichage, la rend à la fermeture */
(function(){
 var base=vaultView;
 vaultView=function(pre){
  base(pre); syncSite();
  var s=document.getElementById("sheet"); if(!s) return;
  new MutationObserver(function(_,o){ if(document.getElementById("sheet")!==s){ o.disconnect(); syncSite(); } }).observe(document.body,{childList:true});
 };
})();

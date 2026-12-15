/* Verre liquide, icônes, fonds et animations. Dessins originaux, chargés après safari.js. */

/* icônes : trait fin et formes arrondies, redessinées pour Wafari */
var LICONS={
 back:'<path d="m14.8 4.8-7.2 7.2 7.2 7.2"/>',
 fwd:'<path d="m9.2 4.8 7.2 7.2-7.2 7.2"/>',
 side:'<rect x="2.8" y="4.6" width="18.4" height="14.8" rx="3.6"/><path d="M9 4.8v14.4M5.2 8.2h1.6M5.2 10.8h1.6M5.2 13.4h1.6"/>',
 chevron:'<path d="m6.8 9.6 5.2 5 5.2-5"/>',
 share:'<path d="M12 14.6V3.4"/><path d="m8.2 7 3.8-3.7L15.8 7"/><path d="M8.4 10H7.2a2.4 2.4 0 0 0-2.4 2.4v5.8a2.4 2.4 0 0 0 2.4 2.4h9.6a2.4 2.4 0 0 0 2.4-2.4v-5.8a2.4 2.4 0 0 0-2.4-2.4h-1.2"/>',
 plus:'<path d="M12 4.6v14.8M4.6 12h14.8"/>',
 tabs:'<rect x="8.2" y="8.2" width="12.4" height="12.4" rx="3.2"/><path d="M8.2 15.8H6.6a3.2 3.2 0 0 1-3.2-3.2v-6a3.2 3.2 0 0 1 3.2-3.2h6a3.2 3.2 0 0 1 3.2 3.2v1.6"/>',
 search:'<circle cx="10.6" cy="10.6" r="6.2"/><path d="m15.2 15.2 4.6 4.6"/>',
 reload:'<path d="M19.2 12.4a7.2 7.2 0 1 1-2.6-6"/><path d="m16 2.8 1 3.9-3.9 1"/>',
 close:'<path d="m7 7 10 10M17 7 7 17"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M10.6 3h2.8l.5 2.4 1.6.7 2.1-1.4 2 2-1.4 2.1.7 1.6 2.4.5v2.8l-2.4.5-.7 1.6 1.4 2.1-2 2-2.1-1.4-1.6.7-.5 2.4h-2.8l-.5-2.4-1.6-.7-2.1 1.4-2-2 1.4-2.1-.7-1.6-2.4-.5v-2.8l2.4-.5.7-1.6-1.4-2.1 2-2 2.1 1.4 1.6-.7z"/>',
 hand:'<path d="M8 12V6.2a1.4 1.4 0 0 1 2.8 0V11m0-6.2a1.4 1.4 0 0 1 2.8 0V11m0-5a1.4 1.4 0 0 1 2.8 0v6m0-3.6a1.4 1.4 0 0 1 2.8 0v5.2c0 4.2-2.7 7-6.4 7-3 0-4.5-1.4-6-4l-2-3.6a1.4 1.4 0 0 1 2.3-1.6L8 13.6"/>',
 globe:'<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.6 2.4 3.6 5.3 3.6 8.6s-1 6.2-3.6 8.6c-2.6-2.4-3.6-5.3-3.6-8.6s1-6.2 3.6-8.6"/>',
 sliders:'<circle cx="9" cy="9" r="5.2"/><circle cx="9" cy="9" r="1.6"/><circle cx="16.4" cy="16.4" r="4"/><circle cx="16.4" cy="16.4" r="1.2"/>',
 book:'<path d="M12 6.4c-2-1.7-5-2-8.4-1.4v13c3.400-.6 6.400-.3 8.4 1.4 2-1.7 5-2 8.4-1.4V5c-3.4-.6-6.4-.3-8.4 1.4zm0 0v13"/>',
 clock:'<circle cx="12" cy="12" r="8.6"/><path d="M12 7v5.2l3.4 2"/>',
 glasses:'<circle cx="6.8" cy="14" r="3.6"/><circle cx="17.200" cy="14" r="3.600"/><path d="M10.4 13.6c1-.8 2.2-.8 3.200 0M3.200 13.800 6 6.4h1.600M20.800 13.800 18 6.4h-1.600"/>'
};
for(var lk in LICONS) ICONS[lk]=LICONS[lk];
function paintIcons(){
 var map={back:"back",fwd:"fwd",sideBtn:"side",sideMenu:"chevron",share:"share",newtab:"plus",ovBtn:"tabs",reloadBtn:"reload",menu:"more"};
 for(var id in map){ var e=document.getElementById(id); if(e) e.innerHTML=ico(map[id]); }
}

/* fonds d'écran dessinés pour Wafari */
var WALLS=[["auto","Translucide"],["dunes","Dunes"],["collines","Collines"],["montagnes","Montagnes"],["ocean","Océan"],["aurore","Aurore"],["foret","Forêt"],["neige","Neige"],["nuit","Nuit"],["soie","Voiles"],["nacre","Nacre"]];
function wallUrl(w){ return w==="custom"?(LS.getItem("nav.wallimg")||""):"walls/"+w+".jpg"; }
applyWall=function(){
 var s=document.getElementById("start"); if(!s) return;
 var w=SET.wall, known=w==="custom"||WALLS.some(function(x){ return x[0]===w; });
 if(!known) w="auto";
 var url=w==="auto"?"":wallUrl(w);
 s.classList.toggle("pic",!!url);
 s.style.backgroundImage=url?'url("'+url+'")':"";
};
function pickImage(done){
 var f=document.createElement("input"); f.type="file"; f.accept="image/*";
 f.onchange=function(){
  if(!f.files[0]) return;
  var img=new Image(), src=URL.createObjectURL(f.files[0]);
  img.onload=function(){
   var k=Math.min(1,1920/img.width), c=document.createElement("canvas");
   c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
   c.getContext("2d").drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(src);
   try{ LS.setItem("nav.wallimg",c.toDataURL("image/jpeg",.82)); done(); }catch(e){ toast("Image trop grande pour être conservée"); }
  };
  img.onerror=function(){ toast("Image illisible"); };
  img.src=src;
 };
 f.click();
}
function wallStrip(){
 var row=document.createElement("div"); row.className="wstrip";
 function choose(w){ SET.wall=w; var h=SET.hide||{}; h.wall=false; SET.hide=h; saveSet(); applyWall(); paintSections(); mark(); }
 function mark(){ Array.prototype.forEach.call(row.children,function(b){ b.classList.toggle("on",b.dataset.w===SET.wall); }); }
 var add=document.createElement("button"); add.className="wthumb add"; add.title="Choisir une image"; add.innerHTML=ico("plus");
 add.onclick=function(){ pickImage(function(){ choose("custom"); }); };
 row.appendChild(add);
 WALLS.concat(LS.getItem("nav.wallimg")?[["custom","Mon image"]]:[]).forEach(function(w){
  var b=document.createElement("button"); b.className="wthumb"; b.dataset.w=w[0]; b.title=w[1]; b.setAttribute("aria-label",w[1]);
  if(w[0]!=="auto") b.style.backgroundImage='url("'+(w[0]==="custom"?wallUrl(w[0]):"walls/"+w[0]+"-s.jpg")+'")';
  b.onclick=function(){ choose(w[0]); }; row.appendChild(b);
 });
 mark(); return row;
}
bgSheet=function(){
 var old=document.getElementById("sheet"); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet";
 d.innerHTML='<div class="sheet"><h3>Image d’arrière-plan</h3><div class="acts"><button class="pri">Terminé</button></div></div>';
 var box=d.querySelector(".sheet"); box.insertBefore(wallStrip(),box.lastChild);
 document.body.appendChild(d);
 function close(){ d.remove(); syncSite(); }
 d.querySelector(".pri").onclick=close; d.onclick=function(e){ if(e.target===d) close(); };
 syncSite();
};
var baseStartMenu=startMenu;
startMenu=function(anchor){
 baseStartMenu(anchor);
 var m=document.getElementById("pmenu"); if(!m) return;
 Array.prototype.forEach.call(m.querySelectorAll(".mi"),function(b){ if(/Arrière-plan…/.test(b.textContent)) b.remove(); });
 m.appendChild(wallStrip());
 m.style.top=Math.round(Math.max(8,Math.min(parseFloat(m.style.top),innerHeight-m.offsetHeight-8)))+"px";
 m.style.left=Math.round(Math.max(8,Math.min(parseFloat(m.style.left),innerWidth-m.offsetWidth-8)))+"px";
};

/* icônes des volets de réglages, au-dessus de leur nom */
var PANE_ICONS={general:"gear",tabs:"tabs",search:"search",privacy:"hand",sites:"globe",advanced:"sliders"};
var baseSettings=settings;
settings=function(){
 baseSettings();
 Array.prototype.forEach.call(document.querySelectorAll(".stabs button"),function(b){
  b.insertAdjacentHTML("afterbegin",ico(PANE_ICONS[b.dataset.p]||"gear"));
 });
};
document.getElementById("menu").onclick=function(){ settings(); };

/* animations : un onglet qui naît grandit, un onglet fermé se replie */
var CALM=window.matchMedia("(prefers-reduced-motion: reduce)"), SEEN=null;
var baseRenderTabs=renderTabs;
renderTabs=function(){
 baseRenderTabs();
 var els=document.querySelectorAll("#tabs .tab"), now={};
 state.tabs.forEach(function(t,n){
  if(!els[n]) return;
  els[n].dataset.sid=t.siteId; now[t.siteId]=1;
  if(SEEN&&!SEEN[t.siteId]) els[n].classList.add("born");
 });
 SEEN=now;
};
var baseCloseTab=closeTab;
closeTab=function(n){
 var t=state.tabs[n]; if(!t) return;
 var el=document.querySelector('#tabs .tab[data-sid="'+t.siteId+'"]');
 if(!el||!el.offsetWidth||CALM.matches||state.tabs.length<2) return baseCloseTab(n);
 if(el.classList.contains("dying")) return;
 el.classList.add("dying");
 setTimeout(function(){ var k=state.tabs.indexOf(t); if(k>=0) baseCloseTab(k); },170);
};


paintIcons(); applyWall(); show();

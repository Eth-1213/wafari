/* Coffre de mots de passe : code obligatoire, chiffrement AES-GCM, Windows Hello facultatif.
   Les mots de passe restent sur cet ordinateur. Le code n'est enregistré nulle part. */
(function(){
"use strict";
var META="nav.vaultmeta", DATA="nav.vault2", LEGACY="nav.vault";
var enc=new TextEncoder(), dec=new TextDecoder();
var KEY=null, idle=0, fails=0;

/* ---- outils de chiffrement ---- */
function b64(buf){ var s="",a=new Uint8Array(buf); for(var i=0;i<a.length;i++) s+=String.fromCharCode(a[i]); return btoa(s); }
function unb64(t){ var s=atob(t),a=new Uint8Array(s.length); for(var i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return a; }
function rnd(n){ return crypto.getRandomValues(new Uint8Array(n)); }
function readMeta(){ try{ return JSON.parse(LS.getItem(META)||"null"); }catch(e){ return null; } }
function writeMeta(m){ LS.setItem(META,JSON.stringify(m)); }
function sleep(ms){ return new Promise(function(r){ setTimeout(r,ms); }); }
async function kekFromCode(code,salt){
 var base=await crypto.subtle.importKey("raw",enc.encode(code),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",salt:salt,iterations:250000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function wrap(kek,raw){ var iv=rnd(12); var ct=await crypto.subtle.encrypt({name:"AES-GCM",iv:iv},kek,raw); return {iv:b64(iv),ct:b64(ct)}; }
function unwrap(kek,w){ return crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(w.iv)},kek,unb64(w.ct)); }
function vaultKey(raw){ return crypto.subtle.importKey("raw",raw,"AES-GCM",true,["encrypt","decrypt"]); }
async function persist(){
 var iv=rnd(12);
 var ct=await crypto.subtle.encrypt({name:"AES-GCM",iv:iv},KEY,enc.encode(JSON.stringify(VAULT.slice(0,500))));
 LS.setItem(DATA,JSON.stringify({iv:b64(iv),ct:b64(ct)}));
}
async function load(){
 var d=JSON.parse(LS.getItem(DATA)||"null");
 if(!d){ VAULT=[]; return; }
 VAULT=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(d.iv)},KEY,unb64(d.ct))));
}
saveVault=function(){ if(KEY) persist(); };
if(readMeta()) VAULT=[];   /* les entrées chiffrées ne sont lues qu'après le code */

/* ---- Windows Hello (WebAuthn avec l'extension PRF : le secret ne quitte jamais l'appareil) ---- */
async function helloSecret(id,salt){
 var r=await navigator.credentials.get({publicKey:{challenge:rnd(32),allowCredentials:[{type:"public-key",id:id,transports:["internal"]}],userVerification:"required",extensions:{prf:{eval:{first:salt}}},timeout:60000}});
 var p=r.getClientExtensionResults().prf;
 if(!p||!p.results||!p.results.first) throw new Error("Windows Hello ne fournit pas la clé nécessaire.");
 var base=await crypto.subtle.importKey("raw",p.results.first,"HKDF",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:new Uint8Array(0),info:enc.encode("wafari-coffre")},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
async function helloEnable(){
 if(!window.PublicKeyCredential||!navigator.credentials) throw new Error("Windows Hello n’est pas disponible ici.");
 if(!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) throw new Error("Windows Hello n’est pas configuré sur cet ordinateur.");
 var cred=await navigator.credentials.create({publicKey:{rp:{name:"Wafari"},user:{id:rnd(16),name:"wafari",displayName:"Wafari"},challenge:rnd(32),pubKeyCredParams:[{type:"public-key",alg:-7},{type:"public-key",alg:-257}],authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required",residentKey:"discouraged"},extensions:{prf:{}},timeout:60000}});
 var ext=cred.getClientExtensionResults();
 if(!ext.prf||!ext.prf.enabled) throw new Error("Cet ordinateur ne permet pas de protéger le coffre avec Windows Hello.");
 var salt=rnd(32), kek=await helloSecret(cred.rawId,salt);
 var m=readMeta(); m.hello={id:b64(cred.rawId),salt:b64(salt),w:await wrap(kek,await crypto.subtle.exportKey("raw",KEY))}; writeMeta(m);
}
async function helloUnlock(){
 var h=readMeta().hello, kek=await helloSecret(unb64(h.id),unb64(h.salt));
 KEY=await vaultKey(await unwrap(kek,h.w)); await load();
}

/* ---- fenêtres ---- */
function lock(){ KEY=null; VAULT=[]; clearTimeout(idle); }
function closeAll(){ var s=document.getElementById("sheet"); if(s) s.remove(); lock(); syncSite(); }
function bump(){ clearTimeout(idle); idle=setTimeout(closeAll,120000); }
function sheet(inner){
 var old=document.getElementById("sheet"), again=!!(old&&old.dataset.vault); if(old) old.remove();
 var d=document.createElement("div"); d.id="sheet"; d.dataset.vault="1"; if(again) d.classList.add("again");
 d.innerHTML='<div class="sheet wide vault">'+inner+'</div>';
 document.body.appendChild(d); syncSite();
 d.onclick=function(ev){ if(ev.target===d) closeAll(); };
 ["input","click","keydown"].forEach(function(n){ d.addEventListener(n,bump); }); bump();
 return d;
}
new MutationObserver(function(){
 if(!KEY) return;
 var s=document.getElementById("sheet"); if(!s||!s.dataset.vault){ lock(); syncSite(); }
}).observe(document.body,{childList:true});
function $(d,s){ return d.querySelector(s); }
function copy(text,msg){ try{ navigator.clipboard.writeText(text); toast(msg); }catch(e){} }
function enter(input,fn){ input.addEventListener("keydown",function(e){ if(e.key==="Enter"){ e.preventDefault(); fn(); } }); }
function late(d){
 /* la page native garde le focus clavier : on le rend d'abord à l'interface */
 try{ nativeInvoke("focus_ui",{}).catch(function(){}); }catch(e){}
 function go(){ var i=$(d,"input"); if(i&&document.activeElement!==i){ i.focus(); return false; } return true; }
 setTimeout(function(){ if(!go()) setTimeout(function(){ try{ nativeInvoke("focus_ui",{}).catch(function(){}); }catch(e){} setTimeout(go,60); },300); },90);
}

/* ---- création du code ---- */
function showCreate(){
 var d=sheet('<h3>Protéger vos mots de passe</h3><p class="note small">Choisissez un code : il chiffre vos mots de passe sur cet ordinateur et sera demandé à chaque ouverture. Il n’est enregistré nulle part. S’il est perdu, le coffre ne peut pas être récupéré.</p><input id="c1" type="password" placeholder="Code (6 caractères minimum)" autocomplete="off"><input id="c2" type="password" placeholder="Confirmer le code" autocomplete="off"><p class="verr" id="cerr"></p><div class="acts"><button id="cno">Annuler</button><button id="cok" class="pri">Créer le code</button></div>');
 var c1=$(d,"#c1"), c2=$(d,"#c2"), err=$(d,"#cerr");
 async function ok(){
  if(c1.value.length<6){ err.textContent="Le code doit comporter au moins 6 caractères."; return; }
  if(c1.value!==c2.value){ err.textContent="Les deux codes ne correspondent pas."; return; }
  err.textContent="Chiffrement…";
  var salt=rnd(16), raw=rnd(32), kek=await kekFromCode(c1.value,salt);
  KEY=await vaultKey(raw);
  writeMeta({v:2,salt:b64(salt),w:await wrap(kek,raw)});
  await persist(); LS.removeItem(LEGACY);
  showList();
 }
 $(d,"#cok").onclick=ok; $(d,"#cno").onclick=closeAll; enter(c1,ok); enter(c2,ok); late(d);
}

/* ---- déverrouillage ---- */
function showUnlock(after){
 var m=readMeta(), hello=!!(m&&m.hello&&window.PublicKeyCredential);
 var d=sheet('<h3>Mots de passe</h3><p class="note small">Saisissez votre code pour déverrouiller le coffre.</p><input id="c1" type="password" placeholder="Code" autocomplete="off"><p class="verr" id="cerr"></p><div class="acts">'+(hello?'<button id="chello">Windows Hello</button>':'')+'<button id="cok" class="pri">Déverrouiller</button></div><p class="vforgot"><a href="#" id="creset">Code oublié ? Effacer le coffre</a></p>');
 var c1=$(d,"#c1"), err=$(d,"#cerr"), busy=false, sure=false;
 async function ok(){
  if(busy) return; busy=true; err.textContent=""; var good=false;
  try{
   var kek=await kekFromCode(c1.value,unb64(m.salt));
   KEY=await vaultKey(await unwrap(kek,m.w)); await load(); fails=0; good=true;
  }catch(e){
   KEY=null; fails++; err.textContent="Code incorrect."; c1.value=""; await sleep(Math.min(5000,fails*700)); c1.focus();
  }
  busy=false;
  if(good) (after||showList)();
 }
 $(d,"#cok").onclick=ok; enter(c1,ok); late(d);
 if(hello) $(d,"#chello").onclick=async function(){
  var good=false;
  try{ await helloUnlock(); fails=0; good=true; }catch(e){ KEY=null; err.textContent="Windows Hello n’a pas pu déverrouiller le coffre."; }
  if(good) (after||showList)();
 };
 $(d,"#creset").onclick=function(ev){
  ev.preventDefault();
  if(!sure){ sure=true; this.textContent="Cliquez encore pour effacer définitivement tous les mots de passe"; return; }
  LS.removeItem(META); LS.removeItem(DATA); LS.removeItem(LEGACY); VAULT=[]; showCreate();
 };
}

/* ---- liste ---- */
function tile(name,size){ var t=document.createElement("span"); t.className="vtile"; t.style.setProperty("--ts",size+"px"); t.textContent=(name||"?").trim().charAt(0).toUpperCase(); return t; }
function showList(){
 var m=readMeta();
 var d=sheet('<h3>Mots de passe</h3><input id="vq" placeholder="Rechercher" spellcheck="false" autocomplete="off"><div class="vlist" id="vlist"></div><div class="vtools"><button id="vnew">Ajouter…</button><button id="vcode">Changer le code</button><button id="vhello"></button></div><div class="acts"><button id="vClose" class="pri">Terminé</button></div>');
 var q=$(d,"#vq"), l=$(d,"#vlist"), hb=$(d,"#vhello");
 function paint(){
  var t=(q.value||"").trim().toLowerCase(); l.innerHTML="";
  var rows=VAULT.filter(function(x){ return !t||(x.s||"").toLowerCase().indexOf(t)>=0||(x.u||"").toLowerCase().indexOf(t)>=0; });
  if(!rows.length){ var e=document.createElement("div"); e.className="vempty"; e.textContent=VAULT.length?"Aucun résultat":"Aucun mot de passe enregistré"; l.appendChild(e); return; }
  rows.forEach(function(x){
   var b=document.createElement("button"); b.className="vitem"; b.appendChild(tile(x.s,30));
   var s=document.createElement("span"); s.className="vtxt"; var n=document.createElement("b"); n.textContent=x.s; var u=document.createElement("small"); u.textContent=x.u||"sans identifiant"; s.appendChild(n); s.appendChild(u); b.appendChild(s);
   b.onclick=function(){ showDetail(x); }; l.appendChild(b);
  });
 }
 function label(){ var h=readMeta(); hb.textContent=h&&h.hello?"Désactiver Windows Hello":"Activer Windows Hello"; }
 paint(); label(); q.oninput=paint;
 $(d,"#vnew").onclick=function(){ showForm(null); };
 $(d,"#vcode").onclick=showChange;
 hb.onclick=async function(){
  var h=readMeta();
  if(h.hello){ delete h.hello; writeMeta(h); toast("Windows Hello désactivé"); label(); return; }
  try{ await helloEnable(); toast("Windows Hello activé"); }catch(e){ toast(e&&e.name==="Error"?e.message:(e&&e.name==="NotAllowedError"?"Windows Hello a été annulé":"Windows Hello n’a pas pu être activé ("+(e&&e.name||"erreur")+")")); }
  label();
 };
 $(d,"#vClose").onclick=closeAll;
}

/* ---- fiche d'une entrée ---- */
function showDetail(x){
 var d=sheet('<button class="vback" id="vback">‹ Mots de passe</button><div class="vhero"></div><h3 class="vname"></h3><div class="vrows"></div><div class="acts"><button id="vdel" class="dng">Supprimer</button><button id="vedit">Modifier</button></div>');
 var hero=$(d,".vhero"); hero.appendChild(tile(x.s,64)); $(d,".vname").textContent=x.s;
 var rows=$(d,".vrows");
 function row(label,val,opts){
  var r=document.createElement("div"); r.className="vr"; var a=document.createElement("span"); a.textContent=label;
  var b=document.createElement("span"); b.className="vv"; b.textContent=val||"";
  if(opts&&opts.muted) b.classList.add("muted");
  if(opts&&opts.copy){ b.classList.add("copy"); b.title="Cliquer pour copier"; b.onclick=function(){ copy(opts.copy,opts.msg); }; }
  r.appendChild(a); r.appendChild(b); rows.appendChild(r); return b;
 }
 row("Nom d’utilisateur",x.u||"—",{copy:x.u||"",msg:"Identifiant copié"});
 var dots="●".repeat(Math.min(Math.max((x.p||"").length,8),22));
 var pw=row("Mot de passe",dots,{copy:x.p||"",msg:"Mot de passe copié"}); pw.classList.add("pw");
 pw.onmouseenter=function(){ pw.textContent=x.p||""; pw.classList.add("shown"); };
 pw.onmouseleave=function(){ pw.textContent=dots; pw.classList.remove("shown"); };
 row("Site web",x.s);
 row("Modification",new Date(x.t||Date.now()).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}));
 row("Notes",x.n||"",{muted:!x.n});
 $(d,"#vback").onclick=showList; $(d,"#vedit").onclick=function(){ showForm(x); };
 var del=$(d,"#vdel"), sure=false;
 del.onclick=function(){
  if(!sure){ sure=true; del.textContent="Confirmer la suppression"; return; }
  VAULT=VAULT.filter(function(y){ return y!==x; }); persist(); toast("Supprimé"); showList();
 };
}

/* ---- ajout et modification ---- */
function showForm(x){
 var d=sheet('<h3>'+(x?"Modifier":"Nouveau mot de passe")+'</h3><div class="vform"><label>Site web<input id="fs" placeholder="lemonde.fr" spellcheck="false" autocomplete="off"></label><label>Nom d’utilisateur<input id="fu" autocomplete="off" spellcheck="false"></label><label>Mot de passe<span class="vpw"><input id="fp" autocomplete="off" spellcheck="false"><button id="fg" type="button">Suggérer</button></span></label><label>Notes<textarea id="fn" rows="2"></textarea></label></div><p class="verr" id="cerr"></p><div class="acts"><button id="fno">Annuler</button><button id="fok" class="pri">Enregistrer</button></div>');
 var fs=$(d,"#fs"), fu=$(d,"#fu"), fp=$(d,"#fp"), fn=$(d,"#fn"), err=$(d,"#cerr");
 fs.value=x?x.s:(function(){ try{ return vaultSite(); }catch(e){ return ""; } })(); fu.value=x?(x.u||""):""; fp.value=x?(x.p||""):""; fn.value=x?(x.n||""):"";
 $(d,"#fg").onclick=function(){ fp.value=genPw(18); fp.focus(); };
 $(d,"#fno").onclick=function(){ if(x) showDetail(x); else showList(); };
 $(d,"#fok").onclick=function(){
  var site=fs.value.trim().replace(/^https?:\/\//,"");
  if(!site){ err.textContent="Indiquez le site."; return; }
  var e=x||{}; e.s=site; e.u=fu.value.trim(); e.p=fp.value; e.n=fn.value.trim(); e.t=Date.now();
  if(!x) VAULT.unshift(e);
  persist(); toast(x?"Modifié":"Mot de passe enregistré"); showDetail(e);
 };
 late(d);
}

/* ---- changer le code ---- */
function showChange(){
 var d=sheet('<h3>Changer le code</h3><p class="note small">Le nouveau code remplace l’ancien. Vos mots de passe restent enregistrés.</p><input id="c1" type="password" placeholder="Nouveau code (6 caractères minimum)" autocomplete="off"><input id="c2" type="password" placeholder="Confirmer le nouveau code" autocomplete="off"><p class="verr" id="cerr"></p><div class="acts"><button id="cno">Annuler</button><button id="cok" class="pri">Changer le code</button></div>');
 var c1=$(d,"#c1"), c2=$(d,"#c2"), err=$(d,"#cerr");
 async function ok(){
  if(c1.value.length<6){ err.textContent="Le code doit comporter au moins 6 caractères."; return; }
  if(c1.value!==c2.value){ err.textContent="Les deux codes ne correspondent pas."; return; }
  var salt=rnd(16), kek=await kekFromCode(c1.value,salt), m=readMeta();
  m.salt=b64(salt); m.w=await wrap(kek,await crypto.subtle.exportKey("raw",KEY)); writeMeta(m);
  toast("Code modifié"); showList();
 }
 $(d,"#cok").onclick=ok; $(d,"#cno").onclick=showList; enter(c1,ok); enter(c2,ok); late(d);
}

/* ---- saisie automatique : la clé affichée dans un champ de connexion de la page ---- */
function hostOf(url){ try{ return new URL(url).hostname.replace(/^www\./,""); }catch(e){ return ""; } }
function siteMatch(entry,host){
 var s=(entry||"").toLowerCase().replace(/^www\./,"").split("/")[0], h=(host||"").toLowerCase();
 if(!s||!h) return false;
 return h===s||h.slice(-(s.length+1))==="."+s||(h.indexOf(".")>0&&s.slice(-(h.length+1))==="."+h);
}
function showChooser(t,ask){
 var host=hostOf(t.url), found=VAULT.filter(function(x){ return siteMatch(x.s,host); });
 var d=sheet('<h3>Remplir un mot de passe</h3><p class="note small"></p><div class="vlist" id="vlist"></div><div class="vtools"><button id="vall">Autres mots de passe…</button></div><div class="acts"><button id="vClose" class="pri">Annuler</button></div>');
 $(d,".note").textContent="Pour "+host;
 var l=$(d,"#vlist");
 if(ask&&ask.newPassword){
  var g=document.createElement("button"); g.className="vitem"; g.appendChild(tile("+",30));
  var gt=document.createElement("span"); gt.className="vtxt"; var gb=document.createElement("b"); gb.textContent="Utiliser un mot de passe sécurisé"; var gs=document.createElement("small"); gs.textContent="Généré ici et enregistré dans le coffre"; gt.appendChild(gb); gt.appendChild(gs); g.appendChild(gt);
  g.onclick=function(){
   var pw=genPw(18);
   nativeInvoke("autofill_fill",{tabId:t.siteId,user:"",pass:pw}).catch(nativeFailure);
   VAULT.unshift({s:host,u:String(ask.user||"").slice(0,200),p:pw,n:"",t:Date.now()}); persist();
   toast("Mot de passe sécurisé enregistré dans le coffre"); closeAll();
  };
  l.appendChild(g);
 }
 if(!found.length&&!(ask&&ask.newPassword)){
  var e=document.createElement("div"); e.className="vempty"; e.textContent="Aucun mot de passe enregistré pour ce site"; l.appendChild(e);
  var add=document.createElement("button"); add.className="vitem"; add.textContent="Ajouter un mot de passe pour "+host; add.onclick=function(){ showForm(null); }; l.appendChild(add);
 }
 found.forEach(function(x){
  var b=document.createElement("button"); b.className="vitem"; b.appendChild(tile(x.s,30));
  var s=document.createElement("span"); s.className="vtxt"; var n=document.createElement("b"); n.textContent=x.u||x.s; var u=document.createElement("small"); u.textContent=x.s; s.appendChild(n); s.appendChild(u); b.appendChild(s);
  b.onclick=function(){
   nativeInvoke("autofill_fill",{tabId:t.siteId,user:x.u||"",pass:x.p||""}).catch(nativeFailure);
   closeAll();
  };
  l.appendChild(b);
 });
 $(d,"#vall").onclick=showList; $(d,"#vClose").onclick=closeAll;
}
var lastAsk=0;
function askAutofill(p){
 var t=findTab(p&&p.tabId); if(!t||t!==tab()||!t.url) return;
 var now=Date.now(); if(now-lastAsk<1500||document.getElementById("sheet")) return; lastAsk=now;
 if(KEY){ showChooser(t,p); return; }
 if(readMeta()) showUnlock(function(){ showChooser(t,p); }); else showCreate();
}
(function(){
 var ev=window.__TAURI__&&window.__TAURI__.event;
 if(ev&&ev.listen) ev.listen("wafari-autofill-request",function(e){ askAutofill(e.payload); }).catch(function(){});
})();

/* ---- point d'entrée : tout le reste de l'appli appelle vaultView ---- */
vaultView=function(){
 if(KEY){ showList(); return; }
 if(readMeta()) showUnlock(); else showCreate();
};
})();

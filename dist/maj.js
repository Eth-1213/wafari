/* Mise à jour de Wafari : cherchée au lancement, toutes les heures et au retour sur la fenêtre.
   Rien ne s'installe sans un clic : un bandeau propose, puis montre l'avancement du téléchargement.
   Dans le navigateur de test, rien ne se passe, sauf avec « ?maj » (démonstration avec de fausses données). */
(function(){
"use strict";
var CHECK_EVERY=3600000, CHECK_SOON=900000;

function tauri(){ return window.__TAURI__||null; }
function enAppli(){ var t=tauri(); return !!(t&&t.updater&&t.updater.check); }
function demo(){ try{ return new URLSearchParams(location.search).has("maj"); }catch(e){ return false; } }

/* Numéro de version de l'application installée (vide dans le navigateur de test). */
function versionApp(){
 var t=tauri();
 if(t&&t.app&&t.app.getVersion) return t.app.getVersion().catch(function(){ return ""; });
 return Promise.resolve(demo()?"1.4.2":"");
}

/* Fausse mise à jour pour voir le bandeau et l'avancement sans rien installer. */
function fausse(){
 return {
  version:"9.9.9",
  download:function(suivre){
   suivre({event:"Started",data:{contentLength:100}});
   var i=0;
   return new Promise(function(fini){
    var t=setInterval(function(){
     i++; suivre({event:"Progress",data:{chunkLength:10}});
     if(i>=10){ clearInterval(t); suivre({event:"Finished"}); fini(); }
    },400);
   });
  },
  install:function(){ return Promise.resolve(); }
 };
}

function cherche(){
 if(demo()) return Promise.resolve(fausse());
 return tauri().updater.check({timeout:30000});
}

var maj=null, occupe=false, vuA=0, boite=null;

function montre(texte,bouton,pct){
 boite.hidden=false;
 boite.replaceChildren();
 var t=document.createElement("span"); t.className="maj-texte"; t.textContent=texte; boite.appendChild(t);
 if(pct!==undefined){
  var barre=document.createElement("span"); barre.className="maj-barre";
  var rempli=document.createElement("span"); rempli.style.width=pct+"%"; barre.appendChild(rempli); boite.appendChild(barre);
 }
 if(bouton){
  var b=document.createElement("button"); b.className="maj-bouton"; b.textContent=bouton; b.onclick=installe; boite.appendChild(b);
 }
}

/* « manuel » : demandé depuis les Réglages, on dit aussi quand tout est à jour. */
function regarde(manuel){
 if(occupe) return Promise.resolve();
 vuA=Date.now();
 return cherche().then(function(m){ maj=m||null; }, function(){ maj=null; if(manuel&&typeof toast==="function") toast("Recherche impossible pour le moment"); })
  .then(function(){
   if(maj) montre("Nouvelle version "+maj.version+" de Wafari","Mettre à jour");
   else{
    if(!occupe) boite.hidden=true;
    if(manuel&&typeof toast==="function"&&enAppliOuDemo()) toast("Wafari est à jour");
   }
  });
}
function enAppliOuDemo(){ return enAppli()||demo(); }

function invoke(c,a){ var t=tauri(); return t&&t.core&&t.core.invoke?t.core.invoke(c,a||{}):Promise.reject(new Error("pas d'appli")); }

/* Écran de mise à jour : d'abord la fenêtre native sans bordures (wafari-ui.exe --maj, même style que l'installateur) ;
   à défaut, la flèche en plein cadre dans la fenêtre de l'appli (maj-ecran.html). Au moins 15 secondes dans les deux cas :
   le téléchargement avance à l'écran, et l'installation, qui redémarre Wafari, ne se lance qu'une fois l'affichage terminé. */
function installe(){
 if(occupe||!maj) return;
 occupe=true;
 var natif=enAppli()?invoke("maj_fenetre").then(function(ok){ return !!ok; },function(){ return false; }):Promise.resolve(false);
 natif.then(suite);
}
function suite(natif){
 var f=null, sonde=null;
 if(!natif){
  f=document.createElement("iframe");
  f.id="majEcran"; f.title="Mise à jour de Wafari"; f.src="maj-ecran.html?app";
  f.style.cssText="position:fixed;left:0;top:0;width:100%;height:100%;border:0;z-index:2147483000;background:#1c1c1e";
  document.body.appendChild(f);
 }
 var total=0, fait=0, telecharge=false, pret=false, lance=false;
 function pct(p){
  if(natif){ invoke("maj_etat",{pct:p}).catch(function(){}); return; }
  try{ f.contentWindow.postMessage({pct:p},"*"); }catch(e){}
 }
 function ferme(){
  if(sonde){ clearInterval(sonde); sonde=null; }
  if(natif) invoke("maj_stop").catch(function(){});
  else{ removeEventListener("message",surMessage); if(f&&f.parentNode) f.parentNode.removeChild(f); }
 }
 function echec(){
  ferme();
  occupe=false;
  montre("La mise à jour n’a pas abouti.","Réessayer");
 }
 function tente(){
  if(!telecharge||!pret||lance) return;
  lance=true;
  Promise.resolve(maj.install()).then(function(){
   /* Dans la vraie appli, Wafari est déjà en train de redémarrer. Dans la démonstration : on referme l'écran. */
   if(demo()){ ferme(); occupe=false; montre("Démonstration terminée.",null); }
  }).catch(echec);
 }
 function surMessage(e){ if(f&&e.source===f.contentWindow&&e.data&&e.data.majPret){ pret=true; tente(); } }
 if(natif) sonde=setInterval(function(){ invoke("maj_pret").then(function(v){ if(v&&!pret){ pret=true; clearInterval(sonde); sonde=null; tente(); } },function(){}); },300);
 else addEventListener("message",surMessage);
 var suivi=function(e){
  if(e.event==="Started") total=e.data.contentLength||0;
  if(e.event==="Progress"){ fait+=e.data.chunkLength; if(total) pct(Math.min(90,Math.floor(90*fait/total))); }
  if(e.event==="Finished") pct(100);
 };
 /* Sans download/install séparés (anciennes versions du module), on retombe sur le comportement d'avant. */
 var dl=maj.download?maj.download(suivi):Promise.resolve(maj.downloadAndInstall(suivi));
 Promise.resolve(dl).then(function(){ telecharge=true; pct(100); if(maj.download) tente(); else lance=true; }).catch(echec);
}

function lanceMaj(){
 if(!enAppli()&&!demo()) return;
 boite=document.getElementById("maj"); if(!boite) return;
 addEventListener("focus",function(){ if(Date.now()-vuA>=CHECK_SOON) regarde(false); });
 regarde(false);
 setInterval(function(){ regarde(false); },CHECK_EVERY);
}

window.wafariMaj={ version:versionApp, cherche:function(){ if(!boite&&(enAppli()||demo())) boite=document.getElementById("maj"); return boite?regarde(true):Promise.resolve(); } };
lanceMaj();
})();

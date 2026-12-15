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
 return Promise.resolve(demo()?"1.3.0":"");
}

/* Fausse mise à jour pour voir le bandeau et l'avancement sans rien installer. */
function fausse(){
 return {
  version:"9.9.9",
  downloadAndInstall:function(suivre){
   suivre({event:"Started",data:{contentLength:100}});
   var i=0;
   return new Promise(function(fini){
    var t=setInterval(function(){
     i++; suivre({event:"Progress",data:{chunkLength:10}});
     if(i>=10){ clearInterval(t); suivre({event:"Finished"}); fini(); }
    },400);
   });
  }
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

function installe(){
 if(occupe||!maj) return;
 occupe=true;
 var total=0, fait=0;
 montre("Mise à jour de Wafari…",null,0);
 Promise.resolve(maj.downloadAndInstall(function(e){
  if(e.event==="Started") total=e.data.contentLength||0;
  if(e.event==="Progress"){
   fait+=e.data.chunkLength;
   if(total){ var p=Math.min(100,Math.floor(100*fait/total)); montre("Mise à jour de Wafari… "+p+" %",null,p); }
  }
  if(e.event==="Finished") montre("Installation… Wafari va redémarrer.",null,100);
 })).catch(function(){
  occupe=false;
  montre("La mise à jour n’a pas abouti.","Réessayer");
 });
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

/* Faux moteur natif : reproduit les commandes Tauri et dessine les pages PAR-DESSUS le HTML, comme WebView2. */
(function(){
 var L={}, V={}, CALLS=[], E=[];
 addEventListener('error',function(e){ E.push(e.message+' @'+String(e.filename).split('/').pop()+':'+e.lineno); });
 function emit(n,p){ (L[n]||[]).forEach(function(f){ f({payload:p}); }); }
 function host(u){ try{ return new URL(u).hostname.replace(/^www\./,''); }catch(e){ return u; } }
 function el(id){ var v=V[id]; if(!v.el){ v.el=document.createElement('div'); v.el.className='mockweb'; v.el.style.cssText='position:fixed;z-index:2147483000;background:#fff;color:#111;font:14px sans-serif;overflow:hidden;display:none'; document.documentElement.appendChild(v.el); } return v.el; }
 function paint(id){ var v=V[id]; el(id).innerHTML='<div style="height:64px;background:hsl('+(host(v.url).length*37%360)+',55%,45%);color:#fff;font:600 22px sans-serif;padding:20px">'+host(v.url)+'</div><div style="padding:18px">Page simulée : '+v.url+'</div>'; }
 function place(id,a){ var s=el(id).style; s.left=a.x+'px'; s.top=a.y+'px'; s.width=a.width+'px'; s.height=a.height+'px'; }
 function load(id){ var v=V[id]; emit('wafari-site-loading',{tabId:id,loading:true});
  setTimeout(function(){ if(!V[id]) return; paint(id);
   emit('wafari-site-state',{tabId:id,url:v.url,canBack:v.i>0,canForward:v.i<v.h.length-1});
   emit('wafari-site-title',{tabId:id,text:'Titre de '+host(v.url)});
   emit('wafari-site-loading',{tabId:id,loading:false}); },window.MOCK.delay); }
 var H={
  open_site:function(a){ var v=V[a.tabId]; if(!v){ v=V[a.tabId]={h:[a.url],i:0,url:a.url,vis:true}; place(a.tabId,a); el(a.tabId).style.display='block'; } else if(v.url!==a.url){ v.h=v.h.slice(0,v.i+1); v.h.push(a.url); v.i++; v.url=a.url; } load(a.tabId); },
  close_site:function(a){ if(V[a.tabId]){ el(a.tabId).remove(); delete V[a.tabId]; } },
  set_site_state:function(a){ var v=V[a.tabId]; if(!v) return; v.vis=a.visible; place(a.tabId,a); el(a.tabId).style.display=a.visible?'block':'none'; },
  site_action:function(a){ var v=V[a.tabId]; if(!v) return; if(a.action==='back'&&v.i>0) v.i--; else if(a.action==='forward'&&v.i<v.h.length-1) v.i++; else if(a.action==='stop') return; v.url=v.h[v.i]; load(a.tabId); },
  focus_ui:function(){ CALLS.push(['focus_ui']); },
  autofill_fill:function(a){ CALLS.push(['autofill_fill',a]); },
  capture_site:function(a){ var v=V[a.tabId]; setTimeout(function(){ emit('wafari-site-snapshot',{tabId:a.tabId,data:'data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="100%" height="100%" fill="#a43d62"/><text x="30" y="70" font-size="40" fill="#fff" font-family="sans-serif">'+(v?host(v.url):'')+' (capture)</text></svg>')}); },60); },
  find_in_page:function(){}, set_shield:function(){}, site_appearance:function(){},
  read_page:function(){ var p=''; for(var i=1;i<9;i++) p+='<p>Paragraphe '+i+' : un texte assez long pour être retenu par le mode lecture de Wafari, avec plusieurs phrases à la suite.</p>'; return '<html><head><title>Article</title></head><body><article><h1>Un article de démonstration</h1>'+p+'</article></body></html>'; },
  recents:function(){ return [['rapport.pdf','1,2 Mo',String(Date.now()-3600e3),'C:/Users/x/Downloads/rapport.pdf'],['photo.jpg','640 Ko',String(Date.now()-86400e3),'C:/Users/x/Downloads/photo.jpg']]; },
  export_bookmarks:function(){ return 'C:/x/wafari-signets.json'; }, import_bookmarks:function(){ return ''; }
 };
 window.MOCK={views:V,calls:CALLS,errors:E,emit:emit,delay:250};
 window.__TAURI__={core:{invoke:function(n,a){ CALLS.push(n); if(!H[n]) return Promise.reject(new Error('commande inconnue '+n)); return Promise.resolve(H[n](a||{})); }},
  event:{listen:function(n,f){ (L[n]=L[n]||[]).push(f); return Promise.resolve(function(){}); }},
  window:{getCurrentWindow:function(){ return {close:function(){CALLS.push('close')},minimize:function(){CALLS.push('min')},toggleMaximize:function(){CALLS.push('max')}}; }}};
})();

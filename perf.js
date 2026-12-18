/* ═══════════════════════════════════════════════════════════════
   KEV FUSION 2026 — PERF v27
   ADMIN : RAM + IndexedDB + miroirs  → fluidité maximale, sauvegarde locale
   TIERS : RAM uniquement, lecture Firebase directe, AUCUNE persistance
   Purge SW anciens à chaque boot · corrélation mémoïsée · rendu chunké
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  var SW_KEEP = "kev-fusion-v27";
  function el(i){return document.getElementById(i);}
  function val(i){var e=el(i);return e?e.value:"";}
  function esc(s){var d=document.createElement("div");d.textContent=String(s==null?"":s);return d.innerHTML;}
  function fmt(n){return Number(n).toLocaleString("fr-FR");}
  function isAdmin(){return sessionStorage.getItem("autodiag_admin")==="1";}
  function scheduleIdle(fn,ms){ if("requestIdleCallback" in window) requestIdleCallback(fn,{timeout:ms||1500}); else setTimeout(fn,80); }
  function sched(step){ if(document.body&&document.body.classList.contains("perf-low")) setTimeout(step,0); else requestAnimationFrame(step); }

  /* ── IndexedDB (admin only) ── */
  var DBN="kevfusion", STORE="kv", idb=null, idbReady=null;
  function openIDB(){
    if(idbReady) return idbReady;
    idbReady=new Promise(function(res,rej){
      if(!("indexedDB" in window)||!isAdmin()) return rej(new Error("no-idb"));
      var rq=indexedDB.open(DBN,1);
      rq.onupgradeneeded=function(){var d=rq.result; if(!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE);};
      rq.onsuccess=function(){idb=rq.result;res(idb);};
      rq.onerror=function(){rej(rq.error);};
    });
    return idbReady;
  }
  function idbGet(p){ return openIDB().then(function(d){return new Promise(function(res){var tx=d.transaction(STORE,"readonly"),rq=tx.objectStore(STORE).get(p);rq.onsuccess=function(){res(rq.result);};rq.onerror=function(){res(undefined);};});}).catch(function(){return undefined;}); }
  function idbSet(p,v){ return openIDB().then(function(d){return new Promise(function(res){var tx=d.transaction(STORE,"readwrite");tx.objectStore(STORE).put({t:Date.now(),v:v},p);tx.oncomplete=function(){res(true);};tx.onerror=function(){res(false);};});}).catch(function(){return false;}); }
  function idbBulk(o){ return openIDB().then(function(d){return new Promise(function(res){var tx=d.transaction(STORE,"readwrite"),st=tx.objectStore(STORE),n=Date.now();Object.keys(o).forEach(function(k){st.put({t:n,v:o[k]},k);});tx.oncomplete=function(){res(true);};tx.onerror=function(){res(false);};});}).catch(function(){return false;}); }

  /* ── RAM mirror ── */
  var MEM={};
  function ttlFor(p){ if(p==="data/version"||p==="data/release")return 10000; if(p.indexOf("data/motors")===0||p.indexOf("data/models")===0||p.indexOf("data/brands")===0)return 120000; return 30000; }
  function memGet(p){var e=MEM[p]; if(e&&performance.now()-e.t<ttlFor(p))return e.v; return undefined;}
  function memSet(p,v){MEM[p]={t:performance.now(),v:v};}
  function clearRAM(){MEM={};}

  var rawDbGet=window.dbGet, rawDbSet=window.dbSet, rawDbUpd=window.dbUpd;
  var KF_SEEDED="kf_idb_seeded_v26";

  /* lecture Firebase directe SANS miroir (tiers) */
  function tierNet(path){
    return new Promise(function(res,rej){
      var to=setTimeout(function(){rej(new Error("timeout"));},5000);
      db.ref(path).once("value").then(function(s){clearTimeout(to);res(s.val()||{});}).catch(function(e){clearTimeout(to);rej(e);});
    });
  }

  /* ── dbGet par rôle ── */
  if(typeof rawDbGet==="function"){
    window.dbGet=function(path){
      var m=memGet(path); if(m!==undefined) return Promise.resolve(m);
      if(isAdmin()){
        return idbGet(path).then(function(hit){
          if(hit&&hit.v!==undefined){ memSet(path,hit.v); if(Date.now()-hit.t>ttlFor(path)*20) scheduleIdle(function(){refresh(path);},1500); return hit.v; }
          return rawDbGet(path).then(function(v){ memSet(path,v); idbSet(path,v); return v; });
        });
      }
      return tierNet(path).then(function(v){ memSet(path,v); return v; },function(){ return {}; });
    };
  }
  if(typeof rawDbSet==="function"){
    window.dbSet=function(p,v){ memSet(p,v); if(isAdmin()){ idbSet(p,v); } return rawDbSet(p,v); };
  }
  if(typeof rawDbUpd==="function"){
    window.dbUpd=function(p,patch){ var cur=memGet(p)||{}; Object.assign(cur,patch); memSet(p,cur); if(isAdmin()) idbSet(p,cur); return rawDbUpd(p,patch); };
  }
  function refresh(path){ if(typeof rawDbGet!=="function")return; rawDbGet(path).then(function(v){memSet(path,v); if(isAdmin())idbSet(path,v); corrMemo.clear(); famMemo.clear();}).catch(function(){}); }

  /* ── Sauvegarde locale massive (ADMIN) ── */
  var PRELOAD_ADMIN=["data/brands","data/models","data/issues","data/expert","data/dtc","data/version","data/release"];
  var PRELOAD_TIER=["data/brands","data/models","data/version"];
  var seeding=false;
  async function seedLocal(force){
    if(!isAdmin()){ if(typeof notify==="function")notify("🔒 Sauvegarde locale réservée admin","error"); return false; }
    if(seeding) return false;
    if(!force && localStorage.getItem(KF_SEEDED)) return false;
    seeding=true; show("💾 Sauvegarde locale massive…");
    var bulk={};
    try{
      var bases=await Promise.all(PRELOAD_ADMIN.map(function(p){return rawDbGet(p);}));
      PRELOAD_ADMIN.forEach(function(p,i){bulk[p]=bases[i];});
      var models=bases[PRELOAD_ADMIN.indexOf("data/models")]||{};
      var ids=Object.keys(models), done=0;
      for(var i=0;i<ids.length;i+=40){
        var chunk=ids.slice(i,i+40);
        var res=await Promise.all(chunk.map(function(id){return rawDbGet("data/motors/"+id).catch(function(){return null;});}));
        chunk.forEach(function(id,j){ if(res[j]!=null) bulk["data/motors/"+id]=res[j]; });
        done+=chunk.length; show("💾 Motorisations "+done+"/"+ids.length);
      }
      await idbBulk(bulk);
      Object.keys(bulk).forEach(function(k){memSet(k,bulk[k]);});
      localStorage.setItem(KF_SEEDED,String(Date.now()));
      show("✅ Base locale : "+fmt(Object.keys(bulk).length)+" entrées");
      setTimeout(hide,2200); renderIDB(Object.keys(bulk).length);
      return true;
    }catch(e){ show("⚠️ Sauvegarde incomplète"); return false; }
    finally{ seeding=false; }
  }
  window.seedLocal=seedLocal;
  function renderIDB(nb){ var b=el("idb-box"); if(!b)return; b.innerHTML='<p class="meta idbline">💾 Cache IndexedDB : '+fmt(nb!=null?nb:Object.keys(MEM).length)+' entrées · seed : '+(localStorage.getItem(KF_SEEDED)?new Date(+localStorage.getItem(KF_SEEDED)).toLocaleString("fr-FR"):"jamais")+' · rôle : '+(isAdmin()?"admin (persistant)":"tiers (RAM seule)")+'</p>'; }

  function preloadAll(){
    var paths=isAdmin()?PRELOAD_ADMIN:PRELOAD_TIER;
    return Promise.all(paths.map(function(p){return window.dbGet(p).catch(function(){return null;});}));
  }

  /* ── mémoïsations ── */
  var famMemo=new Map();
  if(typeof window.familyAxes==="function"){ var rawFam=window.familyAxes; window.familyAxes=function(n){var k=String(n||"").toLowerCase();var v=famMemo.get(k);if(v===undefined){v=rawFam(n);if(famMemo.size>4000)famMemo.clear();famMemo.set(k,v);}return v;}; }
  var BOXES=["issues-box","tsb-box","expert-box","dtc-box","maint-box"];
  var corrMemo=new Map();
  function capture(k){var o={};BOXES.forEach(function(b){var e=el(b);if(e)o[b]=e.innerHTML;});corrMemo.set(k,o);if(corrMemo.size>40)corrMemo.delete(corrMemo.keys().next().value);}
  function apply(o){BOXES.forEach(function(b){var e=el(b);if(e&&o[b]!==undefined)e.innerHTML=o[b];}); if(window.__maintToolsRefresh)window.__maintToolsRefresh();}
  if(typeof window.correlate==="function"){ var rawCorr=window.correlate; window.correlate=async function(){ var k=curBrand+"|"+curModelId+"|"+val("sel-motor"); var h=corrMemo.get(k); if(h){apply(h); scheduleIdle(async function(){await rawCorr();capture(k);},900); return;} await rawCorr(); capture(k); }; }

  /* ── debounce ── */
  if(typeof window.doExpertSearch==="function"&&typeof window.doSearchDTC==="function"){
    var rE=window.doExpertSearch,rD=window.doSearchDTC,eT=null,dT=null,eF=false,eP=false,dF=false,dP=false;
    function pE(){if(eF)return;eF=true;(async function(){while(eP){eP=false;await rE();}eF=false;})();}
    function pD(){if(dF)return;dF=true;(async function(){while(dP){dP=false;await rD();}dF=false;})();}
    window.expertSearch=function(){clearTimeout(eT);eT=setTimeout(function(){eP=true;pE();},150);};
    window.searchDTC=function(){clearTimeout(dT);dT=setTimeout(function(){dP=true;pD();},150);};
  }

  /* ── recherche massive : plafond + cooldown pour tiers ── */
  var lastMass=0;
  if(typeof window.buildVehicleFiches==="function"&&typeof window.massSearch==="function"){
    window.massSearch=async function(){
      var cap=isAdmin()?MASS_LIMIT:Math.min(MASS_LIMIT,(window.TIER_MASS_CAP||600));
      var cd=window.TIER_MASS_COOLDOWN||0;
      if(!isAdmin()&&cd&&Date.now()-lastMass<cd){ notify("⏳ Patientez "+Math.ceil((cd-(Date.now()-lastMass))/1000)+" s (limitation anti-extraction)","error"); return; }
      lastMass=Date.now();
      var box=el("mass-box");
      if(!curBrand||!curModelName){notify("Sélectionnez marque + modèle","error");return;}
      var mi=val("sel-motor"), motor=mi!==""?motorsCache[mi]:null;
      if(!motor){notify("Sélectionnez une motorisation","error");return;}
      if(box)box.innerHTML='<p class="muted perf-spin">Balayage des 52 axes…</p>';
      var t0=performance.now();
      var mo=await window.dbGet("data/models/"+curModelId);
      var corr=buildVehicleFiches(curBrand,curModelName,motor,mo?mo.years:"");
      var ex=Object.values(await window.dbGet("data/expert"));
      var base=ex.filter(function(e){return e.brandId===curBrand&&fuzzy(e.model,curModelName)&&motorMatch(e.motor,motor);})
        .map(function(e){var o=Object.assign({},e);o.score=scoreFiche(e,curModelName,motor);return o;})
        .sort(function(a,b){return b.score-a.score;});
      var merged=base.concat(corr.list).slice(0,cap);
      massResult=merged;
      var ms=Math.round(performance.now()-t0);
      var counts={};merged.forEach(function(f){var k=f.type||"Autres";counts[k]=(counts[k]||0)+1;});
      var groups=Object.entries(counts).sort(function(a,b){return b[1]-a[1];});
      var head='<div class="issue-card deep"><strong>🔬 RECHERCHE MASSIVE — '+esc(curModelName)+" "+esc(motor.name)+"</strong>"+
        '<p class="meta">⚡ '+fmt(merged.length)+" fiches (plafond "+fmt(cap)+") · "+groups.length+" systèmes · "+ms+" ms</p>";
      if(corr.reasons.length)head+='<p class="warnline">★ '+corr.reasons.map(esc).join(" · ")+"</p>";
      head+='<p class="linkwrap">'+groups.map(function(g){return '<span class="chip chip-stat">'+esc(g[0])+" <b>"+g[1]+"</b></span>";}).join("")+"</p></div>";
      if(box)box.innerHTML=head; else return;
      var holder=document.createElement("div");box.appendChild(holder);
      var bar=document.createElement("div");bar.className="progress";bar.innerHTML='<div class="progress-bar" style="width:0"></div>';box.appendChild(bar);
      var pb=bar.firstElementChild,i=0,CH=60;
      await new Promise(function(res){
        function step(){
          var sl=merged.slice(i,i+CH);i+=CH;
          var w=document.createElement("div");w.innerHTML=sl.map(function(f){return expertCard(f,"");}).join("");
          var fr=document.createDocumentFragment();while(w.firstChild)fr.appendChild(w.firstChild);
          holder.appendChild(fr);
          if(pb)pb.style.width=Math.round(i/Math.max(1,merged.length)*100)+"%";
          if(i<merged.length)sched(step);else res();
        }
        sched(step);
      });
      bar.remove();
      var bn=brandsData[curBrand]?brandsData[curBrand].name:curBrand;
      box.insertAdjacentHTML("beforeend",sourceLinks(bn+" "+curModelName+" "+motor.name+" panne rappel TSB"));
      notify("🔬 "+fmt(merged.length)+" fiches en "+ms+" ms");
    };
  }

  /* ── hooks rôle ── */
  if(typeof window.loginAdmin==="function"){ var rawLogin=window.loginAdmin; window.loginAdmin=function(){ var was=isAdmin(); var r=rawLogin.apply(this,arguments); if(!was&&isAdmin()){ scheduleIdle(function(){seedLocal(false).then(function(ok){if(ok)notify("💾 Base sauvegardée localement (admin)");});},300); } return r; }; }
  if(typeof window.enterApp==="function"){ var rawEnter=window.enterApp; window.enterApp=async function(){ var r=await rawEnter.apply(this,arguments); scheduleIdle(preloadAll,200); renderIDB(); return r; }; }
  if(typeof window.broadcastRelease==="function"){ var rawBc=window.broadcastRelease; window.broadcastRelease=async function(){ var r=await rawBc.apply(this,arguments); clearRAM(); corrMemo.clear(); famMemo.clear(); scheduleIdle(preloadAll,400); return r; }; }
  if(typeof window.selfTest==="function"){ var rawSelf=window.selfTest; window.selfTest=function(q){ return new Promise(function(r){ scheduleIdle(async function(){ r(await rawSelf(q)); },600); }); }; }

  /* ── intégrité ── */
  var REQ=["BRANDS","MODELS_ALL","EXPERT","CAMPAIGNS","BULLETINS","UNIV","EG_GROUPS","EG_TOKEN_FUEL","EG_CANON","GENERIC","GENERIC_EXPERT","EV_LIST","TH_LIST","HY_LIST","TECH_MAP","TECH_PROTOCOL","TECH_ORGANS","TECH_DTC","MAINT_SPEC","MAINT_DEFAULT","MAINT_MOTOR_RULES","ENRICH_AXES","SEARCH_SYNONYMS","FAMILY_PRIORITY","firebaseConfig","db","buildMaintenanceHTML","autoEnrich","buildVehicleFiches","scoreFiche","familyAxes","expandQuery","hayMatches","correlate","massSearch","doExpertSearch","loadModels","loadMotors","ensureCatalog","tierAutoSync","broadcastRelease","repairInfo","fmtCost","fixBlock","seedLocal","securityAPI"];
  function verifyIntegrity(showMsg){
    var missing=[],present=0;
    REQ.forEach(function(g){ if(typeof window[g]!=="undefined")present++;else missing.push(g); });
    var warns=[];
    if(typeof MODELS_ALL!=="undefined"&&Array.isArray(MODELS_ALL)){var bad=MODELS_ALL.filter(function(r){return !(Array.isArray(r)&&r.length>=4);}).length;if(bad)warns.push(bad+" lignes catalogue malformées");}
    var ok=missing.length===0&&warns.length===0;
    window.__integReport={ok:ok,missing:missing,warns:warns,present:present,total:REQ.length};
    var box=el("integ-box");
    if(box)box.innerHTML='<p class="meta '+(ok?"integ-ok":"integ-ko")+'">🩺 Intégrité : '+present+"/"+REQ.length+" modules"+(missing.length?" · MANQUANTS : "+missing.join(", "):"")+(warns.length?" · ⚠️ "+warns.join(" · "):" · OK")+"</p>";
    if(showMsg)notify(ok?"🩺 Intégrité OK ("+present+" modules)":"🩺 Anomalies — console",ok?"":"error");
    return ok;
  }
  window.verifyIntegrity=verifyIntegrity;

  /* ── perf-low + css + hints + boot ── */
  var perfLow=false,rafT=false;
  function applyPerfLow(){if(perfLow)return;perfLow=true;document.body.classList.add("perf-low");throttle();}
  function throttle(){if(rafT)return;rafT=true;var raw=requestAnimationFrame,last=0;window.requestAnimationFrame=function(cb){return raw(function(t){if(t-last<50){window.requestAnimationFrame(cb);return;}last=t;cb(t);});};}
  function detectPerfLow(){
    var c=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
    if(c&&(c.saveData===true||/(^|-)2g$/.test(c.effectiveType||""))){applyPerfLow();return;}
    if((navigator.hardwareConcurrency||8)<=2){applyPerfLow();return;}
    if(navigator.deviceMemory&&navigator.deviceMemory<=2){applyPerfLow();return;}
    if(navigator.getBattery)navigator.getBattery().then(function(b){if(b.level<0.18&&!b.charging)applyPerfLow();}).catch(function(){});
  }
  function injectCSS(){
    var s=document.createElement("style");s.id="perf-css";
    s.textContent=[
      ".issue-card,.dtc-card{content-visibility:auto;contain-intrinsic-size:auto 210px}",
      ".card{contain:layout style}",
      ".chip,.srclink,.src,.badge,.pill{contain:layout style}",
      "*{-webkit-tap-highlight-color:transparent}body{touch-action:manipulation}",
      ".bg3d-car{background-image:url('https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=900&q=55')!important}",
      ".perf-low #ecg,.perf-low #maint-tools,.perf-low .aurora,.perf-low .scanline,.perf-low .grain,.perf-low .bg3d-obd{display:none!important}",
      ".perf-low .card,.perf-low .topbar,.perf-low .issue-card{backdrop-filter:none;-webkit-backdrop-filter:none}",
      ".perf-low .topbar-line,.perf-low .progress-bar{animation:none}",
      ".perf-spin::after{content:'';display:inline-block;width:12px;height:12px;margin-left:8px;border:2px solid #334155;border-top-color:#4ade80;border-radius:50%;animation:perfspin .7s linear infinite;vertical-align:-2px}",
      "@keyframes perfspin{to{transform:rotate(360deg)}}",
      ".fixline{font-size:12.5px;color:#cbd5e1;margin:6px 0;line-height:1.6}.fixline b{color:#4ade80}",
      ".costline{font-size:12.5px;color:#fbbf24;margin:4px 0;font-family:ui-monospace,monospace}",
      ".consline{font-size:12px;color:#fca5a5;margin:5px 0 2px;line-height:1.55;background:rgba(239,68,68,.07);border-left:3px solid #ef4444;border-radius:6px;padding:6px 9px}",
      ".idbline{color:#22d3ee}",
      ".boot-status{position:fixed;left:50%;bottom:18px;transform:translate(-50%,14px);z-index:9998;background:linear-gradient(120deg,#0c1424,#101c31);border:1px solid rgba(74,222,128,.35);color:#eef4fb;padding:9px 16px;border-radius:24px;font-size:12.5px;font-weight:600;box-shadow:0 12px 30px rgba(0,0,0,.55);opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;max-width:92%;text-align:center}",
      ".boot-status.show{opacity:1;transform:translate(-50%,0)}",
      ".integ-ok{color:#4ade80}.integ-ko{color:#fca5a5;background:rgba(239,68,68,.08);border-left:3px solid #ef4444;padding:8px 10px;border-radius:8px}"
    ].join("");
    document.head.appendChild(s);
  }
  function link(rel,href,cross){var l=document.createElement("link");l.rel=rel;l.href=href;if(cross)l.crossOrigin="";document.head.appendChild(l);}
  function hints(){
    link("preconnect","https://www.gstatic.com",true);link("preconnect","https://images.unsplash.com",true);
    link("dns-prefetch","https://www.rappel.conso.gouv.fr");link("dns-prefetch","https://ec.europa.eu");link("dns-prefetch","https://www.nhtsa.gov");
    try{ if(typeof firebaseConfig!=="undefined"&&firebaseConfig.databaseURL){var u=new URL(firebaseConfig.databaseURL);link("preconnect",u.origin,true);} }catch(e){}
  }
  function show(m){var b=el("boot-status");if(!b){b=document.createElement("div");b.id="boot-status";b.className="boot-status";document.body.appendChild(b);}b.textContent=m;b.classList.add("show");}
  function hide(){var b=el("boot-status");if(b)b.classList.remove("show");}

  addEventListener("online",function(){show("📶 Synchronisation…");preloadAll();});
  document.addEventListener("visibilitychange",function(){if(!document.hidden)scheduleIdle(preloadAll,600);});

  window.perfAPI={
    preload:preloadAll, seed:seedLocal, integrity:verifyIntegrity, clearRAM:clearRAM,
    clearCache:function(){ if(!isAdmin()){ if(typeof notify==="function")notify("🔒 Réservé admin","error"); return; } localStorage.removeItem(KF_SEEDED); openIDB().then(function(d){var tx=d.transaction(STORE,"readwrite");tx.objectStore(STORE).clear();tx.oncomplete=function(){location.reload();};}); },
    stats:function(){ return { role:isAdmin()?"admin":"tier", memEntries:Object.keys(MEM).length, seeded:!!localStorage.getItem(KF_SEEDED), perfLow:perfLow, integ:window.__integReport, tierCap:window.TIER_MASS_CAP }; }
  };

  function boot(){
    injectCSS(); hints(); detectPerfLow();
    // purge SW anciens dès le boot (le shell courant est conservé pour la fluidité)
    if("caches" in window){ caches.keys().then(function(ks){ ks.forEach(function(k){ if(k.indexOf(SW_KEEP)!==0) caches.delete(k); }); }).catch(function(){}); }
    show(isAdmin()?(localStorage.getItem(KF_SEEDED)?"✅ Cache local admin chargé":"💾 Premier lancement admin — sauvegarde locale…"):"🔄 Chargement (session tiers, aucune persistance)");
    scheduleIdle(function(){
      verifyIntegrity(false);
      preloadAll().then(function(){ renderIDB(); setTimeout(hide,1200); });
    },250);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();

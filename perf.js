/* ═══════════════════════════════════════════════════════════════
   KEV FUSION 2026 — PERF v25
   Objectif : latence quasi nulle à l'ouverture et en usage.
   · Cache local persistant (localStorage "kf_cache") = miroir DB
   · Préchargement complet au boot (marques/modèles/motorisations/
     fiches/campagnes/DTC/version/release) → tout est en RAM
   · dbGet/dbSet/dbUpd servent le cache, rafraîchissent en arrière-plan
   · Corrélation mémoïsée par véhicule (rendu instantané au retour)
   · Recherche massive calculée + rendue par chunks (DOM non bloqué)
   · Debounce + garde "un seul en vol" sur les recherches
   · Mode économie auto (saveData / CPU faible / batterie < 18 %)
   · Auto-vérification d'intégrité des fichiers chargés (console + UI)
   Chargé APRÈS app.js : surcharge propre des points chauds.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  /* ───────── utilitaires ───────── */
  function el(i) { return document.getElementById(i); }
  function val(i) { var e = el(i); return e ? e.value : ""; }
  function esc(s) { var d = document.createElement("div"); d.textContent = String(s == null ? "" : s); return d.innerHTML; }
  function fmt(n) { return Number(n).toLocaleString("fr-FR"); }
  function scheduleIdle(fn, ms) {
    if ("requestIdleCallback" in window) requestIdleCallback(fn, { timeout: ms || 1500 });
    else setTimeout(fn, 80);
  }
  function sched(step) {
    if (document.body && document.body.classList.contains("perf-low")) setTimeout(step, 0);
    else requestAnimationFrame(step);
  }
  function safeLS(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function readLS(k) { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch (e) { return {}; } }

  /* ══════════ CACHE LOCAL PERSISTANT ══════════ */
  var CK = "kf_cache_v25";
  var MEM = {};                       // miroir en mémoire (rapidité absolue)
  var memReady = false;               // vrai dès que le préchargement a rempli MEM
  var loadedAt = 0;                   // timestamp du dernier préchargement réseau
  var LOAD_TTL = 4 * 3600 * 1000;     // re-réseau max toutes les 4 h (hors diffusion admin)

  function loadMem() {
    try {
      var raw = localStorage.getItem(CK);
      if (raw) { MEM = JSON.parse(raw); memReady = true; }
    } catch (e) { MEM = {}; memReady = false; }
  }
  function saveMem() {
    try { localStorage.setItem(CK, JSON.stringify(MEM)); }
    catch (e) {
      // quota dépassé : purge des plus gros sous-arbres puis retry une fois
      try { delete MEM["data/expert"]; delete MEM["data/issues"]; localStorage.setItem(CK, JSON.stringify(MEM)); }
      catch (e2) { /* silencieux */ }
    }
  }
  function getSlice(path) {
    if (!path || path === "/") return MEM;
    var parts = path.split("/"), cur = MEM;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }
  function setSlice(path, value) {
    var parts = path.split("/"), cur = MEM;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }
  function delSlice(path) {
    var parts = path.split("/"), cur = MEM;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null) return;
      cur = cur[parts[i]];
    }
    delete cur[parts[parts.length - 1]];
  }
  loadMem();

  /* ══════════ PRÉCHARGEMENT COMPLET AU BOOT ══════════ */
  var PRELOAD_PATHS = ["data/brands", "data/models", "data/motors", "data/issues", "data/expert", "data/dtc", "data/version", "data/release"];
  var preloading = false;

  async function preloadAll(force) {
    if (preloading) return;
    if (!force && memReady && Date.now() - loadedAt < LOAD_TTL) return;
    if (typeof dbGet !== "function" || typeof db !== "object" || !db) return;
    preloading = true;
    showBootStatus("🔄 Chargement de la base…");
    try {
      var slices = await Promise.all(PRELOAD_PATHS.map(function (p) { return dbGet(p); }));
      PRELOAD_PATHS.forEach(function (p, i) { setSlice(p, slices[i]); });
      loadedAt = Date.now();
      memReady = true;
      saveMem();
      showBootStatus("✅ Base prête — " + countModels() + " modèles · " + countFiches() + " fiches");
      setTimeout(function () { hideBootStatus(); }, 1800);
      verifyIntegrity(false);
    } catch (e) {
      showBootStatus(memReady ? "⚠️ Réseau KO — cache local utilisé" : "❌ Base indisponible");
      console.warn("[PERF] preload:", e.message);
    } finally { preloading = false; }
  }

  function countModels() { var m = getSlice("data/models"); return m ? Object.keys(m).length : 0; }
  function countFiches() {
    var e = getSlice("data/expert"), i = getSlice("data/issues");
    return ((e ? Object.keys(e).length : 0) + (i ? Object.keys(i).length : 0));
  }

  /* bandeau de statut de chargement (très discret, disparaît vite) */
  function showBootStatus(msg) {
    var b = el("boot-status");
    if (!b) {
      b = document.createElement("div"); b.id = "boot-status"; b.className = "boot-status";
      document.body.appendChild(b);
    }
    b.textContent = msg; b.classList.add("show");
  }
  function hideBootStatus() { var b = el("boot-status"); if (b) b.classList.remove("show"); }

  /* ══════════ SURCHARGE DES LECTURES/ÉCRITURES ══════════ */
  var rawDbGet = window.dbGet, rawDbSet = window.dbSet, rawDbUpd = window.dbUpd;

  if (typeof rawDbGet === "function") {
    window.dbGet = function (path) {
      // 1) service immédiat depuis le cache mémoire/local si disponible
      var cached = getSlice(path);
      if (cached !== undefined) {
        // rafraîchissement en arrière-plan si périmé ou hors TTL global
        if (!memReady || Date.now() - loadedAt > LOAD_TTL) {
          scheduleIdle(function () { refreshPath(path); }, 1200);
        }
        return Promise.resolve(cached);
      }
      // 2) sinon lecture réseau + mise en cache
      return rawDbGet(path).then(function (v) {
        setSlice(path, v); saveMem();
        return v;
      });
    };
  }
  if (typeof rawDbSet === "function") {
    window.dbSet = function (path, v) {
      setSlice(path, v); saveMem();                 // écriture locale instantanée
      return rawDbSet(path, v);                     // puis réseau en parallèle
    };
  }
  if (typeof rawDbUpd === "function") {
    window.dbUpd = function (path, patch) {
      var cur = getSlice(path) || {};
      Object.assign(cur, patch); setSlice(path, cur); saveMem();
      return rawDbUpd(path, patch);
    };
  }

  async function refreshPath(path) {
    if (typeof rawDbGet !== "function") return;
    try {
      var fresh = await rawDbGet(path);
      setSlice(path, fresh); saveMem();
      // invalidation ciblée des mémos dépendants
      corrMemo.clear(); famMemo.clear();
    } catch (e) { /* conserve l'ancien */ }
  }

  /* ══════════ AUTO-VÉRIFICATION D'INTÉGRITÉ ══════════ */
  var REQUIRED_GLOBALS = [
    "BRANDS", "MODELS_ALL", "RAW", "EXPERT", "CAMPAIGNS", "BULLETINS", "UNIV",
    "EG_GROUPS", "EG_TOKEN_FUEL", "EG_CANON", "EG_NATIVE",
    "GENERIC", "GENERIC_EXPERT", "EV_LIST", "TH_LIST", "HY_LIST",
    "TECH_MAP", "TECH_PROTOCOL", "TECH_ORGANS", "TECH_DTC",
    "MAINT_SPEC", "MAINT_DEFAULT", "MAINT_MOTOR_RULES",
    "ENRICH_AXES", "SEARCH_SYNONYMS", "FAMILY_PRIORITY",
    "firebaseConfig", "db", "usersData", "brandsData", "motorsCache",
    "buildMaintenanceHTML", "autoEnrich", "buildVehicleFiches", "scoreFiche",
    "familyAxes", "expandQuery", "hayMatches", "correlate", "massSearch",
    "doExpertSearch", "doSearchDTC", "loadModels", "loadMotors", "ensureCatalog",
    "tierAutoSync", "broadcastRelease", "watchRelease", "renderAdmin", "loginAdmin"
  ];
  function verifyIntegrity(showMsg) {
    var missing = [], present = 0;
    REQUIRED_GLOBALS.forEach(function (g) {
      if (typeof window[g] === "undefined") missing.push(g); else present++;
    });
    // cohérence interne minimale
    var warns = [];
    if (typeof MODELS_ALL !== "undefined" && Array.isArray(MODELS_ALL)) {
      var badRows = MODELS_ALL.filter(function (r) { return !(Array.isArray(r) && r.length >= 4); }).length;
      if (badRows) warns.push(badRows + " lignes catalogue malformées");
    }
    if (typeof ENRICH_AXES !== "undefined" && Array.isArray(ENRICH_AXES)) {
      var dup = new Set(), dups = 0;
      ENRICH_AXES.forEach(function (a) { if (dup.has(a.k)) dups++; dup.add(a.k); });
      if (dups) warns.push(dups + " axes enrich doublons");
    }
    var ok = missing.length === 0 && warns.length === 0;
    window.__integReport = { ok: ok, missing: missing, warns: warns, present: present, total: REQUIRED_GLOBALS.length };
    var box = el("integ-box");
    if (box) {
      box.innerHTML = '<p class="meta ' + (ok ? "integ-ok" : "integ-ko") + '">🩺 Intégrité fichiers : ' +
        present + "/" + REQUIRED_GLOBALS.length + " modules présents" +
        (missing.length ? " · MANQUANTS : " + missing.join(", ") : "") +
        (warns.length ? " · ⚠️ " + warns.join(" · ") : " · aucune anomalie") + "</p>";
    }
    if (missing.length) console.error("[INTEGRITE] globals manquants :", missing);
    if (warns.length) console.warn("[INTEGRITE]", warns);
    if (showMsg) notify(ok ? "🩺 Intégrité OK (" + present + " modules)" : "🩺 Anomalies détectées — voir console", ok ? "" : "error");
    return ok;
  }

  /* ══════════ MÉMOISATION FAMILY AXES ══════════ */
  var famMemo = new Map();
  if (typeof window.familyAxes === "function") {
    var rawFam = window.familyAxes;
    window.familyAxes = function (n) {
      var k = String(n || "").toLowerCase();
      var v = famMemo.get(k);
      if (v === undefined) { v = rawFam(n); if (famMemo.size > 4000) famMemo.clear(); famMemo.set(k, v); }
      return v;
    };
  }

  /* ══════════ CORRéLATION MéMOISéE (rendu instantané au retour) ══════════ */
  var BOXES = ["issues-box", "tsb-box", "expert-box", "dtc-box", "maint-box"];
  var corrMemo = new Map();
  function captureCorr(key) {
    var o = {};
    BOXES.forEach(function (b) { var e = el(b); if (e) o[b] = e.innerHTML; });
    corrMemo.set(key, o);
    if (corrMemo.size > 40) corrMemo.delete(corrMemo.keys().next().value);
  }
  function applyCorr(o) {
    BOXES.forEach(function (b) { var e = el(b); if (e && o[b] !== undefined) e.innerHTML = o[b]; });
    if (window.__maintToolsRefresh) window.__maintToolsRefresh();
  }
  if (typeof window.correlate === "function") {
    var rawCorr = window.correlate;
    window.correlate = async function () {
      var key = curBrand + "|" + curModelId + "|" + val("sel-motor");
      var hit = corrMemo.get(key);
      if (hit) {
        applyCorr(hit);                                   // affichage immédiat
        scheduleIdle(async function () {                  // puis recalcul frais en tâche creuse
          await rawCorr(); captureCorr(key);
        }, 900);
        return;
      }
      await rawCorr();
      captureCorr(key);
    };
  }

  /* ══════════ DÉBOUNCE + GARDE "UN SEUL EN VOL" ══════════ */
  if (typeof window.doExpertSearch === "function" && typeof window.doSearchDTC === "function") {
    var rawDoExpert = window.doExpertSearch, rawDoDTC = window.doSearchDTC;
    var esT = null, dsT = null, esFly = false, esPend = false, dsFly = false, dsPend = false;
    function pumpExpert() { if (esFly) return; esFly = true; (async function () { while (esPend) { esPend = false; await rawDoExpert(); } esFly = false; })(); }
    function pumpDtc() { if (dsFly) return; dsFly = true; (async function () { while (dsPend) { dsPend = false; await rawDoDTC(); } dsFly = false; })(); }
    window.expertSearch = function () { clearTimeout(esT); esT = setTimeout(function () { esPend = true; pumpExpert(); }, 150); };
    window.searchDTC = function () { clearTimeout(dsT); dsT = setTimeout(function () { dsPend = true; pumpDtc(); }, 150); };
  }

  /* ══════════ RECHERCHE MASSIVE : CALCUL SYNCHRONE + RENDU CHUNKé ══════════ */
  if (typeof window.buildVehicleFiches === "function" && typeof window.massSearch === "function") {
    window.massSearch = async function () {
      var box = el("mass-box");
      if (!curBrand || !curModelName) { notify("Sélectionnez marque + modèle", "error"); return; }
      var mi = val("sel-motor");
      var motor = mi !== "" ? motorsCache[mi] : null;
      if (!motor) { notify("Sélectionnez une motorisation pour la corrélation", "error"); return; }
      if (box) box.innerHTML = '<p class="muted perf-spin">Balayage des 52 axes techniques…</p>';
      var t0 = performance.now();

      var mo = await window.dbGet("data/models/" + curModelId);
      var corr = buildVehicleFiches(curBrand, curModelName, motor, mo ? mo.years : "");
      var ex = Object.values(await window.dbGet("data/expert"));
      var base = ex.filter(function (e) { return e.brandId === curBrand && fuzzy(e.model, curModelName) && motorMatch(e.motor, motor); })
        .map(function (e) { var o = Object.assign({}, e); o.score = scoreFiche(e, curModelName, motor); return o; })
        .sort(function (a, b) { return b.score - a.score; });
      var merged = base.concat(corr.list).slice(0, MASS_LIMIT);
      massResult = merged;
      var calcMs = Math.round(performance.now() - t0);

      var counts = {};
      merged.forEach(function (f) { var k = f.type || "Autres"; counts[k] = (counts[k] || 0) + 1; });
      var groups = Object.entries(counts).sort(function (a, b) { return b[1] - a[1]; });

      var head = '<div class="issue-card deep"><strong>🔬 RECHERCHE MASSIVE CORRÉLÉE — ' + esc(curModelName) + " " + esc(motor.name) + "</strong>" +
        '<p class="meta">⚡ ' + fmt(merged.length) + " fiches · " + groups.length + " systèmes · calcul " + calcMs + " ms · énergie " + FUELS[motor.fuel] + "</p>";
      if (corr.reasons.length) head += '<p class="warnline">★ ' + corr.reasons.map(esc).join(" · ") + "</p>";
      head += '<p class="linkwrap">' + groups.map(function (g) { return '<span class="chip chip-stat">' + esc(g[0]) + " <b>" + g[1] + "</b></span>"; }).join("") + "</p></div>";
      if (box) box.innerHTML = head; else return;

      var holder = document.createElement("div"); box.appendChild(holder);
      var bar = document.createElement("div"); bar.className = "progress";
      bar.innerHTML = '<div class="progress-bar" style="width:0"></div>'; box.appendChild(bar);
      var pbar = bar.firstElementChild;

      var i = 0, CH = 60;
      await new Promise(function (res) {
        function step() {
          var slice = merged.slice(i, i + CH); i += CH;
          var wrap = document.createElement("div");
          wrap.innerHTML = slice.map(function (f) { return expertCard(f, ""); }).join("");
          var frag = document.createDocumentFragment();
          while (wrap.firstChild) frag.appendChild(wrap.firstChild);
          holder.appendChild(frag);
          if (pbar) pbar.style.width = Math.round((i / Math.max(1, merged.length)) * 100) + "%";
          if (i < merged.length) sched(step); else res();
        }
        sched(step);
      });
      bar.remove();
      var bn = brandsData[curBrand] ? brandsData[curBrand].name : curBrand;
      box.insertAdjacentHTML("beforeend", sourceLinks(bn + " " + curModelName + " " + motor.name + " panne rappel TSB"));
      notify("🔬 " + fmt(merged.length) + " fiches corrélées en " + calcMs + " ms");
    };
  }

  /* ══════════ DIFFéRER LES TôNES NON CRITIQUES ══════════ */
  if (typeof window.selfTest === "function") {
    var rawSelf = window.selfTest;
    window.selfTest = function (q) {
      return new Promise(function (r) { scheduleIdle(async function () { r(await rawSelf(q)); }, 600); });
    };
  }
  if (typeof window.enterApp === "function") {
    var rawEnter = window.enterApp;
    window.enterApp = async function () {
      var r = await rawEnter.apply(this, arguments);
      scheduleIdle(preloadAll, 200);
      return r;
    };
  }
  // la diffusion admin invalide le cache pour forcer un rechargement frais chez tous
  if (typeof window.broadcastRelease === "function") {
    var rawBroadcast = window.broadcastRelease;
    window.broadcastRelease = async function () {
      var r = await rawBroadcast.apply(this, arguments);
      loadedAt = 0;                    // prochain watchRelease -> refresh complet
      corrMemo.clear(); famMemo.clear();
      return r;
    };
  }
  // tierAutoSync profite déjà du cache ; on force juste un refresh léger après
  if (typeof window.tierAutoSync === "function") {
    var rawTier = window.tierAutoSync;
    window.tierAutoSync = async function (silent) {
      var r = await rawTier.call(this, silent);
      scheduleIdle(preloadAll, 300);
      return r;
    };
  }

  /* ══════════ MODE éCONOMIE AUTOMATIQUE ══════════ */
  var perfLow = false;
  function applyPerfLow() {
    if (perfLow) return; perfLow = true;
    document.body.classList.add("perf-low");
    throttleRAF();
  }
  function detectPerfLow() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (c && (c.saveData === true || /(^|-)2g$/.test(c.effectiveType || ""))) { applyPerfLow(); return; }
    if ((navigator.hardwareConcurrency || 8) <= 2) { applyPerfLow(); return; }
    if (navigator.deviceMemory && navigator.deviceMemory <= 2) { applyPerfLow(); return; }
    if (navigator.getBattery) {
      navigator.getBattery().then(function (b) {
        if (b.level < 0.18 && !b.charging) applyPerfLow();
        b.addEventListener && b.addEventListener("levelchange", function () { if (b.level < 0.18 && !b.charging) applyPerfLow(); });
      }).catch(function () {});
    }
  }
  var rafThrottled = false;
  function throttleRAF() {
    if (rafThrottled) return; rafThrottled = true;
    var raw = window.requestAnimationFrame, last = 0;
    window.requestAnimationFrame = function (cb) {
      return raw(function (t) {
        if (t - last < 50) { window.requestAnimationFrame(cb); return; }
        last = t; cb(t);
      });
    };
  }

  /* ══════════ CSS PERFORMANCE INJECTé ══════════ */
  var PERF_CSS = [
    ".issue-card,.dtc-card{content-visibility:auto;contain-intrinsic-size:auto 170px}",
    ".card{contain:layout style}",
    ".chip,.srclink,.src,.badge,.pill{contain:layout style}",
    "*{-webkit-tap-highlight-color:transparent}",
    "body{touch-action:manipulation}",
    "select,input,textarea{transition:border-color .12s ease,box-shadow .12s ease}",
    ".bg3d-car{background-image:url('https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=900&q=55')!important}",
    ".perf-low #ecg,.perf-low #maint-tools,.perf-low .aurora,.perf-low .scanline,.perf-low .grain,.perf-low .bg3d-obd{display:none!important}",
    ".perf-low .card,.perf-low .topbar,.perf-low .issue-card{backdrop-filter:none;-webkit-backdrop-filter:none}",
    ".perf-low .bg3d-car{filter:none;opacity:.38}",
    ".perf-low .topbar-line,.perf-low .progress-bar{animation:none}",
    ".perf-spin::after{content:'';display:inline-block;width:12px;height:12px;margin-left:8px;border:2px solid #334155;border-top-color:#4ade80;border-radius:50%;animation:perfspin .7s linear infinite;vertical-align:-2px}",
    "@keyframes perfspin{to{transform:rotate(360deg)}}",
    ".boot-status{position:fixed;left:50%;bottom:18px;transform:translate(-50%,14px);z-index:9998;",
    "background:linear-gradient(120deg,#0c1424,#101c31);border:1px solid rgba(74,222,128,.35);color:#eef4fb;",
    "padding:9px 16px;border-radius:24px;font-size:12.5px;font-weight:600;letter-spacing:.02em;",
    "box-shadow:0 12px 30px rgba(0,0,0,.55);opacity:0;pointer-events:none;transition:opacity .3s,transform .3s;max-width:92%;text-align:center}",
    ".boot-status.show{opacity:1;transform:translate(-50%,0)}",
    ".integ-ok{color:#4ade80}.integ-ko{color:#fca5a5;background:rgba(239,68,68,.08);border-left:3px solid #ef4444;padding:8px 10px;border-radius:8px}",
    "@media (prefers-reduced-motion:reduce){.aurora,.scanline,.topbar-line{animation:none!important}}"
  ].join("");
  function injectCSS() {
    var s = document.createElement("style");
    s.id = "perf-css"; s.textContent = PERF_CSS;
    document.head.appendChild(s);
  }

  /* ══════════ PRéCONNEXIONS ══════════ */
  function link(rel, href, cross) {
    var l = document.createElement("link");
    l.rel = rel; l.href = href; if (cross) l.crossOrigin = "";
    document.head.appendChild(l);
  }
  function setupNetworkHints() {
    link("preconnect", "https://www.gstatic.com", true);
    link("preconnect", "https://images.unsplash.com", true);
    link("dns-prefetch", "https://www.rappel.conso.gouv.fr");
    link("dns-prefetch", "https://ec.europa.eu");
    link("dns-prefetch", "https://www.nhtsa.gov");
    try {
      if (typeof firebaseConfig !== "undefined" && firebaseConfig.databaseURL) {
        var u = new URL(firebaseConfig.databaseURL);
        link("preconnect", u.origin, true);
        link("dns-prefetch", "https://" + u.hostname);
      }
      if (typeof firebaseConfig !== "undefined" && firebaseConfig.authDomain) link("preconnect", "https://" + firebaseConfig.authDomain, true);
    } catch (e) {}
  }

  /* ══════════ éCOUTES DE RAFAîCHISSEMENT ══════════ */
  addEventListener("online", function () {
    showBootStatus("📶 Connexion rétablie — synchronisation…");
    preloadAll(true);
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) scheduleIdle(function () { preloadAll(false); }, 600);
  });
  // sauvegarde périodique légère du cache (au cas où une mutation locale aurait eu lieu)
  setInterval(saveMem, 30000);

  /* ══════════ EXPOSITION POUR DEBUG / ADMIN ══════════ */
  window.perfAPI = {
    preload: preloadAll,
    integrity: verifyIntegrity,
    clearCache: function () { localStorage.removeItem(CK); MEM = {}; memReady = false; location.reload(); },
    stats: function () {
      return {
        memReady: memReady,
        loadedAt: loadedAt ? new Date(loadedAt).toLocaleTimeString("fr-FR") : "—",
        cacheSizeKB: Math.round((localStorage.getItem(CK) || "").length / 1024),
        models: countModels(),
        fiches: countFiches(),
        perfLow: perfLow,
        integ: window.__integReport
      };
    }
  };

  /* ══════════ BOOT ══════════ */
  function boot() {
    injectCSS();
    setupNetworkHints();
    detectPerfLow();
    // premier rendu : utilise immédiatement le cache local si présent (latence ~0)
    if (memReady) showBootStatus("✅ Cache local chargé — " + countModels() + " modèles");
    else showBootStatus("🔄 Première ouverture — chargement de la base…");
    // ensuite : vérifie/intègre + recharge réseau si nécessaire
    scheduleIdle(function () {
      verifyIntegrity(false);
      preloadAll(!memReady);
    }, 300);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

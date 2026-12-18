/* ═══════════════════════════════════════════════════════════════
   KEV FUSION 2026 — SECURITY v27
   · Purge des caches à chaque lancement (SW anciens, miroirs, IDB tiers)
   · Tiers : AUCUNE persistance locale (RAM seule) → rien à copier
   · Admin : sauvegarde locale IndexedDB autorisée (fluidité)
   · Import / Export / Restauration / Copie : ADMIN UNIQUEMENT (double garde)
   · Anti-copie UI : sélection, clic-droit, copier/couper, drag désactivés
   · Filigrane traçable (rôle + appareil) sur tout l'écran et les rapports
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  var SW_KEEP = "kev-fusion-v27";
  window.TIER_MASS_CAP = 600;          // plafond de fiches par recherche massive pour un tiers
  window.TIER_MASS_COOLDOWN = 4000;    // ms entre deux recherches massives pour un tiers

  function role() { return sessionStorage.getItem("autodiag_admin") === "1" ? "admin" : "tier"; }
  function isAdmin() { return role() === "admin"; }
  function el(i) { return document.getElementById(i); }
  function notifySafe(m, t) { if (typeof window.notify === "function") window.notify(m, t); }

  /* ───────── IndexedDB : vidage (tiers) ───────── */
  function idbClear() {
    return new Promise(function (res) {
      if (!("indexedDB" in window)) return res(false);
      var rq = indexedDB.open("kevfusion", 1);
      rq.onupgradeneeded = function () { var d = rq.result; if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv"); };
      rq.onsuccess = function () {
        try {
          var d = rq.result, tx = d.transaction("kv", "readwrite");
          tx.objectStore("kv").clear();
          tx.oncomplete = function () { d.close(); res(true); };
          tx.onerror = function () { d.close(); res(false); };
        } catch (e) { res(false); }
      };
      rq.onerror = function () { res(false); };
    });
  }

  /* ───────── PURGE À CHAQUE LANCEMENT ───────── */
  function purgeLaunch() {
    var tier = !isAdmin();
    // 1) Service Worker : supprime toutes les versions de cache SAUF la courante
    if ("caches" in window) {
      caches.keys().then(function (ks) {
        ks.forEach(function (k) { if (k.indexOf(SW_KEEP) !== 0) caches.delete(k); });
      }).catch(function () {});
    }
    // 2) localStorage : miroirs de base + flags de seed
    var kill = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k) continue;
      if (/^mir_/.test(k)) kill.push(k);
      if (tier && /^kf_idb_seeded/.test(k)) kill.push(k);
      if (tier && /^kf_cache/.test(k)) kill.push(k);
    }
    kill.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    // 3) IndexedDB : vidé pour un tiers (aucune base locale copiable)
    if (tier) idbClear();
    // 4) RAM : vidée par perf.clearRAM au logout ; ici on repart propre
    if (window.perfAPI && window.perfAPI.clearRAM) window.perfAPI.clearRAM();
    console.info("[SECURITY] purge lancement · rôle=" + role() + " · entrées purgées=" + kill.length);
  }

  /* ───────── GARDE ADMIN (double verrou import/export) ───────── */
  function assertAdmin(label) {
    if (isAdmin()) return true;
    notifySafe("🔒 " + label + " : réservé administrateur", "error");
    console.warn("[SECURITY] tentative " + label + " bloquée (rôle=" + role() + ")");
    return false;
  }
  ["exportJSON", "copyJSON", "restoreJSON", "importJSON", "buildExport"].forEach(function (fn) {
    if (typeof window[fn] !== "function") return;
    var raw = window[fn];
    window[fn] = function () {
      if (!assertAdmin(fn)) return Promise.resolve(undefined);
      return raw.apply(this, arguments);
    };
  });
  // shareAPK reste admin (déjà gardé) ; on renforce seedLocal
  if (typeof window.seedLocal === "function") {
    var rawSeed = window.seedLocal;
    window.seedLocal = function (force) {
      if (!assertAdmin("sauvegarde locale")) return Promise.resolve(false);
      return rawSeed.call(this, force);
    };
  }
  if (window.perfAPI) {
    var rawClear = window.perfAPI.clearCache;
    window.perfAPI.clearCache = function () { if (!assertAdmin("purge cache")) return; return rawClear && rawClear(); };
  }

  /* ───────── Purge RAM au logout / reset (tiers & admin) ───────── */
  ["logoutApp", "resetSession", "logoutAdmin"].forEach(function (fn) {
    if (typeof window[fn] !== "function") return;
    var raw = window[fn];
    window[fn] = function () {
      var r = raw.apply(this, arguments);
      try { if (window.perfAPI && window.perfAPI.clearRAM) window.perfAPI.clearRAM(); } catch (e) {}
      if (!isAdmin()) idbClear();
      return r;
    };
  });

  /* ───────── ANTI-COPIE UI ───────── */
  function injectAntiCopyCSS() {
    var s = document.createElement("style");
    s.id = "sec-css";
    s.textContent = [
      ".card,.issue-card,.dtc-card,.table-shell,table,th,td,.hero,.feature,.maint-wrap,#maint-box{",
      "  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none}",
      "input,textarea,select,.kf-allow{-webkit-user-select:text;user-select:text;-webkit-touch-callout:default}",
      "::selection{background:transparent;color:inherit}",
      "#kf-watermark{position:fixed;inset:0;z-index:9990;pointer-events:none;opacity:.05;",
      "  background-repeat:repeat;background-size:340px 220px;mix-blend-mode:overlay}"
    ].join("");
    document.head.appendChild(s);
  }
  function bindAntiCopy() {
    document.addEventListener("contextmenu", function (e) {
      if (e.target.closest("input,textarea,select")) return;
      e.preventDefault();
    });
    document.addEventListener("copy", function (e) {
      if (e.target.closest("input,textarea")) return;
      e.preventDefault();
      notifySafe("🔒 Copie désactivée (protection de la base)", "error");
    });
    document.addEventListener("cut", function (e) {
      if (e.target.closest("input,textarea")) return;
      e.preventDefault();
    });
    document.addEventListener("dragstart", function (e) {
      if (!e.target.closest("input,textarea")) e.preventDefault();
    });
    document.addEventListener("selectstart", function (e) {
      if (e.target.closest("input,textarea,select,.kf-allow")) return;
      e.preventDefault();
    });
    document.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "s", "u", "p"].indexOf(String(e.key).toLowerCase()) !== -1) {
        if (String(e.key).toLowerCase() === "p") return; // impression rapport autorisée
        e.preventDefault();
        notifySafe("🔒 Raccourci désactivé (protection de la base)", "error");
      }
    });
  }
  function watermark() {
    var dev = "DEV";
    try { dev = localStorage.getItem("autodiag_device") || "DEV"; } catch (e) {}
    var txt = "KEV FUSION 2026 · " + role().toUpperCase() + " · " + dev;
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='340' height='220'>" +
      "<g transform='rotate(-28 170 110)'>" +
      "<text x='20' y='110' font-family='monospace' font-size='15' fill='#ffffff'>" + txt + "</text>" +
      "</g></svg>";
    var d = document.createElement("div");
    d.id = "kf-watermark";
    d.style.backgroundImage = "url(\"data:image/svg+xml," + encodeURIComponent(svg) + "\")";
    document.body.appendChild(d);
  }

  /* ───────── Bouton admin : purge manuelle ───────── */
  function injectAdminPurge() {
    var box = el("tab-access");
    if (!box || el("sec-purge-btn")) return;
    var b = document.createElement("button");
    b.id = "sec-purge-btn"; b.className = "btn btn-secondary";
    b.textContent = "🧹 Purge cache local (SW anciens + miroirs)";
    b.onclick = function () {
      if (!assertAdmin("purge")) return;
      purgeLaunch();
      notifySafe("🧹 Cache purgé (base locale admin conservée si seed effectué)");
    };
    var anchor = el("integ-box") || el("selftest-box");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(b, anchor.nextSibling);
    else box.appendChild(b);
  }

  /* ───────── Statut / API ───────── */
  window.securityAPI = {
    role: role,
    purge: purgeLaunch,
    assertAdmin: assertAdmin,
    status: function () {
      var mirrors = 0;
      for (var i = 0; i < localStorage.length; i++) { if (/^mir_/.test(localStorage.key(i))) mirrors++; }
      return { role: role(), mirrors: mirrors, seeded: !!localStorage.getItem("kf_idb_seeded_v26"), swKeep: SW_KEEP, tierCap: window.TIER_MASS_CAP };
    }
  };

  /* ───────── BOOT ───────── */
  function boot() {
    injectAntiCopyCSS();
    bindAntiCopy();
    purgeLaunch();
    watermark();
    setTimeout(injectAdminPurge, 400);
    setTimeout(injectAdminPurge, 2000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

/* ═══════════════════════════════════════════════════════════════
   KEV FUSION 2026 — REPAIR v26
   Ajoute à CHAQUE fiche (expert, campagne, dérivée, énergie) :
     🔧 méthode de remise en état · 💶 coût estimatif · ⚠️ conséquences réelles
   Résolution par axe technique → type → mots-clés → énergie → défaut.
   Surcharge propre (wrapper) : aucune réécriture de data/enrich/app.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* ── Coûts / remise en état / conséquences par AXE technique (k de ENRICH_AXES) ── */
  const REPAIR_EXTRA = {
    lubrication:{r:"Vidange complète + filtre à huile, nettoyage carter/crépine si débris, contrôle pression et capteur.",c:[90,260],q:"Usure prématurée turbo, arbres, coussinets → casse moteur complète (4 000–9 000 €)."},
    cooling:{r:"Remplacement pompe à eau/thermostat/durites fuyardes, purge et remplissage LDR spec, contrôle ventilateur.",c:[180,650],q:"Surchauffe → joint de culasse, voilage culasse, casse moteur (1 500–4 500 €)."},
    timing:{r:"Kit distribution complet (courroie/chaîne + galets + tensionneur + pompe à eau), calage au piges/valise.",c:[450,1800],q:"Rupture → soupapes/pistons détruits, moteur HS (3 500–9 000 € ou échange standard)."},
    accessory_belt:{r:"Kit courroie accessoire + galets + tensionneur, contrôle poulie damper et alternateur.",c:[150,420],q:"Rupture → perte charge/assistance, surchauffe (pompe à eau), immobilisation."},
    boost:{r:"Remplacement ou révision turbo (cartouche), durites/intercooler, contrôle actuateur GAV et pression.",c:[800,2200],q:"Fuite suralimentation → mode dégradé permanent, surconsommation, casse catalyseur/FAP par imbrûlés."},
    ignition:{r:"Remplacement bougies + bobines défectueuses, contrôle faisceau, réinitialisation adaptatifs.",c:[120,480],q:"Ratés prolongés → catalyseur détruit par imbrûlés (800–2 000 €), trou à l'accélération."},
    di_injection:{r:"Décalaminage admission (hydrogène/manuel), injecteurs HP testés/remplacés + codage, MAJ cartographie.",c:[250,1400],q:"Calamine/injecteur HS → perte puissance, trou, surconsommation, à terme casse soupapes."},
    diesel_injection:{r:"Test débits retour, remplacement injecteurs défectueux + codage, filtre carburant, contrôle pompe HP.",c:[300,2000],q:"Injecteur grippé → lavage cylindre, casse piston/bielle ; pompe HP → immobilisation."},
    egr:{r:"Nettoyage ou remplacement vanne EGR + refroidisseur, contrôle étanchéité LDR, adaptation valise.",c:[250,700],q:"EGR bloquée ouverte → fumée, colmatage FAP accéléré ; refroidisseur percé → LDR dans cylindres, casse moteur."},
    dpf:{r:"Régénération forcée, nettoyage chimique cendres ou remplacement FAP + capteur ΔP, correction cause (injecteurs/EGR).",c:[350,1600],q:"Colmatage total → mode dégradé, surchauffe échappement, risque incendie sous capot, contre-pression casse turbo."},
    scr:{r:"Remplacement pompe/injecteur AdBlue, ligne chauffée, capteurs NOx, réinit compteurs, solution ISO 22241.",c:[300,1100],q:"Countdown atteint → immobilisation totale du véhicule (non-démarrage), catalyseur SCR détruit."},
    catalyst:{r:"Remplacement catalyseur/GPF + sondes lambda amont/aval, correction cause (ratés, huile).",c:[500,1900],q:"Contre-pression → perte puissance, surconsommation ; échec CT répété, immobilisation."},
    sensors:{r:"Remplacement capteur défaillant (PMH/AAC/température), contrôle faisceau blindé et connecteurs.",c:[90,380],q:"Capteur PMH HS → non-démarrage soudain ; valeur erronée → mélange hors tolérance, casse catalyseur."},
    glow:{r:"Remplacement jeu de bougies de préchauffage + relais/module, contrôle alimentation.",c:[140,420],q:"Démarrages difficiles répétés → décharge batterie, usure démarreur, fumée/encrassement FAP."},
    gearbox_auto:{r:"Vidange huile boîte + crépine, MAJ/TCU adaptatifs, remplacement mécatronique ou convertisseur si hors tolérance.",c:[400,2600],q:"Mécatronique HS → perte de propulsion, remorquage ; casse complète boîte (3 500–7 000 €)."},
    gearbox_manual:{r:"Contrôle/replace huile boîte, réglage ou remplacement tringlerie/câbles, synchros si craquement.",c:[120,700],q:"Craquement → destruction synchros, vitesse qui saute en roulant (risque sécurité)."},
    clutch:{r:"Kit embrayage complet + volant bi-masse + butée, contrôle joint spi et plan de joint.",c:[900,1900],q:"Patinage → surchauffe, perte de transmission ; volant cassé → vibrations destructrices boîte/moteur."},
    driveshaft:{r:"Remplacement cardan/soufflet + graisse, contrôle tulipe/noix, couple écrou moyeu.",c:[180,650],q:"Soufflet percé → cardon grippé, rupture cardan en roulant (perte contrôle, dommage carter)."},
    wheel_bearing:{r:"Remplacement moyeu/roulement (kit), contrôle capteur ABS intégré, couple écrou.",c:[150,480],q:"Roulement HS → jeu, vibration, à terme blocage roue ou perte du moyeu (accident)."},
    steering:{r:"MAJ EPS, contrôle/calibration capteur couple-angle, remplacement colonne ou crémaillère si jeu.",c:[200,1400],q:"Perte d'assistance soudaine → direction dure (danger manœuvre d'évitement), immobilisation."},
    brake_hydraulic:{r:"Remplacement plaquettes/disques hors cotes, purge liquide, révision étriers/coulisses, flexibles.",c:[250,900],q:"Disque voilé/plaquette à nu → perte freinage, dommage étrier ; liquide humide → vapor lock, pédale molle (accident)."},
    brake_regen:{r:"MAJ logiciel régénératif, calibration capteur pédale, révision/graissage étriers AR grippés.",c:[150,600],q:"Grippage AR → usure localisée, voile ; régénératif incohérent → à-coups dangereux en décélération."},
    abs_esp:{r:"Remplacement capteur de roue/bague magnétique, contrôle faisceau, test bloc hydraulique.",c:[120,700],q:"ABS/ESP inopérant → blocage roues au freinage d'urgence, perte stabilité (accident)."},
    parking_brake:{r:"Révision moteurs étrier EPB, câbles, recalibration, plaquettes spécifiques si usées.",c:[150,600],q:"EPB bloqué serré → impossibilité de rouler ; bloqué desserré → véhicule part en pente."},
    engine_mounts:{r:"Remplacement supports moteur/boîte et biellette de couple, contrôle alignement échappement.",c:[250,800],q:"Support cassé → mouvement moteur excessif, rupture durites/faisceau, vibrations destructrices."},
    suspension_air:{r:"Remplacement coussins fuyards par essieu, compresseur, bloc valves, dessiccateur, recalibration hauteur.",c:[400,2200],q:"Affaissement total → véhicule posé, impossibilité de rouler ; compresseur grillé par fuite non traitée."},
    suspension_mech:{r:"Remplacement amortisseurs/ressorts par paire, coupelles, butées, rotules, géométrie complète.",c:[300,1200],q:"Ressort cassé → pneu percé/perdus, tenue de route dégradée ; amortisseur HS → allongement distance freinage."},
    tyres_tpms:{r:"Remplacement pneus hors cotes/âgés, équilibrage, apprentissage capteurs TPMS, géométrie.",c:[120,900],q:"Pneu usé/sous-gonflé → aquaplaning, éclatement à haute vitesse (accident grave)."},
    alternator_starter:{r:"Remplacement alternateur/démarreur ou poulie roue libre, contrôle câbles et chute de tension.",c:[250,900],q:"Alternateur HS → batterie à plat en roulant, immobilisation ; démarreur → non-démarrage."},
    battery12:{r:"Remplacement batterie 12V (AGM/EFB) + codage BMS, contrôle DC-DC/alternateur et courant de repos.",c:[150,420],q:"12V à plat sur EV/hybride → véhicule totalement immobilisé (contacteurs HV non alimentés)."},
    battery48:{r:"Remplacement batterie 48V / BSG / convertisseur 48-12V, courroie renforcée, MAJ.",c:[400,1600],q:"Réseau 48V HS → perte stop&start, assistance, à terme non-démarrage et défauts multiples."},
    hv_soh:{r:"Équilibrage par charge lente, MAJ BMS, remplacement module(s) dérivant(s), rapport SOH archivé.",c:[600,6000],q:"Delta cellules non traité → perte capacité irréversible, puis pack complet (8 000–20 000 €)."},
    hv_isolation:{r:"Consignation, localisation branche en défaut (mégohmmètre), remplacement composant/câblage HV.",c:[500,4000],q:"Défaut isolement ignoré → risque électrocution, coupure sécurité en roulant, incendie HV."},
    charging:{r:"Remplacement OBC/ICCU/verrou/connecteur, câble mode 2, MAJ logicielle de charge, test multi-bornes.",c:[400,2200],q:"Non-charge → véhicule inutilisable ; échauffement connecteur → fonte, départ de feu."},
    emotor:{r:"Contrôle/remplacement onduleur ou moteur, roulements réducteur, huile réducteur, capteur rotor.",c:[800,5000],q:"Roulement/onduleur HS → perte de propulsion soudaine, dommage étendu groupe motopropulseur."},
    hybrid_bridge:{r:"MAJ gestion bascule, révision embrayage hybridation/e-CVT, huile spécifique, supports.",c:[300,1800],q:"Bascule défaillante → à-coups, usure prématurée thermique, perte mode électrique."},
    hvac_thermal:{r:"Recherche fuite, remplacement compresseur/détendeur/déshydratant, recharge à la masse spec.",c:[200,1200],q:"Fuite R1234yf/R134a → perte climatisation ; compresseur grippé → casse courroie/accessoires."},
    hvac_ev:{r:"Remplacement pompe à chaleur/octovalve/vannes, circuit frigo, résistance préchauffage, MAJ thermique.",c:[400,2000],q:"Pompe à chaleur HS → autonomie hiver effondrée, dégivrage insuffisant (sécurité visibilité)."},
    comfort:{r:"Remplacement nappes chauffantes/pulseur/moteurs volets, filtre habitacle, sondes habitacle.",c:[120,700],q:"Défaut confort non critique mais buée/condensation → visibilité réduite, corrosion électronique."},
    lighting:{r:"Remplacement modules LED/optiques, réglage régloscope, étanchéité, MAJ calculateurs éclairage.",c:[150,1500],q:"Éclairage défaillant → refus CT, danger de nuit, ampoule matricielle HS = fonction perdue."},
    glazing_wipers:{r:"Remplacement mécanisme lève-vitre/moteur essuie-glace/pompe lave-glace, drains toit ouvrant, initialisation.",c:[120,800],q:"Essuie-glace HS sous pluie → visibilité nulle (danger immédiat) ; infiltrations → électronique noyée."},
    locks_access:{r:"Révision serrures/actionneurs, antenne keyless, pile télécommande, sirène alarme, apprentissage clés.",c:[100,600],q:"Verrouillage défaillant → vol ; keyless HS → immobilisation, ouverture impossible."},
    body_utility:{r:"Révision rail/galets/serrure porte, moteurs hayon, joints, fixations carrosserie-châssis.",c:[120,900],q:"Porte/hayon bloqué ouvert → impossibilité d'exploiter le VU, vol, infiltration."},
    water_ingress:{r:"Localisation et traitement infiltration (joints, drains, membranes), séchage, protection connecteurs.",c:[150,700],q:"Humidité persistante → corrosion faisceaux, calculateurs noyés, moisissures habitacle."},
    corrosion_structure:{r:"Traitement anticorrosion, remplacement berceau/longeron/bas de caisse perforés, protections.",c:[300,2500],q:"Corrosion structurelle → refus CT, rupture berceau/train (accident), décote majeure."},
    exhaust:{r:"Remplacement tronçon/catalyseur/flexibles, silentblocs, colliers, contrôle étanchéité pré-sonde.",c:[180,1200],q:"Fuite échappement → CO dans habitacle (intoxication), bruit, échec CT, sonde lambda faussée."},
    infotainment:{r:"MAJ head unit, reflash, remplacement unité si eMMC/écran HS, contrôle antennes et alimentation.",c:[200,1800],q:"Écran noir → perte caméra de recul (obligatoire), navigation, informations véhicule."},
    adas:{r:"Calibration statique/dynamique caméras+radar, remplacement pare-brise/support, MAJ firmware ADAS.",c:[150,1200],q:"ADAS décalibré → freinage d'urgence inopérant ou intempestif, perte maintien de voie (accident)."},
    network:{r:"Diagnostic bus CAN/LIN, réparation masses/terminaisons, remplacement gateway, MAJ calculateurs.",c:[200,1500],q:"Réseau instable → défauts aléatoires multiples, immobilisation intermittente, diagnostics erronés."},
    harness:{r:"Réfection faisceau (soudure+gaine thermo), connecteurs, masses, protection anti-frottement.",c:[200,1400],q:"Court-circuit → incendie électrique, perte fonction critique (frein/direction assistée)."},
    software_ota:{r:"Reflash calculateur briqué, MAJ complète, alimentation stabilisée pendant opération, contrôle campagnes VIN.",c:[0,600],q:"Calculateur briqué → fonction permanente perdue, remplacement matériel coûteux."},
    passive_safety:{r:"Remplacement inflateur/prétensionneur selon campagne (gratuit), calculateur, spiral cable, consignation batterie.",c:[0,1200],q:"Airbag non déployé ou déploiement intempestif → blessures graves/décès en collision."},
    upfit:{r:"Révision pompe hydraulique/vérins/flexibles, embrayage PdF, distributeur, compresseur groupe froid.",c:[250,2000],q:"Benne/PdF HS → exploitation VU impossible, perte de contrat ; fuite hydraulique = pollution/glissade."},
    towing:{r:"Contrôle module attelage/faisceau 13 plots, refroidissement renforcé, freins/pneus charge, couples.",c:[150,900],q:"Attelage/faisceau défaillant → perte remorque, surchauffe boîte en traction, accident."}
  };

  /* ── Types libres (fiches historiques) → axe ── */
  const TYPE_AXIS = {
    "dépollution":"egr","moteur":"lubrication","hybride / 12v":"battery12","hybride":"hv_soh","transmission":"gearbox_auto",
    "adas":"adas","freinage":"brake_hydraulic","charge":"charging","12v":"battery12","carrosserie":"body_utility","fap":"dpf",
    "suspension":"suspension_mech","équipement":"upfit","distribution":"timing","injection":"diesel_injection","électronique":"network",
    "batterie hv":"hv_soh","sécurité hv":"hv_isolation","thermique":"cooling","onduleur":"emotor","48v":"battery48","ceintures":"passive_safety",
    "éclairage":"lighting","refroidissement":"cooling","adblue":"scr","egr":"egr","turbo":"boost","courroie":"timing","chaîne":"timing",
    "embrayage":"clutch","boîte":"gearbox_auto","direction":"steering","frein":"brake_hydraulic","pneu":"tyres_tpms","clim":"hvac_thermal",
    "pompe à chaleur":"hvac_ev","isolement":"hv_isolation","obc":"charging","iccu":"charging","bms":"hv_soh","logiciel":"software_ota",
    "faisceau":"harness","airbag":"passive_safety","benne":"upfit","attelage":"towing","roulement":"wheel_bearing","cardan":"driveshaft",
    "support":"engine_mounts","capteur":"sensors","préchauffage":"glow","catalyseur":"catalyst","allumage":"ignition","calamine":"di_injection",
    "injecteur":"diesel_injection","pompe hp":"diesel_injection","alternateur":"alternator_starter","démarreur":"alternator_starter",
    "multimédia":"infotainment","confort":"comfort","vitres":"glazing_wipers","serrure":"locks_access","infiltration":"water_ingress",
    "corrosion":"corrosion_structure","échappement":"exhaust","suspension pneumatique":"suspension_air","hybridation":"hybrid_bridge",
    "réducteur":"emotor","servofrein":"brake_regen","régénératif":"brake_regen","abs":"abs_esp","frein de parking":"parking_brake",
    "tpms":"tyres_tpms","ota":"software_ota","réseau":"network","caméra":"adas","radar":"adas","lubrification":"lubrication","huile":"lubrication"
  };

  const DEFAULT_REPAIR = { r:"Diagnostic complet à la valise puis remise en état de l'organe identifié selon procédure constructeur.", c:[120,600], q:"Aggravation progressive : panne secondaire en cascade, surcoût de réparation et immobilisation prolongée." };

  function fmtCost(c, free) {
    if (free) return "0 € (pris en charge par la campagne / garantie)";
    if (!c) return "sur devis";
    return "≈ " + c[0].toLocaleString("fr-FR") + " – " + c[1].toLocaleString("fr-FR") + " € (pièces + MO)";
  }
  function isCampaign(src) { return /rappel conso|safety gate|nhtsa|kba|dvsa|campagne|garantie/i.test(String(src || "")); }

  /* ── Résolution repair/cost/consequences pour une fiche ── */
  function repairInfo(f) {
    if (!f) return DEFAULT_REPAIR;
    if (f.repair) return { r: f.repair, c: f.cost || null, q: f.consequences || DEFAULT_REPAIR.q };
    var axis = f.axis;
    if (!axis && typeof ENRICH_AXES !== "undefined") {
      var hay = String((f.title || "") + " " + (f.type || "") + " " + (f.symptom || "")).toLowerCase();
      for (var i = 0; i < ENRICH_AXES.length; i++) {
        var ax = ENRICH_AXES[i], ws = ax.w || [];
        for (var j = 0; j < ws.length; j++) { if (ws[j] && hay.indexOf(ws[j].toLowerCase()) !== -1) { axis = ax.k; break; } }
        if (axis) break;
      }
    }
    if (!axis && f.type) axis = TYPE_AXIS[String(f.type).toLowerCase()];
    if (!axis && f.type) {
      var tl = String(f.type).toLowerCase();
      for (var k in TYPE_AXIS) { if (tl.indexOf(k) !== -1) { axis = TYPE_AXIS[k]; break; } }
    }
    var base = (axis && REPAIR_EXTRA[axis]) ? REPAIR_EXTRA[axis] : DEFAULT_REPAIR;
    return { r: base.r, c: base.c, q: base.q };
  }
  window.repairInfo = repairInfo;
  window.fmtCost = fmtCost;

  /* ── Bloc HTML commun ── */
  function fixBlock(f) {
    var info = repairInfo(f), free = isCampaign(f.source);
    return '<div class="fixline"><b>🔧 Remise en état :</b> ' + esc(info.r) + "</div>" +
           '<div class="costline">💶 Coût estimatif : ' + fmtCost(info.c, free) + "</div>" +
           '<div class="consline">⚠️ Conséquences si non traité : ' + esc(info.q) + "</div>";
  }
  window.fixBlock = fixBlock;

  /* ── Wrapper des rendus pour injecter le bloc ── */
  if (typeof window.expertCard === "function") {
    var rawExpert = window.expertCard;
    window.expertCard = function (e, p) { return rawExpert(e, p).replace(/<\/div>$/, fixBlock(e) + "</div>"); };
  }
  if (typeof window.listCard === "function") {
    var rawList = window.listCard;
    window.listCard = function (g) {
      var f = { type: g[1], title: g[2], symptom: g[3], source: g[7] };
      return rawList(g).replace(/<\/div>$/, fixBlock(f) + "</div>");
    };
  }
  if (typeof window.issueCard === "function") {
    var rawIssue = window.issueCard;
    window.issueCard = function (i, p) {
      var f = { title: i.title, symptom: i.detail, source: i.source, motor: i.motor };
      return rawIssue(i, p).replace(/<\/div>$/, fixBlock(f) + "</div>");
    };
  }

  /* ── Enrichit les fiches DÉRIVÉES générées par la MAJ manuelle ── */
  if (typeof window.buildDerivedBatch === "function") {
    var rawBatch = window.buildDerivedBatch;
    window.buildDerivedBatch = function () {
      var out = rawBatch.apply(this, arguments);
      Object.keys(out).forEach(function (k) {
        var f = out[k], info = repairInfo(f);
        f.repair = info.r; f.cost = info.c; f.consequences = info.q;
      });
      return out;
    };
  }

  /* ── Formulaires admin : champs coût / remise en état / conséquences ── */
  if (typeof window.addExpert === "function") {
    window.addExpert = async function () {
      if (!guardAdmin()) return;
      var t = el("ex-title").value.trim(); if (!t) return notify("Titre requis", "error");
      await dbSet("data/expert/" + uid("ex"), {
        brandId: val("ex-brand"), model: el("ex-model").value.trim(), motor: el("ex-motor").value.trim(),
        type: el("ex-type").value.trim(), title: t, symptom: el("ex-symptom").value.trim(),
        diagnosis: el("ex-diag").value.trim(), parts: el("ex-parts").value.trim(), dtc: el("ex-dtc").value.trim(),
        years: el("ex-years").value.trim(), source: val("ex-source"), url: el("ex-url").value.trim(),
        repair: el("ex-repair") ? el("ex-repair").value.trim() : "",
        cost: parseCost(el("ex-cost") ? el("ex-cost").value : ""),
        consequences: el("ex-consq") ? el("ex-consq").value.trim() : ""
      });
      ["ex-title","ex-diag","ex-repair","ex-cost","ex-consq"].forEach(function (i) { var e = el(i); if (e) e.value = ""; });
      notify("🧠 Fiche expert enrichie (remise en état + coût + conséquences)");
    };
  }
  if (typeof window.addIssue === "function") {
    window.addIssue = async function () {
      if (!guardAdmin()) return;
      var t = el("is-title").value.trim(); if (!t) return notify("Titre requis", "error");
      await dbSet("data/issues/" + uid("is"), {
        brandId: val("is-brand"), model: val("is-model"), motor: "", title: t,
        detail: el("is-detail").value.trim(), source: val("is-source"), dtc: el("is-dtc").value.trim(),
        url: el("is-url").value.trim(),
        repair: el("is-repair") ? el("is-repair").value.trim() : "",
        cost: parseCost(el("is-cost") ? el("is-cost").value : ""),
        consequences: el("is-consq") ? el("is-consq").value.trim() : ""
      });
      ["is-title","is-detail","is-repair","is-cost","is-consq"].forEach(function (i) { var e = el(i); if (e) e.value = ""; });
      notify("✅ Panne / campagne enrichie enregistrée");
    };
  }
  function parseCost(s) {
    s = String(s || "").trim(); if (!s) return null;
    var m = s.replace(/[^\d\-–]/g, "").split(/[-–]/).filter(Boolean).map(Number);
    if (!m.length) return null;
    return m.length === 1 ? [m[0], m[0]] : [m[0], m[1]];
  }
  window.parseCost = parseCost;

  /* ── Recherche élargie aux nouveaux champs ── */
  if (typeof window.doExpertSearch === "function") {
    var rawDoExpert = window.doExpertSearch;
    window.doExpertSearch = async function () {
      var raw = val("expert-search").trim(), box = el("expert-results");
      if (raw.length < 3) { if (box) box.innerHTML = ""; return; }
      var terms = expandQuery(raw);
      var costQ = /co[uû]t|prix|€|euro|devis|tarif/.test(raw.toLowerCase());
      var consQ = /cons[ée]quence|risque|cascade|danger|si non trait/.test(raw.toLowerCase());
      var repQ = /remise|réparation|reparation|remplacer|m[ée]thode|protocole/.test(raw.toLowerCase());
      if (!costQ && !consQ && !repQ) return rawDoExpert.apply(this, arguments);
      var ex = await dbGet("data/expert");
      var hits = Object.values(ex).filter(function (e) {
        var info = repairInfo(e);
        var hay = [e.title, e.type, e.symptom, e.diagnosis, e.parts, e.dtc, e.motor, e.model, e.keywords, info.r, info.q, fmtCost(info.c, false)].join(" ").toLowerCase();
        return hayMatches(hay, terms);
      });
      var h = '<p class="meta">🔎 ' + hits.length + " fiche(s) correspondant à la recherche coût/remise en état/conséquences</p>";
      hits.slice(0, 30).forEach(function (e) { h += expertCard(e, "🧠 "); });
      h += sourceLinks(raw);
      if (box) box.innerHTML = h;
    };
  }
})();

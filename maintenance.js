/* ═══════════════════════════════════════════════════════════════
   KEV FUSION 2026 — MAINTENANCE v28
   · Plan d'entretien détaillé jusqu'à 250 000 km (tableau jalons)
   · Compression théorique + mini + Δ cylindres (moteurs thermiques)
   · Pression d'huile à 900 tr/min et 2000 tr/min (moteur chaud)
   · Fond animé : clé plate + burette d'huile + ECG global
   ═══════════════════════════════════════════════════════════════ */
function maintSpec(b){ return MAINT_SPEC[b] || MAINT_DEFAULT; }

/* ── Spéc moteur (compression + huile) via ENGINE_SPEC ── */
function engineSpecFor(motorName, fuel){
  if (typeof window.resolveEngineSpec === "function") return window.resolveEngineSpec(motorName, fuel);
  var d = {cr:"—",crMin:"—",delta:"—",oil900:"—",oil2000:"—",note:"",label:"Valeurs génériques",matched:false};
  return d;
}

/* ── Jalons d'entretien jusqu'à 250 000 km ── */
function buildMilestones(S, fuel, motorName){
  var rows=[];
  var oilKm = S.oilKm || 15000;
  var isV = fuel==="electrique", isD = fuel==="diesel", isE = fuel==="essence", isH = fuel==="hybride";
  var mn = String(motorName||"").toLowerCase();
  var beltFamily = /puretech|ep6|eb2|ecoboost|firefly|thp|1\.2 tce|ea111|1\.4 tsi|n42|n46|prince|1\.6 vti|1\.2 vti/.test(mn);
  for (var km=10000; km<=250000; km+=10000){
    var it=[];
    if(!isV && km % oilKm === 0) it.push("Vidange huile + filtre ("+S.oil+")");
    if(km % 20000 === 0) it.push("Filtre d'habitacle");
    if(isD && km % 40000 === 0) it.push("Filtre à carburant + purge eau");
    if(!isV && km % 60000 === 0) it.push("Filtre à air");
    if(km % 40000 === 0) it.push("Liquide de frein (tous les 2 ans)");
    if(km % 30000 === 0) it.push("Contrôle freins : plaquettes / disques / coulisses");
    if(km % 20000 === 0) it.push("Pneus : usure, pression, permutation · géométrie");
    if(isD && km % 60000 === 0) it.push("Contrôle FAP ΔP + vanne EGR");
    if(isD && km % 100000 === 0) it.push("Contrôle AdBlue : pompe / injecteur / capteurs NOx");
    if((isE||isH) && km % 60000 === 0) it.push("Bougies d'allumage");
    if(!isV && km % 120000 === 0) it.push("Liquide de refroidissement");
    if(beltFamily && (km===120000 || km===240000)) it.push("KIT COURROIE distribution + pompe à eau + galets");
    if(!beltFamily && !isV && (km===150000 || km===250000)) it.push("Contrôle chaîne distribution (acoustique + huile)");
    if(km % 60000 === 0) it.push("Courroie accessoire + galets + poulie damper");
    if((isE||isH) && km===100000) it.push("Contrôle calamine admission (injection directe)");
    if((isH||isV) && km % 40000 === 0) it.push("SOH batterie HV + isolement + équilibrage");
    if(isV && km % 40000 === 0) it.push("Dégrippage / graissage freins AR + liquide");
    if(isV && km===100000) it.push("Liquide batterie + onduleur · contrôle réducteur");
    if(km===80000) it.push("Contrôle turbo / suralimentation + durites + intercooler");
    if(km===100000) it.push("Embrayage/volant (manuelle) OU vidange boîte auto/DCT/CVT");
    if(km===160000) it.push("Contrôle suspension complète + amortisseurs + rotules");
    if(km===200000) it.push("Contrôle faisceau / connecteurs / masses + corrosion soubassement");
    if(km===250000) it.push("BILAN 250 000 km : compression, étanchéité, faisceau, corrosion, géométrie");
    if(it.length) rows.push([km, it]);
  }
  return rows;
}

/* ── Rendu du plan complet ── */
function buildMaintenanceHTML(brandId, modelName, motor){
  if(!motor) return '<p class="muted">Sélectionnez une motorisation pour générer le plan d\'entretien précis du véhicule.</p>';
  var S = maintSpec(brandId), fuel = motor.fuel;
  var bn = (typeof brandsData!=="undefined" && brandsData[brandId]) ? brandsData[brandId].name : brandId;
  var isEV = fuel==="electrique", isHY = fuel==="hybride", isD = fuel==="diesel", isE = fuel==="essence";
  var spec = engineSpecFor(motor.name, fuel);
  var rows=[]; var add=function(c,i,v,n){rows.push([c,i,v,n]);};
  var km=function(n){return n.toLocaleString("fr-FR");};

  if(isEV){
    add("🛢️","Huile de réducteur",S.gear,"Contrôle niveau + fuites à chaque passage. Fluide homologué constructeur uniquement.");
    add("🛢️","Vidange moteur","Sans objet","Aucun moteur thermique : ni vidange moteur, ni filtre à huile, ni bougies.");
  }else{
    add("🛢️","Vidange huile + filtre à huile", S.oilKm?(km(S.oilKm)+" km ou "+S.oilY+" an"+(S.oilY>1?"s":"")):"Selon carnet",
      "Usage sévère : "+(S.sevKm?km(S.sevKm)+" km / "+S.sevY+" an":"intervalles réduits")+". Capacité : "+S.cap+". Norme : "+S.oil);
    add("🛢️","Niveau d'huile","À chaque plein (ou 1 000 km)","Contrôle à chaud, véhicule à plat. Consommation > 0,5 L/1 000 km = alerte.");
    if(isD) add("🧰","Filtre à carburant + purge eau","30 000 – 60 000 km ou 2–3 ans","Purge du séparateur impérative. Gazole douteux : 20 000 km.");
    add("🧰","Filtre à air","40 000 – 60 000 km ou 3–4 ans","Soufflette interdite si encrassement huileux.");
  }
  add("🧰","Filtre d'habitacle","1 an ou 15 000 – 20 000 km","Charbon actif recommandé. Désinfection évaporateur annuelle.");

  if(isEV) add("⛓️","Distribution","Sans objet","Moteur électrique : aucune courroie ni chaîne.");
  else add("⛓️","Distribution",S.belt,"Courroie : kit complet + pompe à eau + joints spi. Chaîne : contrôle acoustique + analyse huile.");
  if(!isEV) add("⛓️","Courroie d'accessoires","60 000 – 120 000 km ou 5–6 ans","Galets + tensionneur conjointement. Hybrides HSD/e-POWER : souvent absente.");
  if(isE||isHY) add("🧰","Bougies d'allumage",S.plugs,"Nickel 40–60 000 km ; iridium/platine 90–100 000 km. Couple constructeur (culasse alu).");
  add("⚙️","Boîte de vitesses",S.gear,"Manuelle : niveau/fuite. DCT/DSG humide : vidange obligatoire. Convertisseur : vidange recommandée.");
  if(isD) add("⚙️","Embrayage / volant bi-masse","Contrôle 120 000 km","Jeu du volant, broutage, point de patinage. Utilitaire chargé : usure accélérée.");

  add("🛑","Liquide de frein","2 ans (ou 40 000 km)","DOT4 / DOT4 LV. Humidité > 3 % = remplacement. Ébullition > 180 °C.");
  add("🛑","Plaquettes AV / AR","Contrôle 20 000 – 30 000 km","Mini légal 3 mm, conseillé 4 mm. Remplacement par essieu.");
  add("🛑","Disques AV / AR","Contrôle 60 000 – 100 000 km","Épaisseur mini gravée. Voile < 0,05 mm. Bord > 1 mm = remplacement.");
  if(isEV||isHY) add("🛑","Dégrippage freins (électrifié)","2 ans ou 40 000 km","Régénération = freins peu sollicités → grippage AR. Démontage, nettoyage, graissage.");
  add("🛑","Frein de stationnement","Contrôle annuel","Électrique : test moteur + recalibration. Câble : réglage + graissage.");
  add("🛑","Flexibles / durites de frein","Contrôle annuel","Fissures, suintement, corrosion des sertissages.");

  add("❄️","Liquide de refroidissement",S.cool,"Congélation ≤ −35 °C au réfractomètre. Spec exclusive, jamais de mélange.");
  if(isEV||isHY) add("❄️","Boucle thermique batterie + onduleur","4–5 ans ou 100 000 – 150 000 km","Fluide faible conductivité imposé. Un LDR classique = défaut d'isolement HV.");
  if(!isEV) add("❄️","Pompe à eau / thermostat","Contrôle 100 000 – 150 000 km","Fuite au trou de purge, roulement, P0128 = thermostat bloqué.");
  if(!isEV) add("❄️","Radiateur / ventilateur / durites","Contrôle annuel","Encrassement, ailettes pliées, déclenchement ventilateur.");

  add("🔋","Batterie 12V : SOH + tension","Test 2×/an — remplacement 4–5 ans","SOH < 70 % ou < 12,4 V à froid = remplacement. AGM/EFB si start&stop. Codage BMS.");
  if(isEV||isHY){
    add("🔋","Batterie HV : SOH certifié","1 an ou 20 000 km","Rapport archivé (garantie, seuil 70 %). Delta cellules < 60 mV. Équilibrage par charge lente.");
    add("🔋","Isolement HV","1 an","Mégohmmètre > 1 MΩ. Identification de branche avant intervention. Habilitation obligatoire.");
    add("🔋","Contacteurs / relais HV","Contrôle 1 an","Test de collage et résistance. Défaut après charge rapide = pack relais.");
    add("🔋","OBC / ICCU / connecteur de charge","Thermographie annuelle","Échauffement broches, verrou, câble mode 2. MAJ logicielle de charge.");
    add("🔋","Ventilateur / filtre batterie (hybride)","Nettoyage annuel","Obstruction = surchauffe pack et limitation de puissance.");
  }
  if(!isEV) add("🔋","Alternateur / démarreur (ou 48V)","Contrôle annuel","Tension de charge 13,8–14,6 V. Réseau 48V : batterie dédiée + BSG + courroie renforcée.");

  if(isD){
    add("🧠","FAP : ΔP et cendres","Contrôle 60 000 km","Régénération forcée si partiel. Cendres > seuil = nettoyage spécialisé ou remplacement.");
    add("🧠","Vanne EGR + refroidisseur","Inspection 80 000 – 120 000 km","Nettoyage si encrassement. Refroidisseur percé = remplacement immédiat (risque casse/incendie).");
    add("🧠","Système AdBlue / SCR","Appoint 8 000 – 12 000 km · contrôle 100 000 km","Qualité ISO 22241. Cristallisation injecteur, pompe, capteurs NOx. Réinit compteurs.");
    add("🧠","Injecteurs / pompe HP","Contrôle 100 000 – 150 000 km","Débits retour, pression rail, joints cuivre. Codage après remplacement.");
  }
  if(isE||isHY){
    add("🧠","GPF / catalyseur","Contrôle 80 000 – 120 000 km","Contre-pression et sondes lambda. Courts trajets = colmatage GPF.");
    add("🧠","Calamine admission (injection directe)","Endoscopie 80 000 – 120 000 km","Dépôts > 2 mm : décalaminage. Ralenti instable et perte de puissance.");
  }
  if(!isEV) add("🧠","Turbo / suralimentation","Contrôle 100 000 – 150 000 km","Jeu axial/radial, fuite huile, durites, intercooler, course actuateur GAV.");
  add("🧠","Diagnostic calculateurs complet","À chaque entretien (1 an)","Défauts actifs ET mémorisés sur tous les calculateurs. MAJ logicielles et campagnes VIN.");
  add("🧠","ADAS : caméras / radar","Calibration après tout impact pare-brise","Calibration statique + dynamique. Géométrie, hauteur, dimensions pneus conformes.");
  add("🧠","Réseaux CAN / LIN / Ethernet","Contrôle annuel","Taux d'erreurs de trames, masses, alimentations, terminaisons 120 Ω.");

  add("📅","Pneus / TPMS / géométrie","Contrôle 10 000 – 12 000 km","Sculpture 1,6 mm légal / 3 mm conseillé. DOT < 6 ans."+(isEV||isHY?" EV : permutation 10 000 km, indice HL.":""));
  add("📅","Liaisons au sol / géométrie","1 an ou 20 000 km","Rotules, silentblocs, biellettes, amortisseurs (test de rebond).");
  add("📅","Amortisseurs / ressorts","Contrôle 80 000 – 120 000 km","Fuite, efficacité, corrosion des ressorts. Utilitaire chargé : contrôle renforcé AR.");
  add("📅","Éclairage / visibilité","Contrôle annuel","Réglage optiques, balais, lave-glace, dégivrage, caméra de recul.");
  add("📅","Climatisation","Entretien annuel","Recharge si perte > 10 %/an. Déshydratant / dessicant 3–6 ans.");
  add("📅","Soubassement / corrosion","Contrôle annuel","Berceau, longerons, points de levage, durites de frein, échappement.");
  add("📅","Courroies / durites / fuites","Inspection visuelle annuelle","Toutes courroies, durites LDR/carburant, suintements moteur et boîte.");

  var cats=[["🛢️","Moteur / lubrification"],["🧰","Filtres & consommables"],["⛓️","Distribution & transmission"],["🛑","Freinage"],["❄️","Refroidissement"],["🔋","Batteries & haute tension"],["🧠","Dépollution, calculateurs & ADAS"],["📅","Liaisons au sol, pneus & périodiques"]];

  var html='<div class="issue-card deep maint-card"><strong>🧰 PLAN D\'ENTRETIEN — '+esc(bn)+" "+esc(modelName)+" • "+esc(motor.name)+(motor.power?" ("+esc(motor.power)+")":"")+" • "+FUELS[fuel]+"</strong>"+
    '<p class="meta" style="margin-top:6px">🛢️ '+esc(S.oil)+" · capacité "+esc(S.cap)+" · valable jusqu'à <b>250 000 km</b></p>"+
    '<p class="warnline">⚠️ Intervalles = maxima constructeur. Usage sévère (urbain, courts trajets, remorquage, froid, VTC/taxi, utilitaire chargé) : appliquer les intervalles réduits.</p>';

  cats.forEach(function(c){
    var rs=rows.filter(function(r){return r[0]===c[0];});
    if(!rs.length) return;
    html+='<h4 class="maintCat">'+c[0]+" "+c[1]+"</h4>";
    rs.forEach(function(r){ html+='<p class="maintRow"><strong>'+esc(r[1])+'</strong> — <span class="maintInt">'+esc(r[2])+'</span><br><span class="maintNote">'+esc(r[3])+"</span></p>"; });
  });

  /* ── Compression + pression d'huile (thermiques) ── */
  if(!isEV){
    html+='<h4 class="maintCat" style="color:#38bdf8">📐 Compression & pression d\'huile — '+esc(spec.label)+"</h4>";
    html+='<div class="spec-grid">'+
      '<div class="spec-item"><span class="spec-k">Compression théorique</span><b>'+esc(spec.cr)+"</b></div>"+
      '<div class="spec-item"><span class="spec-k">Compression mini / cylindre</span><b>'+esc(spec.crMin)+"</b></div>"+
      '<div class="spec-item"><span class="spec-k">Δ max entre cylindres</span><b>'+esc(spec.delta)+"</b></div>"+
      '<div class="spec-item"><span class="spec-k">Huile @ 900 tr/min (chaud)</span><b>'+esc(spec.oil900)+"</b></div>"+
      '<div class="spec-item"><span class="spec-k">Huile @ 2000 tr/min (chaud)</span><b>'+esc(spec.oil2000)+"</b></div>"+
      "</div>";
    html+='<p class="maintNote"><b>Méthode compression :</b> moteur chaud, batterie chargée, toutes bougies déposées, papillon ouvert, démarreur lancé 4–6 tours, manomètre par cylindre. Comparer au mini et au Δ. Sous le mini ou Δ dépassé = test d\'étanchéité (fuites soupapes/segments/joint).</p>';
    html+='<p class="maintNote"><b>Méthode pression d\'huile :</b> manomètre étalon en lieu et place du capteur, moteur à température de service. Relevés à 900 tr/min puis 2000 tr/min. Sous la valeur mini au ralenti = pompe/crépine/jeux internes ; vérifier avant toute conclusion capteur.</p>';
    if(spec.note) html+='<p class="maintNote">📌 '+esc(spec.note)+"</p>";
    if(!spec.matched) html+='<p class="maintNote meta">Valeurs génériques pour cette énergie — confirmer par la RTA / le carnet du VIN.</p>';
  } else {
    html+='<h4 class="maintCat" style="color:#38bdf8">📐 Compression & pression d\'huile</h4><p class="maintNote">N/A — moteur électrique. Contrôler : niveau/fuite réducteur, isolement HV > 1 MΩ, SOH batterie, boucle LDR.</p>';
  }

  /* ── Jalons jusqu'à 250 000 km ── */
  var ms=buildMilestones(S,fuel,motor.name);
  html+='<h4 class="maintCat" style="color:#f59e0b">🗓️ Échéancier jusqu\'à 250 000 km</h4>';
  html+='<div class="table-shell"><table class="mile-table"><thead><tr><th>Km</th><th>Opérations</th></tr></thead><tbody>';
  ms.forEach(function(r){ html+='<tr><td class="maintInt">'+km(r[0])+'</td><td class="maintNote">'+r[1].map(esc).join(" · ")+"</td></tr>"; });
  html+="</tbody></table></div>";

  var notes=[];
  MAINT_MOTOR_RULES.forEach(function(m){ if(mn(motor.name).indexOf(m[0])!==-1) m[1].forEach(function(n){notes.push(n);}); });
  function mn(s){return String(s).toLowerCase();}
  if(notes.length){
    html+='<h4 class="maintCat" style="color:#f59e0b">📌 Spécificités de cette motorisation</h4>';
    notes.forEach(function(n){ html+='<p class="maintNote" style="margin:3px 0">• '+esc(n)+"</p>"; });
  }
  html+='<h4 class="maintCat" style="color:#38bdf8">✅ Contrôles obligatoires à CHAQUE passage</h4><p class="maintNote">1) Diagnostic valise complet + MAJ/campagnes · 2) SOH 12V (et HV si électrifié) · 3) Liquide de frein : humidité + ébullition · 4) LDR : congélation + niveau · 5) Freins : épaisseurs, voile, coulisses · 6) Pneus : usure, pression, DOT · 7) ADAS : calibration si intervention · 8) Couples de serrage roues · 9) Essai routier validé · 10) Rapport archivé (traçabilité garantie).</p></div>';
  return html;
}

/* ── CSS spécifique injecté ── */
(function(){
  var s=document.createElement("style");
  s.textContent=".spec-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}"+
    ".spec-item{background:rgba(6,11,22,.8);border:1px solid #1e3050;border-left:3px solid #38bdf8;border-radius:10px;padding:9px 11px}"+
    ".spec-item .spec-k{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:#7f93ad;margin-bottom:3px}"+
    ".spec-item b{font-size:14px;color:#eef4fb;font-family:ui-monospace,monospace}"+
    ".mile-table td{vertical-align:top}.mile-table th:first-child,.mile-table td:first-child{width:86px;white-space:nowrap}";
  document.head.appendChild(s);
})();

/* ══════════ FOND ANIMÉ DU PAVÉ MAINTENANCE : clé plate + burette ══════════ */
(function(){
  let raf=null,ctx=null,cv=null,W=0,H=0,dpr=1,t=0,drops=[],visible=true,ro=null;
  function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
  function drawWrench(c,size,angle,alpha){
    c.save();c.rotate(angle);c.globalAlpha=alpha;
    const L=size,th=size*0.17,jaw=size*0.30,gap=size*0.155;
    const g=c.createLinearGradient(-L/2,-th,L/2,th);
    g.addColorStop(0,"#7f8c9b");g.addColorStop(.35,"#d7dee6");g.addColorStop(.55,"#9aa6b4");g.addColorStop(1,"#5d6875");
    c.fillStyle=g;c.strokeStyle="rgba(15,23,42,.55)";c.lineWidth=size*0.018;
    rr(c,-L*0.30,-th/2,L*0.60,th,th*0.45);c.fill();c.stroke();
    [-1,1].forEach(s=>{
      c.save();c.translate(s*L*0.34,0);if(s<0)c.rotate(Math.PI);
      c.beginPath();
      c.moveTo(-jaw*0.30,-jaw*0.52);c.lineTo(jaw*0.55,-jaw*0.52);c.lineTo(jaw*0.55,-gap/2);c.lineTo(jaw*0.05,-gap/2);
      c.lineTo(jaw*0.05,gap/2);c.lineTo(jaw*0.55,gap/2);c.lineTo(jaw*0.55,jaw*0.52);c.lineTo(-jaw*0.30,jaw*0.52);
      c.closePath();c.fillStyle=g;c.fill();c.stroke();c.restore();
    });
    c.globalAlpha=alpha*0.55;c.fillStyle="rgba(255,255,255,.55)";
    rr(c,-L*0.26,-th*0.30,L*0.52,th*0.16,th*0.08);c.fill();
    c.globalAlpha=alpha*0.8;c.fillStyle="#38414d";
    c.font="700 "+(size*0.075)+"px monospace";c.textAlign="center";c.textBaseline="middle";c.fillText("17",0,0);
    c.restore();
  }
  function drawOilCan(c,size,angle,alpha,pour){
    c.save();c.rotate(angle);c.globalAlpha=alpha;
    const w=size*0.62,h=size*0.46;
    const g=c.createLinearGradient(-w/2,-h,w/2,h);
    g.addColorStop(0,"#b45309");g.addColorStop(.35,"#f59e0b");g.addColorStop(.6,"#fbbf24");g.addColorStop(1,"#92400e");
    c.beginPath();
    c.moveTo(-w/2,h*0.42);c.quadraticCurveTo(-w*0.58,-h*0.10,-w*0.24,-h*0.34);
    c.lineTo(w*0.20,-h*0.34);c.quadraticCurveTo(w*0.54,-h*0.12,w/2,h*0.42);c.closePath();
    c.fillStyle=g;c.fill();c.strokeStyle="rgba(15,23,42,.6)";c.lineWidth=size*0.02;c.stroke();
    c.fillStyle="#78350f";rr(c,-w/2,h*0.36,w,h*0.14,size*0.03);c.fill();
    c.strokeStyle=g;c.lineWidth=size*0.055;c.lineCap="round";
    c.beginPath();c.moveTo(w*0.14,-h*0.30);c.quadraticCurveTo(w*0.62,-h*0.86,w*0.98,-h*0.62);c.stroke();
    c.lineWidth=size*0.045;c.strokeStyle="#b45309";
    c.beginPath();c.arc(-w*0.34,-h*0.16,size*0.15,Math.PI*0.35,Math.PI*1.55);c.stroke();
    c.fillStyle="#fde68a";rr(c,-w*0.10,-h*0.50,w*0.20,h*0.18,size*0.02);c.fill();
    c.globalAlpha=alpha*0.9;c.fillStyle="rgba(15,23,42,.75)";rr(c,-w*0.26,-h*0.06,w*0.46,h*0.30,size*0.02);c.fill();
    c.fillStyle="#fbbf24";c.font="700 "+(size*0.10)+"px monospace";c.textAlign="center";c.textBaseline="middle";c.fillText("5W30",-w*0.03,h*0.09);
    if(pour>0){c.globalAlpha=alpha*pour;c.fillStyle="#fbbf24";c.beginPath();c.ellipse(w*1.00,-h*0.56,size*0.035,size*0.05,0,0,Math.PI*2);c.fill();}
    c.restore();
  }
  function spawn(x,y){ if(drops.length>60)return; drops.push({x,y,vy:0.25+Math.random()*0.35,r:(1.6+Math.random()*2.2)*dpr,a:0.75,life:0}); }
  function frame(){
    if(!ctx){raf=null;return;}
    ctx.clearRect(0,0,W,H); t+=0.006;
    ctx.strokeStyle="rgba(74,222,128,.045)";ctx.lineWidth=dpr;
    const g=34*dpr;ctx.beginPath();
    for(let x=(t*26*dpr)%g;x<W;x+=g){ctx.moveTo(x,0);ctx.lineTo(x,H);}
    for(let y=0;y<H;y+=g){ctx.moveTo(0,y);ctx.lineTo(W,y);}
    ctx.stroke();
    const base=Math.min(W,H), unit=Math.max(58*dpr,base*0.20);
    const wx=W*0.5+Math.cos(t*0.85)*W*0.34, wy=H*0.30+Math.sin(t*1.35)*H*0.17;
    ctx.save();ctx.translate(wx,wy);ctx.shadowColor="rgba(0,0,0,.55)";ctx.shadowBlur=14*dpr;ctx.shadowOffsetY=6*dpr;
    drawWrench(ctx,unit*1.55,t*1.25,.34);ctx.restore();
    const ox=W*0.5-Math.cos(t*0.72+1.1)*W*0.33, oy=H*0.66+Math.sin(t*1.05+0.6)*H*0.16;
    const tilt=Math.sin(t*1.6)*0.42-0.12, pour=Math.max(0,Math.sin(t*1.6-0.4));
    ctx.save();ctx.translate(ox,oy);ctx.shadowColor="rgba(0,0,0,.55)";ctx.shadowBlur=14*dpr;ctx.shadowOffsetY=6*dpr;
    drawOilCan(ctx,unit*1.30,tilt,.34,pour);ctx.restore();
    if(pour>0.72&&Math.random()<0.30){ spawn(ox+Math.cos(tilt)*unit*1.30*0.98, oy+Math.sin(tilt)*unit*1.30*0.98-unit*0.30); }
    for(let i=drops.length-1;i>=0;i--){
      const d=drops[i]; d.vy+=0.055*dpr; d.y+=d.vy; d.life++;
      d.a=Math.max(0,0.7-d.life/150);
      if(d.y>H+10*dpr||d.a<=0){drops.splice(i,1);continue;}
      ctx.globalAlpha=d.a*0.55;ctx.fillStyle="#fbbf24";
      ctx.beginPath();ctx.ellipse(d.x,d.y,d.r*0.75,d.r*1.25,0,0,Math.PI*2);ctx.fill();
      ctx.globalAlpha=d.a*0.30;ctx.fillStyle="#fde68a";
      ctx.beginPath();ctx.ellipse(d.x-d.r*0.2,d.y-d.r*0.35,d.r*0.25,d.r*0.4,0,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
    raf=(visible&&!document.hidden)?requestAnimationFrame(frame):null;
  }
  function start(){ if(!raf&&ctx&&visible&&!document.hidden) raf=requestAnimationFrame(frame); }
  function stop(){ if(raf){cancelAnimationFrame(raf);raf=null;} }
  function resize(){
    const wrap=document.getElementById("maint-wrap"); if(!wrap||!cv)return;
    const r=wrap.getBoundingClientRect(); dpr=Math.min(window.devicePixelRatio||1,2);
    W=cv.width=Math.max(1,Math.round(r.width*dpr)); H=cv.height=Math.max(1,Math.round(r.height*dpr));
    cv.style.width=r.width+"px"; cv.style.height=r.height+"px";
  }
  function init(){
    const wrap=document.getElementById("maint-wrap"); if(!wrap)return;
    cv=document.getElementById("maint-tools");
    if(!cv){cv=document.createElement("canvas");cv.id="maint-tools";wrap.insertBefore(cv,wrap.firstChild);}
    ctx=cv.getContext("2d"); if(!ctx)return;
    resize();
    if(window.ResizeObserver){ro=new ResizeObserver(()=>{resize();start();});ro.observe(wrap);}
    else addEventListener("resize",resize);
    if(window.IntersectionObserver){ new IntersectionObserver(es=>{visible=es[0].isIntersecting; visible?start():stop();},{threshold:0}).observe(wrap); }
    document.addEventListener("visibilitychange",()=>{document.hidden?stop():start();});
    start();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  window.__maintToolsRefresh=()=>{resize();start();};
})();

/* ══════════ ECG GLOBAL ══════════ */
(function(){
  function init(){
    if(document.getElementById("ecg"))return;
    const c=document.createElement("canvas");c.id="ecg";document.body.appendChild(c);
    const st=document.createElement("style");st.textContent="#ecg{position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.42}";
    document.head.appendChild(st);
    const x=c.getContext("2d");let W=0,H=0,d=1,off=0,raf=null;
    function rs(){d=Math.min(window.devicePixelRatio||1,2);W=c.width=Math.max(1,innerWidth*d);H=c.height=Math.max(1,innerHeight*d);c.style.width=innerWidth+"px";c.style.height=innerHeight+"px";}
    rs();addEventListener("resize",rs);
    function w(p){
      if(p<.12)return 0;if(p<.20)return .12*Math.sin((p-.12)/.08*Math.PI);
      if(p<.26)return 0;if(p<.28)return -.10*((p-.26)/.02);
      if(p<.31)return -.10+1.10*((p-.28)/.03);if(p<.34)return 1-1.30*((p-.31)/.03);
      if(p<.37)return -.30+.30*((p-.34)/.03);if(p<.45)return 0;
      if(p<.60)return .25*Math.sin((p-.45)/.15*Math.PI);return 0;
    }
    function fr(){
      x.clearRect(0,0,W,H);
      x.strokeStyle="rgba(74,222,128,.05)";x.lineWidth=d;
      const g=24*d;x.beginPath();
      for(let i=0;i<W;i+=g){x.moveTo(i,0);x.lineTo(i,H);}
      for(let j=0;j<H;j+=g){x.moveTo(0,j);x.lineTo(W,j);}
      x.stroke();
      [.22,.52,.84].forEach((L,i)=>{
        const bY=H*L,amp=H*.055,wl=Math.max(80,W/(3+i));
        x.beginPath();
        for(let px=0;px<=W;px+=2*d){
          const p=(((px+off*(1+i*.35))%wl)+wl)%wl/wl;
          const py=bY-w(p)*amp;
          px===0?x.moveTo(px,py):x.lineTo(px,py);
        }
        x.strokeStyle=i===1?"rgba(74,222,128,.55)":"rgba(56,189,248,.28)";
        x.lineWidth=(i===1?2:1.2)*d;
        x.shadowColor="rgba(74,222,128,.8)";x.shadowBlur=(i===1?10:0)*d;
        x.stroke();x.shadowBlur=0;
      });
      off+=2.2*d;
      raf=document.hidden?null:requestAnimationFrame(fr);
    }
    fr();
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!raf)fr();});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();

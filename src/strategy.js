// ─── Vue stratégique (v0.31, lot 1) — le CALCUL ──────────────────────────────────
//
// Restituer le planning du pilote, qui agrège le détail de tous les lots, sans ce
// détail : lots, groupes de tâches, jalons partagés. Proposition du 17/11/2026, points
// tranchés par l'utilisateur le même jour (couloirs par lot puis groupe ; deux modes
// pilote / diffusion, barres TOUJOURS aux dates calculées ; jalons partagés + jalons du
// pilote, les typés en option ; groupes propres à chaque lot ; nom par défaut d'une
// barre = la tâche la plus longue de celles qu'elle regroupe, la dernière à égalité).
//
// RÈGLE ABSOLUE — la vue est une LECTURE. Elle ne crée, ne modifie ni ne déplace aucun
// nœud, ne recalcule rien : elle lit es/ef/is_critical/target_missed posés par
// pertRecalc. Même rang que l'avancement, les risques et les livrables.
//
// Le regroupement (v0.33, décision utilisateur du 25/11/2026). On CONSERVE des jalons
// (cf. pertStratKept). Une barre réunit les activités d'une même MACRO-TÂCHE, dans un
// même lot et un même groupe (clé lot | groupe | macro-tâche) ; une activité sans
// macro-tâche reste une barre à elle seule. C'est l'UTILISATEUR qui regroupe : il
// raconte sa stratégie. Le regroupement CALCULÉ des v0.31-v0.32 (fusion des tâches
// parallèles et des enchaînements, chaque fusion contrôlée) a été abandonné : juste au
// sens du graphe, il ne correspondait à aucune intention et ne se laissait pas piloter.
//
// Propriétés vérifiées par les tests :
//   1. un jalon conservé garde exactement ses dates (on ne le touche pas) ;
//   2. une barre qui contient une tâche critique est critique ;
//   3. sans macro-tâche, une barre par tâche ; deux tâches d'une même macro-tâche (même
//      lot, même groupe) sont dans la même barre.
// Les garanties de l'ancien regroupement (ni boucle, ni dépendance inventée entre jalons
// conservés) ne tiennent plus PAR CONSTRUCTION : la déclaration de l'utilisateur prime.
// Elles deviennent des AVERTISSEMENTS (model.warnings, cf. pertStratWarnings) — une
// macro-tâche qui « traverse » un jalon conservé est un cas courant et légitime (le
// développement se poursuit après une livraison client) : on le signale, on ne le
// refuse pas. Les flèches restent justes à la lecture parce qu'elles s'accrochent à la
// fin de la tâche émettrice et au début de la réceptrice, pas aux bords de la barre.
//
// Le modèle produit est abstrait (dates en offsets, aucune coordonnée d'écran) : la
// fenêtre (strategy_ui.js) et le PowerPoint (export_pptx.js) le dessinent chacun.

const PERT_STRAT_PILOT = "";            // clé de couloir des nœuds qui ne viennent d'aucun lot

// Jalons conservés au niveau 1/2 (au niveau 3 s'y ajoutent ceux du lot détaillé).
//  - les jalons partagés (publiés ou copies) ;
//  - v0.36 : les jalons cochés « Afficher dans la vue stratégique » (properties.strategic,
//    case du panneau). Un jalon non partagé peut compter autant qu'un jalon partagé ;
//    publier coche la case, ne plus partager ne la décoche pas. Un jalon de lot cochée
//    dans son planning l'est aussi dans le maître (la propriété voyage avec le nœud) ;
//  - dans un planning maître, les jalons du PILOTE (ceux qui ne viennent d'aucun lot :
//    jalons clients) — dans un planning ordinaire, cette notion n'existe pas ;
//  - en option, les jalons typés (DOTD / COTD / Ingénierie) ;
//  - jamais un jalon d'ancrage de T0 (structure interne du maître).
function pertStratKept(node, opts, master) {
  if (!node || node.type !== "pert/milestone" || !node.properties) return false;
  if (node.properties.anchor) return false;
  if (window.pertIsShared && pertIsShared(node)) return true;
  if (node.properties.strategic === true) return true;
  if (master && !pertStratLotOf(node)) return true;
  if (opts.typed && window.pertMilestoneTag && pertMilestoneTag(node.properties.tag)) return true;
  if (opts.level === 3 && pertStratLotOf(node) === opts.lot) return true;
  return false;
}

function pertStratLotOf(node) {
  return (window.pertNodeLotId ? pertNodeLotId(node) : "") || PERT_STRAT_PILOT;
}

function pertStratGroupOf(node) {
  return String((node.properties && node.properties.group) || "").trim();
}

function pertStratMacroOf(node) {
  return String((node.properties && node.properties.macro_task) || "").trim();
}

// ─── Retouches du pilote (v0.31, lot 4) ─────────────────────────────────────────
//
// meta.strategy = {
//   groups: { "<lot>|<groupe>": "nom affiché" }  renommer un groupe ; deux groupes d'un
//                                                 même lot renommés pareil n'en font
//                                                 plus qu'un (un couloir, des barres
//                                                 communes) ;
//   bars:   { "<lot>|<groupe affiché>|<n>": "nom" } renommer la n-ième barre (dans
//                                                 l'ordre du temps) d'un groupe ;
//   hidden: ["b:<clé de barre>", "m:<uid>"]       masquer une barre ou un jalon ;
//   order:  ["<lot>", …]                          ordre des couloirs ("" = le pilote).
// }
// Rattachées au LOT et au GROUPE (et à l'uid d'un jalon), jamais aux tâches : une
// nouvelle révision d'un lot qui ajoute ou retire des tâches ne les perd pas — même
// principe que l'agencement du pilote (cf. assembly.js). Elles ne touchent ni au
// planning, ni au calcul : seulement à la vue. Masquer un élément retire aussi ses
// flèches (choix du pilote, assumé : il ne veut pas le montrer).
const PERT_STRAT_TXT_MAX = 120, PERT_STRAT_KEY_MAX = 300, PERT_STRAT_ENTRIES_MAX = 500;

function pertStratClean(v, max) {
  const t = window.pertStripControls ? pertStripControls(String(v == null ? "" : v)) : String(v == null ? "" : v);
  return t.trim().slice(0, max);
}

// Filtre d'un champ venu d'un fichier (jamais rendu en innerHTML de toute façon).
// Rend null quand il n'y a rien : un planning sans retouche s'écrit comme avant.
function pertStratSanitize(v) {
  if (!v || typeof v !== "object") return null;
  const out = {};
  ["groups", "bars"].forEach(k => {
    const src = v[k];
    if (!src || typeof src !== "object" || Array.isArray(src)) return;
    const o = {};
    Object.keys(src).slice(0, PERT_STRAT_ENTRIES_MAX).forEach(key => {
      const kk = pertStratClean(key, PERT_STRAT_KEY_MAX), val = pertStratClean(src[key], PERT_STRAT_TXT_MAX);
      if (kk && val) o[kk] = val;
    });
    if (Object.keys(o).length) out[k] = o;
  });
  ["hidden", "order"].forEach(k => {
    if (!Array.isArray(v[k])) return;
    const a = [];
    v[k].slice(0, PERT_STRAT_ENTRIES_MAX).forEach(x => {
      if (typeof x !== "string") return;
      const c = pertStratClean(x, PERT_STRAT_KEY_MAX);
      if ((c || k === "order") && a.indexOf(c) === -1) a.push(c);
    });
    if (a.length) out[k] = a;
  });
  return Object.keys(out).length ? out : null;
}

function pertStratRetouches() {
  return pertStratSanitize((window.pertMeta || {}).strategy) || {};
}

// Seul chemin d'écriture : modifie une copie, filtre, pose un cran d'annulation.
function pertStratEdit(fn) {
  const cur = JSON.parse(JSON.stringify(pertStratRetouches()));
  fn(cur);
  window.pertMeta.strategy = pertStratSanitize(cur);
  if (window.pertHistoryMark) pertHistoryMark();
}

// Nom par défaut d'une barre (décision utilisateur du 17/11/2026) : la tâche la plus
// LONGUE de celles qu'elle regroupe ; à durée égale, la DERNIÈRE (fin la plus tardive,
// puis début le plus tardif).
function pertStratDefaultLabel(members) {
  let best = null;
  members.forEach(n => {
    const d = Number(n.properties.duration) || 0;
    if (!best) { best = n; return; }
    const bd = Number(best.properties.duration) || 0;
    if (d > bd || (d === bd && ((n.ef > best.ef) || (n.ef === best.ef && n.es > best.es)))) best = n;
  });
  return best ? (best.properties.label || "(sans nom)") : "";
}

// Titre d'un couloir.
function pertStratLotTitle(key, master) {
  const meta = window.pertMeta || {};
  if (key === PERT_STRAT_PILOT) {
    return master ? "Pilote" : (meta.title || "Ce planning");
  }
  return (window.pertLotTitle && pertLotTitle(key)) || "Lot";
}

// ─── Le modèle ────────────────────────────────────────────────────────────────
//
// opts = { level: 1|2|3, mode: "pilote"|"diffusion", typed: bool, lot: <lot_id> }
// Rend { ok, error?, level, mode, master, lanes, bars, milestones, links, start, end,
//        stats } — cf. la fin de la fonction.
function pertStratModel(opts) {
  opts = Object.assign({ level: 2, mode: "pilote", typed: false, lot: PERT_STRAT_PILOT }, opts || {});
  // Retouches : appliquées sauf opts.retouch === false ; opts.keepHidden garde les
  // éléments masqués (marqués) pour le panneau qui permet de les réafficher.
  const R = opts.retouch === false ? {} : pertStratRetouches();
  const groupOf = (n) => {
    const raw = pertStratGroupOf(n);
    return (R.groups && R.groups[pertStratLotOf(n) + "|" + raw]) || raw;
  };
  const g = window.pertGraph;
  const meta = window.pertMeta || {};
  if (!g || !g._nodes) return { ok: false, error: "no_graph" };
  const res = pertRecalc();
  if (res && res.ok === false && res.error === "cycle") return { ok: false, error: "cycle" };
  const master = !!(window.pertAsmActive && pertAsmActive());
  const adj = pertBuildAdjacency(g);
  const byId = {};
  adj.nodes.forEach(n => { byId[n.id] = n; });
  const preds = adj.preds, succs = adj.succs;
  if (opts.level === 3 && !master) opts.lot = PERT_STRAT_PILOT;

  const kept = new Set();
  adj.nodes.forEach(n => { if (pertStratKept(n, opts, master)) kept.add(n.id); });
  const included = (n) => n.type === "pert/activity" && (opts.level !== 3 || pertStratLotOf(n) === opts.lot);

  // kin / kout : jalons conservés les plus proches, en traversant le reste.
  const memo = { in: {}, out: {} };
  function near(id, dir) {
    const m = memo[dir];
    if (m[id]) return m[id];
    const set = new Set();
    m[id] = set;                                     // sur un DAG, aucun retour possible
    ((dir === "in" ? preds : succs)[id] || []).forEach(o => {
      if (kept.has(o)) set.add(o);
      else near(o, dir).forEach(x => set.add(x));
    });
    return set;
  }

  // Regroupement en barres — niveau 1 : une par lot ; niveau 2 : une par macro-tâche
  // (lot | groupe affiché | macro-tâche), une par tâche sans macro-tâche ; niveau 3 :
  // une par tâche du lot détaillé (c'est le niveau du détail).
  const acts = adj.nodes.filter(included);
  const buckets = new Map();
  acts.forEach(n => {
    const macro = opts.level === 2 ? pertStratMacroOf(n) : "";
    const key = opts.level === 1 ? "L|" + pertStratLotOf(n)
      : (macro ? "M|" + pertStratLotOf(n) + "|" + groupOf(n) + "|" + macro : "a" + n.id);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(n);
  });
  let bars = [];
  const elemOf = {};                                 // id de nœud → id d'élément de la vue
  buckets.forEach(members => {
    const id = "b" + bars.length;
    bars.push({ id: id, lot: pertStratLotOf(members[0]), group: opts.level === 1 ? "" : groupOf(members[0]),
                macro: opts.level === 2 ? pertStratMacroOf(members[0]) : "",
                members: members.map(n => n.id) });
    members.forEach(n => { elemOf[n.id] = id; });
  });

  // Jalons conservés.
  const unit = meta.unit || "j";
  let milestones = [];
  kept.forEach(id => {
    const n = byId[id];
    const p = n.properties;
    const hasDue = pertMilestoneHasDue(n);
    const due = hasDue ? pertMilestoneDueOffset(n) : null;
    const shared = !!(window.pertIsShared && pertIsShared(n));
    const fed = (preds[id] || []).length > 0;
    const missed = opts.mode === "pilote" && fed && !!n.target_missed;
    milestones.push({
      id: "m" + id, node: id, uid: p.uid || "", label: p.label || "(sans nom)",
      lot: pertStratLotOf(n), shared: shared,
      owner: shared ? pertSharedOwnerTitle(n) : pertStratLotTitle(pertStratLotOf(n), master),
      tag: window.pertMilestoneTag ? pertMilestoneTag(p.tag) : null,
      ef: n.ef, due: due, fed: fed, missed: missed,
      // Marge faible (v0.33.1) : engagement tenu, mais la date prévue en est à moins du
      // seuil des Paramètres (même seuil que livrables et revue). Mesurée par rapport à
      // l'ENGAGEMENT (engagement − date prévue) et NON par la marge PERT : celle d'un
      // jalon qui termine le projet vaut 0 quel que soit son engagement (LF = fin de
      // projet), il serait orange en permanence. Mode pilote seulement ; lue par l'export
      // Excel (losange orange), où le jalon est dessiné sur son engagement.
      low: opts.mode === "pilote" && fed && !missed && due !== null && typeof n.ef === "number"
        && due - n.ef <= (window.pertDelivMarginThreshold ? pertDelivMarginThreshold() : 0) + 1e-9,
      // Position : la date prévue en mode pilote ; l'ENGAGEMENT en diffusion (à défaut,
      // la date prévue). Les barres, elles, restent aux dates calculées dans les deux
      // modes (Q2) : la vue n'invente aucune date. Un jalon qu'aucune tâche n'alimente
      // est posé sur son engagement DANS LES DEUX MODES (décision du 26/11/2026) : il n'a
      // pas de « date prévue » — un jalon isolé recevait T0 du moteur, et s'affichait là.
      at: ((opts.mode === "diffusion" || !fed) && due !== null) ? due : n.ef,
    });
    elemOf[id] = "m" + id;
  });
  const msAt = {};
  milestones.forEach(m => { msAt[m.id] = m.at; });

  // 2) Dépendances de la vue : un lien entre deux éléments dès qu'un chemin du planning
  // les relie en ne traversant que des nœuds sans élément (jalons non conservés, et au
  // niveau 3 les nœuds hors du lot). Chaque lien garde ses points d'ACCROCHE : la fin
  // la plus tardive des membres qui l'émettent, le début le plus tôt de ceux qui le
  // reçoivent — sur une barre fusionnée, une flèche arrive là où la tâche concernée
  // commence, pas au début de la barre.
  const E = new Map();                               // "a>b" → { from, to, fromAt, toAt }
  const startOf = (id) => elemOf[id] && elemOf[id][0] === "m" ? msAt[elemOf[id]] : byId[id].es;
  const endOf = (id) => elemOf[id] && elemOf[id][0] === "m" ? msAt[elemOf[id]] : byId[id].ef;
  const addEdge = (a, b, fromAt, toAt) => {
    const k = a + ">" + b;
    const e = E.get(k);
    if (!e) E.set(k, { from: a, to: b, fromAt: fromAt, toAt: toAt });
    else { e.fromAt = Math.max(e.fromAt, fromAt); e.toAt = Math.min(e.toAt, toAt); }
  };
  Object.keys(elemOf).forEach(nid => {
    const eid = elemOf[nid];
    const seen = new Set();
    const stack = (succs[nid] || []).slice();
    while (stack.length) {
      const id = stack.pop();
      if (seen.has(id)) continue;
      seen.add(id);
      const e = elemOf[id];
      if (e === eid) continue;
      if (e) { addEdge(eid, e, endOf(Number(nid)), startOf(id)); continue; }
      (succs[id] || []).forEach(s => stack.push(s));
    }
  });

  // 3) Avertissements (niveau 2) : ce que la vue laisse croire et que le planning ne
  // dit pas, du fait d'une macro-tâche. Calculés AVANT la réduction transitive.
  const warnings = opts.level === 2 ? pertStratWarnings(bars, E, kept, succs, byId, near) : [];
  bars.forEach(b => {
    const members = b.members.map(id => byId[id]);
    b.es = Math.min.apply(null, members.map(n => n.es));
    b.ef = Math.max.apply(null, members.map(n => n.ef));
    b.count = members.length;
    b.critical = members.some(n => !!n.is_critical);
    // Nom par défaut : le lot (niveau 1), la macro-tâche, à défaut la tâche (la plus
    // longue des membres — une seule hors macro-tâche).
    b.label = opts.level === 1 ? pertStratLotTitle(b.lot, master) : (b.macro || pertStratDefaultLabel(members));
    b.defaultLabel = b.label;
  });
  // Clés des barres (niveau 2), pour les retouches (renommer, masquer) : lot | groupe
  // affiché | « m:<macro-tâche> », ou « t:<uid de la tâche> » hors macro-tâche. Des clés
  // STABLES : elles ne bougent pas quand une autre tâche change de date (la clé « rang
  // dans le temps » des v0.31-v0.32 se décalait). Les retouches posées avec l'ancienne
  // clé deviennent orphelines et sont ignorées, sans erreur.
  if (opts.level === 2) {
    bars.forEach(b => {
      const n0 = byId[b.members[0]];
      b.key = b.lot + "|" + b.group + "|" + (b.macro ? "m:" + b.macro : "t:" + ((n0.properties && n0.properties.uid) || n0.id));
      if (R.bars && R.bars[b.key]) { b.label = R.bars[b.key]; b.renamed = true; }
    });
  }
  // Groupes bruts des tâches retenues (pour le panneau des retouches).
  const groupList = [];
  if (opts.level !== 1) {
    const seenG = new Set();
    acts.forEach(n => {
      const k = pertStratLotOf(n) + "|" + pertStratGroupOf(n);
      if (seenG.has(k)) return;
      seenG.add(k);
      groupList.push({ key: k, lot: pertStratLotOf(n), raw: pertStratGroupOf(n), alias: (R.groups && R.groups[k]) || "" });
    });
  }
  let links = opts.level === 1 ? [] : pertStratReduce(Array.from(E.values()));

  // Niveau 3 : seuls les jalons conservés reliés au lot détaillé (ou à lui) restent.
  if (opts.level === 3) {
    const touch = new Set();
    links.forEach(l => { touch.add(l.from); touch.add(l.to); });
    milestones = milestones.filter(m => m.lot === opts.lot || touch.has(m.id));
    const ids = new Set(bars.map(b => b.id).concat(milestones.map(m => m.id)));
    links = links.filter(l => ids.has(l.from) && ids.has(l.to));
  }
  const msIds = new Set(milestones.map(m => m.id));
  links.forEach(l => {
    // Passage de relais : dépendance portée par un jalon partagé.
    const m = msIds.has(l.from) ? milestones.find(x => x.id === l.from)
      : (msIds.has(l.to) ? milestones.find(x => x.id === l.to) : null);
    l.shared = !!(m && m.shared);
  });

  // Masquage (retouches) : l'élément et ses flèches disparaissent de la vue.
  const hiddenSet = new Set(R.hidden || []);
  bars.forEach(b => { b.hidden = !!(b.key && hiddenSet.has("b:" + b.key)); });
  milestones.forEach(m => { m.hidden = !!(m.uid && hiddenSet.has("m:" + m.uid)); });
  if (!opts.keepHidden) {
    const gone = new Set(bars.filter(b => b.hidden).map(b => b.id).concat(milestones.filter(m => m.hidden).map(m => m.id)));
    if (gone.size) {
      bars = bars.filter(b => !gone.has(b.id));
      milestones = milestones.filter(m => !gone.has(m.id));
      links = links.filter(l => !gone.has(l.from) && !gone.has(l.to));
    }
  }

  // Couloirs : le pilote d'abord, puis les lots dans l'ordre du maître.
  const order = [PERT_STRAT_PILOT].concat(master ? meta.assembly.lots.map(l => l.lot_id) : []);
  const lanes = [];
  const laneKey = (k) => (opts.level === 3 && k !== opts.lot) ? "__ext" : k;
  const used = new Set(bars.map(b => b.lot).concat(milestones.map(m => laneKey(m.lot))));
  order.concat(Array.from(used).filter(k => order.indexOf(k) === -1 && k !== "__ext")).forEach(k => {
    if (!used.has(k) || (opts.level === 3 && k !== opts.lot)) return;
    lanes.push({ key: k, title: pertStratLotTitle(k, master), color: k && window.pertLotColor ? pertLotColor(k) : "#566275" });
  });
  // Ordre choisi par le pilote (retouches) ; les couloirs absents de la liste gardent
  // leur ordre par défaut, après eux.
  if (R.order && R.order.length) {
    const rank = (k) => { const i = R.order.indexOf(k); return i === -1 ? R.order.length + lanes.findIndex(l => l.key === k) : i; };
    const ranked = lanes.map(l => [rank(l.key), l]);
    ranked.sort((a, b) => a[0] - b[0]);
    lanes.length = 0;
    ranked.forEach(x => lanes.push(x[1]));
  }
  if (opts.level === 3 && used.has("__ext")) lanes.unshift({ key: "__ext", title: "Interfaces", color: "#8A5800" });
  milestones.forEach(m => { m.lane = laneKey(m.lot); });

  // Jalons POSÉS SUR UNE BARRE (demande utilisateur du 26/11/2026, compacité) : un jalon
  // relié à une UNIQUE tâche de son lot (prédécesseur OU successeur) se dessine sur la
  // barre de cette tâche — celle de sa macro-tâche le cas échéant — et non dans la rangée
  // « jalons » du couloir ; un point de passage (un unique prédécesseur ET un unique
  // successeur dans son lot) se pose sur la barre de son PRÉDÉCESSEUR. On compte les
  // voisins DIRECTS du planning ; plusieurs tâches de même groupe ET même macro-tâche
  // comptent pour une (une seule barre), deux tâches sans macro-tâche pour deux — et
  // seulement ceux du lot du jalon (un jalon partagé attendu par un autre lot reste posé
  // chez son producteur). La barre doit être affichée, dans le couloir du jalon.
  // m.host = id de la barre, ou null.
  const barLot = {};
  bars.forEach(b => { barLot[b.id] = b.lot; });
  milestones.forEach(m => {
    m.host = null;
    const inLot = (ids) => (ids || []).filter(x => byId[x] && pertStratLotOf(byId[x]) === m.lot);
    const P = inLot(preds[m.node]), Sx = inLot(succs[m.node]);
    // « Une » tâche : un seul voisin, ou plusieurs ACTIVITÉS de même groupe et de même
    // macro-tâche (non vide) — elles forment une seule barre (extension validée par
    // l'utilisateur le 26/11/2026 ; sans macro-tâche, deux tâches restent deux voisins).
    const one = (ids) => {
      if (ids.length === 1) return true;
      if (!ids.length || !ids.every(x => byId[x].type === "pert/activity")) return false;
      const g = groupOf(byId[ids[0]]), mc = pertStratMacroOf(byId[ids[0]]);
      return !!mc && ids.every(x => groupOf(byId[x]) === g && pertStratMacroOf(byId[x]) === mc);
    };
    let t = null;
    if (!P.length !== !Sx.length) { const side = P.length ? P : Sx; if (one(side)) t = side[0]; }
    else if (P.length && Sx.length && one(P) && one(Sx)) t = P[0];
    if (t === null || byId[t].type !== "pert/activity") return;
    const b = elemOf[t];
    if (b && barLot[b] !== undefined && barLot[b] === m.lane) m.host = b;
  });
  // Deux jalons posés du même côté d'une même barre (au début, ou après) à des dates
  // proches — moins de 5 % de la durée affichée — auraient des libellés superposés :
  // aucun des deux ne s'y pose, ils restent empilés dans la rangée « jalons ». Un jalon
  // au MILIEU d'une barre fusionnée (fin d'une tâche intermédiaire) ne gêne pas celui
  // qui la termine.
  let spanLo = Infinity, spanHi = -Infinity;
  bars.forEach(b => { spanLo = Math.min(spanLo, b.es); spanHi = Math.max(spanHi, b.ef); });
  milestones.forEach(m => { spanLo = Math.min(spanLo, m.at); spanHi = Math.max(spanHi, m.at); });
  const closeGap = Math.max(spanHi - spanLo, 1e-6) * 0.05;
  const hosted = milestones.filter(m => m.host);
  hosted.forEach(m => {
    const hb = bars.find(b => b.id === m.host);
    m.hostSide = (m.at <= hb.es + 1e-9 && m.at < hb.ef) ? "start" : "end";
  });
  const clash = new Set();
  hosted.forEach(m => hosted.forEach(o => {
    if (o !== m && o.host === m.host && o.hostSide === m.hostSide && Math.abs(o.at - m.at) < closeGap) { clash.add(m); clash.add(o); }
  }));
  clash.forEach(m => { m.host = null; m.hostSide = null; });

  let start = Infinity, end = -Infinity;
  bars.forEach(b => { start = Math.min(start, b.es); end = Math.max(end, b.ef); });
  milestones.forEach(m => [m.at, m.ef, m.due].forEach(v => {
    if (v !== null && v !== undefined && isFinite(v)) { start = Math.min(start, v); end = Math.max(end, v); }
  }));
  if (!isFinite(start)) { start = 0; end = 1; }

  return {
    ok: true, level: opts.level, mode: opts.mode, typed: !!opts.typed, lot: opts.lot, master: master,
    unit: unit, lanes: lanes, bars: bars, milestones: milestones, links: links, groups: groupList,
    warnings: warnings, macros: opts.level === 2 ? acts.filter(n => pertStratMacroOf(n)).length : 0,
    start: start, end: end,
    stats: { tasks: acts.length, bars: bars.length, milestones: milestones.length,
             missed: milestones.filter(m => m.missed).length },
  };
}

// Avertissements de la vue (v0.33). Seule une barre de PLUSIEURS tâches (une
// macro-tâche) peut faire dire à la vue ce que le planning ne dit pas ; deux cas :
//  - « traverse » : la barre est prise dans une boucle de la vue — certaines de ses
//    tâches précèdent un élément (jalon conservé, autre barre), d'autres le suivent ;
//  - « relie » : la barre laisse croire qu'un jalon conservé en amont d'une de ses tâches
//    précède un jalon conservé en aval d'une autre, alors qu'aucun chemin ne les relie.
// Rend [{ kind, bar, bars?, others?, from?, to? }] (ids d'éléments) ; le texte est
// composé à l'affichage (pertStratWarningText), qui connaît les libellés retouchés.
function pertStratWarnings(bars, E, kept, succs, byId, near) {
  const out = [];
  const multi = bars.filter(b => b.members.length > 1);
  if (!multi.length) return out;
  // Graphe des éléments de la vue (barres et jalons conservés), et ses boucles :
  // composantes fortement connexes (Tarjan, itératif — pas de récursion profonde).
  const nxt = {};
  E.forEach(e => { (nxt[e.from] = nxt[e.from] || []).push(e.to); });
  const nodes = Object.keys(nxt).concat(Array.from(E.values()).map(e => e.to));
  const index = {}, low = {}, onStack = new Set(), stack = [], comp = {};
  let idx = 0, cid = 0;
  Array.from(new Set(nodes)).forEach(root => {
    if (index[root] !== undefined) return;
    const work = [[root, 0]];
    index[root] = low[root] = idx++; stack.push(root); onStack.add(root);
    while (work.length) {
      const top = work[work.length - 1];
      const v = top[0], list = nxt[v] || [];
      if (top[1] < list.length) {
        const w = list[top[1]++];
        if (index[w] === undefined) {
          index[w] = low[w] = idx++; stack.push(w); onStack.add(w);
          work.push([w, 0]);
        } else if (onStack.has(w)) low[v] = Math.min(low[v], index[w]);
      } else {
        work.pop();
        if (work.length) { const u = work[work.length - 1][0]; low[u] = Math.min(low[u], low[v]); }
        if (low[v] === index[v]) {
          let w;
          do { w = stack.pop(); onStack.delete(w); comp[w] = cid; } while (w !== v);
          cid++;
        }
      }
    }
  });
  const members = {};
  Object.keys(comp).forEach(k => { (members[comp[k]] = members[comp[k]] || []).push(k); });
  const reported = new Set();
  multi.forEach(b => {
    const c = comp[b.id];
    if (c === undefined || members[c].length < 2) return;
    reported.add(b.id);
    out.push({ kind: "traverse", bar: b.id, others: members[c].filter(x => x !== b.id) });
  });
  // « relie » : jalons conservés les plus proches, en amont et en aval, de chaque tâche.
  const keptIds = Array.from(kept);
  const reach = {};
  keptIds.forEach(k => {
    const seen = new Set();
    const st = (succs[k] || []).slice();
    while (st.length) { const x = st.pop(); if (seen.has(x)) continue; seen.add(x); (succs[x] || []).forEach(y => st.push(y)); }
    reach[k] = seen;
  });
  multi.forEach(b => {
    if (reported.has(b.id)) return;
    const up = new Set(), down = new Set();
    b.members.forEach(id => { near(id, "in").forEach(x => up.add(x)); near(id, "out").forEach(x => down.add(x)); });
    for (const m1 of up) for (const m2 of down) {
      if (m1 === m2 || reach[m1].has(m2) || reach[m2].has(m1)) continue;
      out.push({ kind: "relie", bar: b.id, from: "m" + m1, to: "m" + m2 });
    }
  });
  return out;
}

// Réduction transitive : on retire a→c quand un autre chemin a→…→c existe déjà. La
// lisibilité y gagne sans rien changer à l'atteignabilité.
// Les retraits se font UN PAR UN, sur le graphe déjà réduit (v0.33) : depuis que les
// macro-tâches autorisent des boucles dans la vue, filtrer d'un coup sur le graphe
// d'origine pouvait retirer deux arêtes qui se justifiaient l'une par l'autre (a→b
// « doublée » par a→c→b, et c→b par c→a→b) et PERDRE une dépendance. Sur un graphe sans
// boucle, le résultat est le même qu'avant.
function pertStratReduce(links) {
  const succ = {};
  const alive = new Set(links);
  links.forEach(l => { (succ[l.from] = succ[l.from] || []).push(l); });
  const reach = (a, b, skip) => {
    const seen = new Set([a]);
    const st = (succ[a] || []).filter(l => l !== skip && alive.has(l)).map(l => l.to);
    while (st.length) {
      const x = st.pop();
      if (x === b) return true;
      if (seen.has(x)) continue;
      seen.add(x);
      (succ[x] || []).forEach(l => { if (alive.has(l)) st.push(l.to); });
    }
    return false;
  };
  links.forEach(l => { if (reach(l.from, l.to, l)) alive.delete(l); });
  return links.filter(l => alive.has(l));
}

// ─── La mise en page (abstraite) ─────────────────────────────────────────────────
//
// Couloir = lot. En tête du couloir, une rangée « jalons » (s'il en porte) ; puis une
// rangée par groupe, dédoublée si deux barres du même groupe se chevauchent dans le
// temps. Un jalon posé sur une barre (m.host) prend la rangée de sa barre : il n'occupe
// pas la rangée « jalons », qui disparaît quand plus aucun jalon n'y reste. Rend { rows, lanes: [{…, row0, rows, subs}], at: {id → rangée} } — les
// abscisses restent des offsets : chaque dessin choisit son échelle.
function pertStratLayout(model) {
  const at = {};
  let row = 0;
  const lanes = [];
  const gap = Math.max((model.end - model.start) / 200, 0.0001);
  model.lanes.forEach(lane => {
    const lb = model.bars.filter(b => b.lot === lane.key);
    const ms = model.milestones.filter(m => m.lane === lane.key && !m.host);
    const groups = [];
    lb.slice().sort((a, b) => a.es - b.es || a.ef - b.ef).forEach(b => {
      let gr = groups.find(x => x.key === b.group);
      if (!gr) { gr = { key: b.group, rows: [], bars: [] }; groups.push(gr); }
      let r = gr.rows.findIndex(right => b.es >= right + gap);
      if (r === -1) { r = gr.rows.length; gr.rows.push(-Infinity); }
      gr.rows[r] = b.ef;
      gr.bars.push([b, r]);
    });
    const row0 = row;
    const subs = [];
    if (ms.length) {
      subs.push({ title: "", row: row, milestones: true });
      ms.forEach(m => { at[m.id] = row; });
      row++;
    }
    groups.forEach(gr => {
      subs.push({ title: gr.key === lane.title ? "" : gr.key, row: row, rows: gr.rows.length });
      gr.bars.forEach(([b, r]) => { at[b.id] = row + r; });
      row += gr.rows.length;
    });
    lanes.push(Object.assign({}, lane, { row0: row0, rows: row - row0, subs: subs }));
  });
  model.milestones.forEach(m => { if (m.host && at[m.host] !== undefined) at[m.id] = at[m.host]; });
  return { rows: row, lanes: lanes, at: at };
}

// ─── Découpage du travail (WBS, v0.33) ───────────────────────────────────────────
//
// La hiérarchie lot > groupe > macro-tâche > tâche, telle que la saisie la déclare :
// TOUTES les activités, retouches de masquage ignorées (un WBS est exhaustif — une barre
// masquée sur la vue n'en reste pas moins du travail à faire). Seuls l'alias de groupe et
// l'ordre des couloirs choisis par le pilote sont repris, pour que le tableau parle la
// même langue que la vue. Une tâche sans macro-tâche se range directement sous son groupe.
// Ordre : couloirs comme la vue ; groupes, macro-tâches et tâches par date de début au
// plus tôt (puis par nom), c'est-à-dire dans l'ordre où le travail se déroule.
// Rend { master, rows:[{ code, lot, group, macro, task, duration, responsible }] } ;
// code = numérotation WBS (« 2.1.3.4 », ou « 1.2.3 » pour une tâche sans macro-tâche).
function pertStratWbs() {
  const g = window.pertGraph;
  const meta = window.pertMeta || {};
  if (!g || !g._nodes) return { master: false, rows: [] };
  if (window.pertRecalc) pertRecalc();
  const R = pertStratRetouches();
  const master = !!(window.pertAsmActive && pertAsmActive());
  const groupOf = (n) => {
    const raw = pertStratGroupOf(n);
    return (R.groups && R.groups[pertStratLotOf(n) + "|" + raw]) || raw;
  };
  const acts = g._nodes.filter(n => n.type === "pert/activity");
  const es = (n) => (typeof n.es === "number" && isFinite(n.es)) ? n.es : Infinity;   // ES vit sur le noeud
  const label = (n) => String(n.properties.label || "").trim();
  const byStart = (a, b) => (es(a) - es(b)) || label(a).localeCompare(label(b), "fr");
  const firstStart = (list) => list.reduce((m, n) => Math.min(m, es(n)), Infinity);
  // Partition ordonnée d'une liste de tâches selon une clé ; chaque paquet est trié.
  const split = (list, keyOf) => {
    const map = new Map();
    list.forEach(n => { const k = keyOf(n); if (!map.has(k)) map.set(k, []); map.get(k).push(n); });
    return Array.from(map.entries()).map(e => ({ key: e[0], nodes: e[1].sort(byStart) }))
      .sort((a, b) => (firstStart(a.nodes) - firstStart(b.nodes)) || a.key.localeCompare(b.key, "fr"));
  };
  // Couloirs : pilote, lots du maître, puis tout autre lot rencontré ; ordre du pilote.
  let order = [PERT_STRAT_PILOT].concat(master ? meta.assembly.lots.map(l => l.lot_id) : []);
  acts.forEach(n => { const k = pertStratLotOf(n); if (order.indexOf(k) === -1) order.push(k); });
  if (R.order && R.order.length) {
    const rank = (k) => { const i = R.order.indexOf(k); return i === -1 ? R.order.length + order.indexOf(k) : i; };
    order = order.slice().sort((a, b) => rank(a) - rank(b));
  }
  const rows = [];
  let li = 0;
  order.forEach(lotKey => {
    const inLot = acts.filter(n => pertStratLotOf(n) === lotKey);
    if (!inLot.length) return;
    li++;
    const lotTitle = pertStratLotTitle(lotKey, master);
    split(inLot, groupOf).forEach((grp, gi) => {
      // Dans un groupe : les macro-tâches et les tâches isolées s'intercalent par date —
      // une tâche isolée est un élément du même rang qu'une macro-tâche.
      const items = split(grp.nodes, n => pertStratMacroOf(n) ? "M|" + pertStratMacroOf(n) : "T|" + n.id);
      items.forEach((it, ii) => {
        const base = li + "." + (gi + 1) + "." + (ii + 1);
        const isMacro = it.key.charAt(0) === "M";
        it.nodes.forEach((n, ti) => rows.push({
          code: isMacro ? base + "." + (ti + 1) : base,
          lot: lotTitle, group: grp.key, macro: isMacro ? it.key.slice(2) : "",
          task: label(n), duration: Number(n.properties.duration) || 0,
          responsible: String(n.properties.responsible || "").trim(),
        }));
      });
    });
  });
  return { master: master, rows: rows };
}

window.pertStratWbs = pertStratWbs;
window.pertStratModel = pertStratModel;
window.pertStratLayout = pertStratLayout;
window.pertStratDefaultLabel = pertStratDefaultLabel;
window.pertStratWarnings = pertStratWarnings;
window.pertStratSanitize = pertStratSanitize;
window.pertStratRetouches = pertStratRetouches;
window.pertStratEdit = pertStratEdit;

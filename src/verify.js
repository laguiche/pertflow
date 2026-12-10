// ─── Vérifier le planning (v0.34) ───────────────────────────────────────────────
//
// Pourquoi ce module. Un utilisateur a vu TOUTES ses tâches afficher « Non calculé »,
// sans pouvoir transmettre son planning (données personnelles). Deux causes donnent ce
// symptôme, et rien à l'écran ne permettait de les distinguer ni de les localiser :
//   1. une BOUCLE dans le graphe — le moteur ne peut plus rien calculer (pertRecalc
//      s'arrête). Un seul lien tiré à l'envers à la souris suffisait : seule la fenêtre
//      « Relier à… » refusait une boucle. Sur un grand planning, elle est invisible ;
//   2. une ERREUR pendant le calcul (propriété abîmée dans un fichier) : les valeurs
//      étaient déjà remises à zéro quand l'exception survenait.
// S'y ajoute un défaut plus sournois, rendu possible par la structure de LiteGraph : le
// MOTEUR lit `graph.links`, l'ÉCRAN dessine les liens référencés par les ports d'entrée.
// Un lien présent dans la table sans être référencé par aucun port compte donc dans le
// calcul sans être dessiné — et peut fermer une boucle que personne ne voit.
//
// Trois pièces :
//   - pertLinkGuard : refuse AU TRACÉ un lien à la souris qui fermerait une boucle ;
//   - pertVerifyPlanning : passe le planning au crible (structure, données) et rend un
//     rapport — calcul PUR, rien n'est modifié ;
//   - la fenêtre « Vérifier le planning » (Synthèse ▾, barre d'état en erreur, panneau
//     d'un nœud non calculé) : désigne chaque anomalie, répare ce qui peut l'être sans
//     décision humaine, en UN cran d'annulation.
//
// Règles de cadrage :
//   - ne JAMAIS casser une boucle d'office : quel lien est faux est une décision métier.
//     La fenêtre montre le chemin et offre un ciseau par lien ; l'utilisateur choisit ;
//   - réparer automatiquement SEULEMENT ce qui ne porte aucune intention de
//     l'utilisateur : références internes incohérentes, liens vers un nœud disparu,
//     liens non dessinés, doublons, rattachements de risque vers une tâche disparue ;
//   - dans un planning maître, ne jamais toucher un lien verrouillé d'un lot (la garde
//     le rétablirait) ; toute réparation finit par pertAsmRebase (cf. CLAUDE.md, piège
//     « toute opération légitime sur le contenu des lots ») ;
//   - les textes venus du fichier passent par textContent, jamais innerHTML.

// ─── Lecture du graphe ──────────────────────────────────────────────────────────

const PERT_VERIFY_TYPES = {
  "pert/activity": "Tâche",
  "pert/milestone": "Jalon",
  "pert/label": "Label",
  "pert/risk": "Risque"
};

function pertVerifyName(n) {
  if (!n) return "(nœud absent)";
  const p = n.properties || {};
  const s = String(p.label || p.text || "").replace(/\s+/g, " ").trim();
  if (!s) return "(sans nom)";
  return s.length > 60 ? s.slice(0, 57) + "…" : s;
}

function pertVerifyTypeName(n) {
  return (n && PERT_VERIFY_TYPES[n.type]) || "Type inconnu";
}

// Comparaison d'identifiants de lien : la table `graph.links` est indexée par des
// chaînes, les ports portent des nombres — et un fichier abîmé peut mélanger les deux.
function pertVerifySameId(a, b) {
  return a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
}

function pertVerifyNodeMap(graph) {
  const byId = {};
  graph._nodes.forEach(n => { byId[String(n.id)] = n; });
  return byId;
}

// Un lien est DESSINÉ si un port d'entrée de sa cible le référence (c'est ainsi que
// LiteGraph trace les liens). Sinon il n'existe que pour le moteur.
function pertVerifyLinkDrawn(byId, link) {
  const t = byId[String(link.target_id)];
  return !!(t && Array.isArray(t.inputs) && t.inputs.some(i => i && pertVerifySameId(i.link, link.id)));
}

// Lien verrouillé d'un planning maître (contenu d'un lot) : on ne le touche pas.
function pertVerifyLinkLocked(byId, link) {
  if (typeof pertAsmActive !== "function" || typeof pertAsmLinkLocked !== "function") return false;
  if (!pertAsmActive()) return false;
  const a = byId[String(link.origin_id)], b = byId[String(link.target_id)];
  if (!a || !b || !a.properties || !b.properties) return false;
  return pertAsmLinkLocked(a.properties, b.properties);
}

// ─── Refus d'une boucle au tracé ────────────────────────────────────────────────

// Chemin le plus court from → to en suivant les successeurs (BFS), ou null.
function pertVerifyPath(fromId, toId, succs) {
  const prev = new Map([[fromId, null]]);
  const queue = [fromId];
  while (queue.length) {
    const id = queue.shift();
    if (id === toId) {
      const path = [];
      for (let c = id; c !== null; c = prev.get(c)) path.unshift(c);
      return path;
    }
    (succs[id] || []).forEach(s => {
      if (!prev.has(s)) { prev.set(s, id); queue.push(s); }
    });
  }
  return null;
}

// Appelé par onConnectInput des Activités et des Jalons (nodes.js) : rend false pour
// annuler la connexion. Ne joue QUE pour un geste à la souris — LiteGraph garde
// `connecting_node` renseigné pendant tout le glisser, jusqu'après l'appel à connect().
// Les créations programmées (import d'un .pert, synchronisation d'un
// maître, « Relier à… » qui contrôle déjà) ne sont pas filtrées : refuser en silence
// un lien d'un fichier importé y perdrait une donnée, alors que la boucle importée,
// elle, reste visible et désignée par la vérification.
function pertLinkGuard(originNode, targetNode) {
  const canvas = window.pertCanvas;
  if (!canvas || !canvas.connecting_node) return true;
  const graph = window.pertGraph;
  if (!graph || !originNode || !targetNode) return true;
  if (typeof pertIsComputed !== "function" || !pertIsComputed(originNode) || !pertIsComputed(targetNode)) return true;
  const { succs } = pertBuildAdjacency(graph);
  // Le nouveau lien origine → cible ferme une boucle si la cible mène DÉJÀ à l'origine.
  const path = pertVerifyPath(targetNode.id, originNode.id, succs);
  if (!path) return true;
  const byId = pertVerifyNodeMap(graph);
  const noms = path.map(id => "« " + pertVerifyName(byId[String(id)]) + " »");
  // Chemin court : en entier ; long : ses deux bouts, l'essentiel pour se repérer.
  const chemin = noms.length <= 4 ? noms.join(" → ")
    : noms[0] + " → … (" + (noms.length - 2) + " nœuds) … → " + noms[noms.length - 1];
  if (typeof showError === "function") {
    showError("Lien refusé : il fermerait une boucle (" + chemin + " mène déjà à "
      + "« " + pertVerifyName(originNode) + " »). Un planning qui boucle ne peut plus être calculé.");
  }
  return false;
}
window.pertLinkGuard = pertLinkGuard;

// ─── Recherche des boucles ──────────────────────────────────────────────────────

// Composantes fortement connexes (Tarjan, itératif : un planning de plusieurs milliers
// de nœuds ne doit pas dépendre de la profondeur de pile). Rend les composantes qui
// contiennent une boucle : plus d'un nœud, ou un nœud relié à lui-même.
function pertVerifyLoopComponents(nodes, succs) {
  let index = 0;
  const idx = new Map(), low = new Map(), onStack = new Set(), stack = [];
  const comps = [];
  nodes.forEach(n => {
    if (idx.has(n.id)) return;
    const work = [[n.id, 0]];
    idx.set(n.id, index); low.set(n.id, index); index++;
    stack.push(n.id); onStack.add(n.id);
    while (work.length) {
      const top = work[work.length - 1];
      const v = top[0];
      const next = (succs[v] || [])[top[1]++];
      if (next !== undefined) {
        if (!idx.has(next)) {
          idx.set(next, index); low.set(next, index); index++;
          stack.push(next); onStack.add(next);
          work.push([next, 0]);
        } else if (onStack.has(next)) {
          low.set(v, Math.min(low.get(v), idx.get(next)));
        }
        continue;
      }
      work.pop();
      if (work.length) {
        const u = work[work.length - 1][0];
        low.set(u, Math.min(low.get(u), low.get(v)));
      }
      if (low.get(v) === idx.get(v)) {
        const comp = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
        const selfLoop = comp.length === 1 && (succs[v] || []).indexOf(v) !== -1;
        if (comp.length > 1 || selfLoop) comps.push(comp);
      }
    }
  });
  return comps;
}

// Une boucle CONCRÈTE dans une composante : le plus court chemin qui revient à son
// premier nœud. Les autres boucles éventuelles de la composante réapparaîtront à la
// vérification suivante, une fois celle-ci coupée.
function pertVerifyCycleIn(comp, succs) {
  const inComp = new Set(comp);
  const start = comp[0];
  const sub = {};
  comp.forEach(id => { sub[id] = (succs[id] || []).filter(s => inComp.has(s)); });
  if (sub[start].indexOf(start) !== -1) return [start, start];
  let best = null;
  sub[start].forEach(s => {
    const p = pertVerifyPath(s, start, sub);
    if (p && (!best || p.length < best.length)) best = p;
  });
  return best ? [start].concat(best) : null;
}

// ─── Le contrôle ────────────────────────────────────────────────────────────────
//
// Rend { checks, passed, nbNodes, nbLinks } :
//   - checks : contrôles ayant trouvé quelque chose, du plus grave au moins grave,
//     chacun { id, level, title, hint, columns, rows, fixes } ;
//       level : "bloquant" (empêche le calcul) | "anomalie" (calcul ou affichage
//               possiblement faux) | "info" (sans effet sur le calcul) ;
//       rows  : { cells, cuts? } — cuts = liens d'une boucle, à couper au choix ;
//       fixes : réparations SÛRES, fonctions sans argument (vide = rien d'automatique).
//   - passed : titres courts des contrôles passés sans rien trouver.
// Ne modifie RIEN, à part le recalcul initial (qui ne change pas le planning).

const PERT_VERIFY_LEVEL_ORDER = { bloquant: 0, anomalie: 1, info: 2 };

function pertVerifyPlanning() {
  const graph = window.pertGraph;
  const meta = window.pertMeta || {};
  const report = { checks: [], passed: [], nbNodes: 0, nbLinks: 0 };
  if (!graph) return report;
  if (window.pertRecalc) pertRecalc();

  const byId = pertVerifyNodeMap(graph);
  const links = [];
  for (const key in graph.links) {
    const l = graph.links[key];
    if (l) links.push({ key, link: l });
  }
  report.nbNodes = graph._nodes.length;
  report.nbLinks = links.length;

  const add = (short, check) => {
    if (check.rows.length) report.checks.push(Object.assign({ fixes: [] }, check));
    else report.passed.push(short);
  };
  const nodeCell = n => ({ text: pertVerifyName(n), nodeId: n.id });
  const typeCell = n => ({ text: pertVerifyTypeName(n) });

  // 1. Erreur pendant le calcul — le seul renseignement transmissible tel quel.
  add("calcul", {
    id: "calc", level: "bloquant",
    title: "Erreur pendant le calcul",
    hint: "Le calcul s'est interrompu : aucune tâche n'a de date. Le message ci-dessous ne "
      + "contient aucune donnée du planning ; il peut être transmis tel quel pour diagnostic.",
    columns: ["Message"],
    rows: window.pertRecalcError ? [{ cells: [{ text: window.pertRecalcError }] }] : []
  });

  // 2. Boucles.
  const adj = pertBuildAdjacency(graph);
  const comps = pertVerifyLoopComponents(adj.nodes, adj.succs);
  const loopRows = [];
  comps.forEach(comp => {
    const cyc = pertVerifyCycleIn(comp, adj.succs);
    if (!cyc) return;
    const cuts = [];
    for (let i = 0; i + 1 < cyc.length; i++) {
      const a = cyc[i], b = cyc[i + 1];
      const ls = links.filter(e => pertVerifySameId(e.link.origin_id, a) && pertVerifySameId(e.link.target_id, b));
      cuts.push({
        from: byId[String(a)], to: byId[String(b)],
        keys: ls.map(e => e.key),
        locked: ls.some(e => pertVerifyLinkLocked(byId, e.link)),
        hidden: ls.length > 0 && ls.every(e => !pertVerifyLinkDrawn(byId, e.link))
      });
    }
    loopRows.push({
      cells: [{ path: cyc.map(id => byId[String(id)]) },
              { text: comp.length + " nœud" + (comp.length > 1 ? "s" : "") }],
      cuts
    });
  });
  add("boucles", {
    id: "cycle", level: "bloquant",
    title: "Boucles",
    hint: "Une boucle rend tout le planning incalculable : chaque tâche y attend la fin d'une "
      + "autre qui l'attend elle-même. Choisissez le lien qui n'a pas lieu d'être et coupez-le "
      + "(✂). La décision vous appartient : aucun lien n'est retiré d'office.",
    columns: ["Boucle", "Nœuds concernés"],
    rows: loopRows
  });

  // 3. Liens vers un nœud disparu.
  const orphans = links.filter(e => !byId[String(e.link.origin_id)] || !byId[String(e.link.target_id)]);
  add("liens vers un nœud disparu", {
    id: "orphan", level: "anomalie",
    title: "Liens vers un nœud disparu",
    hint: "Liens dont une extrémité n'existe plus. Sans effet visible, mais ce sont des restes "
      + "d'un fichier abîmé : ils sont retirés par la réparation.",
    columns: ["Origine", "Cible"],
    rows: orphans.map(e => {
      const a = byId[String(e.link.origin_id)], b = byId[String(e.link.target_id)];
      return { cells: [a ? nodeCell(a) : { text: "(disparu)" }, b ? nodeCell(b) : { text: "(disparu)" }] };
    }),
    fixes: orphans.map(e => () => pertVerifyDropLink(e.key))
  });

  // 4. Liens non dessinés : comptés par le moteur, invisibles à l'écran.
  const live = links.filter(e => orphans.indexOf(e) === -1);
  const ghosts = live.filter(e => !pertVerifyLinkDrawn(byId, e.link));
  const ghostFix = ghosts.filter(e => !pertVerifyLinkLocked(byId, e.link));
  add("liens non dessinés", {
    id: "ghost", level: "anomalie",
    title: "Liens non dessinés",
    hint: "Ces liens existent pour le calcul mais ne sont pas dessinés : le planning à l'écran "
      + "ne dit pas ce que le moteur calcule, et une boucle peut s'y cacher. La réparation les "
      + "retire, pour que le calcul corresponde à ce qui est affiché — vérifiez ensuite que "
      + "l'enchaînement voulu est bien tracé.",
    columns: ["Origine", "Cible"],
    rows: ghosts.map(e => ({ cells: [nodeCell(byId[String(e.link.origin_id)]), nodeCell(byId[String(e.link.target_id)])] })),
    fixes: ghostFix.map(e => () => pertVerifyDropLink(e.key))
  });

  // 5. Références de ports incohérentes (ports qui désignent un lien absent ou étranger,
  //    lien dessiné absent de la liste de sa sortie). Invisibles, mais elles faussent
  //    les déconnexions ultérieures.
  const slotRows = [], slotFixes = [];
  graph._nodes.forEach(n => {
    let count = 0;
    (n.inputs || []).forEach(inp => {
      if (!inp || inp.link === null || inp.link === undefined) return;
      const l = graph.links[inp.link];
      if (!l || !pertVerifySameId(l.target_id, n.id)) {
        count++;
        slotFixes.push(() => { inp.link = null; });
      }
    });
    (n.outputs || []).forEach((out, slot) => {
      if (!out || !Array.isArray(out.links)) return;
      out.links.forEach(id => {
        const l = graph.links[id];
        if (!l || !pertVerifySameId(l.origin_id, n.id)) {
          count++;
          slotFixes.push(() => { out.links = out.links.filter(x => !pertVerifySameId(x, id)); });
        }
      });
      live.forEach(e => {
        if (!pertVerifySameId(e.link.origin_id, n.id) || (e.link.origin_slot || 0) !== slot) return;
        if (!pertVerifyLinkDrawn(byId, e.link)) return;
        if (out.links.some(x => pertVerifySameId(x, e.link.id))) return;
        count++;
        slotFixes.push(() => { out.links.push(e.link.id); });
      });
    });
    if (count) slotRows.push({ cells: [typeCell(n), nodeCell(n), { text: String(count) }] });
  });
  add("références des ports", {
    id: "slotref", level: "anomalie",
    title: "Références de ports incohérentes",
    hint: "Les ports d'entrée ou de sortie de ces nœuds désignent des liens qui n'existent pas "
      + "ou qui ne les concernent pas. Rien n'est visible, mais retirer ou tirer un lien sur "
      + "ces nœuds pourrait mal se passer : la réparation remet les références en ordre.",
    columns: ["Type", "Nœud", "Références"],
    rows: slotRows,
    fixes: slotFixes
  });

  // 6. Liens en double (même origine, même cible) : comptés une fois par le moteur,
  //    dessinés deux fois.
  const seen = new Map(), dupes = [];
  live.forEach(e => {
    if (!pertVerifyLinkDrawn(byId, e.link)) return;    // déjà traité comme non dessiné
    const k = e.link.origin_id + ">" + e.link.target_id;
    if (seen.has(k)) dupes.push(e); else seen.set(k, e);
  });
  const dupeFix = dupes.filter(e => !pertVerifyLinkLocked(byId, e.link));
  add("liens en double", {
    id: "duplicate", level: "info",
    title: "Liens en double",
    hint: "Deux liens relient les mêmes nœuds dans le même sens. Le calcul n'en compte qu'un ; "
      + "le second, superposé au premier, ne sert à rien. La réparation le retire.",
    columns: ["Origine", "Cible"],
    rows: dupes.map(e => ({ cells: [nodeCell(byId[String(e.link.origin_id)]), nodeCell(byId[String(e.link.target_id)])] })),
    fixes: dupeFix.map(e => () => pertVerifyDropLink(e.key))
  });

  // 7. Identifiants internes en double : deux nœuds que LiteGraph ne sait pas distinguer.
  const ids = new Map(), dupIds = [];
  graph._nodes.forEach(n => {
    const k = String(n.id);
    if (ids.has(k)) dupIds.push([ids.get(k), n]); else ids.set(k, n);
  });
  add("identifiants des nœuds", {
    id: "nodeid", level: "anomalie",
    title: "Nœuds de même identifiant interne",
    hint: "Deux nœuds portent le même identifiant interne : leurs liens peuvent être attribués "
      + "à l'un pour l'autre. Ce n'est pas réparable automatiquement ; dupliquez le second "
      + "(clic droit → Dupliquer), refaites ses liens sur la copie, puis supprimez-le.",
    columns: ["Premier", "Second"],
    rows: dupIds.map(([a, b]) => ({ cells: [nodeCell(a), nodeCell(b)] }))
  });

  // 8. Types de nœud inconnus (fichier d'une version plus récente, ou forgé). Un tel nœud
  //    est inerte (cf. sécurité C-01) : on le signale sans y toucher.
  const unknown = graph._nodes.filter(n => !PERT_VERIFY_TYPES[n.type]);
  add("types de nœud", {
    id: "unknown", level: "info",
    title: "Nœuds de type inconnu",
    hint: "Ces nœuds viennent d'un fichier produit par une autre version de PertFlow, ou "
      + "d'un autre outil. Ils sont inertes : ils n'entrent dans aucun calcul.",
    columns: ["Type déclaré", "Nœud"],
    rows: unknown.map(n => ({ cells: [{ text: String(n.type || "(aucun)").slice(0, 60) }, nodeCell(n)] }))
  });

  // 9. Durées illisibles : pertDuration les compte pour 0, en silence.
  const badDur = graph._nodes.filter(n => {
    if (n.type !== "pert/activity" || !n.properties) return false;
    const d = n.properties.duration;
    if (d === "" || d === null || d === undefined) return true;
    const v = Number(String(d).trim());
    return !isFinite(v) || v < 0;
  });
  add("durées", {
    id: "duration", level: "anomalie",
    title: "Durées illisibles",
    hint: "Durée vide, négative ou qui n'est pas un nombre : la tâche est comptée pour une "
      + "durée nulle. Corrigez-la dans le panneau.",
    columns: ["Tâche", "Durée lue"],
    rows: badDur.map(n => ({ cells: [nodeCell(n), { text: String(n.properties.duration === undefined ? "(absente)" : n.properties.duration).slice(0, 30) || "(vide)" }] }))
  });

  // 10. Cibles de jalon illisibles : ignorées en silence par le moteur.
  const t0ok = !!meta.t0 && !isNaN(new Date(meta.t0 + "T00:00:00").getTime());
  const badDue = [];
  graph._nodes.forEach(n => {
    if (n.type !== "pert/milestone" || !n.properties) return;
    const p = n.properties;
    if (pertMilestoneDueMode(n) === "offset") {
      const v = p.due_offset;
      if (v !== null && v !== undefined && v !== "" && !isFinite(parseFloat(v))) {
        badDue.push({ cells: [nodeCell(n), { text: "T0 + « " + String(v).slice(0, 20) + " »" }] });
      }
    } else if (p.due_date && t0ok && pertDateToOffset(p.due_date) === null) {
      badDue.push({ cells: [nodeCell(n), { text: String(p.due_date).slice(0, 20) }] });
    }
  });
  add("cibles des jalons", {
    id: "due", level: "anomalie",
    title: "Cibles de jalon illisibles",
    hint: "La cible de ces jalons n'est ni une date valide ni un nombre d'unités : elle est "
      + "ignorée par le calcul. Ressaisissez-la dans le panneau.",
    columns: ["Jalon", "Cible lue"],
    rows: badDue
  });

  // 11. Paramètres du projet.
  const metaRows = [];
  if (meta.t0 && !t0ok) metaRows.push({ cells: [{ text: "T0" }, { text: String(meta.t0).slice(0, 30) }, { text: "Date illisible : aucune date n'est affichée. Ressaisissez T0 dans Paramètres." }] });
  if (["j", "sem", "mois"].indexOf(meta.unit) === -1) metaRows.push({ cells: [{ text: "Unité" }, { text: String(meta.unit).slice(0, 30) }, { text: "Unité inconnue : les dates sont calculées en jours ouvrés. Choisissez l'unité dans Paramètres." }] });
  add("paramètres du projet", {
    id: "meta", level: "anomalie",
    title: "Paramètres du projet",
    hint: "Réglages du projet que le calcul ne sait pas lire.",
    columns: ["Réglage", "Valeur lue", "Effet"],
    rows: metaRows
  });

  // 12. Risques rattachés à une tâche disparue.
  const activityUids = new Set(graph._nodes.filter(n => n.type === "pert/activity" && n.properties)
    .map(n => n.properties.uid));
  const riskRows = [], riskFixes = [];
  graph._nodes.forEach(n => {
    if (n.type !== "pert/risk" || !n.properties) return;
    const covers = n.properties.covers;
    if (covers !== undefined && !Array.isArray(covers)) {
      riskRows.push({ cells: [nodeCell(n), { text: "rattachements illisibles" }] });
      riskFixes.push(() => { n.properties.covers = []; });
      return;
    }
    const lost = (covers || []).filter(u => !activityUids.has(u));
    if (!lost.length) return;
    riskRows.push({ cells: [nodeCell(n), { text: lost.length + " tâche" + (lost.length > 1 ? "s" : "") + " disparue" + (lost.length > 1 ? "s" : "") }] });
    riskFixes.push(() => { n.properties.covers = n.properties.covers.filter(u => activityUids.has(u)); });
  });
  add("rattachements des risques", {
    id: "covers", level: "info",
    title: "Risques rattachés à une tâche disparue",
    hint: "Ces risques désignent des tâches qui n'existent plus. Sans effet sur le calcul ; "
      + "la réparation retire ces rattachements.",
    columns: ["Risque", "Rattachements"],
    rows: riskRows,
    fixes: riskFixes
  });

  report.checks.sort((a, b) => PERT_VERIFY_LEVEL_ORDER[a.level] - PERT_VERIFY_LEVEL_ORDER[b.level]);
  return report;
}
window.pertVerifyPlanning = pertVerifyPlanning;

// ─── Réparations ────────────────────────────────────────────────────────────────

// Retire un lien de la table ET de toute référence de port, sans passer par
// graph.removeLink : celui-ci déconnecte le port `target_slot` de la cible, quel que
// soit le lien qui s'y trouve VRAIMENT — sur un lien non dessiné, il couperait un
// lien sain. Les écouteurs du graphe ne sont pas appelés : l'appelant recalcule et
// pose le cran d'historique une seule fois pour toutes les réparations.
function pertVerifyDropLink(key) {
  const graph = window.pertGraph;
  const link = graph && graph.links[key];
  if (!link) return;
  const id = link.id;
  delete graph.links[key];
  graph._nodes.forEach(n => {
    (n.inputs || []).forEach(inp => { if (inp && pertVerifySameId(inp.link, id)) inp.link = null; });
    (n.outputs || []).forEach(out => {
      if (out && Array.isArray(out.links)) out.links = out.links.filter(x => !pertVerifySameId(x, id));
    });
  });
  const t = graph.getNodeById ? graph.getNodeById(link.target_id) : null;
  if (t && t.inputs && t.inputs.length && (t.type === "pert/activity" || t.type === "pert/milestone")
      && typeof manageDynamicInputs === "function") {
    manageDynamicInputs(t, "pert_flow");
    if (t.updateSize) t.updateSize();
  }
  graph._version++;
}

// Ouvre une série de modifications : fige d'abord dans l'historique ce qui était en
// attente (commit différé), sans quoi la réparation se fondrait dans la modification
// précédente et Ctrl+Z annulerait les deux d'un coup.
function pertVerifyBegin() {
  if (typeof pertHistoryCommit === "function") pertHistoryCommit();
}

// Clôt une série de modifications : recalcul, légitimation auprès de la garde d'un
// planning maître, UN cran d'historique posé tout de suite, panneau rafraîchi.
function pertVerifyCommit() {
  const graph = window.pertGraph;
  if (window.pertRecalc) pertRecalc();
  if (typeof pertAsmRebase === "function") pertAsmRebase();
  if (typeof pertHistoryMark === "function") pertHistoryMark();
  if (typeof pertHistoryCommit === "function") pertHistoryCommit();
  if (graph) graph.setDirtyCanvas(true, true);
  const canvas = window.pertCanvas;
  const sel = canvas ? Object.values(canvas.selected_nodes || {}) : [];
  if (sel.length === 1 && typeof showProperties === "function") showProperties(sel[0]);
}

// Applique toutes les réparations sûres du rapport ; rend leur nombre.
function pertVerifyRepair(report) {
  let n = 0;
  pertVerifyBegin();
  report.checks.forEach(c => c.fixes.forEach(f => { f(); n++; }));
  if (n) pertVerifyCommit();
  return n;
}
window.pertVerifyRepair = pertVerifyRepair;

// Coupe un lien d'une boucle (toutes ses occurrences, dessinées ou non).
function pertVerifyCut(cut) {
  pertVerifyBegin();
  cut.keys.forEach(pertVerifyDropLink);
  pertVerifyCommit();
}
window.pertVerifyCut = pertVerifyCut;

// ─── Fenêtre ────────────────────────────────────────────────────────────────────

const PERT_VERIFY_LEVEL_LABEL = {
  bloquant: "Bloquant",
  anomalie: "Anomalie",
  info: "À savoir"
};

function pertVerifyCountFixes(report) {
  return report.checks.reduce((s, c) => s + c.fixes.length, 0);
}

function pertRenderVerify() {
  const content = document.getElementById("verify-content");
  if (!content) return null;
  const report = pertVerifyPlanning();
  window.pertVerifyLast = report;
  content.innerHTML = "";

  const nbBlock = report.checks.filter(c => c.level === "bloquant").length;
  const head = synthEl("div", "verify-summary " + (report.checks.length ? (nbBlock ? "bad" : "warn") : "ok"));
  if (!report.checks.length) {
    head.textContent = "✓ Aucune anomalie trouvée (" + report.nbNodes + " nœud"
      + (report.nbNodes > 1 ? "s" : "") + ", " + report.nbLinks + " lien" + (report.nbLinks > 1 ? "s" : "") + ").";
  } else {
    head.textContent = report.checks.length + " point" + (report.checks.length > 1 ? "s" : "")
      + " à examiner" + (nbBlock ? ", dont " + nbBlock + " bloquant" + (nbBlock > 1 ? "s" : "")
      + " (le planning ne peut pas être calculé)" : "") + ".";
  }
  content.appendChild(head);

  report.checks.forEach(c => {
    const sec = synthEl("div", "synth-section verify-check verify-" + c.level);
    sec.dataset.check = c.id;
    const h = synthEl("h4");
    h.appendChild(synthEl("span", "verify-badge verify-badge-" + c.level, PERT_VERIFY_LEVEL_LABEL[c.level]));
    h.appendChild(document.createTextNode(" " + c.title + " (" + c.rows.length + ")"));
    sec.appendChild(h);
    sec.appendChild(synthEl("p", "synth-hint", c.hint));
    const rows = c.rows.map(r => r.cells.map(cell => {
      if (cell.path) return { node: pertVerifyPathNode(cell.path) };
      return cell;
    }));
    const table = synthTable(c.columns.map(t => ({ text: t })), rows);
    if (c.id === "cycle") {
      // Une rangée de ciseaux sous chaque boucle : un par lien du chemin.
      const trs = table.querySelectorAll("tbody tr");
      c.rows.forEach((r, i) => {
        const td = trs[i] && trs[i].firstChild;
        if (td) td.appendChild(pertVerifyCutsNode(r.cuts));
      });
    }
    sec.appendChild(table);
    if (c.fixes.length && c.fixes.length < c.rows.length) {
      sec.appendChild(synthEl("p", "synth-hint",
        (c.rows.length - c.fixes.length) + " ligne(s) concernent le contenu d'un lot : à corriger dans le planning du lot."));
    }
    content.appendChild(sec);
  });

  if (report.passed.length) {
    content.appendChild(synthEl("p", "verify-passed", "✓ Contrôlé sans anomalie : " + report.passed.join(", ") + "."));
  }

  const btn = document.getElementById("verify-repair");
  if (btn) {
    const n = pertVerifyCountFixes(report);
    btn.disabled = !n;
    btn.textContent = n ? "🔧 Réparer (" + n + ")" : "🔧 Rien à réparer";
  }
  return report;
}
window.pertRenderVerify = pertRenderVerify;

// Chemin d'une boucle : chaque nœud cliquable, séparés par des flèches, et le retour
// au premier nœud écrit en clair (c'est lui qui fait la boucle).
function pertVerifyPathNode(path) {
  const span = synthEl("span", "verify-path");
  path.forEach((n, i) => {
    if (i) span.appendChild(document.createTextNode(" → "));
    span.appendChild(n ? synthNodeLink(pertVerifyName(n), n.id) : document.createTextNode("(disparu)"));
  });
  return span;
}

function pertVerifyCutsNode(cuts) {
  const box = synthEl("div", "verify-cuts");
  cuts.forEach(cut => {
    const label = "✂ " + pertVerifyName(cut.from) + " → " + pertVerifyName(cut.to)
      + (cut.hidden ? " (non dessiné)" : "");
    const b = synthEl("button", "verify-cut", label);
    b.type = "button";
    if (cut.locked) {
      b.disabled = true;
      b.title = "Lien interne à un lot : il se corrige dans le planning du lot, puis à la synchronisation.";
    } else {
      b.title = "Retirer ce lien (Ctrl+Z pour revenir en arrière)";
      b.addEventListener("click", () => {
        pertVerifyCut(cut);
        if (typeof showToast === "function") showToast("Lien retiré — Ctrl+Z pour revenir en arrière.");
        pertRenderVerify();
      });
    }
    box.appendChild(b);
  });
  return box;
}

function pertOpenVerifyDialog() {
  if (typeof pertCloseReportDialogs === "function") pertCloseReportDialogs();
  pertRenderVerify();
  const d = document.getElementById("verify-dialog");
  if (d) d.style.display = "flex";
}
window.pertOpenVerifyDialog = pertOpenVerifyDialog;

function pertCloseVerifyDialog() {
  const d = document.getElementById("verify-dialog");
  if (d) d.style.display = "none";
}
window.pertCloseVerifyDialog = pertCloseVerifyDialog;

// Écouteurs fixes de la fenêtre et de la barre d'état (appelé une fois par ui.js).
function pertInstallVerify() {
  const on = (id, fn) => { const e = document.getElementById(id); if (e) e.addEventListener("click", fn); };
  on("verify-close", pertCloseVerifyDialog);
  on("verify-rerun", () => pertRenderVerify());
  // v0.34 lot 2 : copie anonymisée (src/anonymize.js), pour transmettre un planning
  // qu'on ne peut pas envoyer tel quel.
  on("verify-anon", () => { if (window.pertConfirmExportAnonymized) pertConfirmExportAnonymized(); });
  on("verify-repair", () => {
    const report = window.pertVerifyLast || pertVerifyPlanning();
    const n = pertVerifyCountFixes(report);
    if (!n) return;
    const list = report.checks.filter(c => c.fixes.length)
      .map(c => "  • " + c.title + " : " + c.fixes.length).join("\n");
    if (!window.confirm("Appliquer " + n + " réparation" + (n > 1 ? "s" : "") + " ?\n\n" + list
        + "\n\nLes boucles ne sont jamais coupées d'office. Ctrl+Z annule l'ensemble.")) return;
    const done = pertVerifyRepair(report);
    if (typeof showToast === "function") {
      showToast(done + " réparation" + (done > 1 ? "s" : "") + " appliquée" + (done > 1 ? "s" : "")
        + " — Ctrl+Z pour revenir en arrière.");
    }
    pertRenderVerify();
  });
  // Barre d'état : en erreur (boucle, exception), elle mène à la vérification.
  on("status-pert", () => {
    const el = document.getElementById("status-pert");
    if (el && el.classList.contains("pert-error")) pertOpenVerifyDialog();
  });
}
window.pertInstallVerify = pertInstallVerify;

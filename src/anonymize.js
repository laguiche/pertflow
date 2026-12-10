// ─── Copie anonymisée du planning (v0.34, lot 2 de « Vérifier le planning ») ─────
//
// Origine (08/12/2026) : un utilisateur dont le planning ne se calculait plus ne
// pouvait pas le transmettre — il contient des données personnelles. Ce module
// fabrique une COPIE du fichier où tout texte saisi est remplacé par un repère neutre
// (« Tâche 12 », « Groupe 3 »…), et où la STRUCTURE est rendue telle quelle : nœuds,
// liens (défauts compris : lien non dessiné, doublon, port incohérent, boucle),
// positions, durées, dates, cibles, couleurs, identifiants. C'est la structure qui
// rend un planning incalculable : la copie doit reproduire le défaut chez celui qui la
// reçoit, sans rien lui apprendre de ce qu'elle décrit.
//
// TROIS RÈGLES, à ne pas défaire :
//
// 1. LISTE BLANCHE, jamais liste noire. Une chaîne n'est conservée que si sa clé
//    figure dans PERT_ANON_KEEP (codes, dates, couleurs, identifiants tirés au
//    hasard). Toute autre chaîne est remplacée — y compris celles d'une propriété que
//    ce module ne connaît pas encore : un champ texte ajouté demain part anonymisé
//    sans que personne ait pensé à le déclarer ici. Une liste noire ferait l'inverse.
// 2. Remplacement COHÉRENT par famille : une même valeur donne le même repère
//    (deux tâches du même groupe restent dans le même groupe, et le registre des
//    couleurs de groupes suit). Une valeur VIDE reste vide : « pas de groupe » ou
//    « pas de date-cible » est une information de structure, pas une donnée.
// 3. Fonction PURE sur l'objet sérialisé : rien du planning à l'écran n'est touché,
//    la révision n'avance pas, l'historique d'annulation ne bouge pas.
//
// Ce qui est RETIRÉ plutôt que remplacé : l'historique des sauvegardes (auteurs,
// commentaires), les retouches de la vue stratégique et la revue des engagements
// (leurs clés et leurs textes portent des noms de groupes et des décisions) — aucun
// des trois n'intervient dans le calcul. La signature d'un planning maître est vidée :
// elle porte sur des libellés qui ont changé, et la copie se croirait sinon modifiée
// hors synchronisation.

// Clés dont la valeur texte est conservée telle quelle. Rien de ce qui est ici n'est
// saisi librement par l'utilisateur : codes d'une liste fermée, dates, couleurs,
// identifiants tirés au hasard, horodatages.
const PERT_ANON_KEEP = new Set([
  // identité et rattachement (tirés au hasard par PertFlow)
  "type", "uid", "lot_id", "owner", "lot", "covers", "owned", "shared", "shared_links",
  "anchor", "fingerprint", "version",
  // listes fermées
  "due_mode", "charge_mode", "progress", "scope", "tag", "unit", "link_mode",
  "new_task_mode", "text_align",
  // dates et horodatages
  "due_date", "t0", "forecast", "read_at", "saved_at", "synced_at", "prev_synced_at",
  "lot_start", "prev_forecast", "copies",
  // couleurs
  "color", "bg_color", "text_color", "bgcolor", "boxcolor"
]);

// Familles de remplacement : clé → préfixe du repère. Une clé absente d'ici et de
// PERT_ANON_KEEP tombe dans la famille « Texte » (règle 1).
const PERT_ANON_FAMILIES = {
  group: "Groupe", new_task_group: "Groupe",
  responsible: "Responsable",
  macro_task: "Macro-tâche",
  title: "Planning", owner_title: "Planning",
  author: "Auteur", saved_by: "Auteur",
  notes: "Note", text: "Note", comment: "Commentaire",
  ref: "LIV", name: "Livrable",
  forecast_from: "Planning"
};

// Libellé d'un nœud : le repère dit le type, pour qu'on lise encore le planning.
const PERT_ANON_LABELS = {
  "pert/activity": "Tâche", "pert/milestone": "Jalon", "pert/risk": "Risque"
};

function pertAnonymizer() {
  const maps = {};
  const counts = {};
  let replaced = 0;
  // Repère stable d'une valeur dans une famille : même valeur → même repère.
  const token = (family, value) => {
    if (typeof value !== "string" || value === "") return value;
    const m = maps[family] || (maps[family] = new Map());
    if (!m.has(value)) {
      counts[family] = (counts[family] || 0) + 1;
      m.set(value, family === "LIV" ? "LIV-" + counts[family] : family + " " + counts[family]);
    }
    replaced++;
    return m.get(value);
  };
  // Parcours générique : une chaîne est conservée si sa clé la plus proche est dans
  // la liste blanche, remplacée sinon ; un tableau transmet sa clé à ses éléments.
  const walk = (v, key) => {
    if (typeof v === "string") {
      return PERT_ANON_KEEP.has(key) ? v : token(PERT_ANON_FAMILIES[key] || "Texte", v);
    }
    if (Array.isArray(v)) return v.map(x => walk(x, key));
    if (v && typeof v === "object") {
      const out = {};
      Object.keys(v).forEach(k => { out[k] = walk(v[k], k); });
      return out;
    }
    return v;
  };
  return { token: token, walk: walk, replaced: () => replaced };
}

// Nœud LiteGraph sérialisé : la mécanique (id, ports, liens, position, taille,
// drapeaux) passe telle quelle ; le titre LiteGraph est retiré (le constructeur le
// redonne) ; les propriétés passent par le parcours, le libellé par sa famille de type.
function pertAnonNode(n, an) {
  if (!n || typeof n !== "object") return n;
  const out = {};
  Object.keys(n).forEach(k => {
    if (k === "title") return;
    if (k === "properties") return;
    // Ports : leurs nom et type sont posés par le code ("" / "pert_flow"), et leurs
    // références de liens sont précisément ce qu'on veut pouvoir examiner.
    out[k] = (k === "inputs" || k === "outputs") ? pertAnonClone(n[k]) : an.walk(n[k], k);
  });
  if (n.properties && typeof n.properties === "object") {
    const p = {};
    Object.keys(n.properties).forEach(k => {
      const v = n.properties[k];
      p[k] = (k === "label") ? an.token(PERT_ANON_LABELS[n.type] || "Élément", v) : an.walk(v, k);
    });
    out.properties = p;
  }
  return out;
}

function pertAnonClone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

// data = objet .pert complet (pertSerializeProject). Rend { data, replaced }.
function pertAnonymizeProject(data) {
  const an = pertAnonymizer();
  const src = data || {};
  const meta = src.meta || {};
  const out = { version: src.version };

  // meta : réglages conservés, textes remplacés (règle 1), retraits annoncés en tête.
  const m = {};
  Object.keys(meta).forEach(k => {
    if (k === "history" || k === "strategy" || k === "review") return;
    if (k === "groups") {
      // Registre des couleurs : les CLÉS sont des noms de groupes → même famille que
      // properties.group, sans quoi les tâches perdraient leur couleur de groupe.
      const g = {};
      Object.keys(meta.groups || {}).forEach(name => { g[an.token("Groupe", name)] = an.walk(meta.groups[name], "color"); });
      m.groups = g;
      return;
    }
    m[k] = an.walk(meta[k], k);
  });
  m.history = [];
  if (m.assembly && typeof m.assembly === "object") m.assembly.signature = "";

  // graphe : les nœuds par pertAnonNode, les liens INTACTS (ce sont des nombres et le
  // type de port), le reste (groupes LiteGraph, config, extra) par le parcours.
  const g = src.graph;
  if (g && typeof g === "object") {
    const og = {};
    Object.keys(g).forEach(k => {
      if (k === "nodes") og.nodes = (g.nodes || []).map(n => pertAnonNode(n, an));
      else if (k === "links") og.links = pertAnonClone(g.links);
      else og[k] = an.walk(g[k], k);
    });
    out.graph = og;
  } else {
    out.graph = g == null ? null : pertAnonClone(g);
  }
  out.meta = m;
  return { data: out, replaced: an.replaced() };
}
window.pertAnonymizeProject = pertAnonymizeProject;

// Ce qui accompagne la copie pour le diagnostic : version de PertFlow, résultat de la
// vérification (identifiants de contrôles et nombre de lignes, jamais leur contenu) et
// message d'erreur du calcul (déjà dépourvu de donnée du planning, cf. pert_engine.js).
// Rangé dans meta.anonymized : PertFlow l'ignore à l'ouverture (il ne garde que les
// clés de meta qu'il connaît), celui qui reçoit le fichier le lit dans le JSON.
function pertAnonDiagnostic() {
  const b = window.PERTFLOW_BUILD || {};
  const d = {
    made_at: typeof pertLocalStamp === "function" ? pertLocalStamp(new Date()) : "",
    pertflow: b.tag || "développement",
    recalc_error: window.pertRecalcError || ""
  };
  if (typeof pertVerifyPlanning === "function") {
    try {
      const r = pertVerifyPlanning();
      d.checks = r.checks.map(c => ({ id: c.id, level: c.level, rows: c.rows.length }));
      d.nodes = r.nbNodes; d.links = r.nbLinks;
    } catch (e) {
      d.checks_error = String((e && e.message) || e).slice(0, 200);
    }
  }
  return d;
}

// Fabrique et télécharge la copie anonymisée. Le nom du fichier ne reprend PAS le titre
// du planning (il est lui-même une donnée).
function pertExportAnonymized() {
  const graph = window.pertGraph;
  if (!graph) return null;
  const res = pertAnonymizeProject(pertSerializeProject(graph.serialize()));
  res.data.meta.anonymized = pertAnonDiagnostic();
  const json = JSON.stringify(res.data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "planning_anonymise.pert";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (typeof showToast === "function") {
    showToast("Copie anonymisée enregistrée : " + a.download + " (" + res.replaced + " texte"
      + (res.replaced > 1 ? "s" : "") + " remplacé" + (res.replaced > 1 ? "s" : "") + ")");
  }
  return res;
}
window.pertExportAnonymized = pertExportAnonymized;

// Ce que la confirmation annonce : l'utilisateur doit savoir ce qu'il transmet,
// dates comprises (ce ne sont pas des données personnelles, mais elles restent).
const PERT_ANON_NOTICE =
  "Enregistrer une copie anonymisée du planning ?\n\n"
  + "Remplacés : titre, libellés, notes, groupes, responsables, macro-tâches, livrables, "
  + "auteurs et noms des plannings liés (« Tâche 12 », « Groupe 3 »…).\n"
  + "Retirés : historique des sauvegardes, retouches de la vue stratégique, revue des engagements.\n"
  + "Conservés tels quels : liens, durées, dates, cibles, couleurs, positions.\n\n"
  + "Votre planning n'est pas modifié. Ouvrez la copie avant de l'envoyer pour vérifier ce qu'elle contient.";

function pertConfirmExportAnonymized() {
  if (!window.confirm(PERT_ANON_NOTICE)) return null;
  return pertExportAnonymized();
}
window.pertConfirmExportAnonymized = pertConfirmExportAnonymized;

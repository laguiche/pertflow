// ─── Jalons partagés entre plannings (v0.30) ─────────────────────────────────────
//
// POURQUOI CE MODULE. Plusieurs personnes tiennent chacune LEUR planning (un « lot »),
// et ces plannings dépendent les uns des autres. PertFlow enregistre par
// téléchargement : il ne peut ni verrouiller un fichier ni détecter une écriture
// concurrente. La parade est d'organisation — UN FICHIER = UN PROPRIÉTAIRE — et le
// seul objet qui traverse les fichiers est le JALON PARTAGÉ.
//
// Un événement = un jalon = un uid. « Livraison proto » est créé une fois, par un
// propriétaire, qui le PUBLIE (il s'engage sur une date). Les autres n'en créent pas
// un second : ils s'y ABONNENT, c'est-à-dire qu'ils en reçoivent une copie qui garde le
// MÊME uid. Le planning maître (src/assembly.js) fusionne ces copies par leur uid —
// aucun lien n'est à tracer entre lots.
//
// Ce que porte un jalon partagé : properties.shared = {
//   owner        lot_id du planning propriétaire (cf. src/revisions.js)
//   owner_title  son titre, pour l'afficher sans relire son fichier
//   rev          révision du fichier où la copie a été lue (copies seulement)
//   forecast     date PRÉVUE lue dans ce fichier (indicative, copies seulement)
//   forecast_from, read_at   d'où et quand
// }
// Le rôle n'est JAMAIS déclaré : « à moi » = owner est le lot_id de CE planning,
// sinon c'est une copie. Dans le lot propriétaire le jalon a des prédécesseurs (une
// échéance) ; chez l'abonné il n'en a pas (un jalon entrant, calé sur l'engagement).
//
// TROIS RÈGLES, à ne pas défaire sans nouvel arbitrage :
//
//  1. PUBLIER EXIGE UNE DATE-CIBLE : publier, c'est s'engager. C'est aussi une
//     nécessité technique — sans cible, la copie d'un abonné ne serait pas un jalon
//     entrant (pertIsEntryMilestone) et partirait à T0.
//
//  2. UNE COPIE PORTE L'ENGAGEMENT EN DATE CALENDAIRE, jamais en « T0 + X » : les
//     plannings n'ont pas le même T0, un décalage n'aurait pas le même sens d'un
//     fichier à l'autre.
//
//  3. L'ABONNÉ PLANIFIE SUR L'ENGAGEMENT, PAS SUR LA PRÉVISION. La prévision (date
//     calculée dans le fichier lu) est affichée à titre indicatif ; c'est l'ÉCART
//     entre les deux qui fait l'alerte. Si la copie suivait la prévision, plus aucun
//     engagement ne pourrait être déclaré manqué.
//
// Tout ce qui vient d'un fichier est une DONNÉE (règle C-01) : champs filtrés à la
// lecture, jamais injectés en HTML (textContent seulement).
//
// Contrainte file:// : pur JS chargé en <script src>, lecture par <input type="file">
// + FileReader, jamais fetch().

const PERT_SHARED_TITLE_MAX = 80;

// ─── Lecture robuste ─────────────────────────────────────────────────────────────

function pertCollabText(v, max) {
  if (typeof v !== "string" && typeof v !== "number") return "";
  return pertStripControls(String(v)).slice(0, max || 200);
}

function pertCollabIso(v) {
  return (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) ? v : "";
}

// Ne garde de properties.shared que ce qui a la forme attendue ; null sinon.
function pertSharedSanitize(v) {
  if (!v || typeof v !== "object") return null;
  const owner = pertSanitizeLotId(v.owner);
  if (!owner) return null;
  const out = { owner: owner, owner_title: pertCollabText(v.owner_title, PERT_SHARED_TITLE_MAX) };
  const rev = parseInt(v.rev, 10);
  if (isFinite(rev) && rev > 0) out.rev = rev;
  if (pertCollabIso(v.forecast)) out.forecast = v.forecast;
  if (v.forecast_from) out.forecast_from = pertCollabText(v.forecast_from, 120);
  if (v.read_at) out.read_at = pertCollabText(v.read_at, 32);
  return out;
}

// SEUL point de lecture du partage d'un nœud (null si le nœud n'est pas partagé).
function pertSharedInfo(node) {
  if (!node || node.type !== "pert/milestone" || !node.properties) return null;
  return pertSharedSanitize(node.properties.shared);
}

function pertIsShared(node) { return !!pertSharedInfo(node); }

function pertMyLotId() {
  return pertSanitizeLotId((window.pertMeta || {}).lot_id);
}

// « À moi » : publié par CE planning. Un planning jamais sauvegardé n'a pas encore
// d'identité — il ne possède donc aucun jalon partagé (publier la lui tire).
function pertSharedIsMine(node) {
  const s = pertSharedInfo(node);
  return !!s && !!pertMyLotId() && s.owner === pertMyLotId();
}

function pertSharedIsCopy(node) {
  return pertIsShared(node) && !pertSharedIsMine(node);
}

// Nœud apporté par un lot dans un planning maître (cf. src/assembly.js).
function pertNodeLotId(node) {
  return (node && node.properties) ? pertSanitizeLotId(node.properties.lot) : "";
}
function pertIsLotNode(node) { return !!pertNodeLotId(node); }

// Contenu qui n'appartient pas à ce fichier : il se modifie chez son propriétaire.
function pertNodeLocked(node) {
  return pertIsLotNode(node) || pertSharedIsCopy(node);
}

// Un nœud DUPLIQUÉ (clone, collage, import en double) n'hérite d'aucune appartenance :
// la copie est un nœud ordinaire de ce planning. Appelé par pertEnsureUids au moment
// où il régénère un uid en double.
function pertStripCollab(node) {
  if (!node || !node.properties) return;
  delete node.properties.shared;
  delete node.properties.lot;
  delete node.properties.lot_start;
  delete node.properties.anchor;
  delete node.properties.lot_due_offset;
}

// Titre d'un lot connu de ce planning : le sien, ou celui d'un lot du maître.
function pertLotTitle(lotId) {
  const meta = window.pertMeta || {};
  if (!lotId) return "";
  if (lotId === pertMyLotId()) return meta.title || "ce planning";
  const lots = (meta.assembly && Array.isArray(meta.assembly.lots)) ? meta.assembly.lots : [];
  const e = lots.find(l => l.lot_id === lotId);
  return e ? (e.title || "") : "";
}

function pertSharedOwnerTitle(node) {
  const s = pertSharedInfo(node);
  if (!s) return "";
  return pertLotTitle(s.owner) || s.owner_title || "propriétaire inconnu";
}

// Ligne affichée sur le nœud. Du texte et non un pictogramme : on ne maîtrise pas les
// polices du poste, un glyphe absent s'afficherait en carré sans la moindre erreur.
function pertSharedLine(node) {
  const s = pertSharedInfo(node);
  if (!s) return "";
  if (pertSharedIsMine(node)) return "Partagé (publié)";
  return "Partagé par " + pertSharedOwnerTitle(node);
}

// ─── Dates ───────────────────────────────────────────────────────────────────────

// Exécute fn avec un autre couple (T0, unité) : les conversions du moteur lisent
// window.pertMeta. Tout est restauré en sortie, même sur exception.
function pertWithMeta(meta, fn) {
  const saved = window.pertMeta;
  try {
    window.pertMeta = { t0: (meta && meta.t0) || "", unit: (meta && meta.unit) || "j" };
    return fn();
  } finally {
    window.pertMeta = saved;
  }
}

function pertIsoToLabel(iso) {
  if (!pertCollabIso(iso)) return "—";
  return pertFormatDate(new Date(iso + "T00:00:00"));
}

// Date calendaire (ISO) de la cible d'un jalon, dans le repère courant ; "" si le
// jalon n'a pas de cible ou si elle n'est pas résolvable (T0 + X sans T0).
function pertDueISO(node) {
  if (!pertMilestoneHasDue(node)) return "";
  if (pertMilestoneDueMode(node) === "date") return pertCollabIso(node.properties.due_date);
  const d = pertOffsetToDate(pertMilestoneDueOffset(node));
  return d ? pertIsoLocal(d) : "";
}

function pertOffsetISO(off) {
  if (off === null || off === undefined || !isFinite(off)) return "";
  const d = pertOffsetToDate(off);
  return d ? pertIsoLocal(d) : "";
}

// ─── Calcul d'un planning qui n'est PAS celui à l'écran ──────────────────────────
//
// pertRecalc() travaille sur window.pertGraph et
// publie dans l'interface ; on lui présente un graphe minimal et on neutralise, le
// temps de l'appel, ce qui toucherait à l'écran. Tout est restauré en sortie —
// l'application ne voit rien (propriété vérifiée par les tests).
//   nodes : [{ id, type, properties }]   links : [{ origin_id, target_id }]
function pertCollabCompute(nodes, links, meta) {
  const fakeNodes = nodes.map(n => ({ id: n.id, type: n.type, properties: n.properties || {} }));
  const fakeLinks = {};
  links.forEach((l, i) => { fakeLinks["k" + i] = { origin_id: l.origin_id, target_id: l.target_id }; });
  const fake = { _nodes: fakeNodes, links: fakeLinks, setDirtyCanvas: function () {} };
  const saved = {
    graph: window.pertGraph, meta: window.pertMeta,
    hl: window.pertHighlightCriticalPath, pub: window.pertPublishStatus,
    risks: window.pertSyncRisks, crit: window.pertCriticalPathIds
  };
  try {
    window.pertGraph = fake;
    window.pertMeta = { t0: (meta && meta.t0) || "", unit: (meta && meta.unit) || "j" };
    window.pertHighlightCriticalPath = function () {};
    window.pertPublishStatus = function () {};
    window.pertSyncRisks = undefined;
    const res = pertRecalc();
    const adj = pertBuildAdjacency(fake);
    const byId = {};
    fakeNodes.forEach(n => {
      byId[n.id] = n;
      // Conversions faites ICI, tant que pertMeta est celui du planning calculé.
      if (n.type === "pert/milestone") {
        n.dueOffset = pertMilestoneDueOffset(n);
        n.dueISO = pertDueISO(n);
      }
      n.efISO = (n.ef === null || n.ef === undefined) ? "" : pertOffsetISO(n.ef);
    });
    return { ok: res.ok, error: res.error, projectEnd: res.projectEnd,
             projectEndISO: res.ok ? pertOffsetISO(res.projectEnd) : "",
             byId: byId, preds: adj.preds, succs: adj.succs };
  } finally {
    window.pertGraph = saved.graph;
    window.pertMeta = saved.meta;
    window.pertHighlightCriticalPath = saved.hl;
    window.pertPublishStatus = saved.pub;
    window.pertSyncRisks = saved.risks;
    window.pertCriticalPathIds = saved.crit;
  }
}

// Extrémités d'un lien sérialisé ([id, origine, slot, cible, slot, type] ou objet).
function pertCollabLinkEnds(l) {
  if (Array.isArray(l)) return { origin_id: l[1], target_id: l[3] };
  return (l && typeof l === "object") ? { origin_id: l.origin_id, target_id: l.target_id } : null;
}

const PERT_COLLAB_TYPES = ["pert/activity", "pert/milestone", "pert/label", "pert/risk"];

// ─── Chaîne déterminante ─────────────────────────────────────────────────────────
//
// « Pourquoi ce jalon tombe-t-il à cette date ? » : on remonte, de proche en proche,
// le prédécesseur dont la fin est la plus tardive — celui qui FIXE la date. C'est la
// réponse dont une revue a besoin devant un engagement manqué : pas tous les
// prédécesseurs, ceux sur lesquels agir. Parcours borné et défensif (cycle).
const PERT_CHAIN_MAX = 8;

function pertDrivingChain(node, graph) {
  graph = graph || window.pertGraph;
  if (!node || !graph) return [];
  const adj = pertBuildAdjacency(graph);
  const byId = {};
  graph._nodes.forEach(n => { byId[n.id] = n; });
  const out = [];
  const seen = new Set([node.id]);
  let cur = node;
  while (out.length < PERT_CHAIN_MAX) {
    let best = null;
    (adj.preds[cur.id] || []).forEach(id => {
      const p = byId[id];
      if (!p || seen.has(id) || p.ef === null || p.ef === undefined) return;
      if (!best || p.ef > best.ef) best = p;
    });
    if (!best) break;
    out.push(best);
    seen.add(best.id);
    cur = best;
  }
  return out;
}

// ─── Publier / ne plus partager / se désabonner ─────────────────────────────────

function pertSharedAfterChange(node) {
  if (node.updateSize) node.updateSize();
  node.setDirtyCanvas(true, true);
  pertHistoryMark();
  if (window.refreshFilterOptions) refreshFilterOptions();
  showProperties(node);
}

function pertSharedPublish(node) {
  if (!node || node.type !== "pert/milestone") return false;
  if (pertNodeLocked(node)) {
    showToast("Ce jalon appartient à un autre planning : il ne se publie pas d'ici", true);
    return false;
  }
  if (!pertMilestoneHasDue(node)) {
    showToast("Publier, c'est s'engager : donnez d'abord une date-cible à ce jalon", true);
    return false;
  }
  const meta = window.pertMeta;
  // L'identité du planning est normalement tirée à sa première sauvegarde ; publier en
  // a besoin tout de suite (c'est elle qui dit « à moi »).
  if (!pertSanitizeLotId(meta.lot_id)) meta.lot_id = pertGenLotId();
  node.properties.shared = { owner: meta.lot_id, owner_title: pertCollabText(meta.title, PERT_SHARED_TITLE_MAX) };
  // v0.36 : partager, c'est aussi faire figurer le jalon dans la vue stratégique (case
  // « Afficher dans la vue stratégique » cochée). L'inverse n'est pas vrai : ne plus
  // partager laisse la case cochée.
  node.properties.strategic = true;
  pertSharedAfterChange(node);
  showToast("« " + (node.properties.label || "Jalon") + " » est publié : sauvegardez, les autres "
    + "plannings pourront s'y abonner en lisant ce fichier");
  return true;
}

function pertSharedUnpublish(node) {
  if (!pertSharedIsMine(node)) return;
  delete node.properties.shared;
  // v0.36 : la case, affichée cochée tant que le jalon était partagé, le reste — y
  // compris pour un jalon publié avant la v0.36, qui ne portait pas la propriété.
  node.properties.strategic = true;
  pertSharedAfterChange(node);
  showToast("« " + (node.properties.label || "Jalon") + " » n'est plus partagé. Les plannings "
    + "abonnés le verront « sans propriétaire » à leur prochaine mise à jour.");
}

// Deux façons de quitter un abonnement (retour d'essai du 16/11/2026) :
//   - RETIRER (pertSharedRemoveCopy, ou le bouton Supprimer) : la copie disparaît, avec ses
//     liens. C'est le geste d'une erreur de clic, ou d'un jalon dont on ne dépend plus.
//   - DÉTACHER (ci-dessous) : la copie reste, avec ses liens, mais devient un jalon
//     ordinaire de ce planning — sa date ne suivra plus celle du propriétaire. C'est le
//     geste de qui veut garder la date comme hypothèse à soi.

// Retire une copie. Si elle est déjà reliée, on demande confirmation : ses liens partent
// avec elle. Ctrl+Z la rend (graph.remove passe par l'historique).
function pertSharedRemoveCopy(node, ask) {
  if (!pertSharedIsCopy(node) || pertIsLotNode(node)) return false;
  const g = window.pertGraph;
  const nbLinks = Object.values(g.links).filter(l => l && (l.origin_id === node.id || l.target_id === node.id)).length;
  if (ask !== false && nbLinks && !window.confirm("Retirer l'abonnement à « " + (node.properties.label || "Jalon")
      + " » ?\nLa copie et ses " + nbLinks + " lien(s) disparaissent de votre planning (Ctrl+Z les rend).")) {
    return false;
  }
  const label = node.properties.label || "Jalon";
  g.remove(node);
  if (window.showProperties) showProperties(null);
  if (window.refreshFilterOptions) refreshFilterOptions();
  showToast("Abonnement à « " + label + " » retiré" + (nbLinks ? " (" + nbLinks + " lien(s) avec lui)" : ""));
  return true;
}

// La copie devient un jalon ordinaire de ce planning : nouvel uid (elle ne doit plus
// être fusionnée avec l'original par le maître), plus de marque de partage.
function pertSharedUnsubscribe(node) {
  if (!pertSharedIsCopy(node) || pertIsLotNode(node)) return;
  delete node.properties.shared;
  node.properties.uid = pertGenMilestoneUid();
  // v0.36 : détaché, il garde la case « Afficher dans la vue stratégique » cochée (copie
  // d'avant la v0.36 comprise) — on ne le fait pas disparaître de la vue en silence.
  node.properties.strategic = true;
  pertSharedAfterChange(node);
  showToast("Jalon détaché : il reste dans votre planning comme jalon ordinaire, sa date ne suivra plus celle de son propriétaire");
}

// Avant l'écriture du fichier : le titre du planning a pu changer depuis la publication.
function pertSharedBeforeSave() {
  const g = window.pertGraph, meta = window.pertMeta || {};
  if (!g || !g._nodes) return;
  const title = pertCollabText(meta.title, PERT_SHARED_TITLE_MAX);
  g._nodes.forEach(n => {
    if (pertSharedIsMine(n)) n.properties.shared.owner_title = title;
  });
}

// ─── Lecture d'un fichier .pert désigné par l'utilisateur ───────────────────────

let pertCollabInput = null;

// Ouvre le sélecteur de fichiers puis rend [{ name, data }] (data = JSON lu, ou null
// si le fichier est illisible). Un seul <input> masqué, créé à la demande.
function pertCollabPickFiles(multiple, onRead) {
  if (!pertCollabInput) {
    pertCollabInput = document.createElement("input");
    pertCollabInput.type = "file";
    pertCollabInput.accept = ".pert,application/json";
    pertCollabInput.id = "collab-file-input";
    pertCollabInput.style.display = "none";
    document.body.appendChild(pertCollabInput);
  }
  const inp = pertCollabInput;
  inp.multiple = !!multiple;
  inp.value = "";
  inp.onchange = () => {
    const files = Array.prototype.slice.call(inp.files || []);
    if (!files.length) return;
    const out = new Array(files.length);
    let left = files.length;
    files.forEach((f, i) => {
      const r = new FileReader();
      const done = (data) => {
        out[i] = { name: f.name, data: data };
        if (--left === 0) guardUI("Lecture des fichiers impossible", () => onRead(out));
      };
      r.onload = () => { let d = null; try { d = JSON.parse(r.result); } catch (e) { d = null; } done(d); };
      r.onerror = () => done(null);
      r.readAsText(f);
    });
  };
  inp.click();
}

// Jalons partagés portés par un fichier, avec l'engagement et la prévision lus dedans.
function pertSharedCatalog(data) {
  const out = { ok: false, title: "", lot_id: "", revision: 0, isMaster: false, items: [] };
  if (!data || !data.graph || !Array.isArray(data.graph.nodes)) return out;
  const meta = data.meta || {};
  out.ok = true;
  out.title = pertCollabText(meta.title, PERT_SHARED_TITLE_MAX) || "planning sans titre";
  out.lot_id = pertSanitizeLotId(meta.lot_id);
  out.revision = pertSanitizeRevision(meta.revision, pertSanitizeHistory(meta.history));
  const lots = (meta.assembly && Array.isArray(meta.assembly.lots)) ? meta.assembly.lots : [];
  out.isMaster = lots.length > 0;

  const nodes = data.graph.nodes.filter(n => n && PERT_COLLAB_TYPES.indexOf(n.type) !== -1);
  const links = (data.graph.links || []).map(pertCollabLinkEnds).filter(Boolean);
  const calc = pertCollabCompute(nodes, links, meta);
  nodes.forEach(n => {
    if (n.type !== "pert/milestone") return;
    const s = pertSharedSanitize(n.properties && n.properties.shared);
    const uid = n.properties && n.properties.uid;
    if (!s || typeof uid !== "string" || !uid) return;
    const c = calc.byId[n.id] || {};
    let ownerTitle = s.owner_title;
    if (s.owner === out.lot_id) ownerTitle = out.title;
    else {
      const e = lots.find(l => l && l.lot_id === s.owner);
      if (e && e.title) ownerTitle = pertCollabText(e.title, PERT_SHARED_TITLE_MAX);
    }
    out.items.push({
      uid: uid,
      label: pertCollabText(n.properties.label, 200) || "(sans nom)",
      owner: s.owner,
      owner_title: ownerTitle || "propriétaire inconnu",
      // Le fichier du propriétaire fait foi ; le maître (ou un autre abonné) n'en
      // porte qu'une copie, à jour de sa dernière synchronisation.
      authoritative: s.owner === out.lot_id,
      dueISO: c.dueISO || "",
      // Une prevision n'a de sens que si quelque chose ALIMENTE le jalon dans ce
      // fichier : sans predecesseur, sa « date calculee » ne serait que T0 ou sa cible.
      forecastISO: (calc.ok && (calc.preds[n.id] || []).length) ? (c.efISO || "") : "",
      props: JSON.parse(JSON.stringify(n.properties))
    });
  });
  out.items.sort((a, b) => (a.dueISO || "9999").localeCompare(b.dueISO || "9999")
    || a.label.localeCompare(b.label, "fr"));
  return out;
}

// Propriétés d'une copie, à partir d'une entrée de catalogue.
function pertSharedCopyProps(item, cat) {
  const p = JSON.parse(JSON.stringify(item.props));
  delete p.lot; delete p.lot_start; delete p.anchor; delete p.lot_due_offset;
  // Règle 2 : l'engagement voyage en DATE. Sans date résolvable (T0 + X dans un
  // fichier sans T0) on garde le décalage — les deux plannings raisonnent alors
  // ensemble en relatif.
  if (item.dueISO) { p.due_mode = "date"; p.due_date = item.dueISO; }
  p.deliverables = pertSanitizeDeliverables(p.deliverables);
  p.shared = { owner: item.owner, owner_title: item.owner_title, rev: cat.revision || undefined,
               read_at: pertLocalStamp(new Date()) };
  // v0.36 : une copie est un jalon partagé, donc cochée pour la vue stratégique ; détachée
  // (pertSharedUnsubscribe), elle y reste.
  p.strategic = true;
  if (item.forecastISO) {
    p.shared.forecast = item.forecastISO;
    p.shared.forecast_from = cat.title + (cat.revision ? " rév. " + cat.revision : "");
  }
  p.shared = pertSharedSanitize(p.shared);
  return p;
}

function pertSharedNodeByUid(uid) {
  const g = window.pertGraph;
  if (!g || !g._nodes) return null;
  return g._nodes.find(n => n.type === "pert/milestone" && n.properties && n.properties.uid === uid) || null;
}

// ─── Fenêtres construites à la demande ──────────────────────────────────────────

function pertCollabDialog(id, title, boxClass) {
  let dlg = document.getElementById(id);
  if (dlg) dlg.remove();
  dlg = document.createElement("div");
  dlg.id = id;
  dlg.className = "dialog-overlay";
  dlg.style.display = "flex";
  const box = document.createElement("div");
  box.className = "dialog " + (boxClass || "");
  const h = document.createElement("h3");
  h.textContent = title;
  box.appendChild(h);
  dlg.appendChild(box);
  document.body.appendChild(dlg);
  dlg.addEventListener("keydown", e => { if (e.key === "Escape") dlg.remove(); });
  return { dlg: dlg, box: box };
}

function pertCollabButtons(box, defs) {
  const row = document.createElement("div");
  row.className = "dialog-buttons";
  defs.forEach(d => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = d.text;
    if (d.id) b.id = d.id;
    if (d.primary) b.className = "primary";
    if (d.disabled) b.disabled = true;
    b.addEventListener("click", () => guardUI("Action impossible", d.run));
    row.appendChild(b);
  });
  box.appendChild(row);
  return row;
}

function pertCollabEl(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// ─── S'abonner ───────────────────────────────────────────────────────────────────
//
// On désigne UN fichier — le lot propriétaire, ou le planning maître, qui les porte
// tous : c'est la même lecture. La fenêtre liste les jalons partagés qu'il contient ;
// un clic insère la copie. Elle reste ouverte (on s'abonne par rafales), et ce qui est
// impossible reste affiché et motivé — même parti pris que « Relier à… ».

function pertSharedStartSubscribe() {
  pertCollabPickFiles(false, files => {
    const f = files[0];
    const cat = pertSharedCatalog(f && f.data);
    if (!cat.ok) { showToast("Fichier .pert illisible : " + (f ? f.name : ""), true); return; }
    if (!cat.items.length) {
      showToast("« " + cat.title + " » ne porte aucun jalon partagé. Son propriétaire doit "
        + "d'abord publier un jalon (clic droit sur le jalon), puis sauvegarder.", true);
      return;
    }
    pertSharedOpenSubscribe(cat);
  });
}

function pertSharedOpenSubscribe(cat) {
  const ui = pertCollabDialog("shared-sub-dialog",
    "S'abonner aux jalons partagés de « " + cat.title + " »"
    + (cat.revision ? " (rév. " + cat.revision + ")" : ""), "linksearch-dialog-box");
  const search = document.createElement("input");
  search.type = "text";
  search.id = "shared-sub-search";
  search.placeholder = "Rechercher un jalon…";
  search.autocomplete = "off";
  ui.box.appendChild(search);
  const count = pertCollabEl("div", "ls-count");
  const list = pertCollabEl("div", "ls-list");
  list.id = "shared-sub-list";
  ui.box.appendChild(count);
  ui.box.appendChild(list);
  ui.box.appendChild(pertCollabEl("p", "dialog-note",
    "Un clic insère dans votre planning une copie du jalon, calée sur la date sur laquelle "
    + "son propriétaire s'est engagé ; un second clic la retire. Reliez-la ensuite à vos "
    + "tâches : vous planifiez sur cet engagement. La fenêtre reste ouverte pour en choisir "
    + "plusieurs."));

  let nbAdded = 0;
  const render = () => {
    const needle = pertNormalizeSearch(search.value);
    list.textContent = "";
    let shown = 0, free = 0;
    cat.items.forEach(it => {
      if (needle && pertNormalizeSearch(it.label + " " + it.owner_title).indexOf(needle) === -1) return;
      shown++;
      const mine = it.owner === pertMyLotId() && !!pertMyLotId();
      const present = pertSharedNodeByUid(it.uid);
      // Une copie à soi se retire d'un clic (erreur de clic, abonnement inutile) : la ligne
      // reste donc un bouton. Dans un planning maître, un jalon apporté par un lot ne se
      // retire pas d'ici — il n'est pas au pilote.
      const removable = !!present && pertSharedIsCopy(present) && !pertIsLotNode(present);
      const taken = !!present;
      const blocked = mine || (taken && !removable);
      if (!mine && !taken) free++;
      const row = document.createElement(blocked ? "div" : "button");
      if (!blocked) row.type = "button";
      row.className = "ls-row" + (blocked || taken ? " ls-taken" : "") + (removable ? " ls-removable" : "");
      row.appendChild(pertCollabEl("span", "lk-glyph", "◈"));
      row.appendChild(pertCollabEl("span", "lk-name", it.label));
      let info = it.owner_title + " · engagement " + (it.dueISO ? pertIsoToLabel(it.dueISO) : "sans date");
      if (it.forecastISO && it.forecastISO !== it.dueISO) info += " · prévu " + pertIsoToLabel(it.forecastISO);
      row.appendChild(pertCollabEl("span", "ls-meta", info));
      const tail = pertCollabEl("span", "ls-tail",
        mine ? "à vous" : (removable ? "abonné · retirer ✕" : (taken ? "déjà présent" : "s'abonner")));
      if (mine) tail.title = "Ce jalon est publié par ce planning";
      row.appendChild(tail);
      if (removable) {
        row.title = "Retirer cet abonnement (la copie quitte votre planning)";
        row.addEventListener("click", () => guardUI("Retrait impossible", () => {
          if (pertSharedRemoveCopy(present)) nbAdded = Math.max(0, nbAdded - 1);
          render();
        }));
      } else if (!blocked) {
        row.title = "Insérer une copie de ce jalon dans ce planning";
        row.addEventListener("click", () => guardUI("Abonnement impossible", () => {
          pertSharedInsertCopy(it, cat, nbAdded++);
          render();
        }));
      }
      list.appendChild(row);
    });
    count.textContent = shown ? (shown + " jalon(s) partagé(s), " + free + " disponible(s)")
                              : "Aucun jalon ne correspond";
    count.className = "ls-count" + (shown ? "" : " empty");
  };
  search.addEventListener("input", render);
  pertCollabButtons(ui.box, [{ text: "Fermer", primary: true, id: "shared-sub-close", run: () => ui.dlg.remove() }]);
  render();
  search.focus();
}

function pertSharedInsertCopy(item, cat, rank) {
  const g = window.pertGraph;
  const node = LiteGraph.createNode("pert/milestone");
  node.properties = Object.assign(node.properties, pertSharedCopyProps(item, cat));
  if (node.updateSize) node.updateSize();
  const c = getCanvasCenter();
  // Décalage en escalier : plusieurs abonnements d'affilée ne doivent pas s'empiler.
  node.pos = [c[0] - node.size[0] / 2 + (rank || 0) * 24, c[1] - node.size[1] / 2 + (rank || 0) * 24];
  g.add(node);                      // onNodeAdded → recalcul + cran d'historique
  if (window.pertCanvas) pertCanvas.selectNode(node);
  showProperties(node);
  if (window.refreshFilterOptions) refreshFilterOptions();
  showToast("Abonné à « " + item.label + " » (" + item.owner_title + ") — reliez-le à vos tâches");
  return node;
}

// ─── Mettre à jour ses abonnements ──────────────────────────────────────────────
//
// On désigne un ou plusieurs fichiers (les lots propriétaires, ou le maître). Chaque
// copie de ce planning est relue par son uid ; le fichier du PROPRIÉTAIRE prime sur
// toute autre source. Le compte rendu dit ce qui a bougé, et ce qui n'a pas été trouvé.

function pertSharedStartRefresh() {
  const copies = (window.pertGraph ? window.pertGraph._nodes : [])
    .filter(n => pertSharedIsCopy(n) && !pertIsLotNode(n));
  if (!copies.length) {
    showToast("Ce planning n'est abonné à aucun jalon partagé", true);
    return;
  }
  pertCollabPickFiles(true, files => {
    const cats = files.map(f => pertSharedCatalog(f && f.data)).filter(c => c.ok);
    if (!cats.length) { showToast("Aucun fichier .pert lisible", true); return; }
    pertSharedOpenRefreshReport(pertSharedApplyRefresh(copies, cats), cats);
  });
}

// decided (facultatif) : engagements décidés en revue, { uid: { due, … } } (cf.
// pertReviewDecided). Lors de « Appliquer une revue », le fichier du pilote porte encore
// l'ANCIEN engagement d'un jalon de lot tant que son porteur n'a pas appliqué la revue :
// un engagement retenu égal à la décision n'est donc pas un écart.
function pertSharedApplyRefresh(copies, cats, decided) {
  const report = [];
  let touched = false;
  copies.forEach(node => {
    const uid = node.properties.uid;
    const before = pertSharedInfo(node);
    let hit = null, hitCat = null, ownerFile = null;
    cats.forEach(cat => {
      if (cat.lot_id && cat.lot_id === before.owner) ownerFile = cat;
      const it = cat.items.find(x => x.uid === uid);
      if (it && (!hit || (it.authoritative && !hit.authoritative))) { hit = it; hitCat = cat; }
    });
    const label = node.properties.label || "(sans nom)";
    if (!hit) {
      report.push({ node: node, label: label, owner: pertSharedOwnerTitle(node),
        state: ownerFile ? "orphan" : "missing",
        text: ownerFile
          ? "n'est plus partagé par « " + ownerFile.title + " » — engagement conservé, à revoir avec son propriétaire"
          : "introuvable dans les fichiers désignés — inchangé" });
      return;
    }
    const oldDue = pertDueISO(node), oldLabel = node.properties.label;
    const oldTag = pertMilestoneTag(node.properties.tag);
    const oldForecast = before.forecast || "";
    // v0.32 (décision utilisateur du 20/11/2026) : un engagement ne change QU'EN REVUE,
    // collégialement, puis se répercute par « Appliquer une revue » (src/review.js). La
    // mise à jour reprend le libellé, le type, les livrables et la prévision, mais GARDE
    // l'engagement retenu ; un engagement publié différent est seulement signalé.
    const keepDue = { due_mode: node.properties.due_mode, due_date: node.properties.due_date,
                      due_offset: node.properties.due_offset };
    const pos = [node.pos[0], node.pos[1]];
    node.properties = Object.assign(LiteGraph.createNode("pert/milestone").properties,
      pertSharedCopyProps(hit, hitCat), keepDue);
    // Une COPIE qui n'alimente pas le jalon (maître dont le lot propriétaire est retiré,
    // autre abonné) ne sait rien de la prévision : on garde celle qu'on connaissait plutôt
    // que de l'effacer. Le fichier du propriétaire, lui, fait foi même sans prévision.
    if (!hit.forecastISO && !hit.authoritative && before.forecast) {
      node.properties.shared = pertSharedSanitize(Object.assign({}, node.properties.shared,
        { forecast: before.forecast, forecast_from: before.forecast_from }));
    }
    node.pos = pos;
    if (node.updateSize) node.updateSize();
    touched = true;
    const changes = [];
    const dec = decided && decided[uid];
    const byReview = !!dec && dec.due === oldDue && !!hit.dueISO && oldDue !== hit.dueISO;
    const dueDiffers = !!hit.dueISO && oldDue !== hit.dueISO && !byReview;
    if (byReview) {
      changes.push("engagement " + pertIsoToLabel(oldDue) + " décidé en " + pertReviewLabel(dec)
        + " (« " + hitCat.title + " » porte encore le " + pertIsoToLabel(hit.dueISO) + ")");
    }
    if (dueDiffers) {
      changes.push("engagement publié " + pertIsoToLabel(hit.dueISO) + " ≠ engagement retenu "
        + pertIsoToLabel(oldDue) + " : inchangé, un engagement se change en revue");
    }
    if (oldLabel !== node.properties.label) changes.push("libellé « " + oldLabel + " » → « " + node.properties.label + " »");
    const newTag = pertMilestoneTag(node.properties.tag);
    if ((oldTag && oldTag.value) !== (newTag && newTag.value)) {
      changes.push("type " + (oldTag ? oldTag.label : "aucun") + " → " + (newTag ? newTag.label : "aucun"));
    }
    if (hit.forecastISO && hit.forecastISO !== oldForecast) {
      changes.push("prévu le " + pertIsoToLabel(hit.forecastISO) + " dans « " + hitCat.title + " »");
    }
    const late = hit.forecastISO && oldDue && hit.forecastISO > oldDue;   // contre l'engagement RETENU
    report.push({ node: node, label: node.properties.label || label, owner: hit.owner_title,
      state: dueDiffers ? "differs" : (late ? "late" : "same"),
      text: (changes.length ? changes.join(" ; ") : "à jour")
        + (late ? " — la prévision dépasse l'engagement" : "")
        + (hit.authoritative ? "" : " (lu dans une copie : « " + hitCat.title + " »)") });
  });
  if (touched) {
    pertRecalc();
    pertHistoryMark();
    if (window.pertCanvas) pertCanvas.setDirty(true, true);
    showProperties(null);
  }
  return report;
}

function pertSharedOpenRefreshReport(report, cats) {
  const ui = pertCollabDialog("shared-refresh-dialog", "Mise à jour des abonnements", "suivi-dialog-box");
  ui.box.appendChild(pertCollabEl("p", "dialog-note",
    "Fichiers lus : " + cats.map(c => "« " + c.title + " »" + (c.revision ? " rév. " + c.revision : "")).join(", ")
    + ". Libellé, type, livrables et prévision ont été relus ; l'engagement retenu n'est pas "
    + "touché — il ne change qu'en revue (Partage ▾ → Appliquer une revue). Ctrl+Z annule."));
  const rows = report.map(r => ({
    cls: r.state === "differs" || r.state === "orphan" ? "synth-mile-alert"
       : (r.state === "late" || r.state === "missing" ? "synth-mile-neutral" : "synth-mile-safe"),
    cells: [{ text: r.label, nodeId: r.node.id }, { text: r.owner }, { text: r.text }]
  }));
  const content = pertCollabEl("div", "synth-content");
  content.appendChild(synthTable([{ text: "Jalon" }, { text: "Propriétaire" }, { text: "Constat" }], rows));
  ui.box.appendChild(content);
  // Un lien de la table mène au nœud : la fenêtre recouvre le planning, on la ferme.
  content.addEventListener("click", e => {
    if (e.target && e.target.classList && e.target.classList.contains("synth-link")) ui.dlg.remove();
  });
  pertCollabButtons(ui.box, [{ text: "Fermer", primary: true, id: "shared-refresh-close", run: () => ui.dlg.remove() }]);
}

// ─── Nouveau lot à partir de ce planning ────────────────────────────────────────
//
// Recopier le fichier d'un lot pour en démarrer un autre donne deux plannings de MÊME
// identité et de mêmes uid : le maître les prendrait pour deux états du même lot.
// Cette commande tire une identité neuve — planning ET nœuds. Les abonnements sont
// conservés (ce sont des références) ; les jalons publiés redeviennent ordinaires
// (l'original reste celui de l'autre fichier).
function pertSharedNewIdentity() {
  const g = window.pertGraph, meta = window.pertMeta;
  if (!g || !g._nodes.length) { showToast("Planning vide", true); return; }
  if (meta.assembly && meta.assembly.lots && meta.assembly.lots.length) {
    showToast("Un planning maître ne se duplique pas en lot", true);
    return;
  }
  const gen = { "pert/activity": pertGenUid, "pert/milestone": pertGenMilestoneUid,
                "pert/label": pertGenLabelUid, "pert/risk": pertGenRiskUid };
  const map = {};
  g._nodes.forEach(n => {
    if (!n.properties || !gen[n.type]) return;
    if (pertSharedIsCopy(n)) return;            // abonnement : la référence est gardée
    const old = n.properties.uid;
    delete n.properties.shared;                 // jalon publié → ordinaire
    n.properties.uid = gen[n.type]();
    if (old) map[old] = n.properties.uid;
  });
  // Les risques désignent leurs tâches par uid : on suit le renommage.
  g._nodes.forEach(n => {
    if (n.type === "pert/risk" && Array.isArray(n.properties.covers)) {
      n.properties.covers = n.properties.covers.map(u => map[u] || u);
    }
  });
  meta.lot_id = pertGenLotId();
  meta.revision = 0;
  meta.history = [];
  // v0.32 : les revues menées ICI restent à l'original ; seules les revues déjà
  // appliquées suivent (les abonnements gardés en portent déjà les décisions).
  if (meta.review && window.pertReviewSanitize) {
    meta.review = pertReviewSanitize({ applied: meta.review.applied || [] });
  }
  g._nodes.forEach(n => { if (n.updateSize) n.updateSize(); });
  pertRecalc();
  pertHistoryMark();
  if (window.pertCanvas) pertCanvas.setDirty(true, true);
  showProperties(null);
  showToast("Nouvelle identité tirée : ce planning est un lot distinct. Donnez-lui son titre "
    + "(Paramètres) puis sauvegardez.");
}

// ─── Panneau latéral ─────────────────────────────────────────────────────────────

function pertCollabRo(parent, label, value, cls) {
  const row = pertCollabEl("div", "readonly-row" + (cls ? " " + cls : ""));
  row.appendChild(pertCollabEl("span", "ro-label", label));
  row.appendChild(pertCollabEl("span", "ro-value", value == null || value === "" ? "—" : String(value)));
  parent.appendChild(row);
  return row;
}

// Panneau d'un nœud qui n'appartient pas à ce fichier : lecture seule, et la raison.
// Renvoie true s'il a pris la main (showProperties ne construit alors aucun champ).
function pertCollabBuildLockedPanel(content, node) {
  if (!pertNodeLocked(node)) return false;
  const p = node.properties || {};
  const inMaster = pertIsLotNode(node);
  const who = inMaster ? (pertLotTitle(pertNodeLotId(node)) || "un lot") : pertSharedOwnerTitle(node);
  const box = pertCollabEl("div", "collab-locked");
  box.id = "collab-locked";
  box.appendChild(pertCollabEl("div", "collab-locked-title",
    inMaster ? "Lot « " + who + " » — lecture seule" : "Jalon partagé par « " + who + " »"));
  box.appendChild(pertCollabEl("p", "collab-locked-hint", inMaster
    ? "Ce nœud appartient au lot « " + who + " ». Il se modifie dans le fichier du lot, par son "
      + "propriétaire, et revient ici à la prochaine synchronisation. Vous restez libre de le déplacer."
    : "Copie d'un jalon publié par « " + who + " » : son libellé et sa date sont ceux de son "
      + "propriétaire. Reliez-le à vos tâches ; « Partage ▾ → Mettre à jour mes abonnements » le recale. "
      + "Pour ne plus en dépendre : « Supprimer » (en bas) retire l'abonnement, « Détacher » le garde "
      + "comme jalon ordinaire."));
  content.appendChild(box);

  if (node.type === "pert/activity") {
    const unit = (window.pertMeta && window.pertMeta.unit) || "j";
    pertCollabRo(content, "Libellé", p.label);
    pertCollabRo(content, "Durée", (p.duration || 0) + " " + unit);
    if (p.anticipated) pertCollabRo(content, "Anticipation", "tâche anticipée");
    pertCollabRo(content, "Groupe", p.group);
    pertCollabRo(content, "Responsable", p.responsible);
    pertCollabRo(content, "Macro-tâche", p.macro_task);
    pertCollabRo(content, "Avancement", pertProgressDef(pertActivityProgress(node)).label);
    if (p.notes) pertCollabRo(content, "Notes", p.notes, "collab-ro-long");
  } else if (node.type === "pert/milestone") {
    pertCollabRo(content, "Libellé", p.label);
    pertCollabRo(content, pertIsShared(node) ? "Engagement" : "Date-cible",
      pertMilestoneHasDue(node) ? pertMilestoneDueLabel(node) : "aucune");
    const tag = pertMilestoneTag(p.tag);
    if (tag) pertCollabRo(content, "Type", tag.label);
    const dl = pertMilestoneDeliverablesFilled(node);
    if (dl.length) pertCollabRo(content, "Livrables", dl.map(d => (d.ref ? d.ref + " " : "") + d.name).join(" ; "), "collab-ro-long");
    if (p.notes) pertCollabRo(content, "Notes", p.notes, "collab-ro-long");
    const s = pertSharedInfo(node);
    if (s && !inMaster) {
      if (s.forecast) {
        const late = pertDueISO(node) && s.forecast > pertDueISO(node);
        pertCollabRo(content, "Prévu", pertIsoToLabel(s.forecast)
          + (s.forecast_from ? " (" + s.forecast_from + ")" : ""), late ? "ro-critical" : "");
      }
      if (s.read_at) pertCollabRo(content, "Lu le", pertFormatStamp(s.read_at));
      const b = pertCollabEl("button", "panel-action", "Détacher : garder un jalon ordinaire");
      b.type = "button";
      b.id = "shared-unsubscribe";
      b.title = "Le jalon reste dans votre planning avec ses liens, mais sa date ne suivra plus "
        + "celle de son propriétaire. Pour retirer l'abonnement, utilisez « Supprimer ».";
      b.addEventListener("click", () => guardUI("Désabonnement impossible", () => pertSharedUnsubscribe(node)));
      content.appendChild(b);
    }
  } else if (node.type === "pert/risk") {
    pertCollabRo(content, "Risque", p.label);
  } else if (node.type === "pert/label") {
    pertCollabRo(content, "Texte", p.text, "collab-ro-long");
  }
  return true;
}

// Bloc « Partage » d'un jalon de ce planning (sous les livrables).
function pertSharedBuildPublishField(content, node) {
  if (node.type !== "pert/milestone" || pertNodeLocked(node)) return;
  const title = pertCollabEl("div", "prop-subtitle", "Partage entre plannings");
  title.title = "Un jalon publié peut être repris par d'autres plannings (abonnement), "
    + "qui se calent sur sa date-cible.";
  content.appendChild(title);
  const b = pertCollabEl("button", "panel-action");
  b.type = "button";
  b.id = "shared-publish";
  if (pertSharedIsMine(node)) {
    content.appendChild(pertCollabEl("p", "collab-locked-hint",
      "Jalon PUBLIÉ : sa date-cible est votre engagement vis-à-vis des plannings abonnés."));
    b.textContent = "Ne plus partager ce jalon";
    b.addEventListener("click", () => guardUI("Action impossible", () => pertSharedUnpublish(node)));
  } else {
    b.textContent = "Publier comme jalon partagé";
    b.title = "Les autres plannings pourront s'y abonner. Exige une date-cible : publier, c'est s'engager.";
    b.addEventListener("click", () => guardUI("Publication impossible", () => pertSharedPublish(node)));
  }
  content.appendChild(b);
}

// Entrées du menu contextuel d'un nœud.
function pertCollabNodeMenu(node, opts) {
  if (node.type !== "pert/milestone") return;
  if (pertSharedIsMine(node)) {
    opts.push({ content: "⇄ Ne plus partager ce jalon", callback: () => pertSharedUnpublish(node) });
  } else if (pertSharedIsCopy(node)) {
    if (!pertIsLotNode(node)) {
      opts.push({ content: "⇄ Retirer l'abonnement", callback: () => pertSharedRemoveCopy(node) });
      opts.push({ content: "⇄ Détacher (garder un jalon ordinaire)", callback: () => pertSharedUnsubscribe(node) });
    }
  } else if (!pertIsLotNode(node)) {
    opts.push({ content: "⇄ Publier comme jalon partagé", callback: () => pertSharedPublish(node) });
  }
}

// ─── État d'un jalon partagé (table, revue, panneau) ────────────────────────────

// Lots (titres) des voisins d'un jalon : qui l'alimente, qui en dépend.
function pertSharedNeighbourLots(node, ids, byId) {
  const seen = [];
  (ids || []).forEach(id => {
    const n = byId[id];
    if (!n) return;
    const lot = pertNodeLotId(n);
    const t = lot ? (pertLotTitle(lot) || "lot") : ((window.pertMeta || {}).title || "ce planning");
    if (seen.indexOf(t) === -1) seen.push(t);
  });
  return seen;
}

// Une ligne par jalon partagé du planning à l'écran. Ne calcule RIEN : lit le PERT.
function pertSharedRows() {
  const g = window.pertGraph;
  if (!g || !g._nodes) return [];
  const adj = pertBuildAdjacency(g);
  const byId = {};
  g._nodes.forEach(n => { byId[n.id] = n; });
  const asm = (window.pertMeta || {}).assembly || null;
  const prev = (asm && asm.prev_forecast) || {};
  const rows = [];
  g._nodes.forEach(n => {
    const s = pertSharedInfo(n);
    if (!s) return;
    const preds = adj.preds[n.id] || [], succs = adj.succs[n.id] || [];
    const dueOff = pertMilestoneDueOffset(n);
    const hasEf = n.ef !== null && n.ef !== undefined;
    // Un jalon sans prédécesseur est calé SUR son engagement (jalon entrant) : il ne
    // peut pas le manquer, mais rien ne le produit dans ce planning.
    const fed = preds.length > 0;
    const gap = (fed && hasEf && dueOff !== null) ? Math.round((n.ef - dueOff) * 100) / 100 : null;
    const missed = fed && !!n.target_missed;
    const efISO = hasEf ? pertOffsetISO(n.ef) : "";
    const prevISO = pertCollabIso(prev[n.properties.uid]);
    // Jalon venu d'un lot dont le propriétaire n'est plus intégré au maître (lot retiré,
    // jamais synchronisé) ou ne le publie plus : il reste parce qu'un autre lot l'attend,
    // mais PLUS RIEN NE CALCULE SA DATE — le maître le cale sur l'engagement, il ne peut
    // donc jamais paraître non tenu. La revue doit le montrer (demande du 04/12/2026).
    let unbound = "";
    if (asm && pertIsLotNode(n) && !pertSharedIsMine(n)) {
      const oe = pertAsmEntry(asm, s.owner);
      if (!oe) unbound = "lot propriétaire « " + (s.owner_title || "inconnu") + " » non synchronisé";
      else if (oe.owned.indexOf(n.properties.uid) === -1) unbound = "plus publié par « " + oe.title + " »";
    }
    let slip = null;
    if (prevISO && hasEf) {
      const po = pertDateToOffset(prevISO);
      if (po !== null) slip = Math.round((n.ef - po) * 100) / 100;
    }
    rows.push({
      node: n, uid: n.properties.uid, label: n.properties.label || "(sans nom)",
      // Type (DOTD / COTD / Ingénierie) : celui du propriétaire — la copie le reprend
      // à l'abonnement et à chaque mise à jour.
      tag: pertMilestoneTag(n.properties.tag),
      owner: pertSharedOwnerTitle(n), mine: pertSharedIsMine(n),
      dueLabel: pertMilestoneHasDue(n) ? pertMilestoneDueLabel(n) : "aucune",
      dueISO: pertDueISO(n), dueOff: dueOff, ef: hasEf ? n.ef : null, efISO: efISO,
      fed: fed, used: succs.length > 0, gap: gap, missed: missed, slip: slip, unbound: unbound,
      slack: n.slack, forecast: s.forecast || "", forecast_from: s.forecast_from || "",
      producers: pertSharedNeighbourLots(n, preds, byId),
      consumers: pertSharedNeighbourLots(n, succs, byId),
      state: missed ? "alert" : (!fed ? "neutral" : (n.targetState ? n.targetState() : "neutral"))
    });
  });
  // Ordre de revue : chronologique sur l'engagement — c'est l'ordre du projet.
  rows.sort((a, b) => {
    const da = a.dueOff === null ? Infinity : a.dueOff, db = b.dueOff === null ? Infinity : b.dueOff;
    if (da !== db) return da - db;
    return a.label.localeCompare(b.label, "fr");
  });
  return rows;
}

function pertSharedGapText(gap) {
  const unit = (window.pertMeta && window.pertMeta.unit) || "j";
  if (gap === null || gap === undefined) return "—";
  if (gap > 0) return "retard " + gap + " " + unit;
  if (gap < 0) return "avance " + Math.abs(gap) + " " + unit;
  return "à l'heure";
}

// Onglet Synthèse du panneau : ce que le partage ajoute à la lecture d'un jalon.
function pertSharedFillSynthesis(parent, node) {
  if (!pertIsShared(node)) return;
  const row = pertSharedRows().find(r => r.node === node);
  if (!row) return;
  const sec = pertCollabEl("div", "shared-synth");
  sec.id = "shared-section";
  sec.appendChild(pertCollabEl("div", "calc-title", "Jalon partagé"));
  pertCollabRo(sec, "Propriétaire", row.owner + (row.mine ? " (ce planning)" : ""));
  pertCollabRo(sec, "Engagement", row.dueLabel);
  if (row.fed) {
    pertCollabRo(sec, "Prévu", pertOffsetLabel(row.ef), row.missed ? "ro-critical" : "");
    pertCollabRo(sec, "Écart", pertSharedGapText(row.gap), row.missed ? "ro-critical" : "");
    pertCollabRo(sec, "Alimenté par", row.producers.join(", "));
  } else {
    pertCollabRo(sec, "Prévu", row.forecast
      ? pertIsoToLabel(row.forecast) + (row.forecast_from ? " (" + row.forecast_from + ")" : "")
      : "non alimenté ici");
  }
  if (row.used) pertCollabRo(sec, "Attendu par", row.consumers.join(", "));
  if (row.slip !== null && row.slip !== 0) {
    const unit = (window.pertMeta && window.pertMeta.unit) || "j";
    pertCollabRo(sec, "Depuis la synchro précédente",
      (row.slip > 0 ? "+" : "−") + Math.abs(row.slip) + " " + unit, row.slip > 0 ? "ro-critical" : "");
  }
  parent.appendChild(sec);

  // Chaîne déterminante : seulement quand quelque chose alimente le jalon.
  const chain = pertDrivingChain(node);
  if (!chain.length) return;
  const title = pertCollabEl("div", "calc-title", "Ce qui fixe sa date");
  title.title = "De proche en proche, le prédécesseur qui finit le plus tard : c'est sur cette "
    + "chaîne qu'il faut agir pour avancer le jalon.";
  sec.appendChild(title);
  chain.forEach(n => {
    const b = pertCollabEl("button", "link-row" + (n.is_critical ? " lk-critical" : ""));
    b.type = "button";
    b.title = "Aller à ce nœud";
    b.appendChild(pertCollabEl("span", "lk-glyph", n.type === "pert/milestone" ? "◈" : "▭"));
    const lot = pertNodeLotId(n) ? pertLotTitle(pertNodeLotId(n)) : "";
    b.appendChild(pertCollabEl("span", "lk-name", (n.properties.label || "(sans nom)") + (lot ? " · " + lot : "")));
    b.appendChild(pertCollabEl("span", "lk-date", pertOffsetLabel(n.ef)));
    b.addEventListener("click", () => pertFocusNode(n));
    sec.appendChild(b);
  });
}

// Exposition globale
window.pertSharedInfo = pertSharedInfo;
window.pertIsShared = pertIsShared;
window.pertSharedIsMine = pertSharedIsMine;
window.pertSharedIsCopy = pertSharedIsCopy;
window.pertIsLotNode = pertIsLotNode;
window.pertNodeLocked = pertNodeLocked;
window.pertStripCollab = pertStripCollab;
window.pertSharedLine = pertSharedLine;
window.pertSharedPublish = pertSharedPublish;
window.pertSharedUnpublish = pertSharedUnpublish;
window.pertSharedUnsubscribe = pertSharedUnsubscribe;
window.pertSharedRemoveCopy = pertSharedRemoveCopy;
window.pertSharedBeforeSave = pertSharedBeforeSave;
window.pertSharedCatalog = pertSharedCatalog;
window.pertSharedStartSubscribe = pertSharedStartSubscribe;
window.pertSharedStartRefresh = pertSharedStartRefresh;
window.pertSharedNewIdentity = pertSharedNewIdentity;
window.pertSharedRows = pertSharedRows;
window.pertSharedFillSynthesis = pertSharedFillSynthesis;
window.pertCollabBuildLockedPanel = pertCollabBuildLockedPanel;
window.pertSharedBuildPublishField = pertSharedBuildPublishField;
window.pertCollabNodeMenu = pertCollabNodeMenu;
window.pertCollabCompute = pertCollabCompute;
window.pertDrivingChain = pertDrivingChain;

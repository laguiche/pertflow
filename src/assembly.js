// ─── Planning maître : assemblage des lots (v0.30) ───────────────────────────────
//
// POURQUOI CE MODULE. Chaque rédacteur tient SON planning (un lot, un fichier, un
// propriétaire). Le pilote tient le planning MAÎTRE, qui assemble les lots en lecture :
// il désigne les fichiers des lots, voit ce qui a changé, décide de les intégrer.
// Personne n'écrit jamais dans le fichier d'un autre — l'écrasement est impossible par
// construction, sans verrou ni API de navigateur.
//
// Un planning devient un maître à sa première synchronisation (meta.assembly). Les
// nœuds venus d'un lot portent properties.lot = <lot_id du lot>. Les jalons partagés
// (src/shared.js) sont FUSIONNÉS par leur uid : le jalon publié par un lot et la copie
// d'un abonné ne font qu'un nœud, qui réunit les liens des deux côtés.
//
// QUATRE PRINCIPES, à ne pas défaire sans nouvel arbitrage :
//
//  1. MISE À JOUR PAR uid, PAS PAR REMPLACEMENT. À chaque synchronisation un nœud déjà
//     connu garde SA POSITION dans le maître ; seul son contenu est rafraîchi. Le
//     pilote agence donc son planning comme il l'entend, une fois pour toutes. Seuls
//     les nœuds NOUVEAUX sont placés — à côté d'un voisin déjà en place.
//
//  2. LE CONTENU D'UN LOT NE SE MODIFIE QUE DANS SON FICHIER. Plutôt que de bloquer
//     une à une les voies d'édition (panneau, Suppr, coller, liens, aligner, recolorer…
//     il y en aura toujours une d'oubliée), UNE garde compare la signature du contenu
//     des lots après chaque modification et le RÉTABLIT s'il a bougé. Par construction
//     elle couvre aussi les voies d'édition qui n'existent pas encore.
//     La position n'entre pas dans la signature : déplacer est libre.
//
//  3. ON CALCULE AVANT D'INTÉGRER. L'assemblage est d'abord fait sur un MODÈLE (hors
//     écran) : c'est lui qui donne l'impact (fin de projet, engagements manqués) et qui
//     détecte une BOUCLE ENTRE LOTS — chaque lot est sain seul, la boucle n'existe que
//     dans le maître, et un cycle rend tout le planning muet.
//
//  4. UN SEUL CHEMIN D'ÉCRITURE : pertAsmReconcile applique un modèle au graphe. La
//     synchronisation, le retrait d'un lot et la garde passent tous par lui.
//
// Rien de nouveau dans le moteur : un jalon partagé est une échéance dans le lot qui
// le produit, un jalon entrant chez l'abonné, un point de contrôle dans le maître — les
// trois lectures existent déjà (pertIsEntryMilestone, target_missed).
//
// Contrainte file:// : pur JS chargé en <script src>, aucune dépendance.

// ─── Outils ──────────────────────────────────────────────────────────────────────

function pertAsmClone(o) { return JSON.parse(JSON.stringify(o)); }

function pertAsmPair(p, dx, dy) {
  return [(+(p && p[0]) || 0) + (dx || 0), (+(p && p[1]) || 0) + (dy || 0)];
}

// Sérialisation à clés triées : deux objets de même contenu donnent la même chaîne,
// quel que soit l'ordre dans lequel leurs propriétés ont été posées.
function pertAsmStable(v) {
  if (v === null || v === undefined) return "null";
  if (typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(pertAsmStable).join(",") + "]";
  return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + pertAsmStable(v[k])).join(",") + "}";
}

// Un uid vient d'un fichier : on n'accepte que la forme produite par PertFlow (il sert
// de clé, y compris dans les clés de lien « a>b »).
function pertAsmUid(v) {
  return (typeof v === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(v)) ? v : "";
}

function pertAsmAnchorUid(lotId) { return "j-t0-" + lotId; }

function pertAsmEntry(assembly, lotId) {
  return ((assembly && assembly.lots) || []).find(l => l.lot_id === lotId) || null;
}

function pertAsmActive() {
  const a = (window.pertMeta || {}).assembly;
  return !!(a && Array.isArray(a.lots) && a.lots.length);
}

// ─── meta.assembly : lecture robuste et écriture ────────────────────────────────

function pertAsmSanitize(a) {
  if (!a || typeof a !== "object" || !Array.isArray(a.lots)) return null;
  const out = { lots: [], prev_forecast: {}, prev_synced_at: pertCollabText(a.prev_synced_at, 32),
                signature: pertCollabText(a.signature, 32) };
  const seen = new Set();
  const uids = list => (Array.isArray(list) ? list.map(pertAsmUid).filter(Boolean).slice(0, 5000) : []);
  a.lots.forEach(l => {
    if (!l || typeof l !== "object") return;
    const id = pertSanitizeLotId(l.lot_id);
    if (!id || seen.has(id)) return;
    seen.add(id);
    const copies = {};
    if (l.copies && typeof l.copies === "object") {
      Object.keys(l.copies).slice(0, 5000).forEach(u => {
        if (pertAsmUid(u) && pertCollabIso(l.copies[u])) copies[u] = l.copies[u];
      });
    }
    out.lots.push({
      lot_id: id,
      title: pertCollabText(l.title, 80) || "Lot sans titre",
      revision: pertSanitizeRevision(l.revision, []),
      fingerprint: pertCollabText(l.fingerprint, 32),
      saved_at: pertCollabText(l.saved_at, 32),
      saved_by: pertCollabText(l.saved_by, 60),
      comment: pertCollabText(l.comment, 200),
      synced_at: pertCollabText(l.synced_at, 32),
      t0: pertCollabIso(l.t0),
      unit: (l.unit === "j" || l.unit === "sem" || l.unit === "mois") ? l.unit : "",
      owned: uids(l.owned), shared: uids(l.shared),
      shared_links: (Array.isArray(l.shared_links) ? l.shared_links : [])
        .filter(k => typeof k === "string" && /^[A-Za-z0-9._-]{1,80}>[A-Za-z0-9._-]{1,80}$/.test(k)).slice(0, 5000),
      copies: copies,
      count: parseInt(l.count, 10) || 0
    });
  });
  if (a.prev_forecast && typeof a.prev_forecast === "object") {
    Object.keys(a.prev_forecast).slice(0, 5000).forEach(u => {
      if (pertAsmUid(u) && pertCollabIso(a.prev_forecast[u])) out.prev_forecast[u] = a.prev_forecast[u];
    });
  }
  return out;
}

// Ce qui part dans le fichier : l'assemblage + la signature du contenu des lots, qui
// permettra de reconnaître à l'ouverture un maître retouché par une version de
// PertFlow antérieure (elle ne connaît pas la garde). null si ce n'est pas un maître.
function pertAsmSerialize() {
  const a = (window.pertMeta || {}).assembly;
  if (!a || !Array.isArray(a.lots) || !a.lots.length) return null;
  const out = pertAsmClone(a);
  out.signature = pertHash(pertAsmLockedSignature());
  return out;
}

// ─── Modèle abstrait ─────────────────────────────────────────────────────────────
//
// model = { nodes: { uid: { type, props, pos, size } }, links: { "uidA>uidB": true } }
// C'est sur cette forme qu'on fusionne, qu'on calcule et qu'on compare : les id
// LiteGraph, renumérotés d'un fichier à l'autre, n'y figurent pas.

function pertAsmModelFromGraphData(gd) {
  const model = { nodes: {}, links: {}, noUid: 0, dupUid: 0 };
  const idToUid = {};
  ((gd && gd.nodes) || []).forEach(n => {
    if (!n || PERT_COLLAB_TYPES.indexOf(n.type) === -1) return;
    const uid = pertAsmUid(n.properties && n.properties.uid);
    if (!uid) { model.noUid++; return; }
    if (model.nodes[uid]) { model.dupUid++; return; }
    model.nodes[uid] = { type: n.type, props: pertAsmClone(n.properties),
                         pos: pertAsmPair(n.pos), size: pertAsmPair(n.size) };
    idToUid[n.id] = uid;
  });
  ((gd && gd.links) || []).forEach(l => {
    const e = pertCollabLinkEnds(l);
    if (!e) return;
    const a = idToUid[e.origin_id], b = idToUid[e.target_id];
    if (a && b && a !== b) model.links[a + ">" + b] = true;
  });
  return model;
}

function pertAsmModelFromLive() {
  return pertAsmModelFromGraphData(window.pertGraph ? window.pertGraph.serialize() : null);
}

function pertAsmLinkEnds(key) {
  const i = key.indexOf(">");
  return [key.slice(0, i), key.slice(i + 1)];
}

function pertAsmPropsShared(props) { return !!pertSharedSanitize(props && props.shared); }
function pertAsmPropsLot(props) { return pertSanitizeLotId(props && props.lot); }

// Un lien fait partie du contenu des lots s'il touche l'INTÉRIEUR d'un lot, ou s'il
// relie deux nœuds venus de lots. Un lien entre un jalon partagé et un nœud du pilote
// reste au pilote : le jalon partagé est précisément l'interface.
function pertAsmLinkLocked(pa, pb) {
  const la = !!pertAsmPropsLot(pa), lb = !!pertAsmPropsLot(pb);
  if (la && lb) return true;
  if (la && !pertAsmPropsShared(pa)) return true;
  if (lb && !pertAsmPropsShared(pb)) return true;
  return false;
}

// Calcul PERT d'un modèle (hors écran). Les uid servent d'identifiants.
function pertAsmCompute(model, meta) {
  const nodes = Object.keys(model.nodes).map(uid => ({
    id: uid, type: model.nodes[uid].type, properties: model.nodes[uid].props }));
  const links = Object.keys(model.links).map(k => {
    const e = pertAsmLinkEnds(k);
    return { origin_id: e[0], target_id: e[1] };
  }).filter(l => model.nodes[l.origin_id] && model.nodes[l.target_id]);
  return pertCollabCompute(nodes, links, meta);
}

// ─── Lecture d'un fichier de lot ────────────────────────────────────────────────

// Transforme un .pert de lot en modèle prêt à fusionner. Deux adaptations, toutes deux
// parce que le maître n'a pas forcément le même T0 que le lot :
//   - une cible de jalon en « T0 + X » devient une DATE (le décalage se compte depuis
//     le T0 du lot, il n'aurait pas le même sens dans le maître) ;
//   - le début d'un risque (décalage depuis T0) est mémorisé tel quel dans lot_start,
//     et recalé par pertAsmAnchors.
function pertAsmLotModel(data) {
  const out = { ok: false, reason: "", lot: null, nodes: {}, links: {}, owned: [], shared: [],
                shared_links: [], copies: {} };
  if (!data || !data.graph || !Array.isArray(data.graph.nodes)) {
    out.reason = "fichier .pert illisible";
    return out;
  }
  const meta = data.meta || {};
  const history = pertSanitizeHistory(meta.history);
  const last = history.length ? history[history.length - 1] : null;
  const lot = {
    lot_id: pertSanitizeLotId(meta.lot_id),
    title: pertCollabText(meta.title, 80) || "Lot sans titre",
    revision: pertSanitizeRevision(meta.revision, history),
    fingerprint: pertGraphFingerprint(data.graph),
    saved_at: last ? last.saved_at : "", saved_by: last ? last.saved_by : "",
    comment: last ? last.comment : "",
    t0: pertCollabIso(meta.t0),
    unit: (meta.unit === "sem" || meta.unit === "mois") ? meta.unit : "j",
    isMaster: !!(meta.assembly && Array.isArray(meta.assembly.lots) && meta.assembly.lots.length)
  };
  out.lot = lot;
  const raw = pertAsmModelFromGraphData(data.graph);
  out.noUid = raw.noUid;
  out.dupUid = raw.dupUid;

  Object.keys(raw.nodes).forEach(uid => {
    const n = raw.nodes[uid];
    const p = n.props;
    delete p.lot; delete p.lot_start; delete p.anchor; delete p.lot_due_offset;
    const s = n.type === "pert/milestone" ? pertSharedSanitize(p.shared) : null;
    if (s) p.shared = s; else delete p.shared;
    if (n.type === "pert/milestone") {
      p.deliverables = pertSanitizeDeliverables(p.deliverables);
      const probe = { type: "pert/milestone", properties: p };
      if (lot.t0 && pertMilestoneHasDue(probe) && pertMilestoneDueMode(probe) === "offset") {
        const iso = pertWithMeta(lot, () => pertDueISO(probe));
        // v0.32 : le décalage est gardé, la revue des engagements le saisit et
        // l'affiche en T0 + X (le T0 du lot), comme le lot l'a réglé.
        const off = pertMilestoneDueOffset(probe);
        if (iso) { p.due_mode = "date"; p.due_date = iso; if (off !== null && isFinite(off)) p.lot_due_offset = Math.round(off * 100) / 100; }
      }
      if (s) {
        out.shared.push(uid);
        if (s.owner === lot.lot_id) out.owned.push(uid);
        else {
          const iso = pertWithMeta(lot, () => pertDueISO(probe));
          if (iso) out.copies[uid] = iso;
        }
      }
    }
    if (n.type === "pert/risk") p.lot_start = parseFloat(p.start_offset) || 0;
    if (!s) p.lot = lot.lot_id;
    out.nodes[uid] = n;
  });
  Object.keys(raw.links).forEach(k => {
    out.links[k] = true;
    const e = pertAsmLinkEnds(k);
    if (out.shared.indexOf(e[0]) !== -1 && out.shared.indexOf(e[1]) !== -1) out.shared_links.push(k);
  });
  out.ok = true;
  return out;
}

// ─── Base : l'état du maître avant synchronisation ──────────────────────────────

function pertAsmBase() {
  const meta = window.pertMeta || {};
  return {
    model: pertAsmModelFromLive(),
    assembly: pertAsmSanitize(meta.assembly) || { lots: [], prev_forecast: {}, prev_synced_at: "", signature: "" },
    meta: { lot_id: pertSanitizeLotId(meta.lot_id), t0: meta.t0 || "", unit: meta.unit || "j",
            title: meta.title || "" }
  };
}

function pertAsmHasPertNodes(model) {
  return Object.keys(model.nodes).some(u => PERT_TYPES.indexOf(model.nodes[u].type) !== -1);
}

// ─── Contrôle des fichiers désignés ─────────────────────────────────────────────
//
// Chaque fichier reçoit un statut. Un refus est toujours MOTIVÉ : c'est une réponse,
// et le pilote doit pouvoir dire à l'auteur du lot quoi faire.
//   nouveau | maj | identique | divergent | refuse
function pertAsmInspect(files, base) {
  const items = files.map(f => {
    const lm = pertAsmLotModel(f.data);
    return { name: f.name, lm: lm, lot: lm.lot, status: "", reason: "", warn: "" };
  });
  const refuse = (it, why) => { it.status = "refuse"; it.reason = why; };

  // L'unité de référence : celle du maître s'il a déjà du contenu, sinon celle du
  // premier lot lisible (un maître vide adopte l'unité de ses lots).
  let unit = base.meta.unit;
  const adopt = !pertAsmHasPertNodes(base.model) && !base.assembly.lots.length;
  if (adopt) {
    const first = items.find(it => it.lm.ok && it.lot.lot_id);
    if (first) unit = first.lot.unit;
  }

  const bestRev = {};
  items.forEach(it => {
    if (it.lm.ok && it.lot.lot_id) {
      bestRev[it.lot.lot_id] = Math.max(bestRev[it.lot.lot_id] || 0, it.lot.revision);
    }
  });
  const taken = new Set();
  items.forEach(it => {
    const lm = it.lm, lot = it.lot;
    if (!lm.ok) return refuse(it, lm.reason);
    if (!lot.lot_id || !lot.revision) {
      return refuse(it, "jamais sauvegardé avec le suivi de révision : son auteur doit "
        + "l'enregistrer une fois avec cette version de PertFlow");
    }
    if (lot.lot_id === base.meta.lot_id) return refuse(it, "c'est le planning maître lui-même");
    if (lot.isMaster) {
      return refuse(it, "c'est un planning maître : un maître n'est pas le lot d'un autre maître");
    }
    if (lm.noUid || lm.dupUid) {
      return refuse(it, "identifiants de nœuds manquants ou en double : son auteur doit le "
        + "réenregistrer avec cette version de PertFlow");
    }
    if (lot.unit !== unit) {
      return refuse(it, "unité « " + pertUnitLabel(lot.unit) + " » alors que le maître est en « "
        + pertUnitLabel(unit) + " » : les durées ne seraient pas comparables");
    }
    if (lot.revision < bestRev[lot.lot_id] || taken.has(lot.lot_id)) {
      return refuse(it, "une autre révision du même lot figure dans la sélection");
    }
    taken.add(lot.lot_id);

    // Identité dupliquée : des nœuds non partagés portent l'uid de nœuds d'un AUTRE lot
    // (ou du pilote) — c'est le signe d'un fichier recopié pour démarrer un nouveau lot.
    let clash = 0, clashWith = "";
    Object.keys(lm.nodes).forEach(uid => {
      const mine = lm.nodes[uid], other = base.model.nodes[uid];
      if (!other || mine.props.shared) return;
      const otherLot = pertAsmPropsLot(other.props);
      if (otherLot !== lot.lot_id) {
        clash++;
        clashWith = otherLot ? ((pertAsmEntry(base.assembly, otherLot) || {}).title || "un autre lot")
                             : "vos propres nœuds";
      }
    });
    if (clash) {
      return refuse(it, clash + " nœud(s) portent les mêmes identifiants que " + clashWith
        + " : ce fichier est une copie. Son auteur doit utiliser « Partage ▾ → Nouveau lot à "
        + "partir de ce planning »");
    }

    const entry = pertAsmEntry(base.assembly, lot.lot_id);
    it.entry = entry;
    if (!entry) { it.status = "nouveau"; return; }
    if (lot.revision < entry.revision) {
      return refuse(it, "révision " + lot.revision + " antérieure à celle déjà intégrée (rév. "
        + entry.revision + ") : ce n'est pas le bon fichier");
    }
    if (lot.revision === entry.revision) {
      if (lot.fingerprint === entry.fingerprint) { it.status = "identique"; return; }
      it.status = "divergent";
      it.warn = "même numéro de révision que celle intégrée, mais contenu différent : deux "
        + "personnes ont sans doute modifié ce lot chacune de leur côté";
      return;
    }
    it.status = "maj";
  });
  // Même contrôle entre fichiers de la sélection (deux NOUVEAUX lots copiés l'un de l'autre).
  const owner = {};
  items.forEach(it => {
    if (it.status === "refuse" || !it.lm.ok) return;
    let clash = 0, withTitle = "";
    Object.keys(it.lm.nodes).forEach(uid => {
      if (it.lm.nodes[uid].props.shared) return;
      if (owner[uid] && owner[uid] !== it.lot.lot_id) { clash++; withTitle = owner[uid]; }
    });
    if (clash) {
      const o = items.find(x => x.lot && x.lot.lot_id === withTitle);
      refuse(it, clash + " nœud(s) portent les mêmes identifiants que « " + (o ? o.lot.title : "un autre lot")
        + " » : l'un des deux fichiers est une copie de l'autre");
      return;
    }
    Object.keys(it.lm.nodes).forEach(uid => {
      if (!it.lm.nodes[uid].props.shared) owner[uid] = it.lot.lot_id;
    });
  });
  return { items: items, unit: unit };
}

// ─── Ce qui change dans un lot ──────────────────────────────────────────────────

const PERT_ASM_FIELDS = {
  label: "libellé", duration: "durée", anticipated: "anticipation", group: "groupe",
  responsible: "responsable", macro_task: "macro-tâche", notes: "notes", progress: "avancement", etp: "charge",
  charge_mode: "charge", charge_hours: "charge", due_date: "cible", due_mode: "cible",
  due_offset: "cible", tag: "type", deliverables: "livrables", text: "texte",
  covers: "tâches couvertes", lot_start: "début"
};
// Recalé par le maître (repère T0) ou purement technique : jamais une « modification ».
const PERT_ASM_FIELDS_IGNORED = ["uid", "lot", "start_offset", "anchor", "shared", "lot_due_offset"];

function pertAsmDueText(props) {
  const probe = { type: "pert/milestone", properties: props };
  if (!pertMilestoneHasDue(probe)) return "aucune";
  if (pertMilestoneDueMode(probe) === "date") return pertIsoToLabel(props.due_date);
  return "T0" + (props.due_offset < 0 ? "−" : "+") + Math.abs(props.due_offset);
}

function pertAsmFieldChanges(type, oldP, newP) {
  const names = [];
  let detail = "";
  Object.keys(newP).forEach(k => {
    if (PERT_ASM_FIELDS_IGNORED.indexOf(k) !== -1) return;
    if (pertAsmStable(oldP[k]) === pertAsmStable(newP[k])) return;
    const name = PERT_ASM_FIELDS[k] || "mise en forme";
    if (names.indexOf(name) === -1) names.push(name);
  });
  if (names.indexOf("durée") !== -1) detail = "durée " + (oldP.duration || 0) + " → " + (newP.duration || 0);
  if (names.indexOf("cible") !== -1) detail = "cible " + pertAsmDueText(oldP) + " → " + pertAsmDueText(newP);
  return { names: names, detail: detail };
}

// Différences entre le lot tel qu'il est dans le maître et le fichier désigné.
function pertAsmDiff(base, lm) {
  const X = lm.lot.lot_id;
  const d = { added: [], removed: [], modified: [], linksAdded: 0, linksRemoved: 0, shared: [] };
  const nameOf = n => (n.props.label || n.props.text || "(sans nom)");
  const oldUids = Object.keys(base.model.nodes).filter(u => {
    const p = base.model.nodes[u].props;
    return pertAsmPropsLot(p) === X && !p.shared && !p.anchor;
  });
  const oldSet = new Set(oldUids);
  Object.keys(lm.nodes).forEach(uid => {
    const n = lm.nodes[uid];
    if (n.props.shared) return;
    if (!oldSet.has(uid)) { d.added.push({ uid: uid, type: n.type, label: nameOf(n) }); return; }
    const ch = pertAsmFieldChanges(n.type, base.model.nodes[uid].props, n.props);
    if (ch.names.length) d.modified.push({ uid: uid, type: n.type, label: nameOf(n), fields: ch.names, detail: ch.detail });
  });
  oldUids.forEach(uid => {
    if (!lm.nodes[uid] || lm.nodes[uid].props.shared) {
      d.removed.push({ uid: uid, type: base.model.nodes[uid].type, label: nameOf(base.model.nodes[uid]) });
    }
  });
  // Liens : ceux qui touchaient l'intérieur du lot, contre ceux du fichier.
  const anchor = pertAsmAnchorUid(X);
  Object.keys(base.model.links).forEach(k => {
    const e = pertAsmLinkEnds(k);
    if (e[0] === anchor || e[1] === anchor) return;
    if ((oldSet.has(e[0]) || oldSet.has(e[1])) && !lm.links[k]) d.linksRemoved++;
  });
  Object.keys(lm.links).forEach(k => { if (!base.model.links[k]) d.linksAdded++; });
  // Jalons que ce lot PUBLIE : un engagement qui bouge est le fait marquant d'une revue.
  const entry = pertAsmEntry(base.assembly, X);
  lm.owned.forEach(uid => {
    const n = lm.nodes[uid], old = base.model.nodes[uid];
    const wasOwned = !!entry && entry.owned.indexOf(uid) !== -1;
    if (!old || !wasOwned) { d.shared.push({ uid: uid, label: nameOf(n), kind: "publie", text: "nouveau jalon publié (engagement " + pertAsmDueText(n.props) + ")" }); return; }
    const a = pertAsmDueText(old.props), b = pertAsmDueText(n.props);
    if (a !== b) {
      // v0.32 : un engagement qui bouge doit venir d'une décision de revue.
      const dec = window.pertReviewDecided ? pertReviewDecided((window.pertMeta || {}).review)[uid] : null;
      const iso = pertMilestoneDueMode({ properties: n.props }) === "date" ? pertCollabIso(n.props.due_date) : "";
      const offOk = !!dec && dec.offset !== null && dec.offset !== undefined && n.props.lot_due_offset === dec.offset;
      d.shared.push({ uid: uid, label: nameOf(n), kind: "engagement", text: "engagement " + a + " → " + b
        + (dec && (iso === dec.due || offOk) ? " (décision de la " + pertReviewLabel(dec) + ")" : " — modifié hors revue") });
    }
    else if ((old.props.label || "") !== (n.props.label || "")) {
      d.shared.push({ uid: uid, label: nameOf(n), kind: "libelle", text: "renommé (était « " + (old.props.label || "") + " »)" });
    }
  });
  if (entry) entry.owned.forEach(uid => {
    if (lm.owned.indexOf(uid) === -1 && base.model.nodes[uid]) {
      d.shared.push({ uid: uid, label: nameOf(base.model.nodes[uid]), kind: "retire", text: "n'est plus publié par ce lot" });
    }
  });
  d.count = d.added.length + d.removed.length + d.modified.length + d.linksAdded + d.linksRemoved + d.shared.length;
  return d;
}

// ─── Fusion ──────────────────────────────────────────────────────────────────────

// Retire du modèle le contenu propre d'un lot (pas ses jalons partagés, qui peuvent
// être portés par d'autres) et rend les positions qu'occupaient ses nœuds.
function pertAsmStripLot(model, assembly, X) {
  const kept = {};
  const gone = new Set();
  Object.keys(model.nodes).forEach(uid => {
    const n = model.nodes[uid];
    if (pertAsmPropsLot(n.props) === X && !n.props.shared) {
      kept[uid] = { pos: n.pos, size: n.size };
      gone.add(uid);
      delete model.nodes[uid];
    }
  });
  const entry = pertAsmEntry(assembly, X);
  // Liens entre deux jalons partagés apportés par ce lot : retirés sauf si un autre
  // lot les porte aussi.
  const others = new Set();
  assembly.lots.forEach(l => { if (l.lot_id !== X) l.shared_links.forEach(k => others.add(k)); });
  const mineShared = new Set(entry ? entry.shared_links : []);
  Object.keys(model.links).forEach(k => {
    const e = pertAsmLinkEnds(k);
    if (gone.has(e[0]) || gone.has(e[1])) delete model.links[k];
    else if (mineShared.has(k) && !others.has(k)) delete model.links[k];
  });
  return kept;
}

// Jalons partagés venus de lots que plus aucun lot ne porte : ils disparaissent.
function pertAsmCollectOrphans(model, assembly) {
  const carried = new Set();
  assembly.lots.forEach(l => l.shared.forEach(u => carried.add(u)));
  Object.keys(model.nodes).forEach(uid => {
    const p = model.nodes[uid].props;
    if (p.shared && pertAsmPropsLot(p) && !carried.has(uid)) {
      delete model.nodes[uid];
      Object.keys(model.links).forEach(k => {
        const e = pertAsmLinkEnds(k);
        if (e[0] === uid || e[1] === uid) delete model.links[k];
      });
    }
  });
}

// Jalon d'ancrage et recalage des risques, pour chaque lot dont le T0 n'est pas celui
// du maître. Sans ancrage, les tâches sans prédécesseur d'un lot partiraient au T0 du
// MAÎTRE : on réutilise la règle du jalon entrant (comme l'import par concaténation)
// plutôt que d'étendre le modèle. Rejouable à volonté (T0 du maître modifié).
function pertAsmAnchors(model, assembly, masterMeta) {
  const hasPred = {};
  Object.keys(model.links).forEach(k => { hasPred[pertAsmLinkEnds(k)[1]] = true; });
  assembly.lots.forEach(entry => {
    const X = entry.lot_id, aUid = pertAsmAnchorUid(X);
    const old = model.nodes[aUid];
    delete model.nodes[aUid];
    Object.keys(model.links).forEach(k => { if (pertAsmLinkEnds(k)[0] === aUid) delete model.links[k]; });
    const differs = !!entry.t0 && !!masterMeta.t0 && entry.t0 !== masterMeta.t0;

    // Risques : leur début est un décalage depuis le T0 du LOT.
    let shift = 0;
    if (differs) {
      const off = pertWithMeta(masterMeta, () => pertDateToOffset(entry.t0));
      shift = off === null ? 0 : Math.round(off * 100) / 100;
    }
    Object.keys(model.nodes).forEach(uid => {
      const n = model.nodes[uid];
      if (n.type === "pert/risk" && pertAsmPropsLot(n.props) === X && n.props.lot_start !== undefined) {
        n.props.start_offset = Math.round(((parseFloat(n.props.lot_start) || 0) + shift) * 100) / 100;
      }
    });
    if (!differs) return;

    const roots = Object.keys(model.nodes).filter(uid => {
      const n = model.nodes[uid];
      if (pertAsmPropsLot(n.props) !== X || n.props.shared || hasPred[uid]) return false;
      if (n.type === "pert/activity") return n.props.anticipated !== true;
      // Un jalon daté sans prédécesseur est déjà un jalon entrant : le brancher lui
      // ferait perdre ce statut (cf. pertAnchorRoots).
      return n.type === "pert/milestone" && !pertMilestoneHasDue({ type: n.type, properties: n.props });
    });
    if (!roots.length) return;
    let minX = Infinity, sumY = 0;
    roots.forEach(u => { minX = Math.min(minX, model.nodes[u].pos[0]); sumY += model.nodes[u].pos[1]; });
    model.nodes[aUid] = {
      type: "pert/milestone",
      props: { uid: aUid, label: "T0 " + entry.title, due_mode: "date", due_date: entry.t0,
               due_offset: null, tag: "", deliverables: [], lot: X, anchor: true,
               notes: "Jalon d'ancrage généré par la synchronisation : ce lot démarre à son propre T0." },
      pos: old ? old.pos : [minX - 260, Math.round(sumY / roots.length)],
      size: old ? old.size : [180, 70]
    };
    roots.forEach(u => { model.links[aUid + ">" + u] = true; });
  });
}

// Position des nœuds NOUVEAUX d'un lot. Un nœud déjà connu n'est jamais déplacé
// (principe 1). Un nouveau se pose relativement à un voisin déjà en place, en gardant
// l'écart qu'ils ont dans le fichier du lot ; un lot entièrement nouveau arrive en
// bloc, avec son propre agencement, sous ce qui existe.
function pertAsmPlace(model, lm, known, cursor) {
  const todo = Object.keys(lm.nodes).filter(u => model.nodes[u] && !known[u]);
  if (!todo.length) return;
  const refs = Object.keys(lm.nodes).filter(u => model.nodes[u] && known[u]);
  const filePos = u => lm.nodes[u].pos;
  // Un lot dont AUCUN nœud propre n'est encore en place est un lot nouveau : il arrive
  // en bloc. Se caler sur un jalon partagé déjà présent (apporté par un autre lot) le
  // poserait par-dessus ce lot-là.
  if (!refs.some(u => !lm.nodes[u].props.shared)) {
    let minX = Infinity, minY = Infinity, maxY = -Infinity;
    todo.forEach(u => {
      minX = Math.min(minX, filePos(u)[0]); minY = Math.min(minY, filePos(u)[1]);
      maxY = Math.max(maxY, filePos(u)[1] + (lm.nodes[u].size[1] || 80));
    });
    todo.forEach(u => {
      model.nodes[u].pos = [filePos(u)[0] - minX + cursor.x, filePos(u)[1] - minY + cursor.y];
      known[u] = true;
    });
    cursor.y += (maxY - minY) + 160;
    return;
  }
  const near = {};
  Object.keys(lm.links).forEach(k => {
    const e = pertAsmLinkEnds(k);
    (near[e[0]] = near[e[0]] || []).push(e[1]);
    (near[e[1]] = near[e[1]] || []).push(e[0]);
  });
  const queue = refs.slice();
  const pending = new Set(todo);
  while (queue.length) {
    const r = queue.shift();
    (near[r] || []).forEach(u => {
      if (!pending.has(u)) return;
      model.nodes[u].pos = [model.nodes[r].pos[0] + filePos(u)[0] - filePos(r)[0],
                            model.nodes[r].pos[1] + filePos(u)[1] - filePos(r)[1]];
      pending.delete(u);
      known[u] = true;
      queue.push(u);
    });
  }
  if (!pending.size) return;
  // Nœuds nouveaux sans lien avec le reste du lot : décalage moyen du lot.
  let dx = 0, dy = 0;
  refs.forEach(r => { dx += model.nodes[r].pos[0] - filePos(r)[0]; dy += model.nodes[r].pos[1] - filePos(r)[1]; });
  dx /= refs.length; dy /= refs.length;
  pending.forEach(u => {
    model.nodes[u].pos = [Math.round(filePos(u)[0] + dx), Math.round(filePos(u)[1] + dy)];
    known[u] = true;
  });
}

// Fusionne des lots dans la base. `removeIds` : lots à retirer du maître.
// Ne touche ni à l'écran ni à `base` : rend { model, assembly, meta }.
function pertAsmMerge(base, lotModels, removeIds) {
  const model = { nodes: pertAsmClone(base.model.nodes), links: pertAsmClone(base.model.links) };
  const assembly = pertAsmClone(base.assembly);
  const meta = { lot_id: base.meta.lot_id, t0: base.meta.t0, unit: base.meta.unit, title: base.meta.title };
  const masterId = meta.lot_id;

  if (!pertAsmHasPertNodes(model) && !assembly.lots.length && lotModels.length) meta.unit = lotModels[0].lot.unit;
  if (!meta.t0) {
    // Un maître sans T0 adopte le plus précoce de ses lots.
    const t0s = lotModels.map(lm => lm.lot.t0).concat(assembly.lots.map(l => l.t0)).filter(Boolean).sort();
    if (t0s.length) meta.t0 = t0s[0];
  }

  // Où poser un lot entièrement nouveau : sous tout ce qui existe.
  const cursor = { x: 60, y: 60 };
  const all = Object.keys(model.nodes);
  if (all.length) {
    let minX = Infinity, maxY = -Infinity;
    all.forEach(u => {
      minX = Math.min(minX, model.nodes[u].pos[0]);
      maxY = Math.max(maxY, model.nodes[u].pos[1] + (model.nodes[u].size[1] || 80));
    });
    cursor.x = minX; cursor.y = maxY + 160;
  }

  (removeIds || []).forEach(X => {
    pertAsmStripLot(model, assembly, X);
    assembly.lots = assembly.lots.filter(l => l.lot_id !== X);
  });

  lotModels.forEach(lm => {
    const X = lm.lot.lot_id;
    const kept = pertAsmStripLot(model, assembly, X);
    const known = {};
    Object.keys(lm.nodes).forEach(uid => {
      const src = lm.nodes[uid];
      const s = src.props.shared;
      const cur = model.nodes[uid];
      if (!s) {
        if (cur) return;                              // identité dupliquée (déjà refusée en amont)
        model.nodes[uid] = { type: src.type, props: pertAsmClone(src.props),
                             pos: kept[uid] ? kept[uid].pos : src.pos,
                             size: kept[uid] ? kept[uid].size : src.size };
        if (kept[uid]) known[uid] = true;
        return;
      }
      // ── Jalon partagé : fusion par uid ──
      if (cur) known[uid] = true;
      if (s.owner === X) {
        // Le fichier du propriétaire fait foi.
        const props = pertAsmClone(src.props);
        props.lot = X;
        model.nodes[uid] = { type: src.type, props: props, pos: cur ? cur.pos : src.pos, size: cur ? cur.size : src.size };
      } else if (s.owner === masterId && masterId) {
        // Jalon du pilote : son nœud fait foi. S'il l'a supprimé alors qu'un lot y est
        // encore abonné, il réapparaît (à lui de le dépublier proprement).
        if (!cur) {
          const props = pertAsmClone(src.props);
          props.shared = { owner: masterId, owner_title: meta.title };
          model.nodes[uid] = { type: src.type, props: props, pos: src.pos, size: src.size };
        }
      } else {
        const ownerEntry = pertAsmEntry(assembly, s.owner);
        const authoritative = !!ownerEntry && ownerEntry.owned.indexOf(uid) !== -1;
        if (!cur || !authoritative) {
          // Le propriétaire n'est pas (encore) synchronisé : la copie tient lieu de jalon.
          const props = pertAsmClone(src.props);
          props.lot = s.owner;
          model.nodes[uid] = { type: src.type, props: props, pos: cur ? cur.pos : src.pos, size: cur ? cur.size : src.size };
        }
      }
    });
    Object.keys(lm.links).forEach(k => {
      const e = pertAsmLinkEnds(k);
      if (model.nodes[e[0]] && model.nodes[e[1]]) model.links[k] = true;
    });
    const entry = {
      lot_id: X, title: lm.lot.title, revision: lm.lot.revision, fingerprint: lm.lot.fingerprint,
      saved_at: lm.lot.saved_at, saved_by: lm.lot.saved_by, comment: lm.lot.comment,
      synced_at: pertLocalStamp(new Date()), t0: lm.lot.t0, unit: lm.lot.unit,
      owned: lm.owned.slice(), shared: lm.shared.slice(), shared_links: lm.shared_links.slice(),
      copies: pertAsmClone(lm.copies),
      count: Object.keys(lm.nodes).filter(u => !lm.nodes[u].props.shared).length
    };
    const i = assembly.lots.findIndex(l => l.lot_id === X);
    if (i === -1) assembly.lots.push(entry); else assembly.lots[i] = entry;
    pertAsmPlace(model, lm, known, cursor);
  });

  pertAsmCollectOrphans(model, assembly);
  pertAsmAnchors(model, assembly, meta);
  return { model: model, assembly: assembly, meta: meta };
}

// ─── Boucle entre lots ──────────────────────────────────────────────────────────

// Rend une boucle du modèle sous forme de liste d'uid (vide s'il n'y en a pas).
function pertAsmFindCycle(model) {
  const succ = {};
  Object.keys(model.links).forEach(k => {
    const e = pertAsmLinkEnds(k);
    if (model.nodes[e[0]] && model.nodes[e[1]]) (succ[e[0]] = succ[e[0]] || []).push(e[1]);
  });
  const state = {};            // 1 = en cours, 2 = clos
  let found = [];
  const stack = [];
  const visit = (u) => {
    if (found.length) return;
    state[u] = 1; stack.push(u);
    (succ[u] || []).forEach(v => {
      if (found.length) return;
      if (state[v] === 1) found = stack.slice(stack.indexOf(v)).concat([v]);
      else if (!state[v]) visit(v);
    });
    stack.pop(); state[u] = 2;
  };
  Object.keys(model.nodes).forEach(u => { if (!state[u] && !found.length) visit(u); });
  return found;
}

// ─── Aperçu : l'impact d'une synchronisation, AVANT de l'appliquer ──────────────

function pertAsmLotTitleIn(assembly, meta, lotId) {
  if (!lotId) return meta.title || "pilote";
  const e = pertAsmEntry(assembly, lotId);
  return e ? e.title : "lot non synchronisé";
}

// Constats qui ne dépendent que de l'assemblage (rejoués dans l'onglet « Lots »).
function pertAsmAnomalies(model, assembly, meta, calc) {
  const out = [];
  const label = uid => (model.nodes[uid] ? (model.nodes[uid].props.label || "(sans nom)") : uid);
  // v0.32 : un engagement ne change qu'en revue. L'engagement ATTENDU d'une copie est
  // donc la dernière décision de revue s'il y en a une, sinon celui du propriétaire.
  const decided = window.pertReviewDecided ? pertReviewDecided((window.pertMeta || {}).review) : {};
  const dueOf = uid => (calc && calc.byId[uid]) ? calc.byId[uid].dueISO : "";
  assembly.lots.forEach(entry => {
    Object.keys(entry.copies).forEach(uid => {
      const n = model.nodes[uid];
      if (!n) return;
      const d = decided[uid];
      const due = d ? d.due : dueOf(uid);
      if (due && due !== entry.copies[uid]) {
        out.push({ kind: "perime", uid: uid, lot: entry.lot_id,
          text: "« " + entry.title + " » planifie « " + label(uid) + " » au " + pertIsoToLabel(entry.copies[uid])
            + (d ? ", la " + pertReviewLabel(d) + " l'a fixé au " + pertIsoToLabel(due) + " : revue à appliquer dans ce lot"
                 : ", son propriétaire annonce le " + pertIsoToLabel(due) + " : écart à trancher en revue") });
      }
    });
  });
  if (window.pertReviewAnomalies) {
    pertReviewAnomalies(model, assembly, window.pertMeta || {}, dueOf).forEach(a => out.push(a));
  }
  Object.keys(model.nodes).forEach(uid => {
    const p = model.nodes[uid].props;
    const s = pertSharedSanitize(p.shared);
    if (!s || !pertAsmPropsLot(p)) return;
    const ownerEntry = pertAsmEntry(assembly, s.owner);
    if (!ownerEntry) {
      out.push({ kind: "inconnu", uid: uid,
        text: "« " + label(uid) + " » : le lot propriétaire (« " + (s.owner_title || "inconnu")
          + " ») n'est pas synchronisé — sa date est celle de l'engagement, rien ne la calcule" });
    } else if (ownerEntry.owned.indexOf(uid) === -1) {
      out.push({ kind: "orphelin", uid: uid,
        text: "« " + label(uid) + " » n'est plus publié par « " + ownerEntry.title
          + " », mais d'autres lots y sont encore abonnés" });
    }
  });
  return out;
}

// items : lots retenus (cochés). Rend l'assemblage hypothétique et ce qu'il change.
function pertAsmPreview(base, lotModels, removeIds) {
  const merged = pertAsmMerge(base, lotModels, removeIds);
  const before = pertAsmCompute(base.model, base.meta);
  const after = pertAsmCompute(merged.model, merged.meta);
  const out = { merged: merged, ok: after.ok, cycle: [], shared: [], anomalies: [],
                endBefore: before.ok ? before.projectEndISO : "", endAfter: after.ok ? after.projectEndISO : "",
                missedBefore: 0, missedAfter: 0 };
  if (!after.ok && after.error === "cycle") {
    out.cycle = pertAsmFindCycle(merged.model).map(uid => {
      const n = merged.model.nodes[uid];
      return { uid: uid, label: n.props.label || "(sans nom)",
               lot: pertAsmLotTitleIn(merged.assembly, merged.meta, pertAsmPropsLot(n.props)) };
    });
    return out;
  }
  Object.keys(merged.model.nodes).forEach(uid => {
    const n = merged.model.nodes[uid];
    if (!pertAsmPropsShared(n.props)) return;
    const a = after.byId[uid] || {}, b = (before.ok && before.byId[uid]) || null;
    const fedAfter = (after.preds[uid] || []).length > 0;
    const fedBefore = !!b && (before.preds[uid] || []).length > 0;
    const row = {
      uid: uid, label: n.props.label || "(sans nom)",
      owner: pertAsmLotTitleIn(merged.assembly, merged.meta, pertAsmPropsLot(n.props)),
      dueISO: a.dueISO || "", isNew: !b,
      efBefore: fedBefore ? b.efISO : "", efAfter: fedAfter ? a.efISO : "",
      missedBefore: fedBefore && !!b.target_missed, missedAfter: fedAfter && !!a.target_missed,
      fed: fedAfter
    };
    if (row.missedBefore) out.missedBefore++;
    if (row.missedAfter) out.missedAfter++;
    out.shared.push(row);
  });
  out.shared.sort((x, y) => (x.dueISO || "9999").localeCompare(y.dueISO || "9999") || x.label.localeCompare(y.label, "fr"));
  out.anomalies = pertAsmAnomalies(merged.model, merged.assembly, merged.meta, after);
  return out;
}

// ─── Application d'un modèle au graphe (seul chemin d'écriture) ─────────────────

const pertAsm = {
  sig: "",          // signature du contenu des lots au dernier état légitime
  model: null,      // modèle complet de ce même état (ce que la garde rétablit)
  busy: false,      // true pendant une réconciliation : la garde se tait
  timer: null,
  tampered: false   // maître ouvert avec un contenu de lots retouché hors de PertFlow
};

// Signature du contenu des lots dans le graphe à l'écran : nœuds marqués d'un lot
// (type + propriétés, PAS la position) et liens verrouillés.
function pertAsmLockedSignature() {
  const g = window.pertGraph;
  if (!g || !g._nodes) return "";
  const parts = [];
  const byId = {};
  g._nodes.forEach(n => {
    byId[n.id] = n;
    if (!pertIsLotNode(n)) return;
    parts.push("N" + (n.properties.uid || "") + "|" + n.type + "|" + pertAsmStable(n.properties));
  });
  for (const id in g.links) {
    const l = g.links[id];
    if (!l) continue;
    const a = byId[l.origin_id], b = byId[l.target_id];
    if (!a || !b || !a.properties || !b.properties) continue;
    if (pertAsmLinkLocked(a.properties, b.properties)) {
      parts.push("L" + (a.properties.uid || "") + ">" + (b.properties.uid || ""));
    }
  }
  // Dédoublonnage : deux liens entre les mêmes nœuds valent un lien (cf. pertBuildAdjacency).
  return Array.from(new Set(parts)).sort().join("\n");
}

// Le dernier état légitime devient celui à l'écran.
function pertAsmRebase() {
  pertAsm.sig = pertAsmActive() ? pertAsmLockedSignature() : "";
  pertAsm.model = pertAsmActive() ? pertAsmModelFromLive() : null;
}

// Applique `target` au graphe. Les nœuds du pilote ne sont JAMAIS touchés ; ceux des
// lots sont créés, mis à jour ou retirés pour coller au modèle. En mode garde, on ne
// recrée que les liens verrouillés (les autres appartiennent au pilote).
function pertAsmReconcile(target, opts) {
  opts = opts || {};
  const graph = window.pertGraph;
  if (!graph) return;
  const handlers = { a: graph.onNodeAdded, r: graph.onNodeRemoved, c: graph.onConnectionChange };
  const wasBusy = pertAsm.busy;
  pertAsm.busy = true;
  // Les écouteurs du graphe déclenchent un recalcul complet à CHAQUE nœud ajouté :
  // on les suspend le temps de l'opération et on recalcule une fois à la fin.
  graph.onNodeAdded = graph.onNodeRemoved = graph.onConnectionChange = null;
  if (window.pertCanvas && pertCanvas.deselectAllNodes) pertCanvas.deselectAllNodes();
  try {
    const live = {};
    graph._nodes.slice().forEach(n => {
      const u = n.properties && n.properties.uid;
      if (!u) return;
      // Nœud de lot inconnu du modèle (lot retiré, tâche supprimée dans le lot…).
      if (pertIsLotNode(n) && !target.nodes[u]) { graph.remove(n); return; }
      if (!live[u]) live[u] = n;
    });
    Object.keys(target.nodes).forEach(u => {
      const t = target.nodes[u];
      let n = live[u];
      const managed = !!pertAsmPropsLot(t.props) || (n && pertIsLotNode(n));
      if (n && !managed) return;
      if (n && n.type !== t.type) { graph.remove(n); n = null; }
      if (!n) {
        n = LiteGraph.createNode(t.type);
        if (!n) return;                               // type inconnu : ignoré (règle C-01)
        n.properties = Object.assign(n.properties, pertAsmClone(t.props));
        n.pos = [t.pos[0], t.pos[1]];
        if ((t.type === "pert/label" || t.type === "pert/risk") && t.size[0] > 0) n.size = [t.size[0], t.size[1]];
        if (n.onConfigure) n.onConfigure();
        if (t.type === "pert/activity") n.color = n.properties.color;
        if (n.updateSize) n.updateSize();
        graph.add(n);
        live[u] = n;
      } else if (pertAsmStable(n.properties) !== pertAsmStable(t.props)) {
        n.properties = pertAsmClone(t.props);
        if (n.onConfigure) n.onConfigure();
        if (t.type === "pert/activity") n.color = n.properties.color;
        if (n.updateSize) n.updateSize();
      }
    });
    // Liens
    const byId = {};
    graph._nodes.forEach(n => { byId[n.id] = n; });
    const have = {};
    Object.keys(graph.links).forEach(id => {
      const l = graph.links[id];
      if (!l) return;
      const a = byId[l.origin_id], b = byId[l.target_id];
      if (!a || !b || !a.properties || !b.properties) return;
      const key = (a.properties.uid || "") + ">" + (b.properties.uid || "");
      if (pertAsmLinkLocked(a.properties, b.properties) && !target.links[key]) { graph.removeLink(l.id); return; }
      have[key] = true;
    });
    Object.keys(target.links).forEach(key => {
      if (have[key]) return;
      const e = pertAsmLinkEnds(key);
      const a = live[e[0]], b = live[e[1]];
      if (!a || !b || !a.outputs || !b.inputs) return;
      if (opts.guard && !pertAsmLinkLocked(a.properties, b.properties)) return;
      a.connect(0, b, freeInputSlot(b));
    });
  } finally {
    graph.onNodeAdded = handlers.a;
    graph.onNodeRemoved = handlers.r;
    graph.onConnectionChange = handlers.c;
    pertAsm.busy = wasBusy;
  }
  graph._nodes.forEach(n => { if (n.updateSize) n.updateSize(); });
  pertRecalc();
  if (window.pertCanvas) pertCanvas.setDirty(true, true);
}

// ─── La garde ────────────────────────────────────────────────────────────────────

function pertAsmGuardCheck() {
  pertAsm.timer = null;
  if (pertAsm.busy || !pertAsmActive()) return;
  if (!pertAsm.model) { pertAsmRebase(); return; }
  const sig = pertAsmLockedSignature();
  if (sig === pertAsm.sig) {
    // Rien de verrouillé n'a bougé : on suit les positions et les nœuds du pilote.
    pertAsm.model = pertAsmModelFromLive();
    return;
  }
  pertAsmReconcile(pertAsm.model, { guard: true });
  pertAsmRebase();
  if (window.showProperties) showProperties(null);
  if (window.updateStatus) updateStatus();
  showToast("Le contenu d'un lot ne se modifie que dans le fichier du lot : modification annulée", true);
}

function pertAsmGuardSchedule() {
  if (pertAsm.busy || pertAsm.timer !== null) return;
  pertAsm.timer = setTimeout(pertAsmGuardCheck, 0);
}

// Branchement : chaque modification passe par pertHistoryMark (seul point commun à
// toutes les voies d'édition). Annuler / rétablir / charger restaurent un état
// LÉGITIME : on se recale dessus au lieu de le « corriger ».
(function () {
  const mark = window.pertHistoryMark;
  window.pertHistoryMark = function () {
    const r = mark.apply(this, arguments);
    if (pertAsmActive()) pertAsmGuardSchedule();
    return r;
  };
  ["pertUndo", "pertRedo"].forEach(name => {
    const orig = window[name];
    window[name] = function () {
      pertAsm.busy = true;
      try { return orig.apply(this, arguments); }
      finally { pertAsm.busy = false; pertAsmRebase(); }
    };
  });
  const reset = window.pertHistoryReset;
  window.pertHistoryReset = function () {
    pertAsmAfterLoad();
    return reset.apply(this, arguments);
  };
})();

// Après un chargement (pertApplyProject appelle pertHistoryReset en dernier).
function pertAsmAfterLoad() {
  const meta = window.pertMeta || {};
  const g = window.pertGraph;
  pertAsm.tampered = false;
  // Maître réenregistré par une version antérieure de PertFlow : elle a écrit les
  // nœuds (et leur marque de lot) mais pas meta.assembly. On reconstitue le minimum
  // pour que la prochaine synchronisation reprenne la main.
  if (g && g._nodes && !pertAsmActive()) {
    const ids = [];
    g._nodes.forEach(n => {
      const id = pertNodeLotId(n);
      if (id && !pertIsShared(n) && ids.indexOf(id) === -1) ids.push(id);
    });
    if (ids.length) {
      meta.assembly = { prev_forecast: {}, prev_synced_at: "", signature: "", lots: ids.map(id => ({
        lot_id: id, title: "Lot " + id.slice(-6), revision: 0, fingerprint: "", saved_at: "",
        saved_by: "", comment: "", synced_at: "", t0: "", unit: "", owned: [], shared: [],
        shared_links: [], copies: {}, count: 0 })) };
      pertAsm.tampered = true;
    }
  }
  if (pertAsmActive()) {
    const stored = meta.assembly.signature || "";
    if (stored && stored !== pertHash(pertAsmLockedSignature())) pertAsm.tampered = true;
  }
  pertAsmRebase();
  if (pertAsm.tampered) {
    setTimeout(() => showToast("Ce planning maître a été modifié hors de la synchronisation "
      + "(version antérieure de PertFlow ?) : resynchronisez les lots pour rétablir leur contenu", true), 400);
  }
}

// ─── Opérations du pilote ───────────────────────────────────────────────────────

// Prévisions des jalons partagés à l'écran, pour mesurer le glissement d'une
// synchronisation à la suivante.
function pertAsmForecasts() {
  const out = {};
  pertSharedRows().forEach(r => { if (r.fed && r.efISO) out[r.uid] = r.efISO; });
  return out;
}

// Applique un assemblage calculé par pertAsmMerge / pertAsmPreview.
function pertAsmApply(merged, opts) {
  opts = opts || {};
  const meta = window.pertMeta;
  if (window.pertHistoryCommit) pertHistoryCommit();     // la synchro = UN cran d'annulation
  if (!opts.keepForecast) {
    merged.assembly.prev_forecast = pertAsmForecasts();
    const last = ((meta.assembly && meta.assembly.lots) || []).map(l => l.synced_at).filter(Boolean).sort().pop();
    merged.assembly.prev_synced_at = last || "";
  }
  pertAsm.busy = true;
  try {
    // Le maître a besoin d'une identité : c'est elle qui dit quels jalons partagés
    // sont « au pilote ».
    if (!pertSanitizeLotId(meta.lot_id)) meta.lot_id = pertGenLotId();
    meta.t0 = merged.meta.t0;
    meta.unit = merged.meta.unit;
    meta.assembly = merged.assembly.lots.length ? merged.assembly : null;
    pertAsmReconcile(merged.model, {});
  } finally {
    pertAsm.busy = false;
  }
  pertAsmRebase();
  pertAsm.tampered = false;
  if (window.refreshFilterOptions) refreshFilterOptions();
  if (window.showProperties) showProperties(null);
  if (window.updateStatus) updateStatus();
  if (window.pertHistoryCommit) pertHistoryCommit();
  if (window.pertAutosaveTouch) pertAutosaveTouch();
}

// Retire un lot du maître (ses jalons partagés restent s'ils sont attendus ailleurs).
function pertAsmRemoveLot(lotId) {
  const base = pertAsmBase();
  if (!pertAsmEntry(base.assembly, lotId)) return false;
  pertAsmApply(pertAsmMerge(base, [], [lotId]), { keepForecast: true });
  return true;
}

// Le T0 du maître a changé (Paramètres) : les ancrages se recalculent.
function pertAsmAfterSettings() {
  if (!pertAsmActive()) return;
  const base = pertAsmBase();
  const model = { nodes: pertAsmClone(base.model.nodes), links: pertAsmClone(base.model.links) };
  pertAsmAnchors(model, base.assembly, base.meta);
  pertAsm.busy = true;
  try { pertAsmReconcile(model, {}); } finally { pertAsm.busy = false; }
  pertAsmRebase();
}

// Exposition globale
window.pertAsm = pertAsm;
window.pertAsmActive = pertAsmActive;
window.pertAsmSanitize = pertAsmSanitize;
window.pertAsmSerialize = pertAsmSerialize;
window.pertAsmBase = pertAsmBase;
window.pertAsmInspect = pertAsmInspect;
window.pertAsmDiff = pertAsmDiff;
window.pertAsmMerge = pertAsmMerge;
window.pertAsmPreview = pertAsmPreview;
window.pertAsmApply = pertAsmApply;
window.pertAsmRemoveLot = pertAsmRemoveLot;
window.pertAsmAfterSettings = pertAsmAfterSettings;
window.pertAsmLockedSignature = pertAsmLockedSignature;
window.pertAsmRebase = pertAsmRebase;
window.pertAsmEntry = pertAsmEntry;

// ─── Revue des engagements (v0.32) ───────────────────────────────────────────────
//
// POURQUOI CE MODULE (demande utilisateur du 20/11/2026). Un engagement entre lots ne
// se change pas au fil de l'eau : il se renégocie EN REVUE, en présence du pilote et du
// porteur de l'engagement, sur la base d'un écart constaté collégialement. Les
// abonnements étant croisés entre lots, répercuter chaque changement au fil de l'eau
// rendait incertaine la capture de toutes les modifications. D'où le circuit :
//
//   1. PENDANT LA REVUE (barre de revue, src/assembly_ui.js) le pilote note, jalon par
//      jalon, une DÉCISION (maintenu / modifié / à instruire), le nouvel engagement s'il
//      est modifié, et un texte libre. C'est un RELEVÉ : rien n'est encore appliqué.
//   2. À LA CLÔTURE le relevé est figé dans le journal des revues du fichier ; les
//      engagements que le pilote porte lui-même sont modifiés aussitôt.
//   3. CHAQUE LOT APPLIQUE LA REVUE EN UNE PASSE (Partage ▾ → Appliquer une revue), en
//      désignant le fichier du pilote : ses jalons publiés ET tous ses abonnements, quel
//      que soit le lot d'origine. Corollaire (Q1) : « Mettre à jour mes abonnements » ne
//      touche plus l'engagement (src/shared.js).
//   4. À LA SYNCHRONISATION SUIVANTE le maître vérifie que chaque décision a été
//      appliquée (pertReviewAnomalies) — c'est ce qui rend la répercussion SÛRE.
//   5. Le COMPTE RENDU est un PowerPoint (écrivain de src/export_pptx.js) : lots
//      concernés, décisions, synthèse après décisions.
//
// RÈGLES, décidées avec l'utilisateur — ne pas les défaire sans nouvel arbitrage :
//   - un jalon est « maintenu » par défaut ; seul ce qui change (décision, engagement,
//     texte) est enregistré, et seul cela figure au compte rendu ;
//   - saisir un nouvel engagement fait passer la décision à « modifié » ; repasser à
//     « maintenu » (ou à « à instruire ») efface l'engagement saisi ;
//   - le responsable est le porteur de l'engagement (propriétaire du jalon) : pas de
//     liste de participants, la liste des lots concernés suffit ;
//   - un engagement décidé voyage en DATE calendaire, comme toute copie (règle 2 de
//     src/shared.js) ;
//   - sauf chez son porteur quand le jalon y est réglé en T0 + X (demande utilisateur du
//     21/11/2026) : l'engagement se saisit et s'affiche alors en T0 + X — le T0 DU
//     PORTEUR, connu du maître par meta.assembly — et le porteur l'applique en T0 + X,
//     sans changer le réglage de son jalon. La date équivalente (due) reste la valeur
//     de référence : c'est elle que reçoivent les abonnés et que simule le compte rendu.
//
// meta.review = {
//   draft:   { id, date, ref, items: { uid: { decision, due, offset?, text } } } | null (revue en cours)
//            offset : présent seulement pour un engagement décidé en T0 + X
//   journal: [ { id, date, ref, closed_at, items: { uid: {…, before, before_off?, label, owner, owner_lot, tag} },
//                outcome: [...], lots: [...] } ]                                 (revues closes)
//   applied: [ id de revue ]                    (côté lot : revues déjà appliquées ici)
// }
// Clé déclarée aux QUATRE endroits (ui.js, pertSerializeProject, pertApplyProject,
// restore() de history.js). Tout ce qui vient d'un fichier est filtré (règle C-01) et
// affiché en textContent.
//
// RÈGLE ABSOLUE héritée : la revue n'invente aucune règle de calcul. Le compte rendu
// SIMULE les décisions sur une copie (pertCollabCompute, état global restauré).

const PERT_REVIEW_DECISIONS = [
  { value: "maintenu", label: "Maintenu" },
  { value: "modifie", label: "Modifié" },
  { value: "instruire", label: "À instruire" }
];
const PERT_REVIEW_JOURNAL_MAX = 50;
const PERT_REVIEW_APPLIED_MAX = 500;
const PERT_REVIEW_TEXT_MAX = 2000;
const PERT_REVIEW_REF_MAX = 40;
// Accents combinants (U+0300 à U+036F), construits par code : un échappement écrit dans
// la source serait converti en vrais caractères (cf. piège des échappements, CLAUDE.md).
const PERT_REVIEW_DIACRITICS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
const PERT_REVIEW_NL = String.fromCharCode(10);

// ─── Lecture robuste ─────────────────────────────────────────────────────────────

// Texte libre : sauts de ligne gardés, autres caractères de contrôle retirés.
function pertReviewText(v, max) {
  if (typeof v !== "string") return "";
  return v.split(PERT_REVIEW_NL).map(l => pertStripControls(l)).join(PERT_REVIEW_NL)
    .slice(0, max || PERT_REVIEW_TEXT_MAX).replace(/\s+$/, "");
}

// Date ISO d'un calendrier réel (« 2026-13-45 » a la forme, pas le sens).
function pertReviewIso(v) {
  if (!pertCollabIso(v)) return "";
  const d = new Date(v + "T00:00:00");
  return (!isNaN(d) && pertIsoLocal(d) === v) ? v : "";
}

function pertReviewDecision(v) {
  return PERT_REVIEW_DECISIONS.some(d => d.value === v) ? v : "maintenu";
}

function pertReviewDecisionLabel(v) {
  return (PERT_REVIEW_DECISIONS.find(d => d.value === v) || PERT_REVIEW_DECISIONS[0]).label;
}

// ─── Engagement en T0 + X (v0.32, demande utilisateur du 21/11/2026) ─────────────

// Repère T0 + X d'un jalon partagé, ou null s'il s'engage en date. Rend
// { meta: {t0, unit}, offset, t0 } : le T0 est celui du PORTEUR — dans un maître, le
// T0 du lot (meta.assembly), le jalon du lot y étant converti en date à la fusion
// (lot_due_offset garde alors le décalage, cf. src/assembly.js).
function pertReviewOffsetRef(node) {
  if (!node || node.type !== "pert/milestone" || !pertMilestoneHasDue(node)) return null;
  const meta = window.pertMeta || {};
  const p = node.properties;
  if (pertIsLotNode(node)) {
    const off = pertReviewNum(p.lot_due_offset);
    const e = (off !== null && meta.assembly) ? pertAsmEntry(meta.assembly, pertNodeLotId(node)) : null;
    if (!e || !pertCollabIso(e.t0)) return null;
    return { meta: { t0: e.t0, unit: e.unit || meta.unit || "j" }, offset: off, t0: e.t0 };
  }
  if (pertSharedIsCopy(node) || pertMilestoneDueMode(node) !== "offset" || !pertCollabIso(meta.t0)) return null;
  const off = pertReviewNum(pertMilestoneDueOffset(node));
  if (off === null) return null;
  return { meta: { t0: meta.t0, unit: meta.unit || "j" }, offset: off, t0: meta.t0 };
}

function pertReviewOffsetISO(ref, off) {
  return pertWithMeta(ref.meta, () => pertOffsetISO(off));
}

// « T0+12 sem (15/03/27) » pour un engagement en T0 + X, la date sinon.
function pertReviewDueText(iso, off) {
  const unit = (window.pertMeta && window.pertMeta.unit) || "j";
  if (off === null || off === undefined || !isFinite(off)) return pertIsoToLabel(iso);
  return "T0" + (off < 0 ? "−" : "+") + Math.abs(off) + " " + unit + (pertCollabIso(iso) ? " (" + pertIsoToLabel(iso) + ")" : "");
}

function pertReviewId(v) {
  return (typeof v === "string" && /^[A-Za-z0-9._-]{1,40}$/.test(v)) ? v : "";
}

function pertReviewNum(v) {
  const x = typeof v === "number" ? v : parseFloat(v);
  return isFinite(x) ? Math.round(x * 100) / 100 : null;
}

// Une décision normalisée ; null si elle ne dit rien (maintenu, sans texte).
function pertReviewNormItem(it) {
  if (!it || typeof it !== "object") return null;
  const out = { decision: pertReviewDecision(it.decision), due: "", text: pertReviewText(it.text) };
  if (out.decision === "modifie") out.due = pertReviewIso(it.due);
  // Décalage gardé seulement à côté de sa date équivalente : une clé absente = en date.
  const off = out.due ? pertReviewNum(it.offset) : null;
  if (off !== null) out.offset = off;
  if (out.decision === "maintenu" && !out.text) return null;
  return out;
}

function pertReviewSanitizeItems(v, closed) {
  const out = {};
  if (!v || typeof v !== "object") return out;
  Object.keys(v).slice(0, 5000).forEach(uid => {
    if (!pertAsmUid(uid)) return;
    const it = pertReviewNormItem(v[uid]);
    if (!it) return;
    if (closed) {
      const s = v[uid];
      it.before = pertCollabIso(s.before);
      const bo = pertReviewNum(s.before_off);
      if (bo !== null) it.before_off = bo;
      it.label = pertCollabText(s.label, 200) || "(sans nom)";
      it.owner = pertCollabText(s.owner, PERT_SHARED_TITLE_MAX);
      it.owner_lot = pertSanitizeLotId(s.owner_lot);
      it.tag = pertCollabText(s.tag, 20);
      it.gap = pertReviewNum(s.gap);
      it.missed = !!s.missed;
    }
    out[uid] = it;
  });
  return out;
}

function pertReviewSanitizeOutcome(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 5000).filter(r => r && typeof r === "object" && pertAsmUid(r.uid)).map(r => ({
    uid: r.uid, label: pertCollabText(r.label, 200) || "(sans nom)", tag: pertCollabText(r.tag, 20),
    owner: pertCollabText(r.owner, PERT_SHARED_TITLE_MAX), due: pertCollabIso(r.due), ef: pertCollabIso(r.ef),
    gap: pertReviewNum(r.gap), slack: pertReviewNum(r.slack),
    missedBefore: !!r.missedBefore, missedAfter: !!r.missedAfter, low: !!r.low
  }));
}

function pertReviewSanitizeLots(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 500).filter(l => l && typeof l === "object").map(l => ({
    title: pertCollabText(l.title, PERT_SHARED_TITLE_MAX) || "Lot",
    owns: (Array.isArray(l.owns) ? l.owns : []).slice(0, 500).map(x => pertCollabText(x, 200)),
    subs: (Array.isArray(l.subs) ? l.subs : []).slice(0, 500).map(x => pertCollabText(x, 200))
  }));
}

function pertReviewSanitize(v) {
  if (!v || typeof v !== "object") return null;
  const out = { draft: null, journal: [], applied: [] };
  const d = v.draft;
  if (d && typeof d === "object" && pertReviewId(d.id)) {
    out.draft = { id: d.id, date: pertReviewIso(d.date), ref: pertCollabText(d.ref, PERT_REVIEW_REF_MAX),
                  items: pertReviewSanitizeItems(d.items, false) };
  }
  if (Array.isArray(v.journal)) {
    const seen = new Set();
    v.journal.slice(-PERT_REVIEW_JOURNAL_MAX).forEach(e => {
      if (!e || typeof e !== "object" || !pertReviewId(e.id) || seen.has(e.id)) return;
      seen.add(e.id);
      out.journal.push({ id: e.id, date: pertReviewIso(e.date), ref: pertCollabText(e.ref, PERT_REVIEW_REF_MAX),
        closed_at: pertCollabText(e.closed_at, 32), items: pertReviewSanitizeItems(e.items, true),
        outcome: pertReviewSanitizeOutcome(e.outcome), lots: pertReviewSanitizeLots(e.lots) });
    });
  }
  if (Array.isArray(v.applied)) {
    out.applied = v.applied.map(pertReviewId).filter(Boolean).slice(-PERT_REVIEW_APPLIED_MAX);
  }
  if (!out.draft && !out.journal.length && !out.applied.length) return null;
  return out;
}

function pertReviewState() {
  const meta = window.pertMeta;
  if (!meta.review) meta.review = { draft: null, journal: [], applied: [] };
  return meta.review;
}

// Après une modification : la clé disparaît si elle ne porte plus rien (un planning
// sans revue s'écrit exactement comme avant).
function pertReviewTidy() {
  window.pertMeta.review = pertReviewSanitize(window.pertMeta.review);
}

// ─── Lecture des jalons partagés pour la revue ──────────────────────────────────

// Marge faible : même seuil que l'analyse des livrables (Paramètres, par unité).
// Inclut le chemin critique (marge nulle) — pour une revue, c'est le plus tendu.
function pertReviewIsLow(r) {
  if (!r.fed || r.missed || r.slack === null || r.slack === undefined) return false;
  const thr = window.pertDelivMarginThreshold ? pertDelivMarginThreshold() : 0;
  return r.slack <= thr + 1e-9;
}

// Périmètre d'une revue : "all" | "missed" | "risk" (non tenus + marge faible).
// Un jalon dont plus rien ne calcule la date (r.unbound, maître seulement) entre dans
// « risk » : il ne peut ni être non tenu ni avoir une marge faible, et sortait donc
// silencieusement des deux périmètres restreints (04/12/2026).
function pertReviewInScope(r, scope) {
  if (scope === "missed") return r.missed;
  if (scope === "risk") return r.missed || pertReviewIsLow(r) || !!r.unbound;
  return true;
}

// ─── Relevé en cours ─────────────────────────────────────────────────────────────

function pertReviewDraft(create) {
  const st = window.pertMeta.review;
  if (st && st.draft) return st.draft;
  if (!create) return null;
  const s = pertReviewState();
  s.draft = { id: "rv-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6),
              date: pertSuiviTodayISO(), ref: "", items: {} };
  return s.draft;
}

function pertReviewItem(uid) {
  const d = pertReviewDraft(false);
  const it = d && d.items[uid];
  return { decision: it ? it.decision : "maintenu", due: it ? it.due : "",
           offset: (it && typeof it.offset === "number") ? it.offset : null, text: it ? it.text : "" };
}

function pertReviewChanged() {
  if (window.pertHistoryMark) pertHistoryMark();
  if (window.pertAutosaveTouch) pertAutosaveTouch();
}

// SEUL chemin d'écriture d'une décision. Applique les deux règles de cohérence :
// un engagement saisi ⇒ « modifié » ; « maintenu » / « à instruire » ⇒ engagement effacé.
// Un engagement égal à l'actuel n'est pas une modification.
// change.offset (jalon réglé en T0 + X chez son porteur) : la date équivalente est
// calculée dans le repère du porteur ; change.due (date) efface tout décalage.
function pertReviewEdit(uid, change) {
  const d = pertReviewDraft(true);
  const it = pertReviewItem(uid);
  const node = pertSharedNodeByUid(uid);
  const current = node ? pertDueISO(node) : "";
  const ref = pertReviewOffsetRef(node);
  if ("text" in change) it.text = pertReviewText(change.text);
  if ("decision" in change) {
    it.decision = pertReviewDecision(change.decision);
    if (it.decision !== "modifie") { it.due = ""; it.offset = null; }
  }
  if ("offset" in change || "due" in change) {
    if ("offset" in change) {
      const raw = change.offset;
      const off = (raw === "" || raw === null || raw === undefined) ? null : pertReviewNum(raw);
      it.offset = (ref && off !== null && !(ref.offset !== null && Math.abs(off - ref.offset) < 1e-9)) ? off : null;
      it.due = it.offset !== null ? pertReviewOffsetISO(ref, it.offset) : "";
      if (!it.due) it.offset = null;
    } else {
      it.offset = null;
      it.due = pertReviewIso(change.due);
      if (it.due && it.due === current) it.due = "";
    }
    if (it.due) it.decision = "modifie";
    else if (it.decision === "modifie" && !("decision" in change)) it.decision = "maintenu";
  }
  const norm = pertReviewNormItem(it);
  if (norm) d.items[uid] = norm; else delete d.items[uid];
  pertReviewChanged();
  return pertReviewItem(uid);
}

function pertReviewSetRef(ref) {
  const d = pertReviewDraft(true);
  d.ref = pertCollabText(ref, PERT_REVIEW_REF_MAX).trim();
  pertReviewChanged();
}

// Abandonner le relevé en cours (Ctrl+Z le rend).
function pertReviewDiscard() {
  const st = window.pertMeta.review;
  if (!st || !st.draft) return;
  st.draft = null;
  pertReviewTidy();
  pertReviewChanged();
}

// ─── Simulation : le planning après décisions ───────────────────────────────────

// Lignes de jalons partagés AVANT et APRÈS application des décisions « modifié ».
// Rien n'est écrit : le calcul se fait sur une copie (pertCollabCompute).
function pertReviewOutcome(items) {
  const rows = pertSharedRows();
  const g = window.pertGraph;
  const data = g.serialize();
  const nodes = JSON.parse(JSON.stringify((data.nodes || []).filter(n => PERT_COLLAB_TYPES.indexOf(n.type) !== -1)));
  nodes.forEach(n => {
    const uid = n.properties && n.properties.uid;
    const it = uid && items[uid];
    if (n.type === "pert/milestone" && it && it.decision === "modifie" && it.due) {
      n.properties.due_mode = "date";
      n.properties.due_date = it.due;
    }
  });
  const links = (data.links || []).map(pertCollabLinkEnds).filter(Boolean);
  const calc = pertCollabCompute(nodes, links, window.pertMeta);
  const thr = window.pertDelivMarginThreshold ? pertDelivMarginThreshold() : 0;
  return rows.map(r => {
    const a = (calc.ok && calc.byId[r.node.id]) || null;
    const fed = !!a && (calc.preds[r.node.id] || []).length > 0;
    const missedAfter = fed && !!a.target_missed;
    const slack = a ? pertReviewNum(a.slack) : null;
    const gap = (fed && a.ef !== null && a.dueOffset !== null) ? pertReviewNum(a.ef - a.dueOffset) : null;
    return { uid: r.uid, label: r.label, tag: r.tag ? r.tag.label : "", owner: r.owner,
      owner_lot: pertNodeLotId(r.node) || (pertSharedInfo(r.node) || {}).owner || "",
      before: r.dueISO, due: a ? (a.dueISO || "") : r.dueISO, ef: a ? (a.efISO || "") : r.efISO,
      gapBefore: r.gap, gap: gap, slack: slack, fed: fed,
      missedBefore: r.missed, missedAfter: missedAfter,
      low: fed && !missedAfter && slack !== null && slack <= thr + 1e-9 };
  });
}

// Lots concernés par les décisions : porteurs des engagements, et (dans un maître)
// lots abonnés à un engagement modifié — ceux qui devront appliquer la revue.
function pertReviewLots(items, outcome) {
  const meta = window.pertMeta || {};
  const lots = {};
  const lotOf = (key, title) => (lots[key] = lots[key] || { title: title, owns: [], subs: [] });
  const myTitle = meta.title || "Pilote";
  Object.keys(items).forEach(uid => {
    const o = outcome.find(r => r.uid === uid);
    if (!o) return;
    const mine = o.owner_lot === meta.lot_id || !o.owner_lot;
    lotOf(mine ? "_pilote" : o.owner_lot, mine ? myTitle : o.owner).owns.push(o.label);
    if (items[uid].decision !== "modifie") return;
    const asm = meta.assembly;
    if (asm && Array.isArray(asm.lots)) {
      asm.lots.forEach(l => {
        if (l.lot_id === o.owner_lot) return;
        if (l.shared.indexOf(uid) !== -1 || Object.prototype.hasOwnProperty.call(l.copies || {}, uid)) {
          lotOf(l.lot_id, l.title).subs.push(o.label);
        }
      });
    }
  });
  return Object.keys(lots).map(k => lots[k]).sort((a, b) => a.title.localeCompare(b.title, "fr"));
}

// ─── Clôture ─────────────────────────────────────────────────────────────────────

// Décisions « modifié » sans date : la revue ne peut pas être close en l'état.
function pertReviewIncomplete(d) {
  return Object.keys(d.items).filter(uid => d.items[uid].decision === "modifie" && !d.items[uid].due)
    .map(uid => { const n = pertSharedNodeByUid(uid); return n ? (n.properties.label || "(sans nom)") : uid; });
}

// Décisions du relevé portant sur un jalon qui n'est plus dans le planning (lot retiré
// du maître, jalon dépublié puis supprimé) : la clôture les abandonne, faute de jalon à
// figer. Rendues pour que l'interface le DISE avant (04/12/2026).
function pertReviewLostItems(d) {
  d = d || pertReviewDraft(false);
  if (!d) return [];
  return Object.keys(d.items).filter(uid => !pertSharedNodeByUid(uid));
}

// Décisions du relevé en cours que le retrait du lot lotId ferait perdre (jalon qui
// disparaît du maître) ou priverait de calcul (jalon gardé parce qu'un autre lot
// l'attend, mais que plus rien ne calcule). Rend { lost: [libellé], unbound: [libellé] }.
function pertReviewRemovalImpact(lotId) {
  const out = { lost: [], unbound: [] };
  const d = pertReviewDraft(false);
  if (!d || !Object.keys(d.items).length || !window.pertAsmMerge) return out;
  const merged = pertAsmMerge(pertAsmBase(), [], [lotId]);
  Object.keys(d.items).forEach(uid => {
    const n = pertSharedNodeByUid(uid);
    if (!n) return;
    const label = n.properties.label || "(sans nom)";
    const m = merged.model.nodes[uid];
    if (!m) { out.lost.push(label); return; }
    const s = pertSharedSanitize(m.props.shared);
    if (s && pertAsmPropsLot(m.props) && !pertAsmEntry(merged.assembly, s.owner)) out.unbound.push(label);
  });
  return out;
}

// Engagement actuel en T0 + X (null s'il est en date) : figé à la clôture.
function pertReviewBeforeOff(uid) {
  const ref = pertReviewOffsetRef(pertSharedNodeByUid(uid));
  return ref ? ref.offset : null;
}

// Applique des engagements décidés aux jalons de CE planning qui ne relèvent pas d'un
// lot intégré (jalons publiés ici, abonnements). Rend la liste des changements.
function pertReviewApplyDecisions(decisions) {
  const changes = [];
  (window.pertGraph ? window.pertGraph._nodes : []).forEach(n => {
    if (n.type !== "pert/milestone" || !pertIsShared(n) || pertIsLotNode(n)) return;
    const d = decisions[n.properties.uid];
    if (!d || d.decision !== "modifie" || !d.due) return;
    const before = pertDueISO(n);
    // Jalon réglé en T0 + X chez son porteur, décision prise en T0 + X : il le reste.
    // Une copie, elle, porte toujours l'engagement en date (règle 2).
    const ref = pertReviewOffsetRef(n);
    const off = (ref && typeof d.offset === "number") ? d.offset : null;
    if (off !== null ? ref.offset === off : before === d.due) return;
    if (off !== null) {
      n.properties.due_offset = off;
    } else {
      n.properties.due_mode = "date";
      n.properties.due_date = d.due;
    }
    if (n.updateSize) n.updateSize();
    changes.push({ node: n, uid: n.properties.uid, before: before, before_off: ref ? ref.offset : null,
      due: off !== null ? pertDueISO(n) : d.due, offset: off, mine: pertSharedIsMine(n) });
  });
  return changes;
}

function pertReviewClose() {
  const d = pertReviewDraft(false);
  if (!d || !Object.keys(d.items).length) {
    showToast("Aucune décision à enregistrer : tous les jalons sont maintenus, sans commentaire", true);
    return false;
  }
  const missing = pertReviewIncomplete(d);
  if (missing.length) {
    showToast("Engagement à saisir pour : " + missing.join(", "), true);
    return false;
  }
  if (window.pertRecalc) pertRecalc();
  const outcome = pertReviewOutcome(d.items);
  const items = {};
  Object.keys(d.items).forEach(uid => {
    const o = outcome.find(r => r.uid === uid);
    if (!o) return;                       // jalon disparu depuis : rien à figer
    items[uid] = Object.assign({}, d.items[uid], { before: o.before, before_off: pertReviewBeforeOff(uid),
      label: o.label, owner: o.owner, owner_lot: o.owner_lot, tag: o.tag, gap: o.gapBefore, missed: o.missedBefore });
  });
  const entry = {
    id: d.id, date: d.date || pertSuiviTodayISO(), ref: d.ref, closed_at: pertLocalStamp(new Date()),
    items: items,
    outcome: outcome.filter(o => o.missedBefore || o.missedAfter || o.low).map(o => ({
      uid: o.uid, label: o.label, tag: o.tag, owner: o.owner, due: o.due, ef: o.ef, gap: o.gap,
      slack: o.slack, missedBefore: o.missedBefore, missedAfter: o.missedAfter, low: o.low })),
    lots: pertReviewLots(items, outcome)
  };
  if (window.pertHistoryCommit) pertHistoryCommit();   // la clôture = UN cran d'annulation
  const st = pertReviewState();
  st.journal.push(entry);
  if (st.journal.length > PERT_REVIEW_JOURNAL_MAX) st.journal = st.journal.slice(-PERT_REVIEW_JOURNAL_MAX);
  st.draft = null;
  // Ce planning applique lui-même la revue (ses engagements, ses abonnements).
  pertReviewApplyDecisions(items);
  if (st.applied.indexOf(entry.id) === -1) st.applied.push(entry.id);
  pertReviewTidy();
  if (window.pertRecalc) pertRecalc();
  if (window.pertCanvas) pertCanvas.setDirty(true, true);
  pertReviewChanged();
  if (window.pertHistoryCommit) pertHistoryCommit();
  return entry;
}

// ─── Engagements décidés (contrôles du maître) ──────────────────────────────────

// Dernière décision « modifié » de chaque jalon, sur l'ensemble du journal.
function pertReviewDecided(review) {
  const out = {};
  const st = pertReviewSanitize(review);
  if (!st) return out;
  st.journal.slice().sort((a, b) => (a.closed_at || "").localeCompare(b.closed_at || "")).forEach(e => {
    Object.keys(e.items).forEach(uid => {
      const it = e.items[uid];
      if (it.decision === "modifie" && it.due) {
        out[uid] = { due: it.due, offset: typeof it.offset === "number" ? it.offset : null, date: e.date, ref: e.ref, id: e.id };
      }
    });
  });
  return out;
}

function pertReviewLabel(e) {
  return "revue du " + pertIsoToLabel(e.date) + (e.ref ? " (" + e.ref + ")" : "");
}

// Constats du maître : une décision que le lot porteur n'a pas encore appliquée.
// dueOf(uid) rend l'engagement que porte le maître (= celui du fichier du lot).
function pertReviewAnomalies(model, assembly, meta, dueOf) {
  const out = [];
  const decided = pertReviewDecided(meta && meta.review);
  Object.keys(decided).forEach(uid => {
    const n = model.nodes[uid];
    if (!n) return;
    const lot = pertAsmPropsLot(n.props);
    const entry = lot ? pertAsmEntry(assembly, lot) : null;
    if (!entry || entry.owned.indexOf(uid) === -1) return;    // jalon du pilote : appliqué à la clôture
    const due = dueOf(uid);
    const dec = decided[uid];
    // Décidé en T0 + X et porté en T0 + X : on compare les décalages (le T0 du lot a pu
    // bouger depuis, la date équivalente avec lui).
    const off = pertReviewNum(n.props.lot_due_offset);
    const differs = (dec.offset !== null && off !== null) ? Math.abs(dec.offset - off) > 1e-9 : (!!due && due !== dec.due);
    if (differs) {
      out.push({ kind: "revue", uid: uid, lot: entry.lot_id,
        text: "« " + entry.title + " » n'a pas appliqué la " + pertReviewLabel(dec) + " sur « "
          + (n.props.label || "(sans nom)") + " » : engagement décidé " + (dec.offset !== null ? "à " : "au ")
          + pertReviewDueText(dec.due, dec.offset) + ", son fichier porte "
          + (dec.offset !== null && off !== null ? pertReviewDueText(due, off) : "le " + pertIsoToLabel(due)) });
    }
  });
  return out;
}

// ─── Compte rendu PowerPoint ────────────────────────────────────────────────────

function pertReviewLongDate(iso) {
  if (!pertCollabIso(iso)) return "—";
  return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Nom du fichier : « [Ref_]AAAA_MM_JJ_CR_NomDuPERT.pptx » (demande utilisateur).
function pertReviewFileName(review) {
  const ref = (review.ref || "").normalize("NFD").replace(PERT_REVIEW_DIACRITICS, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  const date = (pertCollabIso(review.date) || pertSuiviTodayISO()).replace(/-/g, "_");
  return (ref ? ref + "_" : "") + date + "_CR_" + (window.pertProjectFilename ? pertProjectFilename() : "pertflow") + ".pptx";
}

// Le relevé à rendre : une revue close du journal, ou le relevé en cours (calculé).
function pertReviewReport(id) {
  const st = window.pertMeta.review;
  if (id && st) {
    const e = st.journal.find(x => x.id === id);
    if (e) return Object.assign({ closed: true }, e);
  }
  const d = pertReviewDraft(false);
  if (!d) return null;
  if (window.pertRecalc) pertRecalc();
  const outcome = pertReviewOutcome(d.items);
  const items = {};
  Object.keys(d.items).forEach(uid => {
    const o = outcome.find(r => r.uid === uid);
    if (!o) return;
    items[uid] = Object.assign({}, d.items[uid], { before: o.before, before_off: pertReviewBeforeOff(uid),
      label: o.label, owner: o.owner, owner_lot: o.owner_lot, tag: o.tag, gap: o.gapBefore, missed: o.missedBefore });
  });
  return { closed: false, id: d.id, date: d.date, ref: d.ref, items: items,
           outcome: outcome.filter(o => o.missedBefore || o.missedAfter || o.low),
           lots: pertReviewLots(items, outcome) };
}

// Hauteur d'une ligne de tableau selon le texte le plus long de ses cellules.
function pertReviewRowH(cells, cols) {
  let lines = 1;
  cells.forEach((c, i) => {
    const t = c.t !== undefined ? String(c.t) : (c.runs || []).map(r => r.t).join("");
    const perLine = Math.max(8, Math.floor((cols[i] - 12) / 6.2));
    const n = t.split(PERT_REVIEW_NL).reduce((a, l) => a + Math.max(1, Math.ceil(l.length / perLine)), 0);
    lines = Math.max(lines, n);
  });
  return Math.max(30, lines * 15 + 12);
}

// Tableau paginé à hauteurs de lignes variables (le commentaire peut être long).
function pertReviewTableSlides(title, sub, head, cols, rows, ctx) {
  const out = [];
  const hdr = head.map(t => ({ t: t, bold: true, color: "#FFFFFF", fill: "#17202E" }));
  const MAX = 560;
  let page = [], used = 30;
  const flush = () => {
    if (!page.length) return;
    out.push({ rows: page });
    page = []; used = 30;
  };
  rows.forEach(r => {
    const h = Math.min(pertReviewRowH(r, cols), MAX - 30);
    if (used + h > MAX) flush();
    page.push({ cells: r, h: h });
    used += h;
  });
  flush();
  return out.map((p, i) => ({ shapes: pertStratSlideFrame(title + (out.length > 1 ? " (" + (i + 1) + "/" + out.length + ")" : ""), sub, ctx)
    .concat([{ k: "table", x: 40, y: 100, cols: cols, rows: [hdr].concat(p.rows.map(x => x.cells)),
               rowHs: [30].concat(p.rows.map(x => x.h)), size: 10.5, rowH: 30 }]) }));
}

function pertBuildReviewDeck(rep) {
  const meta = window.pertMeta || {};
  const unit = meta.unit || "j";
  const planTitle = meta.title || "Planning";
  const when = pertReviewLongDate(rep.date);
  const ctx = { footer: planTitle + " · compte rendu de la revue des engagements du " + when + (rep.ref ? " · " + rep.ref : ""),
                page: 0, total: 0 };
  const slides = [];
  const uids = Object.keys(rep.items).sort((a, b) =>
    (rep.items[a].before || "9999").localeCompare(rep.items[b].before || "9999")
    || rep.items[a].label.localeCompare(rep.items[b].label, "fr"));
  const count = (dec) => uids.filter(u => rep.items[u].decision === dec).length;
  const gapText = (g) => {
    if (g === null || g === undefined) return "—";
    if (g > 0) return "retard " + g + " " + unit;
    if (g < 0) return "avance " + Math.abs(g) + " " + unit;
    return "à l'heure";
  };
  const toHeld = rep.outcome.filter(o => o.missedBefore && !o.missedAfter);
  const stillMissed = rep.outcome.filter(o => o.missedAfter);
  const low = rep.outcome.filter(o => o.low);

  // 1. Titre et chiffres clés.
  const title = { shapes: [
    { k: "shape", x: 0, y: 0, w: 1280, h: 8, fill: "#3A66A8", stroke: null },
    pertPptxText(60, 150, 1160, 60, [{ t: "Revue des engagements", bold: true, color: PERT_PPTX_INK }], 36),
    pertPptxText(60, 215, 1160, 40, [{ t: planTitle, color: PERT_PPTX_INK }], 24),
    pertPptxText(60, 262, 1160, 30, [{ t: "Compte rendu de la revue du " + when + (rep.ref ? " — réf. " + rep.ref : "")
      + (rep.closed ? "" : " — relevé en cours, non clos"), color: PERT_PPTX_INK2 }], 16),
  ] };
  [[String(count("modifie")), "engagements modifiés"], [String(count("instruire")), "points à instruire"],
   [String(rep.lots.length), "lots concernés"], [String(stillMissed.length), "engagements non tenus après décisions"]]
    .forEach((f, i) => {
      const x = 60 + i * 290;
      title.shapes.push({ k: "shape", x: x, y: 380, w: 270, h: 3, fill: "#17202E", stroke: null });
      title.shapes.push(pertPptxText(x, 392, 270, 50, [{ t: f[0], bold: true, color: PERT_PPTX_INK }], 30));
      title.shapes.push(pertPptxText(x, 444, 270, 40, [{ t: f[1], color: PERT_PPTX_INK2 }], 13));
    });
  slides.push(title);

  // 2. Lots concernés : qui porte un engagement revu, qui doit appliquer la revue.
  if (rep.lots.length) {
    pertReviewTableSlides("Lots concernés",
      "Chaque lot applique la revue en une fois : Partage ▾ → Appliquer une revue, en désignant le fichier du pilote.",
      ["Lot", "Engagements portés, revus", "Abonnements à mettre à jour"], [220, 490, 490],
      rep.lots.map(l => [{ t: l.title, bold: true }, { t: l.owns.join(", ") || "—" }, { t: l.subs.join(", ") || "—" }]), ctx)
      .forEach(s => slides.push(s));
  }

  // 3. Les décisions.
  const DEC_COLOR = { modifie: "#C27C00", instruire: "#3A66A8", maintenu: PERT_PPTX_INK2 };
  pertReviewTableSlides("Décisions",
    "Jalons pour lesquels la décision, l'engagement ou le commentaire a changé ; le porteur de l'engagement en est le responsable.",
    ["Jalon", "Porteur", "Décision", "Engagement", "Nouvel engagement", "Écart constaté", "Commentaire"],
    [195, 120, 95, 145, 145, 105, 395],
    uids.map(u => {
      const it = rep.items[u];
      return [{ t: (it.tag ? it.tag + " " : "") + it.label, bold: true }, { t: it.owner || "—" },
        { t: pertReviewDecisionLabel(it.decision), bold: true, color: DEC_COLOR[it.decision] },
        { t: pertReviewDueText(it.before, it.before_off), align: "r" },
        { t: it.decision === "modifie" ? pertReviewDueText(it.due, it.offset) : "—", align: "r", bold: it.decision === "modifie" },
        { t: gapText(it.gap), align: "r", color: it.missed ? "#BF3326" : PERT_PPTX_INK, fill: it.missed ? "#FBE5E2" : null },
        { t: it.text || "—" }];
    }), ctx).forEach(s => slides.push(s));

  // 4. Synthèse après décisions.
  const syn = { shapes: pertStratSlideFrame("Synthèse après décisions",
    "Le planning recalculé avec les engagements décidés. Marge faible : au plus le seuil des Paramètres (onglet Livrables).", ctx) };
  [[String(toHeld.length), "passent de « non tenu » à « tenu »", "#2C7A4B"],
   [String(stillMissed.length), "restent non tenus", "#BF3326"],
   [String(low.length), "à marge faible", "#C27C00"]].forEach((f, i) => {
    const x = 60 + i * 390;
    syn.shapes.push({ k: "shape", x: x, y: 200, w: 360, h: 4, fill: f[2], stroke: null });
    syn.shapes.push(pertPptxText(x, 214, 360, 60, [{ t: f[0], bold: true, color: f[2] }], 40));
    syn.shapes.push(pertPptxText(x, 280, 360, 30, [{ t: f[1], color: PERT_PPTX_INK }], 16));
  });
  slides.push(syn);
  const cols = [300, 190, 150, 150, 410];
  const head = ["Jalon", "Porteur", "Engagement", "Prévu", "Écart / marge"];
  const line = (o, what) => [{ t: (o.tag ? o.tag + " " : "") + o.label, bold: true }, { t: o.owner || "—" },
    { t: pertIsoToLabel(o.due), align: "r" }, { t: pertIsoToLabel(o.ef), align: "r" },
    { t: what === "low" ? "marge " + o.slack + " " + unit : gapText(o.gap),
      color: what === "missed" ? "#BF3326" : PERT_PPTX_INK }];
  if (toHeld.length) pertReviewTableSlides("Passent de « non tenu » à « tenu »", "Grâce aux engagements décidés.", head, cols,
    toHeld.map(o => line(o, "held")), ctx).forEach(s => slides.push(s));
  if (stillMissed.length) pertReviewTableSlides("Restent non tenus", "Après décisions, la date prévue dépasse encore l'engagement.", head, cols,
    stillMissed.map(o => line(o, "missed")), ctx).forEach(s => slides.push(s));
  if (low.length) pertReviewTableSlides("Marge faible", "Tenus, mais avec peu de marge : à surveiller d'ici la prochaine revue.", head, cols,
    low.map(o => line(o, "low")), ctx).forEach(s => slides.push(s));

  // Numérotation « n / total » (même procédé que la vue stratégique).
  slides.forEach((s, i) => {
    s.shapes.forEach(sh => {
      if (sh.paras && sh.paras.length === 1 && sh.paras[0].indexOf("<a:t>0 / 0</a:t>") !== -1) {
        sh.paras = [sh.paras[0].replace("<a:t>0 / 0</a:t>", "<a:t>" + (i + 1) + " / " + slides.length + "</a:t>")];
      }
    });
  });
  return { title: planTitle + " — revue des engagements du " + when,
           author: (window.pertMetaAuthor && pertMetaAuthor()) || "PertFlow", slides: slides };
}

// Exporte le compte rendu d'une revue close (id) ou du relevé en cours (sans id).
function pertExportReviewPptx(id) {
  const rep = pertReviewReport(id);
  if (!rep) { showToast("Aucune revue à rendre", true); return null; }
  if (!Object.keys(rep.items).length) {
    showToast("Rien à rendre : tous les jalons sont maintenus, sans commentaire", true);
    return null;
  }
  const deck = pertBuildReviewDeck(rep);
  const name = pertReviewFileName(rep);
  pertDownloadBlob(pertPptxBuild(deck), name, "application/vnd.openxmlformats-officedocument.presentationml.presentation");
  showToast("Compte rendu exporté : " + name + " (" + deck.slides.length + " diapositives)");
  return name;
}

// ─── Côté lot : appliquer une revue ─────────────────────────────────────────────

function pertReviewStartApply() {
  const has = (window.pertGraph ? window.pertGraph._nodes : []).some(n => pertIsShared(n) && !pertIsLotNode(n));
  if (!has) { showToast("Ce planning ne porte aucun jalon partagé", true); return; }
  pertCollabPickFiles(false, files => {
    const f = files[0];
    if (!f || !f.data || !f.data.meta) { showToast("Fichier .pert illisible", true); return; }
    pertReviewOpenApplyReport(pertReviewApplyFrom(f.data), f.data);
  });
}

// Applique, dans l'ordre de clôture, les revues du fichier désigné que ce planning n'a
// pas encore appliquées, PUIS met à jour les abonnements depuis ce même fichier (demande
// utilisateur du 04/12/2026) : libellé, type, livrables et prévision — jamais
// l'engagement, que seule la revue change (pertSharedApplyRefresh le garde). Le fichier
// du pilote porte tous les jalons partagés du maître : un seul geste suffit donc à remettre
// un lot à jour. Rend { reviews, changes, notes, draft, refresh }.
function pertReviewApplyFrom(data) {
  const src = pertReviewSanitize(data.meta && data.meta.review);
  const out = { reviews: [], changes: [], notes: [], draft: !!(src && src.draft), title: pertCollabText((data.meta || {}).title, 80),
                refresh: [] };
  const st = src ? pertReviewState() : null;
  const todo = src ? src.journal.slice().sort((a, b) => (a.closed_at || "").localeCompare(b.closed_at || ""))
    .filter(e => st.applied.indexOf(e.id) === -1) : [];
  const copies = (window.pertGraph ? window.pertGraph._nodes : []).filter(n => pertSharedIsCopy(n) && !pertIsLotNode(n));
  const cat = copies.length ? pertSharedCatalog(data) : null;
  if (!todo.length && !(cat && cat.ok)) { if (src) pertReviewTidy(); return out; }
  if (window.pertHistoryCommit) pertHistoryCommit();     // revue + mise à jour = UN cran
  todo.forEach(e => {
    out.reviews.push(e);
    pertReviewApplyDecisions(e.items).forEach(c => { c.review = e; out.changes.push(c); });
    // Pour mémoire : ce que la revue dit des jalons de ce planning sans les modifier.
    Object.keys(e.items).forEach(uid => {
      const it = e.items[uid];
      const n = pertSharedNodeByUid(uid);
      if (!n || pertIsLotNode(n) || it.decision === "modifie") return;
      out.notes.push({ node: n, review: e, item: it });
    });
    st.applied.push(e.id);
  });
  if (st) st.applied = st.applied.slice(-PERT_REVIEW_APPLIED_MAX);
  if (src && !todo.length) pertReviewTidy();
  // Après les décisions : la mise à jour garde l'engagement en place, donc celui que la
  // revue vient de fixer.
  if (cat && cat.ok) out.refresh = pertSharedApplyRefresh(copies, [cat], pertReviewDecided(data.meta && data.meta.review));
  if (window.pertRecalc) pertRecalc();
  if (window.pertCanvas) pertCanvas.setDirty(true, true);
  pertReviewChanged();
  if (window.pertHistoryCommit) pertHistoryCommit();
  if (window.showProperties) showProperties(null);
  return out;
}

function pertReviewOpenApplyReport(res, data) {
  const ui = pertCollabDialog("review-apply-dialog", "Application d'une revue", "suivi-dialog-box");
  let note;
  if (!res.reviews.length) {
    note = res.draft
      ? "« " + (res.title || "ce fichier") + " » porte une revue en cours, non close : aucune revue à appliquer pour l'instant."
      : "Aucune revue nouvelle dans « " + (res.title || "ce fichier") + " ».";
  } else {
    note = "Revue(s) appliquée(s) depuis « " + res.title + " » : " + res.reviews.map(pertReviewLabel).join(", ")
      + ". " + res.changes.length + " engagement(s) modifié(s) dans ce planning ; Ctrl+Z annule. "
      + "Sauvegardez puis transmettez le fichier au pilote.";
  }
  ui.box.appendChild(pertCollabEl("p", "dialog-note", note));
  if (res.changes.length || res.notes.length) {
    const rows = res.changes.map(c => ({ cls: "synth-mile-alert", cells: [
      { text: c.node.properties.label || "(sans nom)", nodeId: c.node.id },
      { text: c.mine ? "publié par ce planning" : "abonnement" },
      { text: "engagement " + pertReviewDueText(c.before, c.before_off) + " → " + pertReviewDueText(c.due, c.offset) },
      { text: (c.review.items[c.uid] || {}).text || "—", cls: "synth-pre" }] }))
      .concat(res.notes.map(x => ({ cls: "synth-mile-neutral", cells: [
        { text: x.node.properties.label || "(sans nom)", nodeId: x.node.id },
        { text: pertSharedIsMine(x.node) ? "publié par ce planning" : "abonnement" },
        { text: pertReviewDecisionLabel(x.item.decision) }, { text: x.item.text || "—", cls: "synth-pre" }] })));
    const content = pertCollabEl("div", "synth-content");
    content.appendChild(synthTable([{ text: "Jalon" }, { text: "Rôle" }, { text: "Décision" }, { text: "Commentaire" }], rows));
    ui.box.appendChild(content);
    content.addEventListener("click", e => {
      if (e.target && e.target.classList && e.target.classList.contains("synth-link")) ui.dlg.remove();
    });
  }
  // Mise à jour des abonnements faite dans la foulée (04/12/2026) : même constat que
  // « Mettre à jour mes abonnements », lu dans le fichier du pilote.
  if (res.refresh && res.refresh.length) {
    const t = pertCollabEl("h3", null, "Abonnements mis à jour depuis « " + (res.title || "ce fichier") + " »");
    t.id = "review-apply-refresh-title";
    ui.box.appendChild(t);
    ui.box.appendChild(pertCollabEl("p", "dialog-note",
      "Libellé, type, livrables et prévision relus ; l'engagement n'est jamais repris d'un fichier, il ne change qu'en revue."));
    const content = pertCollabEl("div", "synth-content");
    content.id = "review-apply-refresh";
    content.appendChild(synthTable([{ text: "Jalon" }, { text: "Propriétaire" }, { text: "Constat" }],
      res.refresh.map(r => ({
        cls: r.state === "differs" || r.state === "orphan" ? "synth-mile-alert"
           : (r.state === "late" || r.state === "missing" ? "synth-mile-neutral" : "synth-mile-safe"),
        cells: [{ text: r.label, nodeId: r.node.id }, { text: r.owner }, { text: r.text }] }))));
    ui.box.appendChild(content);
    content.addEventListener("click", e => {
      if (e.target && e.target.classList && e.target.classList.contains("synth-link")) ui.dlg.remove();
    });
  }
  pertCollabButtons(ui.box, [{ text: "Fermer", primary: true, id: "review-apply-close", run: () => ui.dlg.remove() }]);
}

// Exposition globale
window.pertReviewSanitize = pertReviewSanitize;
window.pertReviewIsLow = pertReviewIsLow;
window.pertReviewInScope = pertReviewInScope;
window.pertReviewDraft = pertReviewDraft;
window.pertReviewItem = pertReviewItem;
window.pertReviewOffsetRef = pertReviewOffsetRef;
window.pertReviewDueText = pertReviewDueText;
window.pertReviewEdit = pertReviewEdit;
window.pertReviewSetRef = pertReviewSetRef;
window.pertReviewDiscard = pertReviewDiscard;
window.pertReviewOutcome = pertReviewOutcome;
window.pertReviewClose = pertReviewClose;
window.pertReviewLostItems = pertReviewLostItems;
window.pertReviewRemovalImpact = pertReviewRemovalImpact;
window.pertReviewDecided = pertReviewDecided;
window.pertReviewLabel = pertReviewLabel;
window.pertReviewAnomalies = pertReviewAnomalies;
window.pertReviewFileName = pertReviewFileName;
window.pertReviewReport = pertReviewReport;
window.pertBuildReviewDeck = pertBuildReviewDeck;
window.pertExportReviewPptx = pertExportReviewPptx;
window.pertReviewStartApply = pertReviewStartApply;
window.pertReviewApplyFrom = pertReviewApplyFrom;
window.PERT_REVIEW_DECISIONS = PERT_REVIEW_DECISIONS;

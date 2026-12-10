// ─── Travail à plusieurs : fenêtres, revue, cadres de lots, filtres (v0.30) ──────
//
// La partie VISIBLE du travail à plusieurs. Les règles vivent ailleurs — jalons
// partagés dans src/shared.js, assemblage du maître dans src/assembly.js ; ce module
// ne calcule rien : il montre, et il déclenche.
//
//   - menu « Partage ▾ » de la toolbar ;
//   - fenêtre de SYNCHRONISATION (planning maître) : les fichiers désignés, ce qui a
//     changé dans chaque lot, l'impact sur le maître AVANT de l'accepter ;
//   - fenêtre « Jalons partagés et lots » : l'état des engagements, imprimable ;
//   - barre de REVUE : passer les jalons partagés un par un, dans le planning, avec ce
//     qui fixe leur date mis en évidence ;
//   - cadres de lots dessinés en fond, filtres « lot » et « jalons partagés ».
//
// Tout texte venu d'un fichier (titres de lots, libellés, commentaires de sauvegarde)
// est posé en textContent — jamais en innerHTML (règle C-01).
//
// Contrainte file:// : pur JS chargé en <script src>, aucune dépendance.

// ─── Menu « Partage ▾ » ─────────────────────────────────────────────────────────

function pertCollabMenuOptions() {
  return [
    { content: "◈ Jalons partagés et lots…", callback: () =>
        guardUI("Ouverture impossible", () => pertOpenCollabDialog()) },
    { content: "▶ Passer les jalons partagés en revue", callback: () =>
        guardUI("Revue impossible", () => pertReviewStart(false)) },
    null,
    { content: "⇄ S'abonner à des jalons partagés…", callback: () =>
        guardUI("Abonnement impossible", () => pertSharedStartSubscribe()) },
    { content: "⟳ Mettre à jour mes abonnements…", callback: () =>
        guardUI("Mise à jour impossible", () => pertSharedStartRefresh()) },
    { content: "✔ Appliquer une revue (fichier du pilote)…", callback: () =>
        guardUI("Application impossible", () => pertReviewStartApply()) },
    null,
    { content: "⇪ Synchroniser des lots… (planning maître)", callback: () =>
        guardUI("Synchronisation impossible", () => pertAsmStartSync()) },
    { content: "⎘ Nouveau lot à partir de ce planning", callback: () =>
        guardUI("Action impossible", () => pertSharedNewIdentity()) }
  ];
}

// ─── Synchronisation des lots ───────────────────────────────────────────────────
//
// Le pilote désigne les fichiers des lots (la désignation est manuelle : en file://,
// PertFlow ne peut pas aller lire un répertoire). Rien n'est appliqué tant qu'il n'a
// pas validé : la fenêtre montre d'abord, lot par lot, ce qui a changé, puis ce que
// l'intégration des lots COCHÉS fait au maître. Un lot s'accepte ou se refuse en bloc
// — son contenu appartient à son propriétaire, on ne le retouche pas ligne à ligne.

const pertAsmSync = { base: null, items: [], checked: {}, preview: null };

function pertAsmStartSync() {
  pertCollabPickFiles(true, files => pertAsmOpenSync(files));
}

const PERT_ASM_STATUS = {
  nouveau: "nouveau lot", maj: "mise à jour", identique: "déjà à jour",
  divergent: "à vérifier", refuse: "refusé"
};

function pertAsmOpenSync(files) {
  const base = pertAsmBase();
  const insp = pertAsmInspect(files, base);
  pertAsmSync.base = base;
  pertAsmSync.items = insp.items;
  pertAsmSync.checked = {};
  insp.items.forEach(it => {
    if (it.status === "nouveau" || it.status === "maj" || it.status === "divergent") {
      it.diff = pertAsmDiff(base, it.lm);
      // Coché d'office, sauf le cas douteux que le pilote doit choisir sciemment.
      pertAsmSync.checked[it.lot.lot_id] = it.status !== "divergent";
    }
  });
  const ui = pertCollabDialog("asm-dialog", "Synchroniser les lots — "
    + (base.meta.title || "planning maître"), "suivi-dialog-box");
  const content = pertCollabEl("div", "synth-content");
  content.id = "asm-content";
  ui.box.appendChild(content);
  pertCollabButtons(ui.box, [
    { text: "Annuler", id: "asm-cancel", run: () => ui.dlg.remove() },
    { text: "🖨 Imprimer / PDF", id: "asm-print", run: () => pertPrintDialog("asm-dialog") },
    { text: "Intégrer", id: "asm-apply", primary: true, run: () => pertAsmConfirmSync(ui.dlg) }
  ]);
  pertAsmRenderSync();
}

function pertAsmSelectedModels() {
  return pertAsmSync.items
    .filter(it => it.lot && pertAsmSync.checked[it.lot.lot_id] && it.status !== "refuse" && it.status !== "identique")
    .map(it => it.lm);
}

function pertAsmDiffSummary(d) {
  if (!d.count) return "aucun changement de contenu";
  const parts = [];
  if (d.added.length) parts.push("+" + d.added.length + " nœud(s)");
  if (d.removed.length) parts.push("−" + d.removed.length + " nœud(s)");
  if (d.modified.length) parts.push(d.modified.length + " modifié(s)");
  if (d.linksAdded || d.linksRemoved) parts.push("liens +" + d.linksAdded + " −" + d.linksRemoved);
  return parts.join(" · ");
}

function pertAsmDiffDetails(d) {
  const box = document.createElement("details");
  box.className = "asm-details";
  box.appendChild(pertCollabEl("summary", null, "Détail des changements"));
  const MAX = 40;
  const list = (title, rows, fmt) => {
    if (!rows.length) return;
    box.appendChild(pertCollabEl("div", "asm-details-title", title + " (" + rows.length + ")"));
    const ul = document.createElement("ul");
    rows.slice(0, MAX).forEach(r => ul.appendChild(pertCollabEl("li", null, fmt(r))));
    if (rows.length > MAX) ul.appendChild(pertCollabEl("li", "synth-empty", "… et " + (rows.length - MAX) + " autre(s)"));
    box.appendChild(ul);
  };
  const kind = r => (r.type === "pert/milestone" ? "◈ " : (r.type === "pert/activity" ? "▭ " : "")) + r.label;
  list("Ajoutés", d.added, kind);
  list("Supprimés", d.removed, kind);
  list("Modifiés", d.modified, r => kind(r) + " — " + (r.detail || r.fields.join(", ")));
  return box;
}

function pertAsmRenderSync() {
  const content = document.getElementById("asm-content");
  if (!content) return;
  const st = pertAsmSync;
  content.textContent = "";

  // 1) Les fichiers désignés
  const secLots = pertCollabEl("div", "synth-section");
  secLots.appendChild(pertCollabEl("h4", null, "Fichiers désignés"));
  st.items.forEach(it => {
    const card = pertCollabEl("div", "asm-lot asm-" + it.status);
    const head = pertCollabEl("label", "asm-lot-head");
    const cb = document.createElement("input");
    cb.type = "checkbox";
    const selectable = !!it.diff;
    cb.disabled = !selectable;
    cb.checked = selectable && !!st.checked[it.lot.lot_id];
    if (selectable) cb.dataset.lot = it.lot.lot_id;
    cb.addEventListener("change", () => {
      st.checked[it.lot.lot_id] = cb.checked;
      guardUI("Calcul de l'impact impossible", pertAsmRenderSync);
    });
    head.appendChild(cb);
    let title = (it.lot && it.lot.title) || it.name;
    if (it.status === "maj" || it.status === "divergent") title += " — rév. " + it.entry.revision + " → " + it.lot.revision;
    else if (it.lot && it.lot.revision) title += " — rév. " + it.lot.revision;
    head.appendChild(pertCollabEl("span", "asm-lot-title", title));
    head.appendChild(pertCollabEl("span", "asm-lot-status", PERT_ASM_STATUS[it.status] || it.status));
    card.appendChild(head);
    let sub = it.name;
    if (it.lot && it.lot.saved_at) {
      sub += " · sauvegardé le " + pertFormatStamp(it.lot.saved_at) + (it.lot.saved_by ? " par " + it.lot.saved_by : "");
    }
    card.appendChild(pertCollabEl("div", "asm-lot-sub", sub));
    if (it.lot && it.lot.comment) card.appendChild(pertCollabEl("div", "asm-lot-comment", "« " + it.lot.comment + " »"));
    if (it.reason) card.appendChild(pertCollabEl("div", "asm-lot-reason", "Refusé : " + it.reason));
    if (it.warn) card.appendChild(pertCollabEl("div", "asm-lot-reason", "Attention : " + it.warn));
    if (it.diff) {
      card.appendChild(pertCollabEl("div", "asm-lot-diff", pertAsmDiffSummary(it.diff)));
      it.diff.shared.forEach(s => card.appendChild(pertCollabEl("div",
        "asm-lot-shared" + (s.kind === "engagement" || s.kind === "retire" ? " asm-alert" : ""),
        "◈ « " + s.label + " » : " + s.text)));
      if (it.diff.added.length || it.diff.removed.length || it.diff.modified.length) {
        card.appendChild(pertAsmDiffDetails(it.diff));
      }
    }
    secLots.appendChild(card);
  });
  content.appendChild(secLots);

  // 2) L'impact des lots cochés — calculé hors écran, rien n'est encore appliqué.
  const models = pertAsmSelectedModels();
  const applyBtn = document.getElementById("asm-apply");
  st.preview = models.length ? pertAsmPreview(st.base, models, []) : null;
  if (applyBtn) {
    applyBtn.textContent = models.length ? "Intégrer " + models.length + " lot(s)" : "Intégrer";
    applyBtn.disabled = !models.length || !st.preview.ok;
  }
  const secImp = pertCollabEl("div", "synth-section");
  secImp.id = "asm-impact";
  secImp.appendChild(pertCollabEl("h4", null, "Impact sur le planning maître"));
  if (!st.preview) {
    secImp.appendChild(pertCollabEl("div", "synth-empty", "Aucun lot à intégrer."));
    content.appendChild(secImp);
    return;
  }
  const pv = st.preview;
  if (!pv.ok) {
    const warn = pertCollabEl("div", "asm-cycle");
    warn.id = "asm-cycle";
    warn.appendChild(pertCollabEl("div", "asm-cycle-title",
      "Boucle entre lots : l'intégration rendrait tout le planning incalculable."));
    if (pv.cycle.length) {
      warn.appendChild(pertCollabEl("div", null,
        pv.cycle.map(c => "« " + c.label + " » (" + c.lot + ")").join("  →  ")));
    }
    warn.appendChild(pertCollabEl("div", "synth-hint",
      "Chaque lot est sain pris seul ; la boucle n'existe qu'une fois les lots réunis. Décochez "
      + "un des lots en cause, et faites corriger la dépendance par son propriétaire."));
    secImp.appendChild(warn);
    content.appendChild(secImp);
    return;
  }
  const ov = pertCollabEl("div", "synth-overview");
  synthKV(ov, "Fin de projet", (pv.endBefore ? pertIsoToLabel(pv.endBefore) + " → " : "") + pertIsoToLabel(pv.endAfter));
  synthKV(ov, "Engagements non tenus", pv.missedBefore + " → " + pv.missedAfter);
  secImp.appendChild(ov);
  if (pv.shared.length) {
    const rows = pv.shared.map(r => ({
      cls: r.missedAfter ? "synth-mile-alert" : (r.fed ? "synth-mile-safe" : "synth-mile-neutral"),
      cells: [
        { text: r.label }, { text: r.owner },
        { text: r.dueISO ? pertIsoToLabel(r.dueISO) : "—", cls: "num" },
        { text: r.efBefore ? pertIsoToLabel(r.efBefore) : "—", cls: "num" },
        { text: r.efAfter ? pertIsoToLabel(r.efAfter) : "—", cls: "num" },
        { text: !r.fed ? "non alimenté" : (r.missedAfter ? (r.missedBefore ? "non tenu" : "DEVIENT non tenu")
                                                         : (r.missedBefore ? "redevient tenu" : "tenu")) }
      ]
    }));
    secImp.appendChild(synthTable([{ text: "Jalon partagé" }, { text: "Propriétaire" },
      { text: "Engagement", cls: "num" }, { text: "Prévu avant", cls: "num" },
      { text: "Prévu après", cls: "num" }, { text: "État" }], rows));
  } else {
    secImp.appendChild(pertCollabEl("div", "synth-empty",
      "Aucun jalon partagé : ces lots ne dépendent pas encore les uns des autres."));
  }
  content.appendChild(secImp);
  if (pv.anomalies.length) {
    const secAn = pertCollabEl("div", "synth-section");
    secAn.id = "asm-anomalies";
    secAn.appendChild(pertCollabEl("h4", null, "Points à traiter avec les propriétaires des lots"));
    const ul = document.createElement("ul");
    ul.className = "asm-anomalies";
    pv.anomalies.forEach(a => ul.appendChild(pertCollabEl("li", null, a.text)));
    secAn.appendChild(ul);
    content.appendChild(secAn);
  }
}

function pertAsmConfirmSync(dlg) {
  const st = pertAsmSync;
  if (!st.preview || !st.preview.ok) return;
  const first = !pertAsmActive();
  const nb = pertAsmSelectedModels().length;
  const missed = st.preview.missedAfter;
  pertAsmApply(st.preview.merged);
  dlg.remove();
  st.preview = null;
  if (first && window.pertZoomToFit) pertZoomToFit();
  showToast(nb + " lot(s) intégré(s)" + (missed ? " — " + missed + " engagement(s) non tenu(s)" : "")
    + ". Ctrl+Z annule la synchronisation.");
  // La suite naturelle d'une synchronisation est la revue des engagements.
  pertCollabTab = "jalons";
  pertOpenCollabDialog();
}

// ─── Fenêtre « Jalons partagés et lots » ────────────────────────────────────────

const PERT_COLLAB_TABS = [
  { id: "jalons", label: "Jalons partagés", chapter: "Jalons partagés" },
  { id: "lots", label: "Lots", chapter: "Lots du planning maître" },
  { id: "revues", label: "Revues", chapter: "Revues des engagements" }
];
let pertCollabTab = "jalons";

function pertSelectCollabTab(name) {
  const tabs = document.querySelectorAll("#collab-tabs .synth-tab");
  const panels = document.querySelectorAll("#collab-content .synth-panel");
  if (!tabs.length) return;
  let known = false;
  tabs.forEach(t => { if (t.dataset.tab === name) known = true; });
  if (!known) name = tabs[0].dataset.tab;
  pertCollabTab = name;
  tabs.forEach(t => {
    const on = t.dataset.tab === name;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  panels.forEach(p => p.classList.toggle("active", p.dataset.panel === name));
  const c = document.getElementById("collab-content");
  if (c) c.scrollTop = 0;
}

// Constats de l'assemblage à l'écran (abonnements périmés, jalons sans propriétaire).
function pertCollabLiveAnomalies() {
  if (!pertAsmActive()) return [];
  const model = pertAsmModelFromLive();
  const byId = {};
  window.pertGraph._nodes.forEach(n => {
    if (n.type === "pert/milestone" && n.properties.uid) byId[n.properties.uid] = { dueISO: pertDueISO(n) };
  });
  return pertAsmAnomalies(model, window.pertMeta.assembly, window.pertMeta, { byId: byId });
}

// Cellule « ce qui fixe la date » : les premiers maillons de la chaîne déterminante.
function pertCollabChainCell(node) {
  const chain = pertDrivingChain(node).slice(0, 3);
  const span = document.createElement("span");
  if (!chain.length) { span.textContent = "—"; return span; }
  chain.forEach((n, i) => {
    if (i) span.appendChild(document.createTextNode(" ← "));
    const lot = pertNodeLotId(n) ? pertLotTitle(pertNodeLotId(n)) : "";
    span.appendChild(synthNodeLink((n.properties.label || "(sans nom)") + (lot ? " (" + lot + ")" : ""), n.id));
  });
  return span;
}

// Cellule « Type » : la pastille colorée de la synthèse (DOTD / COTD / Ingénierie),
// « — » pour un jalon sans type.
function pertCollabTagCell(r) {
  return r.tag ? { node: synthTagNode(r.tag) } : { text: "—" };
}

function pertCollabFilterButton(filter, title) {
  const b = synthEl("button", "synth-goto", "🔎");
  b.type = "button";
  b.title = title;
  b.addEventListener("click", () => {
    pertCloseReportDialogs();
    pertClearFilterSearch();
    applyFilter(filter);
    updateFilterTrigger();
  });
  return b;
}

function pertCollabSection(parent, title, action, contentNode, emptyMsg, hint) {
  const sec = synthEl("div", "synth-section");
  const head = synthEl("div", "suivi-section-head");
  head.appendChild(synthEl("h4", null, title));
  if (action) head.appendChild(action);
  sec.appendChild(head);
  if (hint) sec.appendChild(synthEl("p", "synth-hint", hint));
  if (contentNode) sec.appendChild(contentNode);
  else sec.appendChild(synthEl("div", "synth-empty", emptyMsg || "—"));
  parent.appendChild(sec);
  return sec;
}

function pertRenderCollab() {
  const bar = document.getElementById("collab-tabs");
  const c = document.getElementById("collab-content");
  if (!bar || !c) return;
  const meta = window.pertMeta || {};
  const master = pertAsmActive();
  const rows = pertSharedRows();
  const missed = rows.filter(r => r.missed);
  const anomalies = pertCollabLiveAnomalies();
  bar.textContent = "";
  c.textContent = "";
  const panels = {};
  PERT_COLLAB_TABS.forEach(t => {
    if (t.id === "lots" && !master) return;
    if (t.id === "revues" && !meta.review) return;
    const b = synthEl("button", "synth-tab", t.label);
    b.type = "button";
    b.dataset.tab = t.id;
    b.setAttribute("role", "tab");
    const nb = t.id === "jalons" ? missed.length : (t.id === "lots" ? anomalies.length : 0);
    if (nb) b.appendChild(synthEl("span", "synth-tab-badge", String(nb)));
    b.addEventListener("click", () => pertSelectCollabTab(t.id));
    bar.appendChild(b);
    const p = synthEl("div", "synth-panel");
    p.dataset.panel = t.id;
    p.appendChild(synthEl("h3", "synth-chapter", t.chapter));
    c.appendChild(p);
    panels[t.id] = p;
  });

  // ── Onglet Jalons partagés ──
  const pj = panels.jalons;
  const ov = synthEl("div", "synth-overview");
  synthKV(ov, "Planning", meta.title || "—");
  synthKV(ov, "Rôle", master ? "planning maître — " + meta.assembly.lots.length + " lot(s)"
    : (meta.revision ? "lot — révision " + meta.revision : "planning non encore sauvegardé"));
  synthKV(ov, "Jalons partagés", String(rows.length));
  if (master) synthKV(ov, "Engagements non tenus", String(missed.length));
  else {
    synthKV(ov, "Publiés par ce planning", String(rows.filter(r => r.mine).length));
    synthKV(ov, "Abonnements", String(rows.filter(r => !r.mine).length));
  }
  if (master && meta.assembly.prev_synced_at) {
    synthKV(ov, "Synchronisation précédente", pertFormatStamp(meta.assembly.prev_synced_at));
  }
  pj.appendChild(ov);

  const unit = meta.unit || "j";
  const slipText = r => (r.slip === null || r.slip === 0) ? "—"
    : (r.slip > 0 ? "+" : "−") + Math.abs(r.slip) + " " + unit;
  const forecastText = r => r.fed ? pertOffsetLabel(r.ef) : (r.forecast ? pertIsoToLabel(r.forecast) + " *" : "—");

  const missedTable = missed.length ? synthTable(
    [{ text: "Jalon" }, { text: "Type" }, { text: "Propriétaire" }, { text: "Attendu par" }, { text: "Engagement", cls: "num" },
     { text: "Prévu", cls: "num" }, { text: "Écart", cls: "num" }, { text: "Depuis synchro", cls: "num" },
     { text: "Ce qui fixe la date" }, { text: "", cls: "synth-goto-col" }],
    missed.map(r => ({ cls: "synth-mile-alert", cells: [
      { text: r.label, nodeId: r.node.id }, pertCollabTagCell(r), { text: r.owner }, { text: r.consumers.join(", ") || "—" },
      { text: r.dueLabel, cls: "num" }, { text: forecastText(r), cls: "num" },
      { text: pertSharedGapText(r.gap), cls: "num" }, { text: slipText(r), cls: "num" },
      { node: pertCollabChainCell(r.node) },
      { node: pertCollabFilterButton({ type: "shared", value: r.uid },
          "Mettre en évidence ce jalon et ce qui fixe sa date"), cls: "synth-goto-col" }
    ] }))) : null;
  const secMissed = pertCollabSection(pj, "Engagements non tenus (" + missed.length + ")",
    missed.length ? pertCollabFilterButton({ type: "shared", value: "missed" },
      "Mettre en évidence les jalons partagés non tenus") : null,
    missedTable, "Aucun engagement manqué : chaque jalon partagé est prévu avant sa date.",
    "Un jalon partagé est non tenu quand sa date prévue — calculée depuis ce qui l'alimente — "
    + "dépasse la date sur laquelle son propriétaire s'est engagé. La dernière colonne remonte "
    + "la chaîne des prédécesseurs qui fixent cette date : c'est là qu'il faut agir.");
  secMissed.id = "collab-missed";

  const allTable = rows.length ? synthTable(
    [{ text: "Jalon" }, { text: "Type" }, { text: "Propriétaire" }, { text: "Alimenté par" }, { text: "Attendu par" },
     { text: "Engagement", cls: "num" }, { text: "Prévu", cls: "num" }, { text: "Écart", cls: "num" },
     { text: "", cls: "synth-goto-col" }],
    rows.map(r => ({ cls: "synth-mile-" + r.state, cells: [
      { text: r.label, nodeId: r.node.id }, pertCollabTagCell(r), { text: r.owner + (r.mine ? " (ce planning)" : "") },
      { text: r.fed ? r.producers.join(", ") : "—" }, { text: r.consumers.join(", ") || "—" },
      { text: r.dueLabel, cls: "num" }, { text: forecastText(r), cls: "num" },
      { text: r.fed ? pertSharedGapText(r.gap) : "non alimenté ici", cls: "num" },
      { node: pertCollabFilterButton({ type: "shared", value: r.uid },
          "Mettre en évidence ce jalon et ce qui fixe sa date"), cls: "synth-goto-col" }
    ] }))) : null;
  const secAll = pertCollabSection(pj, "Tous les jalons partagés (" + rows.length + ")",
    rows.length ? pertCollabFilterButton({ type: "shared", value: "all" },
      "Mettre en évidence tous les jalons partagés") : null,
    allTable,
    "Aucun jalon partagé. Publiez un jalon (clic droit sur le jalon) ou abonnez-vous à ceux d'un "
    + "autre planning (Partage ▾).",
    rows.some(r => !r.fed && r.forecast)
      ? "* date prévue lue dans le fichier où l'abonnement a été mis à jour (indicative)." : null);
  secAll.id = "collab-all";

  // ── Onglet Lots (planning maître) ──
  if (panels.lots) {
    const pl = panels.lots;
    const lots = meta.assembly.lots;
    const table = synthTable(
      [{ text: "Lot" }, { text: "Révision", cls: "num" }, { text: "Sauvegardé" }, { text: "Commentaire" },
       { text: "Synchronisé le" }, { text: "Nœuds", cls: "num" }, { text: "T0", cls: "num" },
       { text: "", cls: "synth-goto-col" }],
      lots.map(l => {
        const actions = document.createElement("span");
        actions.appendChild(pertCollabFilterButton({ type: "lot", value: l.lot_id },
          "Mettre en évidence ce lot dans le planning"));
        const rm = synthEl("button", "synth-goto", "✕");
        rm.type = "button";
        rm.title = "Retirer ce lot du planning maître";
        rm.addEventListener("click", () => guardUI("Retrait impossible", () => {
          // Revue en cours : dire ce que le retrait fait perdre AVANT de retirer (04/12/2026).
          const imp = window.pertReviewRemovalImpact ? pertReviewRemovalImpact(l.lot_id) : { lost: [], unbound: [] };
          let warn = "";
          if (imp.lost.length) {
            warn += "\n\n⚠ La revue en cours porte des décisions sur " + imp.lost.length + " jalon(s) qui "
              + "disparaîtront du maître : " + imp.lost.join(", ") + ". Elles seront abandonnées à la clôture.";
          }
          if (imp.unbound.length) {
            warn += "\n\n⚠ La revue en cours porte des décisions sur " + imp.unbound.length + " jalon(s) que "
              + "d'autres lots attendent et que plus rien ne calculera : " + imp.unbound.join(", ")
              + ". Ils ne pourront plus paraître non tenus.";
          }
          if (!window.confirm("Retirer le lot « " + l.title + " » du planning maître ?\n"
              + "Ses nœuds disparaissent du maître (le fichier du lot n'est pas touché). Ctrl+Z annule." + warn)) return;
          pertAsmRemoveLot(l.lot_id);
          pertRenderCollab();
        }));
        actions.appendChild(rm);
        return [
          { text: l.title }, { text: l.revision ? String(l.revision) : "—", cls: "num" },
          { text: (l.saved_at ? pertFormatStamp(l.saved_at) : "—") + (l.saved_by ? " · " + l.saved_by : "") },
          { text: l.comment || "—" }, { text: l.synced_at ? pertFormatStamp(l.synced_at) : "—" },
          { text: String(l.count), cls: "num" }, { text: l.t0 ? pertIsoToLabel(l.t0) : "—", cls: "num" },
          { node: actions, cls: "synth-goto-col" }
        ];
      }));
    pertCollabSection(pl, "Lots intégrés (" + lots.length + ")", null, table, null,
      "Le maître porte une copie de chaque lot, à la révision indiquée. Il n'est jamais plus à "
      + "jour que la dernière synchronisation : c'est voulu, le planning ne change que quand le "
      + "pilote l'a décidé.").id = "collab-lots";
    let anNode = null;
    if (anomalies.length || pertAsm.tampered) {
      anNode = document.createElement("ul");
      anNode.className = "asm-anomalies";
      if (pertAsm.tampered) anNode.appendChild(synthEl("li", null,
        "Le contenu des lots a été modifié hors synchronisation : resynchronisez les lots."));
      anomalies.forEach(a => anNode.appendChild(synthEl("li", null, a.text)));
    }
    pertCollabSection(pl, "Points à traiter avec les propriétaires des lots", null, anNode,
      "Rien à signaler.").id = "collab-anomalies";
  }
  if (panels.revues) pertRenderCollabReviews(panels.revues);
  pertSelectCollabTab(pertCollabTab);
}

// v0.32 Onglet « Revues » : le relevé en cours (à reprendre) et le journal des revues
// closes, chacune avec son compte rendu.
function pertRenderCollabReviews(panel) {
  const st = window.pertMeta.review;
  const count = (items, dec) => Object.keys(items).filter(u => items[u].decision === dec).length;
  const commented = (items) => Object.keys(items).filter(u => items[u].text).length;
  const crButton = (id) => {
    const b = synthEl("button", "synth-goto review-cr", "⬇ CR");
    b.type = "button";
    b.title = "Télécharger le compte rendu (PowerPoint)";
    b.addEventListener("click", () => guardUI("Export impossible", () => pertExportReviewPptx(id)));
    return b;
  };
  let draftNode = null;
  if (st.draft) {
    const d = st.draft;
    draftNode = document.createElement("div");
    const ov = synthEl("div", "synth-overview");
    synthKV(ov, "Ouverte le", pertIsoToLabel(d.date));
    synthKV(ov, "Référence", d.ref || "—");
    synthKV(ov, "Décisions notées", String(Object.keys(d.items).length));
    draftNode.appendChild(ov);
    const acts = synthEl("div", "dialog-buttons");
    const mk = (text, title, fn, cls) => {
      const b = synthEl("button", cls || null, text);
      b.type = "button"; b.title = title;
      b.addEventListener("click", () => guardUI("Action impossible", fn));
      acts.appendChild(b);
    };
    mk("Abandonner le relevé", "Effacer les décisions notées (Ctrl+Z les rend)", () => {
      if (!window.confirm("Abandonner le relevé en cours ? Ctrl+Z le rend.")) return;
      pertReviewDiscard();
      pertRenderCollab();
    });
    mk("⬇ Compte rendu", "Compte rendu du relevé en cours (PowerPoint)", () => pertExportReviewPptx());
    mk("▶ Reprendre la revue", "Reprendre la revue là où elle en était", () => pertReviewStart(pertReview.scope), "primary");
    draftNode.appendChild(acts);
  }
  pertCollabSection(panel, "Revue en cours", null, draftNode,
    "Aucune revue en cours. Lancez-en une avec « Passer en revue » : les décisions notées restent dans le fichier jusqu'à la clôture.").id = "collab-review-draft";
  const journal = st.journal.slice().reverse();
  const table = journal.length ? synthTable(
    [{ text: "Revue du" }, { text: "Référence" }, { text: "Close le" }, { text: "Modifiés", cls: "num" },
     { text: "À instruire", cls: "num" }, { text: "Commentés", cls: "num" }, { text: "", cls: "synth-goto-col" }],
    journal.map(e => [{ text: pertIsoToLabel(e.date) }, { text: e.ref || "—" },
      { text: e.closed_at ? pertFormatStamp(e.closed_at) : "—" },
      { text: String(count(e.items, "modifie")), cls: "num" }, { text: String(count(e.items, "instruire")), cls: "num" },
      { text: String(commented(e.items)), cls: "num" }, { node: crButton(e.id), cls: "synth-goto-col" }])) : null;
  pertCollabSection(panel, "Revues closes (" + journal.length + ")", null, table,
    "Aucune revue close dans ce fichier.",
    "Une revue close est figée : chaque lot l'applique en une fois (Partage ▾ → Appliquer une revue) en "
    + "désignant ce fichier, et la synchronisation suivante signale ceux qui ne l'ont pas encore fait."
    + (st.applied.length ? " Revues appliquées dans ce planning : " + st.applied.length + "." : "")).id = "collab-review-journal";
}

function pertOpenCollabDialog() {
  if (window.pertRecalc) pertRecalc();
  pertRenderCollab();
  const d = document.getElementById("collab-dialog");
  if (d) d.style.display = "flex";
}

function pertCloseCollabDialog() {
  const d = document.getElementById("collab-dialog");
  if (d) d.style.display = "none";
}

// ─── Export Excel de la fenêtre (retour d'essai du 16/11/2026) ──────────────────
//
// Demande : reprendre le suivi des jalons partagés dans un ERP par copier-coller. Le
// classeur est donc fait pour être COLLÉ, pas pour être lu comme un rapport : une
// ligne d'en-tête, une ligne par jalon, aucune cellule fusionnée, des dates en vraies
// dates (format court du poste) et des écarts en nombres signés (+ = retard). L'uid
// figure en colonne : c'est la clé stable qui permet à l'ERP de rapprocher deux
// exports successifs. Même source que la fenêtre (pertSharedRows) : l'export ne peut
// pas dire autre chose que l'écran.

const PERT_COLLAB_XLSX_HEADERS = ["Jalon", "Type", "Identifiant", "Propriétaire", "Publié par ce planning",
  "Alimenté par", "Attendu par", "Engagement", "Prévu", "Origine de la prévision",
  "Écart (+ = retard)", "Glissement depuis synchro", "Unité", "État", "Ce qui fixe la date"];

function pertCollabIsoDate(iso) {
  return pertCollabIso(iso) ? new Date(iso + "T00:00:00") : null;
}

function pertCollabStateLabel(r) {
  if (r.missed) return "Non tenu";
  if (!r.dueISO) return "Sans engagement";
  if (!r.fed) return "Non alimenté ici";
  return "Tenu";
}

function pertCollabChainText(node) {
  const chain = pertDrivingChain(node);
  const txt = chain.slice(0, 3).map(n => {
    const lot = pertNodeLotId(n) ? pertLotTitle(pertNodeLotId(n)) : "";
    return (n.properties.label || "(sans nom)") + (lot ? " (" + lot + ")" : "");
  }).join(" ← ");
  return txt + (chain.length > 3 ? " ← …" : "");
}

function pertBuildCollabXlsx() {
  const HEAD = { bold: true, fill: "#CCFFCC" };
  const DATE = { fmt: "date-short" };
  const LATE = { fill: "#F8D0D0" };
  const meta = window.pertMeta || {};
  const unit = meta.unit || "j";
  const unitLabel = unit === "sem" ? "semaines" : (unit === "mois" ? "mois" : "jours");
  const num = v => (v === null || v === undefined || !isFinite(v)) ? null : pertXlsxNum(v);

  const rows = [PERT_COLLAB_XLSX_HEADERS.map(h => pertXlsxText(h, HEAD))];
  pertSharedRows().forEach(r => {
    // Prévu : calculé ici quand le jalon est alimenté dans ce planning ; sinon la
    // prévision lue chez le propriétaire à la dernière mise à jour (indicative).
    const forecastISO = r.fed ? r.efISO : r.forecast;
    const origin = r.fed ? "calculée dans ce planning"
      : (r.forecast ? "indicative (" + (r.forecast_from || r.owner) + ")" : "");
    const state = pertCollabStateLabel(r);
    rows.push([
      pertXlsxText(r.label),
      r.tag ? pertXlsxText(r.tag.label) : null,
      pertXlsxText(r.uid),
      pertXlsxText(r.owner),
      pertXlsxText(r.mine ? "Oui" : "Non"),
      pertXlsxText(r.fed ? r.producers.join(", ") : ""),
      pertXlsxText(r.consumers.join(", ")),
      r.dueISO ? pertXlsxDate(pertCollabIsoDate(r.dueISO), DATE) : null,
      pertCollabIsoDate(forecastISO) ? pertXlsxDate(pertCollabIsoDate(forecastISO), DATE) : null,
      pertXlsxText(origin),
      num(r.gap),
      num(r.slip),
      pertXlsxText(unitLabel),
      pertXlsxText(state, r.missed ? LATE : null),
      pertXlsxText(r.fed ? pertCollabChainText(r.node) : ""),
    ]);
  });
  const sheets = [{ name: "Jalons partagés", rows, freeze: { col: 0, row: 1 },
    cols: [{ width: 30 }, { width: 11 }, { width: 22 }, { width: 18 }, { width: 10 }, { width: 22 }, { width: 22 },
      { width: 12 }, { width: 12 }, { width: 24 }, { width: 10 }, { width: 10 }, { width: 9 },
      { width: 16 }, { width: 50 }] }];

  // Seconde feuille, planning maître seulement : à quelle révision chaque lot est intégré.
  if (pertAsmActive()) {
    const lRows = [["Lot", "Identifiant", "Révision", "Sauvegardé le", "Par", "Commentaire",
      "Synchronisé le", "Nœuds", "T0"].map(h => pertXlsxText(h, HEAD))];
    meta.assembly.lots.forEach(l => lRows.push([
      pertXlsxText(l.title), pertXlsxText(l.lot_id), num(l.revision || null),
      pertCollabIsoDate((l.saved_at || "").slice(0, 10)) ? pertXlsxDate(pertCollabIsoDate(l.saved_at.slice(0, 10)), DATE) : null,
      pertXlsxText(l.saved_by || ""), pertXlsxText(l.comment || ""),
      pertCollabIsoDate((l.synced_at || "").slice(0, 10)) ? pertXlsxDate(pertCollabIsoDate(l.synced_at.slice(0, 10)), DATE) : null,
      num(l.count),
      pertCollabIsoDate(l.t0) ? pertXlsxDate(pertCollabIsoDate(l.t0), DATE) : null,
    ]));
    sheets.push({ name: "Lots", rows: lRows, freeze: { col: 0, row: 1 },
      cols: [{ width: 20 }, { width: 22 }, { width: 9 }, { width: 12 }, { width: 14 }, { width: 36 },
        { width: 12 }, { width: 8 }, { width: 12 }] });
  }
  return pertXlsxBuild(sheets);
}

function pertExportCollabXlsx() {
  if (window.pertRecalc) pertRecalc();
  if (!pertSharedRows().length) { showToast("Aucun jalon partagé à exporter", true); return; }
  const u8 = pertBuildCollabXlsx();
  const name = (window.pertProjectFilename ? pertProjectFilename() : "pertflow") + "_jalons_partages.xlsx";
  pertDownloadBlob(u8, name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  showToast("Export des jalons partagés : " + name);
}

window.pertBuildCollabXlsx = pertBuildCollabXlsx;
window.pertExportCollabXlsx = pertExportCollabXlsx;

// ─── Revue pas à pas des jalons partagés ────────────────────────────────────────
//
// Une revue se fait DANS le planning, pas dans un tableau : la barre flotte au-dessus
// du canvas et mène d'un jalon partagé au suivant. À chaque pas le jalon est centré,
// tout est estompé sauf lui, la chaîne qui fixe sa date et ceux qui l'attendent, et le
// panneau s'ouvre sur sa synthèse (engagement, prévision, écart, chaîne). Ordre :
// celui des engagements. La case « non tenus seulement » restreint le parcours.

// v0.32 : trois périmètres (tous / non tenus / non tenus et marge faible) et, à chaque
// pas, la DÉCISION du pilote (src/review.js) — décision, nouvel engagement, texte.
const pertReview = { active: false, uid: null, scope: "all" };

function pertReviewList() {
  return pertSharedRows().filter(r => pertReviewInScope(r, pertReview.scope));
}

const PERT_REVIEW_SCOPE_EMPTY = {
  missed: "Aucun engagement non tenu à passer en revue",
  risk: "Aucun engagement non tenu, à marge faible ou sans calcul à passer en revue"
};

// scope : "all" | "missed" | "risk" ; un booléen est accepté (true = non tenus).
function pertReviewStart(scope) {
  if (scope === true) scope = "missed";
  if (scope !== "missed" && scope !== "risk") scope = "all";
  pertReview.scope = scope;
  const list = pertReviewList();
  if (!list.length) {
    showToast(PERT_REVIEW_SCOPE_EMPTY[scope] || "Ce planning ne porte aucun jalon partagé", scope === "all");
    return;
  }
  pertCloseReportDialogs();
  pertReview.active = true;
  const bar = document.getElementById("review-bar");
  if (bar) bar.hidden = false;
  const sel = document.getElementById("review-scope");
  if (sel) sel.value = scope;
  const d = pertReviewDraft(false);
  const ref = document.getElementById("review-ref");
  if (ref) ref.value = d ? d.ref : "";
  pertReviewShow(list[0].uid);
}

function pertReviewStop() {
  pertReview.active = false;
  pertReview.uid = null;
  const bar = document.getElementById("review-bar");
  if (bar) bar.hidden = true;
  // On ne lève que le filtre posé par la revue elle-même.
  const f = window.pertFilter;
  if (f && f.type === "shared" && f.value !== "all" && f.value !== "missed") {
    applyFilter(null, true);
    updateFilterTrigger();
  }
}

function pertReviewStep(delta) {
  const list = pertReviewList();
  if (!list.length) { pertReviewStop(); showToast("Plus aucun jalon à passer en revue"); return; }
  let i = list.findIndex(r => r.uid === pertReview.uid);
  i = (i === -1) ? 0 : (i + delta + list.length) % list.length;
  pertReviewShow(list[i].uid);
}

// Champs de décision du jalon courant, et résumé du relevé.
function pertReviewFillDecision() {
  const it = pertReview.uid ? pertReviewItem(pertReview.uid) : { decision: "maintenu", due: "", offset: null, text: "" };
  const set = (id, v) => { const e = document.getElementById(id); if (e && e.value !== v) e.value = v; };
  set("review-decision", it.decision);
  set("review-due", it.due);
  set("review-text", it.text);
  // Jalon réglé en T0 + X chez son porteur : saisie en T0 + X au lieu de la date.
  const ref = pertReview.uid ? pertReviewOffsetRef(pertSharedNodeByUid(pertReview.uid)) : null;
  const show = (id, on) => { const e = document.getElementById(id); if (e) e.style.display = on ? "" : "none"; };
  show("review-due-field", !ref);
  show("review-offset-field", !!ref);
  const txt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  if (ref) {
    set("review-offset", it.offset !== null ? String(it.offset) : "");
    txt("review-offset-t0", "T0 (" + pertIsoToLabel(ref.t0) + ") +");
    txt("review-offset-unit", ref.meta.unit);
    txt("review-offset-date", it.due ? "→ " + pertIsoToLabel(it.due) : "");
  }
  const row = document.querySelector("#review-bar .review-decision");
  if (row) row.className = "review-row review-decision review-" + it.decision;
  const d = pertReviewDraft(false);
  const n = d ? Object.keys(d.items).length : 0;
  const sum = document.getElementById("review-summary");
  if (sum) sum.textContent = n ? n + " décision" + (n > 1 ? "s" : "") + " notée" + (n > 1 ? "s" : "") : "";
}

function pertReviewShow(uid) {
  const list = pertReviewList();
  const i = list.findIndex(r => r.uid === uid);
  if (i === -1) { pertReviewStep(0); return; }
  const r = list[i];
  pertReview.uid = uid;
  pertClearFilterSearch();
  applyFilter({ type: "shared", value: uid }, true);
  updateFilterTrigger();
  // Sélection + centrage SANS pertFocusNode, qui lèverait le filtre qu'on vient de poser.
  const canvas = window.pertCanvas;
  canvas.selectNode(r.node);
  const el = canvas.canvas, ds = canvas.ds;
  ds.offset[0] = (el.width / 2) / ds.scale - (r.node.pos[0] + r.node.size[0] / 2);
  ds.offset[1] = (el.height / 2) / ds.scale - (r.node.pos[1] + r.node.size[1] / 2);
  canvas.setDirty(true, true);
  showProperties(r.node);
  pertSelectPanelTab("synthese");

  const set = (id, text) => { const e = document.getElementById(id); if (e) e.textContent = text; };
  set("review-count", (i + 1) + " / " + list.length);
  set("review-name", r.label);
  let who = r.owner;
  if (r.consumers.length) who += " → " + r.consumers.join(", ");
  set("review-who", who);
  const oref = pertReviewOffsetRef(r.node);
  let info = (r.tag ? r.tag.label + " · " : "") + "engagement "
    + (oref ? pertReviewDueText(r.dueISO, oref.offset) : r.dueLabel);
  if (r.fed) {
    info += " · prévu " + pertOffsetLabel(r.ef) + " · " + pertSharedGapText(r.gap);
    if (!r.missed && r.slack !== null && r.slack !== undefined) {
      info += " · marge " + Math.round(r.slack * 100) / 100 + " " + ((window.pertMeta || {}).unit || "j")
        + (pertReviewIsLow(r) ? " (faible)" : "");
    }
  } else if (r.unbound) {
    info += " · ⚠ plus rien ne calcule sa date (" + r.unbound + ") : il ne peut pas paraître non tenu";
  } else info += " · non alimenté ici";
  set("review-info", info);
  const bar = document.getElementById("review-bar");
  if (bar) bar.className = "review-" + (r.state === "alert" ? "alert" : (pertReviewIsLow(r) ? "neutral" : r.state));
  pertReviewFillDecision();
}

// Une saisie dans la barre : écrite par le SEUL chemin d'écriture (pertReviewEdit).
function pertReviewOnEdit(change) {
  if (!pertReview.uid) return;
  pertReviewEdit(pertReview.uid, change);
  pertReviewFillDecision();
}

function pertReviewOnClose() {
  const d = pertReviewDraft(false);
  const n = d ? Object.keys(d.items).length : 0;
  if (!n) { showToast("Aucune décision à enregistrer : tous les jalons sont maintenus, sans commentaire", true); return; }
  const lost = pertReviewLostItems(d).length;
  if (!window.confirm("Clore la revue (" + n + " décision" + (n > 1 ? "s" : "") + ") ?\n"
      + "Les décisions sont figées dans ce fichier ; les engagements que vous portez sont modifiés "
      + "tout de suite. Chaque lot appliquera ensuite la revue en une fois (Partage ▾ → Appliquer "
      + "une revue), en désignant ce fichier une fois sauvegardé. Ctrl+Z annule."
      + (lost ? "\n\n⚠ " + lost + " décision(s) portent sur des jalons qui ne sont plus dans ce planning "
        + "(lot retiré, jalon supprimé) : elles seront abandonnées." : ""))) return;
  const e = pertReviewClose();
  if (!e) return;
  pertReviewStop();
  showToast("Revue close : " + Object.keys(e.items).length + " décision(s). Sauvegardez puis diffusez le fichier aux lots.");
  if (window.confirm("Télécharger le compte rendu de la revue (PowerPoint) ?")) pertExportReviewPptx(e.id);
}

function pertInstallCollab() {
  const btn = document.getElementById("btn-collab");
  if (btn) btn.addEventListener("click", e => new LiteGraph.ContextMenu(pertCollabMenuOptions(), { event: e }));
  const on = (id, fn) => { const e = document.getElementById(id); if (e) e.addEventListener("click", () => guardUI("Action impossible", fn)); };
  on("collab-close", pertCloseCollabDialog);
  on("collab-print", () => pertPrintDialog("collab-dialog"));
  on("collab-xlsx", pertExportCollabXlsx);
  on("collab-review", () => pertReviewStart(false));
  on("collab-review-missed", () => pertReviewStart("missed"));
  on("collab-review-risk", () => pertReviewStart("risk"));
  on("review-prev", () => pertReviewStep(-1));
  on("review-next", () => pertReviewStep(1));
  on("review-close", pertReviewStop);
  on("review-pptx", () => pertExportReviewPptx());
  on("review-closeout", pertReviewOnClose);
  const ev = (id, type, fn) => {
    const e = document.getElementById(id);
    if (e) e.addEventListener(type, () => guardUI("Revue impossible", () => fn(e)));
  };
  ev("review-scope", "change", e => {
    pertReview.scope = e.value;
    if (!pertReviewList().length) { showToast(PERT_REVIEW_SCOPE_EMPTY[e.value] || "Aucun jalon partagé", true); return; }
    pertReviewStep(0);
  });
  ev("review-decision", "change", e => pertReviewOnEdit({ decision: e.value }));
  ev("review-due", "change", e => pertReviewOnEdit({ due: e.value }));
  ev("review-offset", "change", e => pertReviewOnEdit({ offset: e.value }));
  // Le texte s'enregistre à la sortie du champ (un cran d'annulation par saisie, pas
  // par caractère).
  ev("review-text", "change", e => pertReviewOnEdit({ text: e.value }));
  ev("review-ref", "change", e => { pertReviewSetRef(e.value); e.value = pertReviewDraft(false).ref; });
}

// ─── Filtres « lot » et « jalons partagés » ─────────────────────────────────────
//
// { type: "lot", value: <lot_id> }      les nœuds d'un lot et les jalons partagés qu'il porte
// { type: "shared", value: "all" }      tous les jalons partagés
// { type: "shared", value: "missed" }   ceux dont l'engagement n'est pas tenu
// { type: "shared", value: <uid> }      UN jalon partagé, ce qui fixe sa date et ceux
//                                        qui l'attendent (filtre de la revue)

const pertCollabFocus = { filter: null, version: -1, ids: null };

function pertCollabFocusSet(f) {
  const g = window.pertGraph;
  if (pertCollabFocus.filter === f && pertCollabFocus.version === g._version && pertCollabFocus.ids) {
    return pertCollabFocus.ids;
  }
  const ids = new Set();
  const node = pertSharedNodeByUid(f.value);
  if (node) {
    ids.add(node.id);
    pertDrivingChain(node).forEach(n => ids.add(n.id));
    const adj = pertBuildAdjacency(g);
    (adj.preds[node.id] || []).forEach(id => ids.add(id));
    (adj.succs[node.id] || []).forEach(id => ids.add(id));
  }
  pertCollabFocus.filter = f;
  pertCollabFocus.version = g._version;
  pertCollabFocus.ids = ids;
  return ids;
}

// true = le nœud est ESTOMPÉ par ce filtre (appelé par pertNodeDimmed, nodes.js).
function pertCollabFilterDims(f, node) {
  if (f.type === "lot") {
    if (pertNodeLotId(node) === f.value) return false;
    if (pertIsShared(node)) {
      const e = pertAsmEntry((window.pertMeta || {}).assembly, f.value);
      return !(e && e.shared.indexOf(node.properties.uid) !== -1);
    }
    return true;
  }
  if (f.value === "all") return !pertIsShared(node);
  if (f.value === "missed") return !(pertIsShared(node) && node.target_missed);
  return !pertCollabFocusSet(f).has(node.id);
}

function pertCollabFilterValid(f) {
  if (f.type === "lot") return !!pertAsmEntry((window.pertMeta || {}).assembly, f.value);
  if (f.value === "all" || f.value === "missed") {
    return (window.pertGraph ? window.pertGraph._nodes : []).some(pertIsShared);
  }
  return !!pertSharedNodeByUid(f.value);
}

const PERT_LOT_COLORS = ["#5aa0e6", "#e6a35a", "#7bc47f", "#c58be0", "#e06c75", "#56c5c9"];

function pertLotColor(lotId) {
  const lots = ((window.pertMeta || {}).assembly || {}).lots || [];
  const i = lots.findIndex(l => l.lot_id === lotId);
  return PERT_LOT_COLORS[(i < 0 ? 0 : i) % PERT_LOT_COLORS.length];
}

// { label, color } du filtre, pour le déclencheur de la toolbar et le toast.
function pertCollabFilterInfo(f) {
  if (f.type === "lot") return { label: "lot « " + (pertLotTitle(f.value) || "?") + " »", color: pertLotColor(f.value) };
  if (f.value === "all") return { label: "jalons partagés", color: "#335c99" };
  if (f.value === "missed") return { label: "engagements non tenus", color: "#cc0000" };
  const n = pertSharedNodeByUid(f.value);
  return { label: "« " + (n ? (n.properties.label || "(sans nom)") : "jalon supprimé") + " » et ce qui fixe sa date",
           color: "#335c99" };
}

// Sections du menu de filtre (appelé par refreshFilterOptions, ui.js). Placées en
// tête : ce sont des sections courtes et bornées, et ce sont celles d'une revue.
function pertCollabFilterRows(menu) {
  const g = window.pertGraph;
  if (!g || !g._nodes.some(pertIsShared)) {
    if (!pertAsmActive()) return;
  }
  if (g._nodes.some(pertIsShared)) {
    menu.appendChild(buildFilterHeader("Jalons partagés"));
    menu.appendChild(buildFilterRow({ type: "shared", value: "all" }, "Tous les jalons partagés", "#335c99"));
    menu.appendChild(buildFilterRow({ type: "shared", value: "missed" }, "Engagements non tenus", "#cc0000"));
  }
  if (pertAsmActive()) {
    menu.appendChild(buildFilterHeader("Lots"));
    window.pertMeta.assembly.lots.forEach(l => menu.appendChild(
      buildFilterRow({ type: "lot", value: l.lot_id }, l.title, pertLotColor(l.lot_id))));
  }
}

// ─── Cadres de lots (fond de canvas) ────────────────────────────────────────────
//
// Dans le maître, chaque lot est entouré d'un cadre à son nom : c'est l'enveloppe de
// ses nœuds, recalculée à chaque dessin — elle SUIT donc l'agencement du pilote au
// lieu de le contraindre. Les jalons partagés n'entrent pas dans l'enveloppe : ils
// sont entre les lots, c'est leur rôle. Rien n'est dessiné hors d'un planning maître.

function pertInstallLotFrames(lgCanvas) {
  const prev = lgCanvas.onDrawBackground;
  lgCanvas.onDrawBackground = function (ctx, area) {
    if (prev) prev.call(this, ctx, area);
    if (!pertAsmActive() || !window.pertGraph) return;
    const boxes = {};
    window.pertGraph._nodes.forEach(n => {
      const id = pertNodeLotId(n);
      if (!id || pertIsShared(n)) return;
      const b = boxes[id] || (boxes[id] = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
      b.x0 = Math.min(b.x0, n.pos[0]); b.y0 = Math.min(b.y0, n.pos[1]);
      b.x1 = Math.max(b.x1, n.pos[0] + n.size[0]); b.y1 = Math.max(b.y1, n.pos[1] + n.size[1]);
    });
    const PAD = 26, R = 12;
    ctx.save();
    window.pertMeta.assembly.lots.forEach(l => {
      const b = boxes[l.lot_id];
      if (!b) return;
      const x = b.x0 - PAD, y = b.y0 - PAD - 8, w = b.x1 - b.x0 + 2 * PAD, h = b.y1 - b.y0 + 2 * PAD + 8;
      const col = pertLotColor(l.lot_id);
      ctx.beginPath();
      ctx.moveTo(x + R, y);
      ctx.arcTo(x + w, y, x + w, y + h, R);
      ctx.arcTo(x + w, y + h, x, y + h, R);
      ctx.arcTo(x, y + h, x, y, R);
      ctx.arcTo(x, y, x + w, y, R);
      ctx.closePath();
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = col;
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = col;
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(l.title + (l.revision ? "  ·  rév. " + l.revision : ""), x + 6, y - 8);
    });
    ctx.restore();
  };
}

// Exposition globale
window.pertCollabMenuOptions = pertCollabMenuOptions;
window.pertAsmStartSync = pertAsmStartSync;
window.pertAsmOpenSync = pertAsmOpenSync;
window.pertOpenCollabDialog = pertOpenCollabDialog;
window.pertCloseCollabDialog = pertCloseCollabDialog;
window.pertRenderCollab = pertRenderCollab;
window.pertSelectCollabTab = pertSelectCollabTab;
window.pertReviewStart = pertReviewStart;
window.pertReviewStep = pertReviewStep;
window.pertReviewStop = pertReviewStop;
window.pertReview = pertReview;
window.pertInstallCollab = pertInstallCollab;
window.pertInstallLotFrames = pertInstallLotFrames;
window.pertCollabFilterDims = pertCollabFilterDims;
window.pertCollabFilterValid = pertCollabFilterValid;
window.pertCollabFilterInfo = pertCollabFilterInfo;
window.pertCollabFilterRows = pertCollabFilterRows;

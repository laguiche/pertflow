// ─── Livrables des jalons (v0.29) ───────────────────────────────────────────────
//
// Un jalon porte une liste de livrables { ref, name, scope } (cf. nodes.js,
// PERT_DELIVERABLE_SCOPES). Ce module en fait quatre choses :
//   1. la SAISIE, dans le panneau du jalon (buildDeliverablesField) ;
//   2. l'ANALYSE (pertBuildDeliverablesModel) — un modele pur, sans DOM ;
//   3. l'onglet « Livrables » de la fenetre de synthese (pertRenderDeliverablesTab) ;
//   4. l'EXPORT Excel de la liste, avec ses dates (pertBuildDeliverablesXlsx).
//
// REGLE ABSOLUE : un livrable n'entre dans AUCUN calcul. Ce module LIT le PERT
// (ef, lf, slack, target_missed, is_critical) et n'appelle jamais pertRecalc().
//
// Un livrable HERITE tout de son jalon — date prevue (EF), cible, marge, tenue de
// cible, chemin critique. Rien de cela n'est stocke : c'est ce qui le rend juste apres
// n'importe quelle replanification, sans code de synchronisation a ecrire.
//
// Le ROLE du jalon commande la lecture (decision utilisateur du 12/11/2026) :
//   - jalon ENTRANT (aucun lien entrant, au moins un sortant) : ses livrables sont des
//     « ATTENDUS » — remis au projet par un tiers. Leur cible est une DONNEE D'ENTREE,
//     pas un engagement (meme regle que le moteur, qui ne borne pas son LF) : ils ne
//     sont donc jamais dits « en retard » ni « a marge faible », et sont listes a part ;
//   - jalon intermediaire, sortant ou isole : ses livrables sont PRODUITS par le
//     projet et subissent tous les controles.

// Seuils par defaut, reglables dans Parametres > Livrables (serialises dans le .pert).
// Marge faible : un seuil PAR UNITE — « 5 » n'a pas le meme sens en jours qu'en mois,
// et changer l'unite d'un projet ne doit pas faire hurler (ou taire) l'analyse.
const PERT_DELIV_DEFAULT_MARGIN = { j: 5, sem: 1, mois: 1 };
// Concomitance : nombre de livrables produits la MEME SEMAINE calendaire a partir
// duquel on alerte (decision utilisateur : « 5 par exemple »).
const PERT_DELIV_DEFAULT_CONCURRENCY = 5;

// ─── Reglages (lecture robuste : .pert anterieurs, fichiers d'un tiers) ─────────

function pertDelivSanitizeMargin(v) {
  const out = Object.assign({}, PERT_DELIV_DEFAULT_MARGIN);
  if (v && typeof v === "object") {
    Object.keys(out).forEach(u => {
      const x = parseFloat(v[u]);
      if (isFinite(x) && x >= 0) out[u] = x;
    });
  }
  return out;
}

function pertDelivSanitizeConcurrency(v) {
  const x = parseInt(v, 10);
  return (isFinite(x) && x >= 2) ? Math.min(x, 999) : PERT_DELIV_DEFAULT_CONCURRENCY;
}

// Seuil de marge faible dans l'unite COURANTE du projet.
function pertDelivMarginThreshold() {
  const meta = window.pertMeta || {};
  const unit = meta.unit || "j";
  const m = pertDelivSanitizeMargin(meta.deliv_margin);
  return m[unit] != null ? m[unit] : PERT_DELIV_DEFAULT_MARGIN.j;
}

function pertDelivConcurrencyThreshold() {
  return pertDelivSanitizeConcurrency((window.pertMeta || {}).deliv_concurrency);
}

// ─── 1. Saisie : panneau du jalon ───────────────────────────────────────────────
//
// Une carte par livrable : reference + portee sur une ligne, nom en dessous (le panneau
// fait 250 px, trois champs cote a cote y seraient illisibles). Ajouter / retirer
// reconstruit la liste ; taper ne reconstruit RIEN (on perdrait le focus a chaque
// caractere — meme regle que le bloc charge).
//
// Aucun pertRecalc : la liste n'entre dans aucun calcul. Seul updateSize, parce que le
// nœud affiche le NOMBRE de livrables.
function buildDeliverablesField(parent, node) {
  const title = document.createElement("div");
  title.className = "prop-subtitle";
  title.textContent = "Livrables";
  title.title = "Ce qui est remis à cette échéance. Un livrable hérite des dates de son "
    + "jalon (date prévue, cible, marge) et n'entre dans aucun calcul.";
  parent.appendChild(title);

  // v0.29.1 : le bouton d'ajout est EN TETE et le livrable neuf s'insere juste dessous,
  // poussant les existants vers le bas. En fin de liste, sur un jalon qui porte beaucoup
  // de livrables, il fallait defiler jusqu'au bouton puis encore jusqu'aux champs neufs.
  const add = document.createElement("button");
  add.type = "button";
  add.className = "panel-action deliv-add";
  add.textContent = "+ Ajouter un livrable";
  parent.appendChild(add);

  const box = document.createElement("div");
  box.className = "deliv-list";
  parent.appendChild(box);

  const commit = () => {
    node.updateSize();
    node.setDirtyCanvas(true, true);
    pertHistoryMark();
  };

  const render = () => {
    box.innerHTML = "";
    const list = pertMilestoneDeliverables(node);
    if (!list.length) {
      const empty = document.createElement("p");
      empty.className = "deliv-empty";
      empty.textContent = "Aucun livrable.";
      box.appendChild(empty);
    }
    list.forEach((d, i) => {
      const card = document.createElement("div");
      card.className = "deliv-card";

      const row = document.createElement("div");
      row.className = "deliv-row";

      const ref = document.createElement("input");
      ref.type = "text";
      ref.className = "deliv-ref";
      ref.placeholder = "Référence";
      ref.maxLength = PERT_DELIVERABLE_REF_MAX;
      ref.value = d.ref || "";
      ref.addEventListener("input", e => {
        d.ref = pertStripControls(e.target.value).slice(0, PERT_DELIVERABLE_REF_MAX);
        commit();
      });

      const scope = document.createElement("select");
      scope.className = "deliv-scope";
      scope.title = "Portée : à qui le livrable est destiné";
      PERT_DELIVERABLE_SCOPES.forEach(s => {
        const o = document.createElement("option");
        o.value = s.value;
        o.textContent = s.label;
        if (s.value === d.scope) o.selected = true;
        scope.appendChild(o);
      });
      scope.addEventListener("change", e => { d.scope = e.target.value; commit(); });

      const del = document.createElement("button");
      del.type = "button";
      del.className = "deliv-del";
      del.textContent = "✕";
      del.title = "Retirer ce livrable";
      del.addEventListener("click", () => {
        node.properties.deliverables = pertMilestoneDeliverables(node).filter((_, k) => k !== i);
        commit();
        render();
      });

      row.appendChild(ref);
      row.appendChild(scope);
      row.appendChild(del);

      const name = document.createElement("input");
      name.type = "text";
      name.className = "deliv-name";
      name.placeholder = "Nom du livrable";
      name.maxLength = PERT_DELIVERABLE_NAME_MAX;
      name.value = d.name || "";
      name.addEventListener("input", e => {
        d.name = pertStripControls(e.target.value).slice(0, PERT_DELIVERABLE_NAME_MAX);
        commit();
      });

      card.appendChild(row);
      card.appendChild(name);
      box.appendChild(card);
    });

    add.disabled = list.length >= PERT_DELIVERABLES_MAX;
  };
  add.addEventListener("click", () => {
    const cur = pertMilestoneDeliverables(node).slice();
    cur.unshift({ ref: "", name: "", scope: PERT_DELIVERABLE_SCOPE_DEFAULT });
    node.properties.deliverables = cur;
    commit();
    render();
    // On vient de demander une ligne : le curseur doit y etre (la premiere).
    const ref = box.querySelector("input.deliv-ref");
    if (ref) ref.focus();
  });
  render();
}

// ─── 2. Analyse (modele pur) ────────────────────────────────────────────────────

// Etats d'un livrable. Codes ASCII, libelles a l'affichage.
const PERT_DELIV_STATUS = {
  TENU:       "Tenu",
  EN_RETARD:  "En retard",
  SANS_CIBLE: "Sans cible",
  ATTENDU:    "Attendu",
};

// Lundi de la semaine calendaire d'une date (heure locale).
function pertDelivMonday(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return m;
}

// Numero de semaine ISO 8601 (la semaine 1 contient le premier jeudi de l'annee).
function pertDelivIsoWeek(d) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  t.setDate(t.getDate() + 3 - ((t.getDay() + 6) % 7));     // jeudi de la semaine
  const jan4 = new Date(t.getFullYear(), 0, 4);
  return 1 + Math.round(((t - jan4) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}

// Construit le modele d'analyse des livrables depuis le graphe courant. Suppose le
// calcul PERT a jour (la fenetre de synthese et l'export appellent pertRecalc avant).
function pertBuildDeliverablesModel() {
  const g = window.pertGraph;
  const meta = window.pertMeta || {};
  const unit = meta.unit || "j";
  const model = {
    unit,
    unitLabel: unit === "sem" ? "semaines" : (unit === "mois" ? "mois" : "jours"),
    marginThreshold: pertDelivMarginThreshold(),
    concurrencyThreshold: pertDelivConcurrencyThreshold(),
    rows: [],          // tous les livrables, ordre chronologique
    produced: [],      // hors jalons entrants
    expected: [],      // « attendus » : livrables des jalons entrants
    late: [],          // en retard (produits seulement)
    lowMargin: [],     // marge faible, hors chemin critique (produits seulement)
    critical: [],      // jalon sur le chemin critique du projet (tous)
    orphans: [],       // jalon non couvert par une activite (produits seulement)
    concurrency: [],   // semaines saturees : [{ monday, week, rows }]
    byScope: [],       // [{ scope, label, total, tenus, late, noTarget, expected }]
  };
  if (!g || !g._nodes) return model;

  const adj = (typeof pertBuildAdjacency === "function") ? pertBuildAdjacency(g) : null;
  const preds = (adj && adj.preds) || {};
  const succs = (adj && adj.succs) || {};
  const byId = {};
  g._nodes.forEach(n => { byId[n.id] = n; });

  // « Couvert par une activite » = au moins une Activite parmi les predecesseurs
  // DIRECTS du jalon. Un jalon alimente seulement par d'autres jalons ne recoit le
  // travail de personne : aucune tache ne produit SES livrables, il ne fait que
  // recopier la date d'un autre jalon. L'amont transitif ne convient pas — il
  // declarerait couvert tout jalon place derriere n'importe quelle tache du projet.
  const isCovered = (id) => (preds[id] || []).some(p => byId[p] && byId[p].type === "pert/activity");

  g._nodes.forEach(n => {
    if (n.type !== "pert/milestone") return;
    const list = pertMilestoneDeliverablesFilled(n);
    if (!list.length) return;
    const hasIn = (preds[n.id] || []).length > 0;
    const hasOut = (succs[n.id] || []).length > 0;
    const role = hasIn ? (hasOut ? "intermédiaire" : "sortant") : (hasOut ? "entrant" : "isolé");
    const isExpected = role === "entrant";
    const hasDue = pertMilestoneHasDue(n);
    const dueOff = hasDue ? pertMilestoneDueOffset(n) : null;
    let status;
    if (isExpected) status = "ATTENDU";
    else if (!hasDue) status = "SANS_CIBLE";
    else status = n.target_missed ? "EN_RETARD" : "TENU";
    // Etat visuel = celui du jalon dans la synthese (une seule regle de couleur).
    let state = "none";
    if (typeof pertSynthMilestoneState === "function") {
      const margin = (hasDue && dueOff !== null && n.ef != null) ? dueOff - n.ef : null;
      state = pertSynthMilestoneState(n, { hasDue, margin }, hasIn);
    }
    const efDate = (n.ef != null) ? pertOffsetToDate(n.ef) : null;
    const orphan = !isExpected && !isCovered(n.id);
    list.forEach(d => {
      model.rows.push({
        ref: String(d.ref || "").trim(),
        name: String(d.name || "").trim(),
        scope: d.scope,
        scopeLabel: pertDeliverableScopeLabel(d.scope),
        msId: n.id,
        msLabel: (n.properties && n.properties.label) || "(jalon)",
        role,
        expected: isExpected,
        ef: n.ef,
        efDate,
        hasDue,
        dueOff,
        dueDate: (dueOff !== null) ? pertOffsetToDate(dueOff) : null,
        dueLabel: hasDue ? pertMilestoneDueLabel(n) : "",
        // Marge PERT du jalon (LF - EF) : ce que le livrable peut glisser sans rien
        // decaler — la meme valeur que le panneau du jalon. Jamais decomposee.
        slack: (n.slack != null && isFinite(n.slack)) ? n.slack : null,
        critical: !!n.is_critical,
        orphan,
        status,
        statusLabel: PERT_DELIV_STATUS[status],
        state,
        sortOff: (typeof pertTimeAxisOffset === "function") ? pertTimeAxisOffset(n) : n.ef,
      });
    });
  });

  model.rows.sort((a, b) => {
    const oa = (a.ef != null) ? a.ef : Infinity, ob = (b.ef != null) ? b.ef : Infinity;
    return (oa - ob) || a.msLabel.localeCompare(b.msLabel, "fr")
      || a.ref.localeCompare(b.ref, "fr", { numeric: true });
  });

  const eps = (typeof PERT_EPS === "number") ? PERT_EPS : 1e-9;
  model.rows.forEach(r => {
    if (r.expected) model.expected.push(r); else model.produced.push(r);
    if (r.critical) model.critical.push(r);
    if (r.expected) return;
    if (r.status === "EN_RETARD") model.late.push(r);
    // Marge faible : HORS chemin critique (il a sa propre liste) et hors retard (deja
    // signale). Seuil inclusif, dans l'unite du projet.
    else if (!r.critical && r.slack !== null && r.slack <= model.marginThreshold + eps) {
      model.lowMargin.push(r);
    }
    if (r.orphan) model.orphans.push(r);
  });
  model.lowMargin.sort((a, b) => (a.slack - b.slack) || 0);

  // Concomitance : livrables PRODUITS, regroupes par semaine calendaire de leur date
  // prevue. Un attendu n'occupe pas l'equipe du projet de la meme facon : il n'entre pas
  // dans le decompte.
  const weeks = new Map();
  model.produced.forEach(r => {
    if (!r.efDate) return;
    const mon = pertDelivMonday(r.efDate);
    const key = pertIsoLocal(mon);
    if (!weeks.has(key)) weeks.set(key, { monday: mon, week: pertDelivIsoWeek(mon), rows: [] });
    weeks.get(key).rows.push(r);
  });
  Array.from(weeks.keys()).sort().forEach(k => {
    const w = weeks.get(k);
    if (w.rows.length >= model.concurrencyThreshold) model.concurrency.push(w);
  });

  // Synthese par portee (ordre du vocabulaire, portees vides omises).
  PERT_DELIVERABLE_SCOPES.forEach(s => {
    const rs = model.rows.filter(r => r.scope === s.value);
    if (!rs.length) return;
    model.byScope.push({
      scope: s.value,
      label: s.label,
      total: rs.length,
      tenus: rs.filter(r => r.status === "TENU").length,
      late: rs.filter(r => r.status === "EN_RETARD").length,
      noTarget: rs.filter(r => r.status === "SANS_CIBLE").length,
      expected: rs.filter(r => r.status === "ATTENDU").length,
    });
  });
  return model;
}

// ─── 3. Onglet « Livrables » de la fenetre de synthese ──────────────────────────
//
// A l'inverse de l'onglet Analyse, une section VIDE reste affichee avec son message
// (meme regle que la fenetre de suivi) : « aucun livrable en retard » est une reponse
// qu'un pilote vient chercher, pas un bruit a masquer.

function pertDelivFmtWeek(w) {
  return "S" + (w.week < 10 ? "0" : "") + w.week + " — semaine du " + pertFormatDate(w.monday);
}

function pertDelivTable(rows, unitLabel, opts) {
  // opts.noScope : tableau deja range PAR PORTEE (retards) — la colonne y serait redite.
  opts = opts || {};
  const headers = [{ text: "Réf." }, { text: "Livrable" }]
    .concat(opts.noScope ? [] : [{ text: "Portée" }])
    .concat([{ text: "Jalon" }, { text: "Date prévue" }, { text: "Cible" },
      { text: "Marge", cls: "num" }, { text: "État" }]);
  return synthTable(headers, rows.map(r => ({
    cls: "synth-mile-" + (r.state || "none"),
    cells: [
      { text: r.ref || "—" },
      { text: r.name || "—" },
    ].concat(opts.noScope ? [] : [{ text: r.scopeLabel }]).concat([
      { text: r.msLabel, nodeId: r.msId },
      { text: pertFormatDate(r.efDate) },
      { text: r.dueLabel || "—" },
      r.slack === null ? { text: "—" }
        : { text: pertFormatSlack(r.slack) + " " + unitLabel,
            cls: "num " + (r.slack < 0 ? "synth-neg" : "synth-pos") },
      { text: r.statusLabel },
    ]),
  })));
}

function pertRenderDeliverablesTab(panel) {
  if (!panel) return;
  const m = pertBuildDeliverablesModel();
  const u = m.unitLabel;

  if (!m.rows.length) {
    synthSection(panel, "Livrables", null,
      "Aucun livrable n'est défini. Ils se saisissent dans le panneau d'un jalon.");
    return;
  }

  // a) Vue d'ensemble par portee.
  const scopeRows = m.byScope.map(s => [
    { text: s.label }, { text: String(s.total), cls: "num" }, { text: String(s.tenus), cls: "num" },
    { text: String(s.late), cls: "num" + (s.late ? " synth-neg" : "") },
    { text: String(s.noTarget), cls: "num" }, { text: String(s.expected), cls: "num" },
  ]);
  const sum = (k) => m.byScope.reduce((acc, s) => acc + s[k], 0);
  scopeRows.push({ cls: "synth-total", cells: [
    { text: "Total" }, { text: String(sum("total")), cls: "num" }, { text: String(sum("tenus")), cls: "num" },
    { text: String(sum("late")), cls: "num" }, { text: String(sum("noTarget")), cls: "num" },
    { text: String(sum("expected")), cls: "num" },
  ] });
  synthSection(panel, "Par portée", synthTable([{ text: "Portée" }, { text: "Livrables", cls: "num" },
    { text: "Tenus", cls: "num" }, { text: "En retard", cls: "num" }, { text: "Sans cible", cls: "num" },
    { text: "Attendus", cls: "num" }], scopeRows));

  // b) En retard, PAR PORTEE : un retard client ne se traite pas comme un retard interne.
  if (!m.late.length) {
    synthSection(panel, "Livrables en retard", null, "Aucun livrable en retard.");
  } else {
    PERT_DELIVERABLE_SCOPES.forEach(s => {
      const rs = m.late.filter(r => r.scope === s.value);
      if (rs.length) {
        synthSection(panel, "En retard — " + s.label + " (" + rs.length + ")",
          pertDelivTable(rs, u, { noScope: true }));
      }
    });
  }

  // c) Marge faible.
  const lowBox = synthEl("div");
  lowBox.appendChild(synthEl("p", "synth-hint", "Livrables tenus, hors chemin critique, dont le "
    + "jalon a une marge inférieure ou égale à " + m.marginThreshold.toLocaleString("fr-FR") + " " + u
    + " (réglable dans Paramètres › Livrables)."));
  if (m.lowMargin.length) lowBox.appendChild(pertDelivTable(m.lowMargin, u));
  else lowBox.appendChild(synthEl("div", "synth-empty", "Aucun livrable à marge faible."));
  synthSection(panel, "Marge faible (" + m.lowMargin.length + ")", lowBox);

  // d) Chemin critique du projet (marge minimale) — attendus compris : un intrant en
  // retard sur ce chemin decale la fin du projet.
  synthSection(panel, "Sur le chemin critique du projet (" + m.critical.length + ")",
    m.critical.length ? pertDelivTable(m.critical, u) : null,
    "Aucun livrable sur le chemin critique.");

  // e) Jalons non couverts par une activite.
  const orphBox = synthEl("div");
  orphBox.appendChild(synthEl("p", "synth-hint", "Aucune tâche en amont du jalon : rien dans le "
    + "planning ne produit ces livrables. Le plus souvent, un lien ou une tâche manque."));
  if (m.orphans.length) orphBox.appendChild(pertDelivTable(m.orphans, u));
  else orphBox.appendChild(synthEl("div", "synth-empty", "Tous les livrables sont produits par au moins une tâche."));
  synthSection(panel, "Jalons non couverts par une activité (" + m.orphans.length + ")", orphBox);

  // f) Concomitance.
  const ccBox = synthEl("div");
  ccBox.appendChild(synthEl("p", "synth-hint", "Semaines où " + m.concurrencyThreshold
    + " livrables ou plus sont dus en même temps (réglable dans Paramètres › Livrables). "
    + "Les livrables attendus ne sont pas comptés."));
  if (m.concurrency.length) {
    ccBox.appendChild(synthTable([{ text: "Semaine" }, { text: "Livrables", cls: "num" }, { text: "Détail" }],
      m.concurrency.map(w => [
        { text: pertDelivFmtWeek(w) },
        { text: String(w.rows.length), cls: "num synth-neg" },
        { text: w.rows.map(r => (r.ref || r.name) + " (" + r.msLabel + ")").join(" · ") },
      ])));
  } else {
    ccBox.appendChild(synthEl("div", "synth-empty", "Aucune semaine saturée."));
  }
  synthSection(panel, "Livrables concomitants (" + m.concurrency.length + " semaine(s))", ccBox);

  // g) Attendus.
  synthSection(panel, "Livrables attendus — jalons entrants (" + m.expected.length + ")",
    m.expected.length ? pertDelivTable(m.expected, u) : null,
    "Aucun livrable attendu d'un tiers.");

  // h) Liste complete.
  synthSection(panel, "Tous les livrables (" + m.rows.length + ")", pertDelivTable(m.rows, u));
}

// ─── 4. Export Excel ────────────────────────────────────────────────────────────

const PERT_DELIV_XLSX_HEADERS = ["Référence", "Livrable", "Portée", "Jalon", "Rôle du jalon",
  "Date prévue", "Cible", "Marge", "Unité", "État", "Chemin critique", "Jalon couvert",
  "Semaine"];

function pertBuildDeliverablesXlsx(m) {
  const HEAD = { bold: true, fill: "#CCFFCC" };
  const DATE = { fmt: "date-d-mmm-yy" };
  const LATE = { fill: "#F8D0D0" };
  const rows = [PERT_DELIV_XLSX_HEADERS.map(h => pertXlsxText(h, HEAD))];
  m.rows.forEach(r => {
    const late = r.status === "EN_RETARD";
    rows.push([
      pertXlsxText(r.ref),
      pertXlsxText(r.name),
      pertXlsxText(r.scopeLabel),
      pertXlsxText(r.msLabel),
      pertXlsxText(r.role),
      r.efDate ? pertXlsxDate(r.efDate, DATE) : null,
      // Cible : en DATE quand elle se resout en date (calculable par Excel), sinon texte.
      r.dueDate ? pertXlsxDate(r.dueDate, DATE) : (r.dueLabel ? pertXlsxText(r.dueLabel) : null),
      r.slack !== null ? pertXlsxNum(Math.round(r.slack * 100) / 100) : null,
      pertXlsxText(m.unitLabel),
      pertXlsxText(r.statusLabel, late ? LATE : null),
      pertXlsxText(r.critical ? "Oui" : "Non"),
      pertXlsxText(r.expected ? "—" : (r.orphan ? "Non" : "Oui")),
      r.efDate ? pertXlsxText(pertDelivFmtWeek({ monday: pertDelivMonday(r.efDate),
        week: pertDelivIsoWeek(r.efDate) })) : null,
    ]);
  });
  const cols = [{ width: 14 }, { width: 34 }, { width: 11 }, { width: 28 }, { width: 13 },
    { width: 12 }, { width: 12 }, { width: 8 }, { width: 9 }, { width: 11 }, { width: 10 },
    { width: 10 }, { width: 30 }];

  // Seconde feuille : la synthese par portee, pour un tableau de bord sans tableau croise.
  const sRows = [["Portée", "Livrables", "Tenus", "En retard", "Sans cible", "Attendus"]
    .map(h => pertXlsxText(h, HEAD))];
  m.byScope.forEach(s => sRows.push([pertXlsxText(s.label), pertXlsxNum(s.total),
    pertXlsxNum(s.tenus), pertXlsxNum(s.late), pertXlsxNum(s.noTarget), pertXlsxNum(s.expected)]));

  return pertXlsxBuild([
    { name: "Livrables", cols, rows, freeze: { col: 0, row: 1 } },
    { name: "Par portée", cols: [{ width: 14 }, { width: 10 }, { width: 8 }, { width: 10 },
      { width: 10 }, { width: 10 }], rows: sRows },
  ]);
}

function pertExportDeliverables() {
  if (!window.pertMeta || !window.pertMeta.t0) {
    showToast("Definissez d'abord la date T0 (Parametres)");
    return;
  }
  if (window.pertRecalc) pertRecalc();
  const m = pertBuildDeliverablesModel();
  if (!m.rows.length) { showToast("Aucun livrable à exporter (ils se saisissent sur les jalons)"); return; }
  const u8 = pertBuildDeliverablesXlsx(m);
  const name = (window.pertProjectFilename ? pertProjectFilename() : "pertflow") + "_livrables.xlsx";
  pertDownloadBlob(u8, name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  showToast("Export des livrables : " + name);
}

window.pertBuildDeliverablesModel = pertBuildDeliverablesModel;
window.pertRenderDeliverablesTab = pertRenderDeliverablesTab;
window.pertBuildDeliverablesXlsx = pertBuildDeliverablesXlsx;
window.pertExportDeliverables = pertExportDeliverables;
window.buildDeliverablesField = buildDeliverablesField;

if (window.pertRegisterExportFormat) {
  pertRegisterExportFormat({
    id: "livrables", icon: "📦", label: "Livrables (Excel)", order: 55,
    desc: "La liste des livrables des jalons, avec leurs dates, marge et état.",
    run: () => pertExportDeliverables(),
  });
}

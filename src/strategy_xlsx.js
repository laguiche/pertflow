// ─── Vue stratégique (v0.31, lot 3) — l'export EXCEL ─────────────────────────────
//
// Le classeur de la vue stratégique, dans le mode et au niveau affichés :
//   1. « Vue stratégique » — le canevas du Planning directeur (années / trimestres /
//      mois, une colonne par mois, formes DrawingML), alimenté par la vue RÉSUMÉE et
//      non par le PERT brut. Une ligne par rangée de la vue ; colonnes B et C
//      renseignées (lot, puis groupe) — le canevas a deux niveaux de nomenclature, la
//      vue aussi. Comme le Planning directeur : aucune flèche (décision du 21/08/2026).
//      v0.33.1 (26/11/2026), rapproché encore du Planning directeur : barres à la couleur
//      de leur GROUPE (légende des groupes), une bande serrée par groupe, jalons TOUJOURS
//      sur leur engagement — rouge s'il n'est pas tenu, orange à marge faible, en mode
//      pilote seulement. Ni nombre de tâches dans le libellé, ni notes (Labels).
//   2. « Barres » — une ligne par barre : lot, groupe, barre, nombre et noms des tâches
//      regroupées, début, fin, chemin critique ;
//   3. « Jalons » — une ligne par jalon conservé : type, jalon, lot, propriétaire,
//      engagement, (prévu, écart, état en mode pilote).
//   4. « WBS » (v0.33) — le découpage du travail (pertStratWbs) : une ligne par tâche,
//      numéro, lot, groupe, macro-tâche, tâche, durée, unité, responsable. Contrairement
//      à la diapositive, chaque ligne est COMPLÈTE (niveaux répétés) : un tableur se trie
//      et se filtre, une cellule vide y perdrait son rattachement. Le numéro est écrit en
//      TEXTE (« 1.2 » deviendrait un nombre). Indépendant du niveau et du mode affichés :
//      un WBS est exhaustif.
// Les tableaux sont faits pour le copier-coller : en-tête, une ligne par élément,
// vraies dates au format court du poste (même règle que l'export des jalons partagés).

const PERT_STRAT_XLSX_LINE_PT = 15;          // hauteur d'une ligne de jalons empilés
const PERT_STRAT_XLSX_STEP_PT = 16;          // pas entre deux rangées de barres d'un même groupe
const PERT_STRAT_XLSX_PAD_PT  = 4;           // marge haute et basse d'une bande de barres
const PERT_STRAT_XLSX_MS_LOW  = "#FF9900";   // losange d'un engagement tenu à marge faible

// Le modèle attendu par pertPlanningDirecteurSheet, construit à partir de la vue.
function pertStratPdModel(model) {
  const layout = pertStratLayout(model);
  const offsets = [];
  model.bars.forEach(b => { offsets.push(b.es, b.ef); });
  model.milestones.forEach(m => offsets.push(m.at, m.due !== null ? m.due : m.at));
  const dates = offsets.map(o => pertOffsetToDate(o)).filter(Boolean);
  if (!dates.length) return null;
  const minD = new Date(Math.min.apply(null, dates)), maxD = new Date(Math.max.apply(null, dates));
  const y0 = minD.getFullYear(), m0 = minD.getMonth();
  let nMonths = (maxD.getFullYear() - y0) * 12 + (maxD.getMonth() - m0) + 1;
  // Les libellés de jalons s'écrivent à droite du losange : la grille s'allonge de ce
  // qu'il faut de mois pour qu'aucun ne déborde (sinon la forme est rognée au bord).
  const MONTH_PT0 = pertXlsxColWidthPx(PERT_PD_COL_MONTH_W) * 0.75;
  model.milestones.forEach(m => {
    const d = pertOffsetToDate(m.due !== null ? m.due : m.at);
    if (!d) return;
    const mp = (d.getFullYear() - y0) * 12 + (d.getMonth() - m0) + 1;
    nMonths = Math.max(nMonths, Math.ceil(mp + (pertStratMsText(model, m).length * 4.2 + 6) / MONTH_PT0));
  });
  let truncated = false;
  if (nMonths > PERT_PD_MAX_MONTHS) { nMonths = PERT_PD_MAX_MONTHS; truncated = true; }
  const monthPos = (d) => {
    if (!d) return 0;
    return (d.getFullYear() - y0) * 12 + (d.getMonth() - m0) + (d.getDate() - 1) / pertPdDaysInMonth(d.getFullYear(), d.getMonth());
  };
  const posOf = (offset) => monthPos(pertOffsetToDate(offset));
  const MONTH_PT = pertXlsxColWidthPx(PERT_PD_COL_MONTH_W) * 0.75;
  const pilot = model.mode === "pilote";

  // Bandes (lignes du classeur) — v0.33.1, rapprochées du Planning directeur
  // (décision du 26/11/2026) : UNE bande par sous-couloir et non plus une par rangée de
  // la vue. Les rangées d'un même groupe (barres qui se chevauchent) s'y empilent au pas
  // serré PERT_STRAT_XLSX_STEP_PT, au lieu d'une ligne de 22 pt chacune : sur un gros
  // planning on défile moins, et l'emprise d'un groupe se lit d'un coup d'œil. La rangée
  // « jalons » d'un couloir reste une bande à part (jalons empilés, cf. plus bas).
  const items = [];
  const bands = [];
  const place = {};                                  // rangée de la vue → { band, cy }
  layout.lanes.forEach(l => {
    l.subs.forEach(sb => {
      const n = sb.milestones ? 1 : (sb.rows || 1);
      const band = { top: 0, bottom: 0, items: [], labelB: l.title,
        labelC: sb.milestones ? "Jalons" : (sb.title || ""),
        heightPt: Math.max(PERT_PD_MIN_ROW_PT, (n - 1) * PERT_STRAT_XLSX_STEP_PT + PERT_PD_BAR_PT + 2 * PERT_STRAT_XLSX_PAD_PT),
        padTopPt: PERT_STRAT_XLSX_PAD_PT + PERT_PD_BAR_PT / 2 };
      bands.push(band);
      for (let r = 0; r < n; r++) place[sb.row + r] = { band: band, cy: r * PERT_STRAT_XLSX_STEP_PT };
    });
  });
  // Couleur d'une barre : celle de son GROUPE, comme le Planning directeur (couleur du
  // groupe dans les Paramètres, à défaut celle de la tâche — pertGanttColor). Au niveau 1
  // une barre réunit tout un lot, donc plusieurs groupes : elle garde la teinte du lot.
  const groups = (window.pertMeta && window.pertMeta.groups) || {};
  const hex6 = (c) => {
    const m = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(c);
    const h = m ? [m[1], m[2], m[3]].map(v => ("0" + Number(v).toString(16)).slice(-2)).join("") : String(c || "").replace(/^#/, "");
    return "#" + (h.length === 3 ? h.replace(/./g, "$&$&") : h).toUpperCase();
  };
  const barColor = (b) => {
    if (model.level === 1) {
      const lane = model.lanes.find(l => l.key === b.lot) || { color: "#566275" };
      return hex6(pertStratTint(lane.color, 0.55));
    }
    if (b.group && groups[b.group]) return hex6(groups[b.group]);
    const n0 = window.pertGraph && pertGraph.getNodeById(b.members[0]);
    return hex6(n0 ? pertGanttColor(n0) : "#4A90D9");
  };
  const legendBars = new Map();
  const barsOf = new Map();                          // bande → ses barres
  const barItem = {};                                // id de barre → sa forme
  model.bars.forEach(b => {
    const fill = barColor(b);
    // Libellé SANS le nombre de tâches regroupées (décision du 26/11/2026).
    const it = { kind: "act", cy: 0, start: b.es, end: b.ef, fill: fill,
      line: pilot && b.critical ? "#BF3326" : null,
      node: { id: b.id, properties: { label: b.label, group: "" }, target_missed: false } };
    place[layout.at[b.id]].band.items.push(it);
    items.push(it);
    barItem[b.id] = it;
    barsOf.has(place[layout.at[b.id]].band) || barsOf.set(place[layout.at[b.id]].band, []);
    barsOf.get(place[layout.at[b.id]].band).push(it);
    const lk = model.level === 1 ? pertStratLotTitle(b.lot, model.master) : (b.group || "(sans groupe)");
    if (!legendBars.has(lk)) legendBars.set(lk, fill);
  });
  // Rangées d'un groupe RECALCULÉES dans l'espace du classeur (retour d'essai du
  // 26/11/2026) : une barre remonte dans la première rangée où elle tient, y compris
  // bout à bout avec la précédente. La mise en page de la vue (pertStratLayout) laisse
  // un petit écart entre deux barres d'une rangée — utile à l'écran, où les libellés
  // débordent à droite — qui faisait descendre d'une ligne une barre commençant pile à
  // la fin d'une autre. Ici on compare les emprises DESSINÉES (largeur plancher
  // comprise, sans quoi deux barres courtes se chevaucheraient) : contiguës, elles
  // partagent la rangée.
  // L'emprise d'une barre comprend le losange et le libellé du jalon qu'elle porte
  // (m.host) : à son engagement, à droite (à gauche s'il ouvre la barre). Sans cela, deux
  // barres bout à bout partageaient la rangée et les libellés de leurs jalons, posés à
  // la même date d'engagement, se superposaient (vu sur un planning réel).
  const halfMs = (PERT_PD_MS_PT / MONTH_PT) / 2;
  model.milestones.forEach(m => {
    const bi = m.host && barItem[m.host];
    if (!bi) return;
    const at = m.due !== null ? m.due : m.at, mp = posOf(at);
    const wMon = Math.max(1, (pertStratMsText(model, m).length * 4.2 + 6) / MONTH_PT);
    if (at <= bi.start + 1e-9 && at < bi.end) bi.fpLo = Math.min(bi.fpLo === undefined ? Infinity : bi.fpLo, mp - halfMs - wMon);
    else bi.fpHi = Math.max(bi.fpHi === undefined ? -Infinity : bi.fpHi, mp + halfMs + wMon);
  });
  barsOf.forEach((its, band) => {
    const ends = [];
    its.slice().sort((a, b) => a.start - b.start || a.end - b.end).forEach(it => {
      const x1 = Math.min(posOf(it.start), it.fpLo === undefined ? Infinity : it.fpLo);
      const x2 = Math.max(posOf(it.end), posOf(it.start) + PERT_PD_MIN_BAR_MON, it.fpHi === undefined ? -Infinity : it.fpHi);
      let r = ends.findIndex(e => x1 >= e - 1e-6);
      if (r === -1) { r = ends.length; ends.push(-Infinity); }
      ends[r] = x2;
      it.cy = r * PERT_STRAT_XLSX_STEP_PT;
    });
    band.heightPt = Math.max(PERT_PD_MIN_ROW_PT, (ends.length - 1) * PERT_STRAT_XLSX_STEP_PT + PERT_PD_BAR_PT + 2 * PERT_STRAT_XLSX_PAD_PT);
  });
  // Jalons : TOUJOURS sur leur engagement dans le classeur (décision du 26/11/2026,
  // comme le Planning directeur), à défaut sur leur date prévue. L'état se lit à la
  // couleur, en mode pilote seulement — la diffusion reste « sans aucun rouge » :
  // rouge = engagement non tenu, orange = tenu avec une marge faible (engagement −
  // date prévue ≤ seuil des Paramètres, cf. « low » dans pertStratModel).
  const msAt = (m) => m.due !== null ? m.due : m.at;
  const msFill = (m) => pilot && m.missed ? PERT_PD_COLORS.msMissed
    : (pilot && m.low ? PERT_STRAT_XLSX_MS_LOW : PERT_PD_COLORS.msOk);
  // Jalons d'une même rangée : empilés quand leurs emprises (losange + libellé) se
  // recouvrent, comme à l'écran ; la ligne du classeur grandit d'autant.
  const byRow = {};
  model.milestones.forEach(m => { if (!m.host) (byRow[layout.at[m.id]] = byRow[layout.at[m.id]] || []).push(m); });
  Object.keys(byRow).forEach(r => {
    const lines = [];
    byRow[r].sort((a, b) => msAt(a) - msAt(b)).forEach(m => {
      const txt = pertStratMsText(model, m);
      const a = posOf(msAt(m)) - 0.2, b = posOf(msAt(m)) + 0.2 + (txt.length * 4.2 + 6) / MONTH_PT;
      let li = lines.findIndex(edge => a >= edge + 0.1);
      if (li === -1) { li = lines.length; lines.push(-Infinity); }
      lines[li] = b;
      const it = { kind: "ms", cy: li * PERT_STRAT_XLSX_LINE_PT, start: msAt(m), end: msAt(m), fill: msFill(m),
        node: { id: m.id, properties: { label: txt }, target_missed: pilot && m.missed } };
      place[r].band.items.push(it);
      items.push(it);
    });
    const n = lines.length, band = place[r].band;
    band.heightPt = Math.max(22, n * PERT_STRAT_XLSX_LINE_PT + 8);
    band.padTopPt = (band.heightPt - (n - 1) * PERT_STRAT_XLSX_LINE_PT) / 2;
  });
  // Jalons posés sur leur barre (m.host, cf. pertStratModel) : même ordonnée que la barre
  // — après le recalcul des rangées du groupe —, la bande ne grandit pas. Libellé à gauche
  // quand le jalon ouvre la barre : à droite il recouvrirait le nom écrit dans la barre.
  model.milestones.forEach(m => {
    const bi = m.host && barItem[m.host];
    if (!bi) return;
    const txt = pertStratMsText(model, m);
    const it = { kind: "ms", cy: bi.cy, start: msAt(m), end: msAt(m), fill: msFill(m),
      labelLeft: msAt(m) <= bi.start + 1e-9 && msAt(m) < bi.end,
      node: { id: m.id, properties: { label: txt }, target_missed: pilot && m.missed } };
    place[layout.at[m.host]].band.items.push(it);
    items.push(it);
  });
  const legend = Array.from(legendBars.entries()).map(([label, color]) => ({ label: label, color: color, diamond: false }));
  if (model.level !== 1) legend.sort((a, b) => a.label.localeCompare(b.label, "fr"));
  if (model.milestones.length) legend.push({ label: "Jalon (sur son engagement)", color: PERT_PD_COLORS.msOk, diamond: true });
  if (pilot && model.milestones.some(m => m.missed)) legend.push({ label: "Engagement non tenu", color: PERT_PD_COLORS.msMissed, diamond: true });
  if (pilot && model.milestones.some(m => m.low)) {
    const thr = window.pertDelivMarginThreshold ? pertDelivMarginThreshold() : 0;
    legend.push({ label: "Marge faible (≤ " + thr + " " + model.unit + ")", color: PERT_STRAT_XLSX_MS_LOW, diamond: true });
  }
  return { items: items, bands: bands, y0: y0, m0: m0, nMonths: nMonths, truncated: truncated,
           monthPos: monthPos, posOf: posOf, scaleY: 1, legend: legend, sheetName: "Vue stratégique" };
}

function pertBuildStrategyXlsx(state) {
  const model = pertStratModel(state);
  if (!model.ok || (!model.bars.length && !model.milestones.length)) return null;
  const pd = pertStratPdModel(model);
  if (!pd) return null;
  const HEAD = { bold: true, fill: "#CCFFCC" };
  const DATE = { fmt: "date-short" };
  const RED = { fill: "#F8D0D0" };
  const ORANGE = { fill: "#FDE3C0" };
  const pilot = model.mode === "pilote";
  const dateCell = (off) => { const d = pertOffsetToDate(off); return d ? pertXlsxDate(d, DATE) : null; };
  const title = (key) => (model.lanes.find(l => l.key === key) || { title: "" }).title;
  const names = (b) => b.members.map(id => { const n = pertGraph.getNodeById(id); return n ? (n.properties.label || "") : ""; }).join(" ; ");

  const bRows = [["Lot", "Groupe", "Barre", "Tâches", "Début", "Fin", "Chemin critique", "Tâches regroupées"].map(h => pertXlsxText(h, HEAD))];
  model.bars.slice().sort((a, b) => model.lanes.findIndex(l => l.key === a.lot) - model.lanes.findIndex(l => l.key === b.lot) || a.es - b.es)
    .forEach(b => bRows.push([pertXlsxText(title(b.lot)), b.group ? pertXlsxText(b.group) : null, pertXlsxText(b.label),
      pertXlsxNum(b.count), dateCell(b.es), dateCell(b.ef), pertXlsxText(b.critical ? "Oui" : "Non", pilot && b.critical ? RED : null),
      pertXlsxText(names(b))]));

  const jHead = pilot ? ["Type", "Jalon", "Lot", "Propriétaire", "Engagement", "Prévu", "Écart (+ = retard)", "Unité", "État"]
                      : ["Type", "Jalon", "Lot", "Propriétaire", "Engagement"];
  const unitLabel = model.unit === "sem" ? "semaines" : (model.unit === "mois" ? "mois" : "jours");
  const jRows = [jHead.map(h => pertXlsxText(h, HEAD))];
  model.milestones.slice().sort((a, b) => a.at - b.at).forEach(m => {
    const row = [m.tag ? pertXlsxText(m.tag.label) : null, pertXlsxText(m.label), pertXlsxText(title(m.lot) || m.owner),
      pertXlsxText(m.owner), m.due !== null ? dateCell(m.due) : null];
    if (pilot) {
      const gap = (m.due !== null && m.fed && m.ef !== null) ? Math.round((m.ef - m.due) * 100) / 100 : null;
      row.push(m.fed ? dateCell(m.ef) : null, gap !== null ? pertXlsxNum(gap) : null, pertXlsxText(unitLabel),
        pertXlsxText(m.missed ? "Non tenu" : (m.due === null ? "Sans engagement" : (m.fed ? (m.low ? "Tenu, marge faible" : "Tenu") : "Non alimenté ici")),
          m.missed ? RED : (m.low ? ORANGE : null)));
    }
    jRows.push(row);
  });

  const wRows = [["N°", "Lot", "Groupe", "Macro-tâche", "Tâche", "Durée", "Unité", "Responsable"].map(h => pertXlsxText(h, HEAD))];
  pertStratWbs().rows.forEach(r => wRows.push([pertXlsxText(r.code), pertXlsxText(r.lot), r.group ? pertXlsxText(r.group) : null,
    r.macro ? pertXlsxText(r.macro) : null, pertXlsxText(r.task), pertXlsxNum(r.duration), pertXlsxText(unitLabel),
    r.responsible ? pertXlsxText(r.responsible) : null]));

  const u8 = pertXlsxBuild([
    pertPlanningDirecteurSheet(pd),
    { name: "Barres", rows: bRows, freeze: { col: 0, row: 1 },
      cols: [{ width: 18 }, { width: 22 }, { width: 30 }, { width: 8 }, { width: 12 }, { width: 12 }, { width: 10 }, { width: 70 }] },
    { name: "Jalons", rows: jRows, freeze: { col: 0, row: 1 },
      cols: [{ width: 11 }, { width: 32 }, { width: 18 }, { width: 18 }, { width: 12 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 16 }] },
    { name: "WBS", rows: wRows, freeze: { col: 0, row: 1 },
      cols: [{ width: 10 }, { width: 18 }, { width: 22 }, { width: 26 }, { width: 36 }, { width: 8 }, { width: 10 }, { width: 18 }] },
  ]);
  return { u8: u8, truncated: pd.truncated, model: model };
}

function pertExportStrategyXlsx() {
  if (!window.pertMeta || !window.pertMeta.t0) { showToast("Définissez d'abord la date T0 (Paramètres)", true); return; }
  const r = pertBuildStrategyXlsx(pertStratState);
  if (!r) { showToast("Rien à exporter : le planning ne contient encore aucune tâche", true); return; }
  const name = (window.pertProjectFilename ? pertProjectFilename() : "pertflow") + "_vue_strategique"
    + (pertStratState.mode === "diffusion" ? "_diffusion" : "") + ".xlsx";
  pertDownloadBlob(r.u8, name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  showToast("Vue stratégique exportée : " + name + (r.truncated ? " (grille tronquée à " + PERT_PD_MAX_MONTHS + " mois)" : ""));
}

window.pertStratPdModel = pertStratPdModel;
window.pertBuildStrategyXlsx = pertBuildStrategyXlsx;
window.pertExportStrategyXlsx = pertExportStrategyXlsx;

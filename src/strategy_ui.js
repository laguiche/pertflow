// ─── Vue stratégique (v0.31) — la FENÊTRE et le DESSIN ──────────────────────────
//
// Synthèse ▾ → « Vue stratégique » : réglages (niveau, mode, jalons typés), aperçu,
// impression en PDF (paysage) et export PowerPoint (export_pptx.js). Le calcul est dans
// strategy.js ; ce module ne fait que dessiner pertStratModel + pertStratLayout.
//
// Le dessin est une FEUILLE claire, quel que soit le thème de l'application : c'est un
// document de restitution, fait pour être projeté ou imprimé tel quel. Tout texte venu
// du planning passe par textContent (jamais innerHTML).

const pertStratState = { level: 2, mode: "pilote", typed: false, lot: "" };

const PERT_STRAT_SVG = {
  lab: 190,          // colonne des titres de couloirs
  row: 36,           // hauteur d'une rangée
  bar: 20,           // hauteur d'une barre
  top: 52,           // bandeau de l'axe : années, puis trimestres (ou mois)
  msLine: 20,        // hauteur d'une ligne de jalons empilés
  ms: 7,             // demi-diagonale d'un losange
  ink: "#17202E", ink2: "#566275", rule: "#D2D9E2", lane: "#F1F4F8",
  shared: "#C27C00", sharedSoft: "#FFF1D2", crit: "#BF3326", critSoft: "#FBE5E2",
};

function pertStratSvgEl(tag, attrs, text) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k]));
  if (text !== undefined) e.textContent = text;
  return e;
}

// Couleur d'un lot, éclaircie pour le fond d'une barre.
function pertStratTint(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#E2EAF6";
  const v = parseInt(m[1], 16);
  const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
  const mix = (c) => Math.round(c * a + 255 * (1 - a));
  return "rgb(" + mix(r) + "," + mix(g) + "," + mix(b) + ")";
}

// Libellé d'un jalon : texte et largeur estimée (la même pour le SVG et le PowerPoint).
function pertStratMsText(model, m) {
  let t = (m.tag ? m.tag.label + " " : "") + m.label;
  if (m.missed && m.due !== null) t += " +" + (Math.round((m.ef - m.due) * 100) / 100) + " " + model.unit;
  return t;
}

// Géométrie commune au dessin SVG et au PowerPoint : échelle et positions en pixels
// d'une feuille de largeur W.
//
// Jalons EMPILÉS (retour d'essai du 17/11/2026 : deux jalons de même date avaient des
// libellés superposés, illisibles). Dans la rangée « jalons » d'un couloir, chaque jalon
// occupe une LIGNE, losange puis libellé à sa droite (à sa gauche près du bord) ; deux
// jalons dont les emprises se recouvrent sont posés sur deux lignes, l'une au-dessus de
// l'autre, et la rangée grandit d'autant. Les hauteurs de rangées sont donc variables.
// Rend { W, H, x(off), y(row), ms: {id → {x, y, label: {x, y, anchor}}}, axis, laneBox }.
function pertStratGeometry(model, layout, W, rowH) {
  const S = Object.assign({}, PERT_STRAT_SVG, rowH ? { row: rowH } : {});
  const span = Math.max(model.end - model.start, 1e-6);
  const pad = span * 0.02;
  const x0 = S.lab + 12;
  let x1 = W - 24;
  const frac = (off) => (off - model.start + pad) / (span + 2 * pad);
  // Jalon posé en FIN de barre : son libellé s'écrit à droite. S'il ne tient pas avant le
  // bord, le basculer à gauche le poserait sur la barre et sur son nom : on resserre
  // plutôt l'axe du temps juste assez (au plus de moitié) pour qu'il tienne à droite.
  model.milestones.forEach(m => {
    if (!m.host || m.hostSide === "start") return;
    const f = frac(m.at), c = S.ms + 5 + pertStratMsText(model, m).length * 6.6 + 6;
    if (f > 0) x1 = Math.min(x1, x0 + (W - 6 - c - x0) / f);
  });
  x1 = Math.max(x1, x0 + (W - 24 - x0) * 0.5);
  const x = (off) => x0 + frac(off) * (x1 - x0);
  // Empilement des jalons, rangée par rangée.
  const msLines = {}, msRowLines = {};
  const byRow = {};
  model.milestones.forEach(m => { if (!m.host) (byRow[layout.at[m.id]] = byRow[layout.at[m.id]] || []).push(m); });
  Object.keys(byRow).forEach(r => {
    const lines = [];                                  // bord droit occupé de chaque ligne
    byRow[r].slice().sort((a, b) => a.at - b.at || a.label.localeCompare(b.label, "fr")).forEach(m => {
      const xc = x(m.at), w = pertStratMsText(model, m).length * 6.6 + 6;
      // Un engagement non tenu se dessine de sa date d'engagement jusqu'au losange : son
      // emprise commence donc à l'engagement (lo), et un libellé posé à gauche passe avant.
      const lo = (m.missed && m.due !== null) ? Math.min(x(m.due), xc - S.ms) : xc - S.ms;
      const right = xc + S.ms + 4 + w <= W - 6;
      const a = right ? lo - 2 : lo - 4 - w, b = right ? xc + S.ms + 4 + w : xc + S.ms + 2;
      let li = lines.findIndex(edge => a >= edge + 6);
      if (li === -1) { li = lines.length; lines.push(-Infinity); }
      lines[li] = b;
      msLines[m.id] = { line: li, right: right, xc: xc, lo: lo };
    });
    msRowLines[r] = lines.length;
  });
  // Hauteurs et ordonnées des rangées (un petit intervalle entre deux couloirs).
  const laneGap = 6;
  const heights = [], tops = [];
  let yy = S.top + 8;
  const laneStart = {};
  layout.lanes.forEach((l, i) => { laneStart[l.row0] = i; });
  for (let r = 0; r < layout.rows; r++) {
    if (laneStart[r] !== undefined && laneStart[r] > 0) yy += laneGap;
    const n = msRowLines[r] || 0;
    heights[r] = n ? Math.max(S.row, n * S.msLine + 12) : S.row;
    tops[r] = yy;
    yy += heights[r];
  }
  const y = (row) => tops[row] + heights[row] / 2 + 2;
  const ms = {};
  model.milestones.forEach(m => {
    if (m.host) {
      // Jalon posé sur sa barre : centré sur la rangée de la barre, qui ne grandit pas.
      // Libellé à droite du losange, sauf quand le jalon ouvre la barre (successeur
      // unique) : à droite, il recouvrirait le nom de la barre — il passe alors à gauche,
      // comme près du bord droit de la feuille.
      const xc = x(m.at), yc = y(layout.at[m.id]);
      const w = pertStratMsText(model, m).length * 6.6 + 6;
      const lo = (m.missed && m.due !== null) ? Math.min(x(m.due), xc - S.ms) : xc - S.ms;
      const atStart = m.hostSide === "start";
      const right = !atStart && xc + S.ms + 4 + w <= W - 6;
      ms[m.id] = { x: xc, y: yc, label: { x: right ? xc + S.ms + 5 : lo - 5, y: yc + 4, anchor: right ? "start" : "end" } };
      return;
    }
    const L = msLines[m.id], r = layout.at[m.id];
    const n = msRowLines[r];
    const yc = tops[r] + (heights[r] - n * S.msLine) / 2 + L.line * S.msLine + S.msLine / 2 + 1;
    ms[m.id] = { x: L.xc, y: yc, label: { x: L.right ? L.xc + S.ms + 5 : L.lo - 5, y: yc + 4, anchor: L.right ? "start" : "end" } };
  });
  const H = (layout.rows ? yy : S.top + 40) + 14;
  return {
    W: W, H: H, x: x, y: y, ms: ms, axis: pertStratAxis(model.start - pad, model.end + pad, x, x0, x1),
    laneBox: (l) => ({ y0: tops[l.row0] - 2, y1: tops[l.row0 + l.rows - 1] + heights[l.row0 + l.rows - 1] + 2 }),
  };
}

// Axe du temps sur deux étages (retour d'essai du 17/11/2026) : l'ANNÉE centrée sur sa
// portion visible, et dessous ses subdivisions centrées — Q1 à Q4 au-delà de 18 mois, les
// mois en deçà. Un libellé qui ne tient pas dans sa case est omis (la case reste tracée).
// Rend { years: [{ a, b, label }], subs: [{ a, b, label }], lines: [{ x, strong }] } en px.
function pertStratAxis(start, end, x, xmin, xmax) {
  const d0 = pertOffsetToDate(start), d1 = pertOffsetToDate(end);
  const out = { years: [], subs: [], lines: [] };
  if (!d0 || !d1) return out;
  const months = (d1.getFullYear() - d0.getFullYear()) * 12 + d1.getMonth() - d0.getMonth();
  const step = months > 18 ? 3 : 1;
  const names = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  const xd = (d) => { const o = pertDateToOffset(pertIsoLocal(d)); return o === null ? null : x(o); };
  const clip = (v) => Math.max(xmin, Math.min(xmax, v));
  for (let yv = d0.getFullYear(); yv <= d1.getFullYear(); yv++) {
    const a = clip(xd(new Date(yv, 0, 1))), b = clip(xd(new Date(yv + 1, 0, 1)));
    if (b - a > 1) out.years.push({ a: a, b: b, label: b - a >= 36 ? String(yv) : "" });
    if (yv > d0.getFullYear()) out.lines.push({ x: a, strong: true });
  }
  let d = new Date(d0.getFullYear(), Math.floor(d0.getMonth() / step) * step, 1);
  while (d <= d1) {
    const n = new Date(d.getFullYear(), d.getMonth() + step, 1);
    const a = clip(xd(d)), b = clip(xd(n));
    const label = step === 3 ? "Q" + (d.getMonth() / 3 + 1) : names[d.getMonth()];
    if (b - a > 1) out.subs.push({ a: a, b: b, label: b - a >= label.length * 6.5 + 4 ? label : "" });
    if (d.getMonth() !== 0 && xd(d) > xmin && xd(d) < xmax) out.lines.push({ x: xd(d), strong: false });
    d = n;
  }
  return out;
}

// Tracé d'une dépendance, commun au SVG et au PowerPoint : liste de points. Une flèche
// part de la FIN des tâches qui l'émettent et arrive au DÉBUT de celles qui la reçoivent
// (fromAt / toAt, cf. strategy.js) : au bord droit / gauche d'une barre quand ces dates
// sont les siennes, sinon sur son bord haut ou bas, au droit de la date.
function pertStratLinkPoints(G, l, pos) {
  const p = pos[l.from], q = pos[l.to];
  if (!p || !q) return null;
  const tol = 1.5;
  const down = q.y > p.y;
  const same = Math.abs(p.y - q.y) < 1;
  // Départ.
  let xa = p.ms ? p.b : Math.min(Math.max(G.x(l.fromAt), p.a), p.b);
  const fromRight = p.ms || Math.abs(xa - p.b) <= tol;
  // Arrivée.
  let xb = q.ms ? q.a : Math.min(Math.max(G.x(l.toAt), q.a), q.b);
  const toLeft = q.ms || Math.abs(xb - q.a) <= tol;
  const pts = [];
  if (same) {
    if (xb - xa < 4) return null;                    // rien à montrer sur la même rangée
    return [[xa, p.y], [xb - 1, q.y]];
  }
  const ya = p.y + (down ? p.h : -p.h), yb = q.y - (down ? q.h + 1 : -q.h - 1);
  if (toLeft && xb - xa >= 12) {
    if (fromRight) { const xm = xb - 9; pts.push([xa, p.y], [xm, p.y], [xm, q.y], [xb - 1, q.y]); }
    else pts.push([xa, ya], [xa, q.y], [xb - 1, q.y]);
    return pts;
  }
  // Arrivée par le bord haut / bas, au droit de la date d'accroche.
  const xt = q.ms ? (q.a + q.b) / 2 : xb;
  if (fromRight && xt - xa >= 6) pts.push([xa, p.y], [xt, p.y], [xt, yb]);
  else if (Math.abs(xt - xa) < 4 || fromRight) {
    const xv = fromRight ? Math.max(xt, xa - 4) : xt;
    pts.push([xv, ya], [xv, yb]);
  } else {
    const ym = (p.y + q.y) / 2;
    pts.push([xa, ya], [xa, ym], [xt, ym], [xt, yb]);
  }
  return pts;
}

// La SCÈNE : la vue traduite en formes simples, en pixels d'une feuille de largeur W.
// Le SVG de la fenêtre et les formes PowerPoint en sont deux traductions : l'écran et
// la diapositive ne peuvent pas diverger. Primitives (ordre = ordre de dessin) :
//   { k: "rect", x, y, w, h, fill, stroke, sw, rx, title? }
//   { k: "diamond", cx, cy, r, fill, stroke, sw }
//   { k: "line", pts: [[x, y], …], stroke, sw, dash, arrow }
//   { k: "text", x, y (ligne de base), size, anchor: "start"|"middle"|"end", runs: [{ t, color, bold, mono }] }
// opts.row : hauteur de rangée (le PowerPoint l'agrandit pour remplir la diapositive).
function pertStratScene(model, layout, W, opts) {
  opts = opts || {};
  const S = Object.assign({}, PERT_STRAT_SVG, opts.row ? { row: opts.row, bar: Math.min(28, PERT_STRAT_SVG.bar * opts.row / PERT_STRAT_SVG.row) } : {});
  const G = pertStratGeometry(model, layout, W, opts.row);
  const pilot = model.mode === "pilote";
  const out = [];
  const text = (x, y, size, runs, anchor) => out.push({ k: "text", x: x, y: y, size: size, anchor: anchor || "start", runs: runs });
  out.push({ k: "rect", x: 0, y: 0, w: W, h: G.H, fill: "#FFFFFF", stroke: null, sw: 0, rx: 0 });

  // Couloirs.
  layout.lanes.forEach(l => {
    const b = G.laneBox(l);
    out.push({ k: "rect", x: 4, y: b.y0, w: W - 8, h: b.y1 - b.y0, fill: S.lane, stroke: null, sw: 0, rx: 3 });
    out.push({ k: "rect", x: 4, y: b.y0, w: 4, h: b.y1 - b.y0, fill: l.color, stroke: null, sw: 0, rx: 0 });
    text(16, b.y0 + 17, 13, [{ t: l.title, color: S.ink, bold: true }]);
    if (model.level !== 1) {
      l.subs.forEach((sb, i) => {
        if (sb.title) text(26, G.y(sb.row) + (i === 0 ? 16 : 4), 11, [{ t: sb.title, color: S.ink2 }]);
      });
    }
  });
  // Axe : les années (étage haut) et leurs subdivisions (étage bas), centrées.
  G.axis.lines.forEach(l => {
    out.push({ k: "line", pts: [[l.x, l.strong ? 6 : 26], [l.x, G.H - 6]], stroke: l.strong ? "#AAB4C2" : S.rule, sw: l.strong ? 1.2 : 1 });
  });
  G.axis.years.forEach(yv => { if (yv.label) text((yv.a + yv.b) / 2, 19, 12, [{ t: yv.label, color: S.ink, bold: true }], "middle"); });
  G.axis.subs.forEach(sb => { if (sb.label) text((sb.a + sb.b) / 2, 41, 10.5, [{ t: sb.label, color: S.ink2 }], "middle"); });
  out.push({ k: "line", pts: [[S.lab + 12, 26], [W - 24, 26]], stroke: S.rule, sw: 1 });

  // Positions des éléments (pour les flèches), puis les flèches SOUS les formes.
  const pos = {};
  model.bars.forEach(b => {
    const xa = G.x(b.es), xb = Math.max(G.x(b.ef), xa + 3);
    pos[b.id] = { a: xa, b: xb, y: G.y(layout.at[b.id]), h: S.bar / 2 };
  });
  model.milestones.forEach(m => {
    const g = G.ms[m.id];
    pos[m.id] = { a: g.x - S.ms, b: g.x + S.ms, y: g.y, h: S.ms, ms: true };
  });
  model.links.forEach(l => {
    const pts = pertStratLinkPoints(G, l, pos);
    if (pts) out.push({ k: "line", pts: pts, stroke: l.shared ? S.shared : S.ink2, sw: l.shared ? 1.6 : 1.2,
                        dash: !!l.shared, arrow: true });
  });

  // Barres.
  const msEnds = new Set(model.milestones.map(m => layout.at[m.id] + ":" + Math.round(G.x(m.at))));
  model.bars.forEach(b => {
    const lane = model.lanes.find(l => l.key === b.lot) || { color: S.ink2 };
    const p = pos[b.id];
    const crit = pilot && b.critical;
    out.push({ k: "rect", x: p.a, y: p.y - S.bar / 2, w: p.b - p.a, h: S.bar, rx: 3,
               fill: pertStratTint(lane.color, 0.22), stroke: crit ? S.crit : lane.color, sw: crit ? 2 : 1.2,
               title: b.label + " — " + b.count + " tâche(s)" });
    // Le libellé ne porte plus le nombre de tâches regroupées (décision du 26/11/2026 :
    // il n'aide pas à lire la stratégie) ; l'infobulle et l'onglet « Barres » le gardent.
    const lab = b.label;
    if ((p.b - p.a) > lab.length * 6.1 + 10) {
      text(p.a + 6, p.y + 4, 11.5, [{ t: lab, color: S.ink }]);
    } else if (msEnds.has(layout.at[b.id] + ":" + Math.round(p.b)) || p.b > W - 160) {
      text(p.a - 5, p.y + 4, 11, [{ t: lab, color: S.ink2 }], "end");
    } else {
      text(p.b + 6, p.y + 4, 11, [{ t: lab, color: S.ink2 }]);
    }
  });
  // Jalons.
  model.milestones.forEach(m => {
    const p = pos[m.id], xc = (p.a + p.b) / 2, yc = p.y, r = S.ms;
    // Engagement non tenu (retour d'essai du 17/11/2026 : un trait d'engagement seul, relié
    // à rien, ne disait rien) : un taquet à la date d'ENGAGEMENT, relié au losange posé sur
    // la date PRÉVUE — la longueur du trait est le glissement.
    if (m.missed && m.due !== null) {
      const xd = G.x(m.due);
      out.push({ k: "line", pts: [[xd, yc - r + 1], [xd, yc + r - 1]], stroke: S.crit, sw: 1.8 });
      if (xc - r - xd > 1) out.push({ k: "line", pts: [[xd, yc], [xc - r, yc]], stroke: S.crit, sw: 1.4, dash: true, slip: true });
    }
    out.push({ k: "diamond", cx: xc, cy: yc, r: r,
               fill: m.missed ? S.critSoft : (m.shared ? S.sharedSoft : "#FFFFFF"),
               stroke: m.missed ? S.crit : (m.shared ? S.shared : S.ink), sw: 2 });
    const lp = G.ms[m.id].label;
    const runs = [];
    if (m.tag) runs.push({ t: m.tag.label + " ", color: m.tag.color, mono: true, bold: true });
    runs.push({ t: m.label, color: S.ink, bold: true });
    if (m.missed && m.due !== null) {
      runs.push({ t: " +" + (Math.round((m.ef - m.due) * 100) / 100) + " " + model.unit, color: S.crit, bold: true });
    }
    // Fond de la couleur du couloir sous le libellé : une flèche qui passe dessous ne le
    // barre pas (un simple liseré de lettres laissait voir la ligne entre deux lettres).
    const w = pertStratMsText(model, m).length * 6.6 + 4;
    out.push({ k: "rect", x: lp.anchor === "end" ? lp.x - w - 1 : lp.x - 2, y: lp.y - 12, w: w + 3, h: 16, fill: S.lane, stroke: null, sw: 0, rx: 2 });
    text(lp.x, lp.y, 11.5, runs, lp.anchor);
  });
  return { W: W, H: G.H, items: out };
}

// Le dessin : la scène traduite en <svg> autonome (attributs de présentation seulement).
function pertStratSvg(model, layout, W) {
  const sc = pertStratScene(model, layout, W);
  const svg = pertStratSvgEl("svg", { viewBox: "0 0 " + W + " " + sc.H, width: W, height: sc.H,
    "font-family": "Segoe UI, Helvetica Neue, Arial, sans-serif", role: "img", "aria-label": "Vue stratégique" });
  const defs = pertStratSvgEl("defs");
  const markers = {};
  const marker = (color) => {
    if (markers[color]) return markers[color];
    const id = "strat-ah-" + Object.keys(markers).length;
    const mk = pertStratSvgEl("marker", { id: id, viewBox: "0 0 10 10", refX: 9, refY: 5,
      markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" });
    mk.appendChild(pertStratSvgEl("path", { d: "M0,0 L10,5 L0,10 z", fill: color }));
    defs.appendChild(mk);
    markers[color] = id;
    return id;
  };
  svg.appendChild(defs);
  sc.items.forEach(it => {
    if (it.k === "rect") {
      const e = pertStratSvgEl("rect", { x: it.x, y: it.y, width: it.w, height: it.h, rx: it.rx || 0,
        fill: it.fill || "none", stroke: it.stroke || "none", "stroke-width": it.sw || 0 });
      if (it.title) e.appendChild(pertStratSvgEl("title", {}, it.title));
      svg.appendChild(e);
    } else if (it.k === "diamond") {
      const r = it.r;
      svg.appendChild(pertStratSvgEl("path", { d: "M" + it.cx + "," + (it.cy - r) + " l" + r + "," + r + " l-" + r + "," + r + " l-" + r + ",-" + r + " z",
        fill: it.fill, stroke: it.stroke, "stroke-width": it.sw }));
    } else if (it.k === "line") {
      const at = { d: "M" + it.pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" L"), fill: "none",
        stroke: it.stroke, "stroke-width": it.sw };
      if (it.dash) at["stroke-dasharray"] = it.arrow ? "5 3" : "2 2";
      if (it.arrow) at["marker-end"] = "url(#" + marker(it.stroke) + ")";
      svg.appendChild(pertStratSvgEl("path", at));
    } else if (it.k === "text") {
      const t = pertStratSvgEl("text", { x: it.x, y: it.y, "font-size": it.size, "text-anchor": it.anchor });
      it.runs.forEach(r => {
        const at = { fill: r.color };
        if (r.bold) at["font-weight"] = 600;
        if (r.mono) { at["font-family"] = "Consolas, Menlo, monospace"; at["font-size"] = it.size - 1; }
        t.appendChild(pertStratSvgEl("tspan", at, r.t));
      });
      svg.appendChild(t);
    }
  });
  return svg;
}

// ─── La fenêtre ─────────────────────────────────────────────────────────────────

function pertStratLotChoices() {
  const meta = window.pertMeta || {};
  if (!(window.pertAsmActive && pertAsmActive())) return [];
  return meta.assembly.lots.map(l => ({ value: l.lot_id, label: l.title || "Lot" }));
}

function pertRenderStrategy() {
  const box = document.getElementById("strategy-view");
  const info = document.getElementById("strategy-info");
  if (!box) return null;
  const lots = pertStratLotChoices();
  const lotSel = document.getElementById("strategy-lot");
  if (lotSel) {
    lotSel.textContent = "";
    lots.forEach(l => {
      const o = document.createElement("option");
      o.value = l.value; o.textContent = l.label;
      lotSel.appendChild(o);
    });
    if (!lots.some(l => l.value === pertStratState.lot)) pertStratState.lot = lots.length ? lots[0].value : "";
    lotSel.value = pertStratState.lot;
    lotSel.disabled = !lots.length;
    lotSel.style.display = pertStratState.level === 3 && lots.length ? "" : "none";
  }
  const model = pertStratModel(pertStratState);
  box.textContent = "";
  pertRenderStrategyWarnings(null);
  if (!model.ok) {
    box.appendChild(synthEl("div", "synth-empty", model.error === "cycle"
      ? "Le planning contient une boucle : aucune date n'est calculée, la vue ne peut pas être dessinée."
      : "Rien à afficher."));
    if (info) info.textContent = "";
    return model;
  }
  if (!model.bars.length && !model.milestones.length) {
    box.appendChild(synthEl("div", "synth-empty", "Rien à afficher : ce planning ne contient encore aucune tâche, ou tout est masqué (✎ Retouches)."));
    if (info) info.textContent = "";
    pertRenderStrategyRetouch();
    return model;
  }
  const layout = pertStratLayout(model);
  box.appendChild(pertStratSvg(model, layout, 1100));
  pertRenderStrategyWarnings(model);
  pertRenderStrategyRetouch();
  if (info) {
    const s = model.stats;
    info.textContent = s.tasks + " tâche(s) → " + s.bars + " barre(s) · " + s.milestones + " jalon(s)"
      + (model.mode === "pilote" && s.missed ? " · " + s.missed + " engagement(s) non tenu(s)" : "")
      + (model.mode === "diffusion" ? " · jalons placés sur leur engagement" : "");
  }
  return model;
}

// ─── Avertissements et invitation (v0.33) ────────────────────────────────────────
//
// Au niveau 2, le regroupement suit les macro-tâches saisies. Deux messages :
//  - aucune macro-tâche dans le planning → une barre par tâche ; on dit comment
//    regrouper, plutôt que de laisser croire que la vue est « brute » par défaut ;
//  - une macro-tâche fait dire à la vue ce que le planning ne dit pas → on le signale
//    (pertStratWarnings), sans rien refuser : c'est l'utilisateur qui raconte.
// Textes posés par textContent, jamais innerHTML (les libellés viennent du fichier).
function pertStratWarningText(model, w) {
  const name = (id) => {
    const b = model.bars.find(x => x.id === id);
    if (b) return "« " + b.label + " »";
    const m = model.milestones.find(x => x.id === id);
    return m ? "le jalon « " + m.label + " »" : null;
  };
  const bar = name(w.bar);
  if (!bar) return null;                             // barre masquée : rien à dire
  if (w.kind === "traverse") {
    const others = (w.others || []).map(name).filter(Boolean);
    if (!others.length) return null;
    const pr = others.length > 1 ? "les" : "le";
    return bar + " encadre " + others.join(", ") + " : certaines de ses tâches " + pr + " précèdent, d'autres " + pr + " suivent.";
  }
  const a = name(w.from), b = name(w.to);
  if (!a || !b) return null;
  return bar + " laisse croire que " + a + " précède " + b + " : aucun enchaînement ne les relie dans le planning.";
}

function pertRenderStrategyWarnings(model) {
  const box = document.getElementById("strategy-warnings");
  if (!box) return;
  box.textContent = "";
  box.hidden = true;
  box.classList.remove("sw-hint");
  if (!model || !model.ok || model.level !== 2) return;
  if (!model.macros && model.stats.tasks > 1) {
    box.classList.add("sw-hint");
    box.appendChild(synthEl("div", "", "Aucune macro-tâche renseignée : une barre par tâche. "
      + "Pour regrouper, donnez une même « Macro-tâche » aux activités concernées (panneau Propriétés)."));
    box.hidden = false;
    return;
  }
  const lines = (model.warnings || []).map(w => pertStratWarningText(model, w)).filter(Boolean);
  if (!lines.length) return;
  box.appendChild(synthEl("div", "sw-title", lines.length + " point(s) à vérifier dans les macro-tâches"));
  const ul = document.createElement("ul");
  lines.forEach(t => ul.appendChild(synthEl("li", "", t)));
  box.appendChild(ul);
  box.hidden = false;
}

// ─── Le panneau des retouches (lot 4) ───────────────────────────────────────────
//
// Construit sur le modèle AVEC les éléments masqués (pour pouvoir les réafficher).
// Chaque saisie passe par pertStratEdit (filtre + cran d'annulation), puis la vue est
// redessinée. Textes posés par textContent / value, jamais innerHTML.
function pertRenderStrategyRetouch() {
  const box = document.getElementById("strategy-retouch");
  if (!box || box.hidden) return;
  box.textContent = "";
  const model = pertStratModel(Object.assign({}, pertStratState, { keepHidden: true }));
  if (!model.ok) return;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const lotTitle = (k) => (model.lanes.find(l => l.key === k) || { title: k ? (pertLotTitle(k) || "Lot") : "Pilote" }).title;
  const apply = (fn) => guardUI("Retouche impossible", () => { pertStratEdit(fn); pertRenderStrategy(); });
  const row = (lot, ctrl, tail, off) => {
    const r = el("div", "sr-row" + (off ? " sr-off" : ""));
    r.appendChild(el("span", "sr-lot", lot));
    r.appendChild(ctrl);
    r.appendChild(tail || el("span"));
    box.appendChild(r);
  };
  const text = (value, placeholder, onSet) => {
    const i = el("input");
    i.type = "text"; i.value = value; i.placeholder = placeholder; i.maxLength = 120;
    i.addEventListener("change", () => apply(r => onSet(r, i.value.trim())));
    i.addEventListener("keydown", (e) => { if (e.key === "Enter") i.blur(); });
    return i;
  };
  const shown = (hidden, key, title) => {
    const l = el("label", "panel-check");
    const c = el("input");
    c.type = "checkbox"; c.checked = !hidden; c.title = title;
    c.addEventListener("change", () => apply(r => {
      r.hidden = (r.hidden || []).filter(x => x !== key);
      if (!c.checked) r.hidden.push(key);
    }));
    l.appendChild(c);
    l.appendChild(document.createTextNode(" afficher"));
    return l;
  };

  // En-tête de section avec « Tout masquer » / « Tout afficher » (demande du 18/11/2026 :
  // avec beaucoup d'éléments, on décoche tout puis on ne recoche que ce qui sert le
  // message). Un jeu de boutons par famille : barres, jalons. « Tout afficher » ne retire
  // que les masquages de SA famille ; « Tout masquer » n'ajoute que les éléments présents.
  const head = (title, prefix, keys, nHidden, what) => {
    const h = el("div", "sr-head");
    h.appendChild(el("h4", null, title));
    const btns = el("span");
    [["Tout masquer", "hide", nHidden === keys.length], ["Tout afficher", "show", nHidden === 0]].forEach(([t, act, off]) => {
      const b = el("button", null, t);
      b.type = "button";
      b.dataset.act = act + "-" + what;
      b.disabled = off;
      b.title = (act === "hide" ? "Masquer " : "Afficher ") + "tous les " + (what === "bars" ? "barres" : "jalons") + " de la vue";
      b.addEventListener("click", () => apply(r => {
        r.hidden = (r.hidden || []).filter(x => act === "hide" ? keys.indexOf(x) === -1 : x.indexOf(prefix) !== 0);
        if (act === "hide") r.hidden = r.hidden.concat(keys);
      }));
      btns.appendChild(b);
    });
    h.appendChild(btns);
    box.appendChild(h);
  };

  // Couloirs : monter / descendre.
  const lanes = model.lanes.filter(l => l.key !== "__ext");
  if (lanes.length > 1) {
    box.appendChild(el("h4", null, "Ordre des couloirs"));
    lanes.forEach((l, i) => {
      const btns = el("span");
      [["↑", -1], ["↓", 1]].forEach(([t, d]) => {
        const b = el("button", null, t);
        b.type = "button";
        b.disabled = (i + d < 0 || i + d >= lanes.length);
        b.addEventListener("click", () => apply(r => {
          const keys = lanes.map(x => x.key);
          const k = keys[i]; keys[i] = keys[i + d]; keys[i + d] = k;
          r.order = keys;
        }));
        btns.appendChild(b);
      });
      row(l.title, el("span"), btns);
    });
  }
  // Groupes : renommer (deux groupes d'un lot renommés pareil n'en font plus qu'un).
  if (model.groups && model.groups.length) {
    box.appendChild(el("h4", null, "Groupes — même nom = un seul couloir"));
    model.groups.forEach(g => row(lotTitle(g.lot), text(g.alias, g.raw || "(sans groupe)", (r, v) => {
      r.groups = r.groups || {};
      if (v && v !== g.raw) r.groups[g.key] = v; else delete r.groups[g.key];
    })));
  }
  // Barres (niveau 2) : renommer, masquer.
  const bars = model.bars.filter(b => b.key);
  if (bars.length) {
    head("Barres", "b:", bars.map(b => "b:" + b.key), bars.filter(b => b.hidden).length, "bars");
    bars.forEach(b => row(lotTitle(b.lot) + (b.group && b.group !== lotTitle(b.lot) ? " · " + b.group : ""),
      text(b.renamed ? b.label : "", b.defaultLabel, (r, v) => {
        r.bars = r.bars || {};
        if (v && v !== b.defaultLabel) r.bars[b.key] = v; else delete r.bars[b.key];
      }), shown(b.hidden, "b:" + b.key, "Afficher cette barre"), b.hidden));
  }
  // Jalons : masquer.
  const ms = model.milestones.filter(m => m.uid);
  if (ms.length) {
    head("Jalons", "m:", ms.map(m => "m:" + m.uid), ms.filter(m => m.hidden).length, "milestones");
    ms.forEach(m => row(lotTitle(m.lot), el("span", null, (m.tag ? m.tag.label + " " : "") + m.label),
      shown(m.hidden, "m:" + m.uid, "Afficher ce jalon"), m.hidden));
  }
  const foot = el("div", "sr-foot");
  foot.appendChild(el("span", null, "Enregistré dans le fichier ; Ctrl+Z annule."));
  const reset = el("button", null, "Tout rétablir");
  reset.type = "button";
  reset.disabled = !Object.keys(pertStratRetouches()).length;
  reset.addEventListener("click", () => {
    if (!window.confirm("Retirer toutes les retouches de la vue stratégique (noms, masquages, ordre) ?")) return;
    apply(r => { Object.keys(r).forEach(k => delete r[k]); });
  });
  foot.appendChild(reset);
  box.appendChild(foot);
}

function pertOpenStrategyDialog() {
  pertCloseReportDialogs();
  const d = document.getElementById("strategy-dialog");
  if (!d) return;
  pertStratSyncControls();
  pertRenderStrategy();
  d.style.display = "flex";
}

function pertCloseStrategyDialog() {
  const d = document.getElementById("strategy-dialog");
  if (d) d.style.display = "none";
}

function pertStratSyncControls() {
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
  set("strategy-level", String(pertStratState.level));
  set("strategy-mode", pertStratState.mode);
  const t = document.getElementById("strategy-typed");
  if (t) t.checked = !!pertStratState.typed;
}

function pertInstallStrategy() {
  const on = (id, ev, fn) => { const e = document.getElementById(id); if (e) e.addEventListener(ev, () => guardUI("Vue stratégique", fn)); };
  on("strategy-close", "click", pertCloseStrategyDialog);
  on("strategy-print", "click", () => pertPrintDialog("strategy-dialog"));
  on("strategy-pptx", "click", () => { if (window.pertExportStrategyPptx) pertExportStrategyPptx(); });
  on("strategy-xlsx", "click", () => { if (window.pertExportStrategyXlsx) pertExportStrategyXlsx(); });
  on("strategy-retouch-toggle", "click", () => {
    const b = document.getElementById("strategy-retouch");
    b.hidden = !b.hidden;
    document.getElementById("strategy-retouch-toggle").classList.toggle("active", !b.hidden);
    pertRenderStrategyRetouch();
  });
  on("strategy-level", "change", () => { pertStratState.level = Number(document.getElementById("strategy-level").value) || 2; pertRenderStrategy(); });
  on("strategy-mode", "change", () => { pertStratState.mode = document.getElementById("strategy-mode").value === "diffusion" ? "diffusion" : "pilote"; pertRenderStrategy(); });
  on("strategy-typed", "change", () => { pertStratState.typed = document.getElementById("strategy-typed").checked; pertRenderStrategy(); });
  on("strategy-lot", "change", () => { pertStratState.lot = document.getElementById("strategy-lot").value; pertRenderStrategy(); });
}

window.pertStratState = pertStratState;
window.pertStratGeometry = pertStratGeometry;
window.pertStratSvg = pertStratSvg;
window.pertStratScene = pertStratScene;
window.pertStratLinkPoints = pertStratLinkPoints;
window.pertStratMsText = pertStratMsText;
window.pertRenderStrategy = pertRenderStrategy;
window.pertRenderStrategyRetouch = pertRenderStrategyRetouch;
window.pertOpenStrategyDialog = pertOpenStrategyDialog;
window.pertCloseStrategyDialog = pertCloseStrategyDialog;
window.pertInstallStrategy = pertInstallStrategy;

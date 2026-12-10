// Test cible : VUE STRATÉGIQUE (v0.31, src/strategy.js et src/strategy_ui.js).
//
// Ce qui est protege ici, et pourquoi :
//   - la vue est une LECTURE : l'ouvrir, changer de niveau ou de mode ne modifie ni le
//     planning ni ses metadonnees ;
//   - le regroupement par MACRO-TACHE (v0.33) : une barre par (lot, groupe, macro-tache),
//     une par tache sans macro-tache, nom = la macro-tache, cles de retouche stables ;
//     sur des plannings ALEATOIRES (graine fixe) : dates des jalons conserves intactes,
//     appartenance, criticite, AUCUNE dependance perdue ; sans macro-tache la vue est le
//     planning (ni boucle ni dependance inventee) ; avec, tout ecart est SIGNALE ;
//   - les avertissements : macro-tache qui traverse un jalon ou encadre une autre barre
//     (X, puis Y, puis de nouveau X), dependance inventee entre jalons ; affiches dans
//     la fenetre, ainsi que l'invitation a regrouper quand aucune macro-tache n'existe ;
//   - un jalon type n'est conserve que si l'option est cochee ;
//   - mode diffusion : jalons sur leur engagement, aucun rouge, barres aux MEMES dates ;
//   - planning maitre : un couloir par lot dans l'ordre du maitre, niveau 1 (une bande
//     par lot), niveau 3 (detail d'un lot + couloir « Interfaces ») ;
//   - l'axe : annees centrees, puis Q1..Q4 (ou les mois sous 18 mois) ; des jalons de meme
//     date sont EMPILES, leurs libelles ne se chevauchent pas (retours d'essai du 17/11) ;
//   - la fenetre s'ouvre par le vrai menu Synthese, dessine, s'imprime en PAYSAGE ;
//   - l'EXCEL : canevas du Planning directeur (lots en colonne B), feuilles Barres et
//     Jalons a vraies dates, modes pilote / diffusion ;
//   - les RETOUCHES du pilote : renommer barre et groupe, regrouper deux groupes,
//     masquer un jalon, ordonner les couloirs ; enregistrees dans le fichier, annulables,
//     conservees a travers une synchronisation, filtrees a la lecture d'un fichier ;
//   - le POWERPOINT : parties XML bien formees, diapositives declarees, deroule attendu
//     (pilote / diffusion), contenu issu de la vue, formes et non image, texte echappe ;
//   - le BUNDLE livre calcule la meme vue.
// Usage : node tools/smoke-vue-strategique.js

const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

// Planning aleatoire, construit DANS la page (generateur pseudo-aleatoire a graine).
// withMacros : chaque activite recoit une macro-tache tiree parmi '', 'P', 'Q'.
function randomPlanning(seed, withMacros) {
  let x = seed >>> 0;
  const rnd = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
  const g = window.pertGraph;
  g.clear();
  Object.assign(window.pertMeta, { title: 'Aleatoire ' + seed, t0: '2026-01-05', unit: 'sem' });
  const nodes = [];
  const N = 34;
  for (let i = 0; i < N; i++) {
    const ms = rnd() < 0.24;
    const n = LiteGraph.createNode(ms ? 'pert/milestone' : 'pert/activity');
    if (ms) {
      n.properties.label = 'M' + i;
      if (rnd() < 0.7) n.properties.tag = ['DOTD', 'COTD', 'ING'][Math.floor(rnd() * 3)];
      if (rnd() < 0.5) { n.properties.due_mode = 'offset'; n.properties.due_offset = Math.floor(rnd() * 30); }
    } else {
      n.properties.label = 'T' + i;
      n.properties.duration = 1 + Math.floor(rnd() * 6);
      n.properties.group = ['G1', 'G2', 'G3'][Math.floor(rnd() * 3)];
      const mc = ['', 'P', 'Q'][Math.floor(rnd() * 3)];
      if (withMacros) n.properties.macro_task = mc;
    }
    n.pos = [i * 40, (i % 7) * 60];
    g.add(n);
    nodes.push(n);
  }
  for (let j = 1; j < N; j++) {
    const k = 1 + Math.floor(rnd() * 2);
    for (let t = 0; t < k; t++) {
      const i = Math.floor(rnd() * j);
      if (rnd() < 0.75) nodes[i].connect(0, nodes[j], freeInputSlot(nodes[j]));
    }
  }
  pertRecalc();
}

// Verifie les proprietes sur le modele courant ; rend la liste des ecarts.
//  - toujours : jalons conserves = les types, dates intactes ; chaque tache dans
//    exactement une barre ; une barre = un lot, un groupe, une macro-tache ; deux taches
//    de meme (lot, groupe, macro-tache non vide) dans la MEME barre, une tache sans
//    macro-tache SEULE ; dates = min/max, criticite, nom = macro-tache ou tache ;
//    aucune dependance PERDUE entre jalons conserves ;
//  - sans macro-tache (strict) : vue = planning — ni boucle, ni dependance inventee,
//    aucun avertissement ;
//  - avec macro-taches : une dependance inventee ou une barre de plusieurs taches prise
//    dans une boucle est TOUJOURS signalee par un avertissement qui la nomme.
function verify(opts, strict) {
  const errs = [];
  const m = pertStratModel(opts);
  if (!m.ok) return ['modele refuse : ' + m.error];
  const adj = pertBuildAdjacency(pertGraph);
  const byId = {};
  adj.nodes.forEach(n => { byId[n.id] = n; });
  const keptIds = m.milestones.map(x => x.node);
  const expectKept = adj.nodes.filter(n => n.type === 'pert/milestone' && n.properties.tag).map(n => n.id).sort();
  if (JSON.stringify(keptIds.slice().sort()) !== JSON.stringify(expectKept)) errs.push('jalons conserves inattendus');
  // Position : la date prevue, sauf jalon NON ALIMENTE (sur son engagement dans les deux
  // modes, decision du 26/11/2026) et mode diffusion (sur l'engagement).
  m.milestones.forEach(x => {
    const fed = (adj.preds[x.node] || []).length > 0;
    const at = ((opts.mode === 'diffusion' || !fed) && x.due !== null) ? x.due : byId[x.node].ef;
    if (x.ef !== byId[x.node].ef || x.at !== at) errs.push('date changee : ' + x.label);
  });
  const seen = {}, barOf = {};
  const mac = (n) => String(n.properties.macro_task || '').trim();
  m.bars.forEach(b => {
    const mem = b.members.map(id => byId[id]);
    mem.forEach(n => { seen[n.id] = (seen[n.id] || 0) + 1; barOf[n.id] = b.id; });
    if (new Set(mem.map(n => n.properties.group)).size !== 1) errs.push('barre multi-groupe ' + b.label);
    if (new Set(mem.map(mac)).size !== 1) errs.push('barre multi-macro ' + b.label);
    if (mem.length > 1 && !mac(mem[0])) errs.push('barre de plusieurs taches sans macro-tache ' + b.label);
    if (b.es !== Math.min(...mem.map(n => n.es)) || b.ef !== Math.max(...mem.map(n => n.ef))) errs.push('dates de barre ' + b.label);
    if (b.critical !== mem.some(n => n.is_critical)) errs.push('criticite de barre ' + b.label);
    const expect = mac(mem[0]) || mem[0].properties.label;
    if (b.label !== expect) errs.push('nom par defaut ' + b.label + ' au lieu de ' + expect);
  });
  const acts = adj.nodes.filter(n => n.type === 'pert/activity');
  acts.forEach(n => { if (seen[n.id] !== 1) errs.push('tache ' + n.properties.label + ' dans ' + (seen[n.id] || 0) + ' barre(s)'); });
  acts.forEach(a => acts.forEach(b => {
    if (a.id < b.id && mac(a) && mac(a) === mac(b) && a.properties.group === b.properties.group && barOf[a.id] !== barOf[b.id])
      errs.push('meme macro-tache, barres separees : ' + a.properties.label + ' / ' + b.properties.label);
  }));
  const succ = {};
  m.links.forEach(l => { (succ[l.from] = succ[l.from] || []).push(l.to); });
  const reachG = (s) => { const v = new Set(); const st = [...(adj.succs[s] || [])]; while (st.length) { const y = st.pop(); if (v.has(y)) continue; v.add(y); (adj.succs[y] || []).forEach(z => st.push(z)); } return v; };
  const reachV = (s) => { const v = new Set(); const st = [...(succ[s] || [])]; while (st.length) { const y = st.pop(); if (v.has(y)) continue; v.add(y); (succ[y] || []).forEach(z => st.push(z)); } return v; };
  const warned = new Set((m.warnings || []).map(w => w.bar));
  let invented = 0;
  keptIds.forEach(a => {
    const rg = reachG(a), rv = reachV('m' + a);
    keptIds.forEach(b => {
      if (a === b) return;
      if (rg.has(b) && !rv.has('m' + b)) errs.push('dependance PERDUE ' + byId[a].properties.label + '→' + byId[b].properties.label);
      if (!rg.has(b) && rv.has('m' + b)) invented++;
    });
  });
  // Elements pris dans une boucle de la vue.
  const inLoop = Object.keys(succ).filter(u => reachV(u).has(u));
  if (strict) {
    if (inLoop.length) errs.push('boucle dans la vue sans macro-tache');
    if (invented) errs.push(invented + ' dependance(s) inventee(s) sans macro-tache');
    if ((m.warnings || []).length) errs.push('avertissement sans macro-tache');
  } else {
    if (invented && !(m.warnings || []).length) errs.push(invented + ' dependance(s) inventee(s) non signalee(s)');
    inLoop.forEach(u => {
      const b = m.bars.find(x => x.id === u);
      if (b && b.members.length > 1 && !warned.has(u)) errs.push('barre ' + b.label + ' dans une boucle, non signalee');
    });
    if (inLoop.length && !inLoop.some(u => warned.has(u))) errs.push('boucle sans aucun avertissement');
  }
  return { errs, stats: m.stats, warnings: (m.warnings || []).length };
}

(async () => {
  const { browser, ctx } = await lib.launch({ viewport: { width: 1400, height: 900 }, timezoneId: 'Europe/Paris' });
  const errors = [];
  const page = await fx.newApp(ctx, errors);

  // ── 1) Regroupement par macro-tache, nom par defaut, avertissements ──────────────
  console.log('1) Regroupement par macro-tache, avertissements, jalons types');
  await fx.build(page, { title: 'Lot seul', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['min', 'milestone', fx.jal('Entree', '2026-01-05'), 0, 0],
      ['a1', 'activity', fx.act('Etude', 2, { group: 'Algo', macro_task: 'Developpement' }), 100, 0],
      ['a2', 'activity', fx.act('Codage', 5, { group: 'Algo', macro_task: 'Developpement' }), 200, 0],
      ['typ', 'milestone', Object.assign(fx.jal('Revue interne', '2026-03-30'), { tag: 'ING' }), 300, 0],
      ['a3', 'activity', fx.act('Mise au point', 5, { group: 'Algo', macro_task: 'Developpement' }), 400, 0],
      ['h1', 'activity', fx.act('Banc', 3, { group: 'Moyens' }), 200, 120],
      ['h2', 'activity', fx.act('Cablage', 2, { group: 'Moyens', macro_task: 'Developpement' }), 200, 180],
      ['out', 'milestone', fx.jal('Sortie', '2026-06-01'), 600, 0],
      ['x1', 'activity', fx.act('Spec X', 2, { group: 'X', macro_task: 'Lot X' }), 100, 240],
      ['y1', 'activity', fx.act('Proto Y', 3, { group: 'X' }), 200, 240],
      ['x2', 'activity', fx.act('Recette X', 2, { group: 'X', macro_task: 'Lot X' }), 300, 240],
      ['eb', 'milestone', fx.jal('Entree B', '2026-02-02'), 0, 360],
      ['r1', 'activity', fx.act('Essai 1', 2, { group: 'Val', macro_task: 'Recette' }), 100, 360],
      ['r2', 'activity', fx.act('Essai 2', 2, { group: 'Val', macro_task: 'Recette' }), 100, 420],
      ['sb', 'milestone', fx.jal('Sortie B', '2026-06-01'), 300, 420],
    ],
    links: [['min', 'a1'], ['a1', 'a2'], ['a2', 'typ'], ['typ', 'a3'], ['a3', 'out'], ['min', 'h1'], ['h1', 'out'],
            ['min', 'h2'], ['h2', 'out'],
            ['min', 'x1'], ['x1', 'y1'], ['y1', 'x2'], ['x2', 'out'],
            ['eb', 'r1'], ['min', 'r2'], ['r2', 'sb']],
    publish: ['min', 'out', 'eb', 'sb'],
  });
  const snap0 = await page.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  const desc = (opts) => page.evaluate((opts) => {
    const m = pertStratModel(opts);
    const nm = (id) => { const b = m.bars.find(x => x.id === id); if (b) return b.label; const j = m.milestones.find(x => x.id === id); return j ? j.label : id; };
    return { bars: m.bars.map(b => b.label + '[' + b.count + ']').sort(), ms: m.milestones.map(x => x.label).sort(),
      keys: m.bars.map(b => b.key).sort(),
      warns: m.warnings.map(w => w.kind + ':' + nm(w.bar) + (w.kind === 'traverse' ? '/' + w.others.map(nm).sort().join('+') : '/' + nm(w.from) + '>' + nm(w.to))).sort() };
  }, opts);
  let d = await desc({ level: 2 });
  check(d.ms.join() === 'Entree,Entree B,Sortie,Sortie B', 'jalons conserves : les jalons partages ; le jalon type est traverse (option non cochee) — vu ' + d.ms);
  check(d.bars.includes('Developpement[3]'), 'Etude + Codage + Mise au point (macro « Developpement ») = UNE barre, nommee d\'apres la macro-tache — vu ' + d.bars);
  check(d.bars.includes('Developpement[1]') && d.bars.includes('Banc[1]'),
        'meme macro-tache dans un AUTRE groupe = une autre barre (cle lot | groupe | macro) ; tache sans macro-tache = sa propre barre');
  check(d.bars.includes('Lot X[2]') && d.bars.includes('Proto Y[1]'),
        'X puis Y puis X : la macro-tache « Lot X » n\'est PAS scindee (la declaration prime) — vu ' + d.bars);
  check(d.warns.includes('traverse:Lot X/Proto Y'), 'la boucle X-Y-X est SIGNALEE (« Lot X » encadre « Proto Y ») — vu ' + d.warns);
  check(d.warns.includes('relie:Recette/Entree B>Sortie B') && d.warns.length === 2,
        'la dependance inventee Entree B → Sortie B par la barre « Recette » est signalee, et rien d\'autre — vu ' + d.warns);
  check(d.keys.includes('|Algo|m:Developpement') && d.keys.includes('|Moyens|m:Developpement') && d.keys.some(k => /^\|Moyens\|t:a-/.test(k)),
        'cles de retouche stables : lot | groupe | m:macro, ou t:uid hors macro-tache — vu ' + d.keys);
  d = await desc({ level: 2, typed: true });
  check(d.ms.includes('Revue interne') && d.bars.includes('Developpement[3]') && d.warns.includes('traverse:Developpement/Revue interne'),
        'option « jalons types » : la revue interne est conservee ; la macro-tache la TRAVERSE, n\'est pas coupee, et c\'est signale — vu ' + d.bars + ' / ' + d.warns);
  const snap0b = await page.evaluate(() => { [1, 2, 3].forEach(l => pertStratModel({ level: l, mode: 'diffusion', typed: true })); return JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }); });
  check(snap0 === snap0b, 'calculer la vue (trois niveaux, deux modes) ne modifie ni le planning ni ses metadonnees');
  // Dans la fenetre : les avertissements s'affichent (textes), jamais a l'impression.
  await lib.openSynthesisMenu(page, 'strategie');
  r = await page.evaluate(() => {
    const w = document.getElementById('strategy-warnings');
    return { shown: !w.hidden, txt: w.textContent };
  });
  check(r.shown && /« Lot X » encadre « Proto Y »/.test(r.txt) && /« Recette » laisse croire que le jalon « Entree B » précède le jalon « Sortie B »/.test(r.txt),
        'la fenetre affiche les avertissements en clair — vu ' + r.txt);
  // Un planning sans macro-tache : une barre par tache, et l'invitation a regrouper.
  r = await page.evaluate(() => {
    pertGraph._nodes.forEach(n => { if (n.type === 'pert/activity') n.properties.macro_task = ''; });
    pertRenderStrategy();
    const w = document.getElementById('strategy-warnings');
    const m = pertStratModel({ level: 2 });
    return { shown: !w.hidden, txt: w.textContent, bars: m.bars.length, tasks: m.stats.tasks, warns: m.warnings.length };
  });
  check(r.bars === r.tasks && r.warns === 0 && r.shown && /Aucune macro-tâche renseignée/.test(r.txt),
        'sans macro-tache : une barre par tache (' + r.bars + '/' + r.tasks + '), aucun avertissement, invitation a regrouper affichee');
  await page.evaluate(() => pertCloseStrategyDialog());

  // ── 2) Les proprietes, sur des plannings aleatoires ─────────────────────────────
  console.log('2) Proprietes sur 30 plannings aleatoires (15 sans macro-tache, 15 avec)');
  let total = { errs: [], tasks: 0, bars: 0, warnings: 0 };
  for (let seed = 1; seed <= 30; seed++) {
    const withMacros = seed > 15;
    const v = await page.evaluate(({ seed, withMacros, gen, ver }) => {
      eval('(' + gen + ')')(seed, withMacros);
      return eval('(' + ver + ')')({ level: 2, typed: true }, !withMacros);
    }, { seed, withMacros, gen: randomPlanning.toString(), ver: verify.toString() });
    if (Array.isArray(v)) { total.errs.push('graine ' + seed + ' : ' + v.join()); continue; }
    v.errs.forEach(e => total.errs.push('graine ' + seed + ' : ' + e));
    if (withMacros) { total.tasks += v.stats.tasks; total.bars += v.stats.bars; total.warnings += v.warnings; }
  }
  check(total.errs.length === 0, 'dates, appartenance, groupes, macro-taches, criticite, nom, aucune dependance perdue ; sans macro-tache vue = planning ; avec, tout ecart signale : '
        + (total.errs.length ? total.errs.slice(0, 4).join(' | ') : 'aucun ecart'));
  check(total.bars < total.tasks && total.warnings > 0, 'les macro-taches resument (' + total.tasks + ' taches → ' + total.bars + ' barres) et le volet exerce les avertissements (' + total.warnings + ')');

  // ── 2 bis) Axe sur deux etages, jalons de meme date empiles ─────────────────────
  // Retour d'essai du 17/11/2026 : annees en haut, Q1..Q4 centres dessous ; des jalons
  // de meme date avaient des libelles superposes. Mesure sur le RENDU (getBBox).
  console.log('2 bis) Axe annees / trimestres, jalons empiles');
  await page.evaluate(() => { pertGraph.clear(); });
  await fx.build(page, { title: 'Programme long', t0: '2026-03-02', unit: 'mois' }, {
    nodes: [
      ['k0', 'milestone', Object.assign(fx.jal('Kick-off client', '2026-03-02'), { tag: 'COTD' }), 0, 0],
      ['a', 'activity', fx.act('Specification', 6, { group: 'Systeme' }), 100, 0],
      ['j1', 'milestone', Object.assign(fx.jal('Revue de specification', '2026-09-02'), { tag: 'DOTD' }), 200, 0],
      ['j2', 'milestone', Object.assign(fx.jal('Specifications figees', '2026-09-02'), { tag: 'ING' }), 200, 100],
      ['j3', 'milestone', fx.jal('Plan de validation remis', '2026-09-02'), 200, 200],
      ['b', 'activity', fx.act('Developpement', 14, { group: 'Logiciel' }), 300, 0],
      ['j4', 'milestone', Object.assign(fx.jal('Livraison V1', '2027-11-02'), { tag: 'COTD' }), 400, 0],
      ['d', 'activity', fx.act('Campagne', 8, { group: 'Validation' }), 500, 0],
      ['j6', 'milestone', Object.assign(fx.jal('Recette finale', '2028-07-03'), { tag: 'COTD' }), 600, 0],
    ],
    links: [['k0', 'a'], ['a', 'j1'], ['a', 'j2'], ['a', 'j3'], ['j2', 'b'], ['b', 'j4'], ['j4', 'd'], ['d', 'j6']],
    publish: ['k0', 'j1', 'j2', 'j3', 'j4', 'j6'],
  });
  await lib.openSynthesisMenu(page, 'strategie');
  r = await page.evaluate(() => {
    const svg = document.querySelector('#strategy-view svg');
    const texts = Array.from(svg.querySelectorAll('text'));
    const mid = texts.filter(t => t.getAttribute('text-anchor') === 'middle').map(t => t.textContent);
    const labels = ['Revue de specification', 'Specifications figees', 'Plan de validation remis']
      .map(l => texts.find(t => t.textContent.indexOf(l) !== -1)).filter(Boolean).map(t => t.getBBox());
    const over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    let overlaps = 0;
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (over(labels[i], labels[j])) overlaps++;
    const xs = labels.map(b => Math.round(b.x));
    return { mid, n: labels.length, overlaps, sameX: new Set(xs).size === 1, months: texts.some(t => /^(janv\.|févr\.|mars)$/.test(t.textContent)) };
  });
  check(['2026', '2027', '2028'].every(y => r.mid.includes(y)) && ['Q1', 'Q2', 'Q3', 'Q4'].every(q => r.mid.includes(q)) && !r.months,
        'planning de plus de 18 mois : annees et Q1 a Q4 CENTRES, pas de mois — vu ' + r.mid.join(' '));
  check(r.n === 3 && r.overlaps === 0 && r.sameX, 'trois jalons de meme date : libelles empiles, alignes, sans chevauchement (' + r.overlaps + ' recouvrement)');
  await page.evaluate(() => pertCloseStrategyDialog());

  // ── 3) Le planning maitre ──────────────────────────────────────────────────────
  console.log('3) Planning maitre : couloirs, niveaux, modes');
  const lots = await fx.makeLots(ctx, errors);
  const meca2 = await fx.revise(ctx, errors, lots.meca, path.join(lots.dir, 'Mecanique_rev2.pert'), 'Fabrication allongee', () => {
    window.pertGraph._nodes.find(n => n.properties.label === 'Fabrication proto').properties.duration = 9;
  });
  const pm = await fx.newApp(ctx, errors);
  await pm.evaluate(() => { window.pertMeta.title = 'Programme X'; });
  await fx.sync(pm, [meca2, lots.elec, lots.integ]);
  await pm.click('#asm-apply');
  await pm.waitForSelector('#collab-dialog[style*="flex"]');
  await pm.click('#collab-close');
  const snapM = await pm.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  r = await pm.evaluate(() => {
    const p = pertStratModel({ level: 2, mode: 'pilote' });
    const d = pertStratModel({ level: 2, mode: 'diffusion' });
    const l1 = pertStratModel({ level: 1 });
    const meca = pertMeta.assembly.lots.find(l => l.title === 'Mecanique').lot_id;
    const l3 = pertStratModel({ level: 3, lot: meca });
    const liv = (m) => m.milestones.find(x => x.label === 'Livraison proto');
    return {
      lanes: p.lanes.map(l => l.title), bars: p.bars.map(b => b.label + '[' + b.count + ']'),
      livP: { at: liv(p).at, ef: liv(p).ef, due: liv(p).due, missed: liv(p).missed, tag: liv(p).tag && liv(p).tag.label },
      livD: { at: liv(d).at, missed: liv(d).missed }, dMissed: d.stats.missed,
      sameBars: JSON.stringify(p.bars.map(b => [b.label, b.es, b.ef])) === JSON.stringify(d.bars.map(b => [b.label, b.es, b.ef])),
      l1: l1.bars.map(b => b.label + '[' + b.count + ']'), l1links: l1.links.length,
      l3lanes: l3.lanes.map(l => l.title), l3bars: l3.bars.length,
      l3ms: l3.milestones.map(x => x.label + '@' + x.lane.replace(meca, 'MECA')).sort(),
    };
  });
  const r0 = r;
  check(r.lanes.join() === 'Mecanique,Electronique,Integration', 'un couloir par lot, dans l\'ordre du maitre — vu ' + r.lanes);
  check(r.bars.join() === 'Prototype[3],Cartes[2],Integration et essais[3]', 'une barre par macro-tache (une par lot ici), nommee d\'apres la macro-tache — vu ' + r.bars);
  check(r.livP.missed && r.livP.at === r.livP.ef && r.livP.ef > r.livP.due && r.livP.tag === 'COTD',
        'mode pilote : « Livraison proto » (COTD) a sa date prevue, engagement non tenu');
  check(!r.livD.missed && r.livD.at === r.livP.due && r.dMissed === 0, 'mode diffusion : le jalon sur son engagement, aucun rouge');
  check(r.sameBars, 'les barres gardent leurs dates calculees dans les deux modes (Q2 : la vue n\'invente aucune date)');
  check(r.l1.join() === 'Mecanique[3],Electronique[2],Integration[3]' && r.l1links === 0, 'niveau 1 : une bande par lot, sans fleche');
  check(r.l3lanes.join() === 'Interfaces,Mecanique' && r.l3bars === 3, 'niveau 3 : le detail du lot (3 taches) et un couloir « Interfaces »');
  check(r.l3ms.includes('Livraison proto@MECA') && r.l3ms.includes('Cartes disponibles@__ext'),
        'niveau 3 : ses jalons dans son couloir, ceux des autres lots dans « Interfaces » — vu ' + r.l3ms);

  // ── 4) La fenetre ──────────────────────────────────────────────────────────────
  console.log('4) La fenetre : vrai menu, dessin, reglages, impression');
  await lib.openSynthesisMenu(pm, 'strategie');
  r = await pm.evaluate(() => {
    const svg = document.querySelector('#strategy-view svg');
    const txt = svg ? svg.textContent : '';
    return { svg: !!svg, txt, rects: svg ? svg.querySelectorAll('rect').length : 0,
             info: document.getElementById('strategy-info').textContent,
             lotVisible: document.getElementById('strategy-lot').style.display !== 'none' };
  });
  // Ecart attendu DEDUIT du calcul (4 + 9 sem contre un engagement a 11 sem).
  const ecart = '+' + (r0.livP.ef - r0.livP.due) + ' sem';
  check(r.svg && /Prototype/.test(r.txt) && !/· \d/.test(r.txt) && /COTD/.test(r.txt) && /Livraison proto/.test(r.txt) && r.txt.indexOf(ecart) !== -1,
        'la vue est dessinee : barres, type et ecart du jalon non tenu (' + ecart + ')');
  check(/8 tâche\(s\) → 3 barre\(s\)/.test(r.info) && /1 engagement\(s\) non tenu/.test(r.info), 'le bandeau resume : ' + r.info);
  check(!r.lotVisible, 'le choix du lot n\'apparait qu\'au niveau 3');
  // Retour d'essai du 17/11 : un trait d'engagement SEUL, relie a rien, ne disait rien.
  // Chaque trait rouge doit toucher un losange rouge, directement ou par un autre trait.
  r = await pm.evaluate(() => {
    const out = [];
    [1, 2, 3].forEach(level => {
      const lots = level === 3 ? pertMeta.assembly.lots.map(l => l.lot_id) : [''];
      lots.forEach(lot => {
        const m = pertStratModel({ level, mode: 'pilote', lot });
        const sc = pertStratScene(m, pertStratLayout(m), 1100);
        const red = sc.items.filter(it => it.k === 'line' && it.stroke === '#BF3326');
        const dia = sc.items.filter(it => it.k === 'diamond' && it.stroke === '#BF3326');
        const near = (p, q) => Math.abs(p[0] - q[0]) < 1.5 && Math.abs(p[1] - q[1]) < 1.5;
        const touchesDiamond = (l) => l.pts.some(p => dia.some(d => Math.abs(p[1] - d.cy) < 1.5 && Math.abs(p[0] - (d.cx - d.r)) < 1.5));
        const ok = new Set(red.filter(touchesDiamond));
        red.forEach(l => { if (!ok.has(l) && red.some(o => ok.has(o) && l.pts.some(p => o.pts.some(q => near(p, q) || (Math.abs(p[0] - q[0]) < 1.5 && Math.min(...l.pts.map(z => z[1])) <= q[1] && q[1] <= Math.max(...l.pts.map(z => z[1]))))))) ok.add(l); });
        out.push({ level, lot: lot ? 'lot' : '', red: red.length, isolated: red.length - ok.size, missed: dia.length });
      });
    });
    return out;
  });
  check(r.every(x => x.isolated === 0) && r.some(x => x.missed > 0 && x.red >= 2),
        'engagement non tenu : le taquet de la date d\'engagement est RELIE a son losange, aucun trait rouge isole — ' + JSON.stringify(r.map(x => x.level + ':' + x.isolated + '/' + x.red)));
  r = await pm.evaluate(() => Array.from(document.querySelectorAll('#strategy-view svg text[text-anchor="middle"]')).map(t => t.textContent));
  check(r.includes('2026') && r.includes('mars') && !r.includes('Q1'), 'planning de moins de 18 mois : l\'annee, puis les MOIS — vu ' + r.join(' '));
  await pm.selectOption('#strategy-level', '3');
  await pm.selectOption('#strategy-mode', 'diffusion');
  r = await pm.evaluate(() => ({ txt: document.querySelector('#strategy-view svg').textContent,
    lotVisible: document.getElementById('strategy-lot').style.display !== 'none',
    red: Array.from(document.querySelectorAll('#strategy-view svg [stroke="#BF3326"]')).length }));
  check(r.lotVisible && /Interfaces/.test(r.txt) && /Conception meca/.test(r.txt), 'niveau 3 choisi : le lot et ses interfaces');
  check(r.red === 0 && r.txt.indexOf(ecart) === -1, 'mode diffusion : aucun trait rouge, aucun ecart affiche');
  await pm.selectOption('#strategy-level', '2');
  await pm.selectOption('#strategy-mode', 'pilote');
  await pm.evaluate(() => pertPrintMark('strategy-dialog', true));
  const pdf = await pm.pdf({ preferCSSPageSize: true, printBackground: true });
  await pm.evaluate(() => pertPrintMark('strategy-dialog', false));
  const box = /MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/.exec(pdf.toString('latin1'));
  check(box && Number(box[1]) > Number(box[2]), 'impression en PAYSAGE — page ' + (box ? box[1] + ' × ' + box[2] : '?'));
  const snapM2 = await pm.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  check(snapM === snapM2, 'la vue est une lecture : planning maitre et metadonnees inchanges apres tous ces reglages');

  // ── 5) Le PowerPoint ───────────────────────────────────────────────────────────
  // Lu dans la page (fflate + DOMParser) : chaque partie XML doit etre BIEN FORMEE —
  // PowerPoint refuse sans dire ou un fichier mal forme —, chaque diapositive declaree
  // dans les types de contenu et la presentation, et le contenu doit etre celui de la vue.
  console.log('5) PowerPoint');
  const [dlp] = await Promise.all([pm.waitForEvent('download'), pm.click('#strategy-pptx')]);
  check(/_vue_strategique\.pptx$/.test(dlp.suggestedFilename()), 'bouton PowerPoint : fichier telecharge — vu ' + dlp.suggestedFilename());
  const readDeck = (mode) => pm.evaluate((mode) => {
    const files = fflate.unzipSync(pertPptxBuild(pertBuildStrategyDeck({ mode, typed: false })));
    const dec = (p) => new TextDecoder().decode(files[p]);
    const bad = Object.keys(files).filter(f => /\.(xml|rels)$/.test(f))
      .filter(f => new DOMParser().parseFromString(dec(f), 'application/xml').getElementsByTagName('parsererror').length);
    const slides = Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    const text = (f) => Array.from(new DOMParser().parseFromString(dec(f), 'application/xml').getElementsByTagName('a:t')).map(t => t.textContent).join(' ');
    const ct = dec('[Content_Types].xml'), pres = dec('ppt/presentation.xml');
    return { bad, n: slides.length, titles: slides.map(f => text(f).split(' ').slice(0, 4).join(' ')),
      declared: slides.every((f, i) => ct.indexOf('/' + f) !== -1) && (pres.match(/<p:sldId /g) || []).length === slides.length,
      all: slides.map(text).join(' | '), shapes: slides.map(f => (dec(f).match(/<p:sp>/g) || []).length),
      red: slides.slice(1, 6).some(f => dec(f).indexOf('BF3326') !== -1),
      tbl: slides.some(f => dec(f).indexOf('<a:tbl>') !== -1),
      size: Object.values(files).reduce((a, b) => a + b.length, 0) };
  }, mode);
  const dp = await readDeck('pilote'), dd = await readDeck('diffusion');
  check(dp.bad.length === 0 && dd.bad.length === 0, 'toutes les parties XML sont bien formees' + (dp.bad.length ? ' — en defaut : ' + dp.bad : ''));
  check(dp.declared && dd.declared, 'chaque diapositive est declaree (types de contenu et presentation)');
  check(dp.n === 9 && dd.n === 8, 'pilote : 9 diapositives (titre, ensemble, strategie, 3 lots, jalons partages, non tenus, decoupage du travail) ; diffusion : 8 — vu ' + dp.n + ' / ' + dd.n);
  check(/^Le d.coupage du travail/.test(dp.titles[dp.n - 1]) && /^Le d.coupage du travail/.test(dd.titles[dd.n - 1]),
        'le decoupage du travail (WBS) ferme le deroule, dans les deux modes — vu ' + dp.titles[dp.n - 1]);
  // Le WBS : exhaustif, numerote, range lot > groupe > macro-tache > tache.
  r = await pm.evaluate(() => {
    const acts = pertGraph._nodes.filter(n => n.type === 'pert/activity');
    const w = pertStratWbs();
    const banc = acts.find(n => n.properties.label === 'Preparation banc');
    const keep = banc.properties.macro_task;
    banc.properties.macro_task = '';                // une tache sans macro-tache
    const w2 = pertStratWbs();
    // Masquer une barre sur la vue ne retire rien du WBS.
    const before = JSON.stringify(pertMeta.strategy || null);
    const key = pertStratModel({ level: 2 }).bars.find(b => b.label === 'Cartes').key;
    pertMeta.strategy = Object.assign({}, pertMeta.strategy || {}, { hidden: [key] });
    const w3 = pertStratWbs();
    pertMeta.strategy = JSON.parse(before) || undefined;
    banc.properties.macro_task = keep;
    const files = fflate.unzipSync(pertPptxBuild(pertBuildStrategyDeck({ mode: 'pilote' })));
    const sl = Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    const last = Array.from(new DOMParser().parseFromString(new TextDecoder().decode(files[sl[sl.length - 1]]), 'application/xml')
      .getElementsByTagName('a:t')).map(t => t.textContent);
    // Ordre chronologique dans chaque macro-tache : ES croissant (et pas l'ordre alphabetique).
    const esOf = (lbl) => acts.find(a => a.properties.label === lbl).es;
    const sorted = w.rows.every((x, i) => i === 0 || w.rows[i - 1].code.split('.').length !== 4 || x.code.split('.').length !== 4
      || w.rows[i - 1].code.split('.').slice(0, 3).join() !== x.code.split('.').slice(0, 3).join() || esOf(w.rows[i - 1].task) <= esOf(x.task));
    const alpha = w.rows.filter(x => x.macro === 'Integration et essais').map(x => x.task);   // chronologique ≠ alphabetique ici
    return { n: acts.length, rows: w.rows, master: w.master, rows2: w2.rows, n3: w3.rows.length, last, sorted,
             alpha: alpha.join() !== alpha.slice().sort().join() };
  });
  const codes = r.rows.map(x => x.code);
  check(r.master && r.rows.length === r.n && new Set(codes).size === codes.length,
        'WBS : toutes les taches, une fois chacune, numeros uniques — vu ' + r.rows.length + '/' + r.n);
  const proto = r.rows.filter(x => x.macro === 'Prototype');
  check(proto.length === 3 && proto.every(x => x.lot === 'Mecanique' && /^\d+\.\d+\.\d+\.[123]$/.test(x.code))
        && new Set(proto.map(x => x.code.split('.').slice(0, 3).join('.'))).size === 1,
        'WBS : une macro-tache = un numero, ses taches numerotees dessous (lot.groupe.macro.tache) — vu ' + proto.map(x => x.code));
  const wLots = r.rows.map(x => x.lot).filter((v, i, a) => a.indexOf(v) === i);
  check(wLots.every(l => r.rows.filter(x => x.lot === l).every(x => x.code.split(".")[0] === String(wLots.indexOf(l) + 1))),
        'WBS : les taches d\'un lot sont contigues et partagent son numero — vu ' + wLots);
  const bancRow = r.rows2.find(x => x.task === 'Preparation banc');
  check(bancRow && bancRow.macro === '' && bancRow.code.split('.').length === 3,
        'WBS : une tache sans macro-tache est numerotee directement sous son groupe — vu ' + (bancRow && bancRow.code));
  check(r.sorted && r.alpha, 'WBS : dans une macro-tache, les taches suivent leur date de debut au plus tot (pas l\'ordre alphabetique) — vu ' + r.sorted + '/' + r.alpha + ' ' + r.rows.map(x => x.task).join());
  check(r.n3 === r.n, 'WBS : une barre masquee sur la vue reste dans le decoupage du travail (exhaustif)');
  check(r.last.indexOf('Macro-tâche') !== -1 && r.last.indexOf('Prototype') !== -1 && r.last.indexOf('Fabrication proto') !== -1
        && r.last.filter(t => t === 'Prototype').length === 1,
        'diapositive WBS : en-tete Macro-tache, la macro-tache ecrite UNE fois, ses taches dessous');
  check(/Fabrication proto/.test(dp.all) && /COTD/.test(dp.all) && /Interfaces/.test(dp.all) && /Mecanique/.test(dp.all) && dp.tbl,
        'le contenu est celui de la vue : barres, type du jalon, couloir « Interfaces », tableau des jalons partages');
  check(/Les engagements non tenus/.test(dp.all) && /Fabrication proto \(Mecanique\)/.test(dp.all),
        'pilote : diapositive des engagements non tenus, avec ce qui fixe leur date');
  check(!/Les engagements non tenus/.test(dd.all) && !dd.red, 'diffusion : ni diapositive des non tenus, ni rouge dans les vues');
  check(dp.shapes[2] > 20, 'la strategie est faite de FORMES modifiables (' + dp.shapes[2] + ' formes sur la diapositive 3), pas d\'une image');
  // Texte hostile : echappe, et le fichier reste bien forme.
  r = await pm.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Schemas');
    const before = n.properties.label;
    n.properties.label = 'R&D <essai> "x"';
    const files = fflate.unzipSync(pertPptxBuild(pertBuildStrategyDeck({ mode: 'pilote' })));
    n.properties.label = before;
    const dec = (p) => new TextDecoder().decode(files[p]);
    const sl = Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    const ok = sl.every(f => !new DOMParser().parseFromString(dec(f), 'application/xml').getElementsByTagName('parsererror').length);
    const found = sl.some(f => Array.from(new DOMParser().parseFromString(dec(f), 'application/xml').getElementsByTagName('a:t')).some(t => t.textContent.indexOf('R&D <essai> "x"') !== -1));
    return { ok, found };
  });
  check(r.ok && r.found, 'un libelle « R&D <essai> "x" » est echappe : fichier bien forme, texte restitue tel quel');

  // ── 6) L'Excel ─────────────────────────────────────────────────────────────────
  console.log('6) Excel');
  const [dlx] = await Promise.all([pm.waitForEvent('download'), pm.click('#strategy-xlsx')]);
  check(/_vue_strategique\.xlsx$/.test(dlx.suggestedFilename()), 'bouton Excel : fichier telecharge — vu ' + dlx.suggestedFilename());
  const readXlsx = (mode) => pm.evaluate((mode) => {
    const files = fflate.unzipSync(pertBuildStrategyXlsx({ level: 2, mode }).u8);
    const dec = (p) => new TextDecoder().decode(files[p]);
    const ss = Array.from(new DOMParser().parseFromString(dec('xl/sharedStrings.xml'), 'application/xml').getElementsByTagName('si')).map(x => x.textContent);
    const sheet = (i) => Array.from(new DOMParser().parseFromString(dec('xl/worksheets/sheet' + i + '.xml'), 'application/xml').getElementsByTagName('row')).map(r => {
      const out = [];
      Array.from(r.getElementsByTagName('c')).forEach(c => {
        const ref = c.getAttribute('r').replace(/\d+/g, '');
        const col = ref.length === 1 ? ref.charCodeAt(0) - 65 : (ref.charCodeAt(0) - 64) * 26 + ref.charCodeAt(1) - 65;
        const v = c.getElementsByTagName('v')[0];
        out[col] = v ? (c.getAttribute('t') === 's' ? ss[+v.textContent] : +v.textContent) : null;
      });
      return out;
    });
    const wb = dec('xl/workbook.xml');
    const names4 = () => files['xl/worksheets/sheet4.xml'] ? sheet(4) : [];
    const drawing = dec('xl/drawings/drawing1.xml');
    const bad = Object.keys(files).filter(f => /\.(xml|rels)$/.test(f)).filter(f => new DOMParser().parseFromString(dec(f), 'application/xml').getElementsByTagName('parsererror').length);
    return { names: Array.from(wb.matchAll(/<sheet name="([^"]+)"/g)).map(m => m[1]), s1: sheet(1), s2: sheet(2), s3: sheet(3), s4: names4(), bad,
      shapes: (drawing.match(/<xdr:sp[ >]/g) || []).length, text: Array.from(new DOMParser().parseFromString(drawing, 'application/xml').getElementsByTagName('a:t')).map(t => t.textContent).join(' | '),
      merges: (dec('xl/worksheets/sheet1.xml').match(/<mergeCell ref="B\d+:B\d+"\/>/g) || []).length };
  }, mode);
  const xp = await readXlsx('pilote'), xd = await readXlsx('diffusion');
  check(xp.bad.length === 0 && xp.names.join() === 'Vue stratégique,Barres,Jalons,WBS', 'quatre feuilles bien formees : Vue strategique, Barres, Jalons, WBS — vu ' + xp.names);
  check(/Prototype/.test(xp.text) && !/· \d/.test(xp.text) && /COTD Livraison proto \+2 sem/.test(xp.text) && xp.shapes > 8,
        'la feuille calendaire porte les barres et les jalons de la vue, en formes (' + xp.shapes + ')');
  const colB = xp.s1.map(r => r[1]).filter(Boolean);
  check(['Mecanique', 'Electronique', 'Integration'].every(l => colB.includes(l)),
        'colonne B = les lots (fusionnes sur leurs lignes), colonne C = jalons / groupes — vu ' + colB.join(','));
  const bh = xp.s2[0], bc = (h) => bh.indexOf(h);
  const fab = xp.s2.find(r => r[bc('Barre')] === 'Prototype') || [];
  check(xp.s2.length === 1 + 3 && fab[bc('Tâches')] === 3 && typeof fab[bc('Début')] === 'number' && /Conception meca/.test(fab[bc('Tâches regroupées')] || ''),
        'feuille Barres : une ligne par barre, nombre et noms des taches, vraies dates');
  const jh = xp.s3[0], jc = (h) => jh.indexOf(h);
  const liv = xp.s3.find(r => r[jc('Jalon')] === 'Livraison proto') || [];
  check(liv[jc('Type')] === 'COTD' && liv[jc('État')] === 'Non tenu' && liv[jc('Écart (+ = retard)')] === 2,
        'feuille Jalons (pilote) : type, etat « Non tenu », ecart +2 en nombre');
  check(xd.s3[0].length === 5 && xd.s3[0].indexOf('Prévu') === -1, 'feuille Jalons (diffusion) : engagements seulement');
  // Feuille WBS : une ligne COMPLETE par tache (niveaux repetes, pour trier et filtrer).
  const wh = xp.s4[0] || [], wc = (h) => wh.indexOf(h);
  r = await pm.evaluate(() => ({ n: pertGraph._nodes.filter(n => n.type === 'pert/activity').length, wbs: pertStratWbs().rows }));
  const wProto = xp.s4.slice(1).filter(x => x[wc('Macro-tâche')] === 'Prototype');
  check(['N°', 'Lot', 'Groupe', 'Macro-tâche', 'Tâche', 'Durée', 'Unité', 'Responsable'].every(h => wc(h) !== -1)
        && xp.s4.length === 1 + r.n && xd.s4.length === 1 + r.n,
        'feuille WBS : une ligne par tache, dans les deux modes — vu ' + (xp.s4.length - 1) + '/' + r.n);
  check(wProto.length === 3 && wProto.every(x => x[wc('Lot')] === 'Mecanique' && x[wc('Groupe')] === 'Mecanique'),
        'feuille WBS : lot, groupe et macro-tache repetes sur CHAQUE ligne (tableau filtrable)');
  check(xp.s4.slice(1).every((x, i) => typeof x[wc('N°')] === 'string' && x[wc('N°')] === r.wbs[i].code && typeof x[wc('Durée')] === 'number'),
        'feuille WBS : numero en texte, dans l\'ordre du decoupage, duree en nombre');

  // ── 6 bis) L'Excel rapproche du Planning directeur (v0.33.1) ───────────────────
  // Couleur du GROUPE sur les barres, une bande SERREE par groupe, aucun « · n »,
  // jalons sur leur ENGAGEMENT (rouge non tenu / orange marge faible en pilote, rien en
  // diffusion), jalon non alimente sur son engagement dans les deux modes.
  console.log('6 bis) Excel : couleurs des groupes, bandes serrees, jalons sur l\'engagement');
  const px = await fx.newApp(ctx, errors);
  await fx.build(px, { title: 'Couleurs', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['min', 'milestone', fx.jal('Entree', '2026-01-05'), 0, 0],
      ['a1', 'activity', fx.act('Etude', 2, { group: 'Algo', macro_task: 'Developpement' }), 100, 0],
      ['a2', 'activity', fx.act('Codage', 5, { group: 'Algo', macro_task: 'Developpement' }), 200, 0],
      ['h1', 'activity', fx.act('Banc', 3, { group: 'Moyens' }), 200, 120],
      ['h2', 'activity', fx.act('Cablage', 2, { group: 'Moyens' }), 200, 180],
      ['h3', 'activity', fx.act('Outillage', 4, { group: 'Moyens' }), 200, 240],
      ['v1', 'activity', fx.act('SOR', 5, { group: 'Revues' }), 100, 360],
      ['v2', 'activity', fx.act('SRR', 6, { group: 'Revues' }), 200, 360],
      ['v3', 'activity', fx.act('PDR', 6, { group: 'Revues' }), 300, 360],
      ['out', 'milestone', fx.jal('Sortie', '2026-06-01'), 600, 0],
      ['late', 'milestone', fx.jal('Sortie tardive', '2026-01-12'), 600, 120],
      ['iso', 'milestone', fx.jal('Jalon isole', '2026-03-02'), 600, 300],
    ],
    links: [['min', 'a1'], ['a1', 'a2'], ['a2', 'out'], ['min', 'h1'], ['min', 'h2'], ['min', 'h3'], ['h1', 'late'], ['h2', 'out'], ['h3', 'out'],
            ['min', 'v1'], ['v1', 'v2'], ['v2', 'v3'], ['v3', 'out']],
    publish: ['min', 'out', 'late', 'iso'],
  });
  const readX = (mode, margin) => px.evaluate(({ mode, margin }) => {
    pertMeta.groups = Object.assign({}, pertMeta.groups, { Algo: '#C0392B', Moyens: '#2E86C1' });
    pertMeta.deliv_margin = margin;
    const model = pertStratModel({ level: 2, mode });
    const lay = pertStratLayout(model);
    const pd = pertStratPdModel(model);
    const files = fflate.unzipSync(pertBuildStrategyXlsx({ level: 2, mode }).u8);
    const drawing = new TextDecoder().decode(files['xl/drawings/drawing1.xml']);
    const fills = {};
    drawing.split('<xdr:sp ').slice(1).forEach(sp => {
      const nm = /name="([^"]*)"/.exec(sp), f = /<xdr:spPr>.*?<a:srgbClr val="([0-9A-Fa-f]{6})"/.exec(sp);
      if (nm && f) fills[nm[1]] = f[1].toUpperCase();
    });
    const ms = (l) => model.milestones.find(x => x.label === l);
    const it = (l) => pd.items.find(i => i.kind === 'ms' && i.node.id === ms(l).id);
    const moy = pd.bands.find(b => b.labelC === 'Moyens');
    const rev = pd.bands.find(b => b.labelC === 'Revues');
    const revSub = lay.lanes[0].subs.find(x => x.title === 'Revues');
    return {
      fills, text: drawing,
      subs: lay.lanes.reduce((a, l) => a + l.subs.length, 0), rows: lay.rows, bands: pd.bands.length,
      revRowsView: revSub && revSub.rows, revCy: rev && rev.items.map(i => i.cy), revH: rev && rev.heightPt,
      moyH: moy && moy.heightPt, moyN: moy && moy.items.filter(i => i.kind === 'act').length,
      moyCy: moy && moy.items.filter(i => i.kind === 'act').map(i => i.cy).sort((a, b) => a - b),
      iso: { at: ms('Jalon isole').at, due: ms('Jalon isole').due, ef: ms('Jalon isole').ef },
      late: { start: it('Sortie tardive').start, due: ms('Sortie tardive').due, ef: ms('Sortie tardive').ef, fill: it('Sortie tardive').fill },
      out: { start: it('Sortie').start, due: ms('Sortie').due, fill: it('Sortie').fill, low: ms('Sortie').low },
      legend: pd.legend.map(e => e.label),
    };
  }, { mode, margin });
  const xg = await readX('pilote', { j: 5, sem: 1, mois: 1 });
  const xo = await readX('pilote', { j: 100, sem: 30, mois: 12 });
  const xn = await readX('diffusion', { j: 100, sem: 30, mois: 12 });
  check(xg.fills['Tache Developpement'] === 'C0392B' && xg.fills['Tache Banc'] === '2E86C1' && xg.fills['Tache Cablage'] === '2E86C1',
        'les barres prennent la couleur de leur GROUPE — vu ' + JSON.stringify(xg.fills));
  check(xg.legend.includes('Algo') && xg.legend.includes('Moyens'), 'la legende nomme les groupes — vu ' + xg.legend);
  check(xg.bands === xg.subs && xg.bands < xg.rows && xg.moyN === 3,
        'une bande par groupe (' + xg.bands + ') et non une par rangee (' + xg.rows + ')');
  check(xg.moyH < 3 * 22 && xg.moyCy[1] - xg.moyCy[0] === 16 && xg.moyCy[2] - xg.moyCy[1] === 16,
        'les barres d\'un groupe sont serrees (pas de 16 pt, bande de ' + xg.moyH + ' pt au lieu de 66)');
  check(xg.revRowsView === 2 && xg.revCy.length === 3 && xg.revCy.every(c => c === 0) && xg.revH === 22,
        'des barres d\'un groupe bout a bout partagent la meme rangee (vue : ' + xg.revRowsView + ' rangees, Excel : cy ' + xg.revCy + ')');
  check(xg.iso.due !== null && xg.iso.at === xg.iso.due && xg.iso.ef !== xg.iso.due,
        'un jalon non alimente est pose sur son engagement en mode pilote (vue, PowerPoint, Excel)');
  check(xg.late.start === xg.late.due && xg.late.ef > xg.late.due && xg.late.fill === '#FF0000',
        'Excel pilote : le jalon non tenu est sur son ENGAGEMENT, en rouge');
  check(xg.out.start === xg.out.due && xg.out.fill === '#FFFF00' && !xg.out.low, 'Excel pilote : jalon tenu, marge confortable, en jaune');
  check(xo.out.low && xo.out.fill === '#FF9900' && xo.legend.some(l => /^Marge faible/.test(l)),
        'Excel pilote : jalon tenu a marge faible en orange, et dans la legende');
  check(xn.late.fill === '#FFFF00' && xn.out.fill === '#FFFF00' && !xn.legend.some(l => /non tenu|Marge faible/.test(l)),
        'Excel diffusion : aucune couleur d\'etat (ni rouge ni orange)');
  check(!/· \d/.test(xg.text), 'aucun nombre de taches regroupees dans les libelles');
  // PowerPoint : une vue plus haute que la zone utile est redessinee plus LARGE avant
  // d'etre reduite, et occupe donc toute la largeur (40 → 1240 px), au lieu de laisser
  // une bande blanche a droite (retour d'essai du 26/11/2026).
  r = await px.evaluate(() => {
    const g = pertGraph, min = g._nodes.find(n => n.properties.label === 'Entree');
    for (let i = 0; i < 30; i++) {
      const n = LiteGraph.createNode('pert/activity');
      Object.assign(n.properties, { label: 'Masse ' + i, duration: 2 + (i % 7), group: 'Masse' });
      g.add(n); min.connect(0, n, 0);
    }
    pertRecalc();
    const sl = pertStratDrawSlide({ level: 2, mode: 'pilote' }, 'T', 'S', { footer: '', page: 1, total: 1 });
    let lo = Infinity, hi = -Infinity, bottom = -Infinity;
    sl.shapes.filter(x => x.k === 'shape' && !x.textBox && x.y > 100 && x.y < 688).forEach(x => {
      lo = Math.min(lo, x.x); hi = Math.max(hi, x.x + x.w); bottom = Math.max(bottom, x.y + x.h); });
    return { lo, hi, bottom };
  });
  check(r.lo >= 39 && r.hi > 1225 && r.hi <= 1241 && r.bottom <= 681,
        'PowerPoint : une vue haute occupe toute la largeur de la diapositive, marges comprises — vu ' + Math.round(r.lo) + ' → ' + Math.round(r.hi) + ', bas ' + Math.round(r.bottom));
  await px.close();

  // ── 6 ter) Jalons poses sur leur barre (demande du 26/11/2026) ─────────────────
  // Un jalon relie a une UNIQUE tache de son lot se pose sur la barre de cette tache (ou
  // de sa macro-tache) ; un point de passage (un predecesseur ET un successeur) sur celle
  // du predecesseur. Deux taches d'une meme macro-tache = deux voisins : il reste dans la
  // rangee « jalons ». Deux jalons au meme bout d'une barre : aucun ne s'y pose.
  console.log('6 ter) Jalons poses sur leur barre');
  const ph = await fx.newApp(ctx, errors);
  await fx.build(ph, { title: 'Hotes', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['e0', 'milestone', fx.jal('Entree', '2026-01-05'), 0, 0],
      ['a1', 'activity', fx.act('Etude', 4, { group: 'A' }), 100, 0],
      ['m1', 'milestone', fx.jal('Revue', '2026-03-02'), 200, 0],
      ['a2', 'activity', fx.act('Codage', 6, { group: 'A', macro_task: 'Dev' }), 300, 0],
      ['a3', 'activity', fx.act('Tests unitaires', 3, { group: 'A', macro_task: 'Dev' }), 300, 80],
      ['m2', 'milestone', fx.jal('Livraison', '2026-06-01'), 400, 0],
      ['m6', 'milestone', fx.jal('Tests faits', '2026-06-01'), 400, 80],
      ['a4', 'activity', fx.act('Banc', 5, { group: 'B' }), 100, 200],
      ['m3', 'milestone', fx.jal('Banc pret', '2026-03-02'), 200, 200],
      ['a5', 'activity', fx.act('Doc', 2, { group: 'B' }), 300, 300],
      ['x1', 'milestone', fx.jal('Doc remise', '2026-12-07'), 400, 300],
      ['x2', 'milestone', fx.jal('Doc validee', '2026-12-07'), 400, 360],
      ['iso', 'milestone', fx.jal('Jalon isole', '2026-09-07'), 500, 400],
      ['n1', 'activity', fx.act('Achat', 2, { group: 'B' }), 100, 600],
      ['n2', 'activity', fx.act('Reception', 3, { group: 'B' }), 100, 650],
      ['dbl', 'milestone', fx.jal('Double', '2026-02-02'), 200, 600],
      ['b3', 'activity', fx.act('Codage banc', 2, { group: 'B', macro_task: 'Dev' }), 100, 700],
      ['mix', 'milestone', fx.jal('Mixte', '2026-09-07'), 500, 700],
      ['c1', 'activity', fx.act('Essais', 3, { group: 'C' }), 100, 500],
      ['q1', 'milestone', fx.jal('Qualif', '2026-01-26'), 200, 500],
      ['c2', 'activity', fx.act('Livraison site', 1, { group: 'C' }), 300, 500],
      ['q2', 'milestone', fx.jal('Recette', '2026-02-02'), 400, 500],
    ],
    links: [['e0', 'a1'], ['a1', 'm1'], ['m1', 'a2'], ['a1', 'a3'], ['a2', 'm2'], ['a3', 'm2'], ['a3', 'm6'],
            ['a4', 'm3'], ['m3', 'a2'], ['a5', 'x1'], ['a5', 'x2'], ['c1', 'q1'], ['q1', 'c2'], ['c2', 'q2'],
            ['n1', 'dbl'], ['n2', 'dbl'], ['a2', 'mix'], ['b3', 'mix']],
    publish: ['e0', 'm1', 'm2', 'm3', 'm6', 'x1', 'x2', 'iso', 'q1', 'q2', 'dbl', 'mix'],
  });
  const readHost = () => ph.evaluate(() => {
    const model = pertStratModel({ level: 2, mode: 'pilote' });
    const lay = pertStratLayout(model);
    const G = pertStratGeometry(model, lay, 1200);
    const pd = pertStratPdModel(model);
    const bar = (id) => model.bars.find(b => b.id === id);
    const out = {};
    model.milestones.forEach(m => {
      const h = m.host && bar(m.host);
      const pdMs = pd.items.find(i => i.kind === 'ms' && i.node.id === m.id);
      const pdBar = h && pd.items.find(i => i.kind === 'act' && i.node.id === h.id);
      const band = (it) => pd.bands.findIndex(b => b.items.includes(it));
      out[m.label] = { host: h ? h.label : null, sameRow: h ? lay.at[m.id] === lay.at[h.id] : null,
        y: Math.round(G.ms[m.id].y), barY: h ? Math.round(G.y(lay.at[h.id])) : null, anchor: G.ms[m.id].label.anchor,
        xlSame: h ? (band(pdMs) === band(pdBar) && pdMs.cy === pdBar.cy) : null, xlLeft: !!pdMs.labelLeft };
    });
    out._msRows = lay.lanes.reduce((a, l) => a + l.subs.filter(x => x.milestones).length, 0);
    const cy = (lab) => pd.items.find(i => i.kind === 'act' && i.node.properties.label === lab).cy;
    out._xlC = [cy('Essais'), cy('Livraison site')];
    return out;
  });
  r = await readHost();
  check(r['Entree'].host === 'Etude' && r['Revue'].host === 'Etude' && r['Banc pret'].host === 'Banc',
        'jalon d\'entree (successeur unique) et points de passage poses sur la barre de leur tache — vu ' + [r['Entree'].host, r['Revue'].host, r['Banc pret'].host]);
  check(r['Tests faits'].host === 'Dev', 'jalon d\'une tache de macro-tache : pose sur la barre de la macro-tache — vu ' + r['Tests faits'].host);
  check(r['Livraison'].host === 'Dev', 'plusieurs taches de meme groupe et meme macro-tache : le jalon se pose sur leur barre — vu ' + r['Livraison'].host);
  check(r['Double'].host === null && r['Mixte'].host === null && r['Jalon isole'].host === null,
        'deux taches sans macro-tache, ou de meme macro-tache dans deux groupes, ou aucune : le jalon reste dans la rangee des jalons');
  check(r['Doc remise'].host === null && r['Doc validee'].host === null, 'deux jalons au meme bout d\'une barre : aucun ne s\'y pose (libelles superposes sinon)');
  const hosted = ['Entree', 'Revue', 'Banc pret', 'Tests faits', 'Livraison'];
  check(hosted.every(l => r[l].sameRow && r[l].y === r[l].barY && r[l].xlSame),
        'ecran, PowerPoint et Excel : le losange est sur la rangee et a la hauteur de sa barre');
  check(r['Entree'].anchor === 'end' && r['Entree'].xlLeft && r['Revue'].anchor === 'start' && !r['Revue'].xlLeft,
        'jalon qui ouvre la barre : libelle a gauche (le nom de la barre reste lisible) ; en fin de barre : a droite');
  check(r['Qualif'].host === 'Essais' && r['Recette'].host === 'Livraison site' && r._xlC[0] !== r._xlC[1],
        'Excel : deux barres bout a bout portant chacune un jalon ne partagent pas la rangee (libelles superposes sinon) — cy ' + r._xlC);
  check(r._msRows === 1, 'la rangee « jalons » ne garde que les jalons non poses — vu ' + r._msRows + ' rangee(s)');
  r = await ph.evaluate(() => {
    ['Jalon isole', 'Doc remise', 'Doc validee', 'Double', 'Mixte'].forEach(l => pertGraph.remove(pertGraph._nodes.find(n => n.properties.label === l)));
    pertRecalc();
    const model = pertStratModel({ level: 2 });
    return pertStratLayout(model).lanes.reduce((a, l) => a + l.subs.filter(x => x.milestones).length, 0);
  });
  check(r === 0, 'tous les jalons poses sur des barres : plus de rangee « jalons » — vu ' + r);
  await ph.close();
  // Planning maitre : un voisin dans un AUTRE lot ne compte pas.
  r = await pm.evaluate(() => {
    const m = pertStratModel({ level: 2 });
    const liv = m.milestones.find(x => x.label === 'Livraison proto');
    const b = liv.host && m.bars.find(x => x.id === liv.host);
    return b ? b.label : null;
  });
  check(r === 'Prototype', '« Livraison proto » (attendu par un autre lot) est pose chez son producteur — vu ' + r);

  // ── 7) Les retouches du pilote ──────────────────────────────────────────────────
  console.log('7) Retouches : renommer, regrouper, masquer, ordonner — dans le fichier, a travers une synchro');
  r = await pm.evaluate(() => {
    const m0 = pertStratModel({ level: 2 });
    const fabKey = m0.bars.find(b => b.label === 'Prototype').key;
    const integ = pertMeta.assembly.lots.find(l => l.title === 'Integration').lot_id;
    const ret = m0.milestones.find(m => m.label === "Retour d'essais").uid;
    pertStratEdit(r => { r.bars = { [fabKey]: 'Prototype mecanique' }; });
    pertStratEdit(r => { r.groups = { [integ + '|Integration']: 'Banc et essais' }; });
    pertStratEdit(r => { r.hidden = ['m:' + ret]; });
    pertStratEdit(r => { r.order = [integ]; });
    const m = pertStratModel({ level: 2 });
    const k = pertStratModel({ level: 2, keepHidden: true });
    return { bars: m.bars.map(b => b.label), groups: m.bars.map(b => b.group), lanes: m.lanes.map(l => l.title),
      ms: m.milestones.map(x => x.label), hiddenListed: k.milestones.some(x => x.label === "Retour d'essais" && x.hidden),
      links: m.links.some(l => /^m/.test(l.to) && !m.milestones.find(x => x.id === l.to)),
      saved: JSON.stringify(pertSerializeProject().meta.strategy || null), fabKey };
  });
  check(r.bars.includes('Prototype mecanique') && r.groups.includes('Banc et essais'), 'barre et groupe renommes — vu ' + r.bars + ' / ' + r.groups);
  check(!r.ms.includes("Retour d'essais") && r.hiddenListed && !r.links, 'jalon masque : absent de la vue et de ses fleches, mais liste pour etre reaffiche');
  check(r.lanes[0] === 'Integration', 'couloirs reordonnes : Integration en tete — vu ' + r.lanes);
  check(/Prototype mecanique/.test(r.saved) && /Banc et essais/.test(r.saved), 'les retouches sont ENREGISTREES dans le fichier (meta.strategy)');
  // Une nouvelle revision d'un lot, synchronisee : les retouches tiennent.
  const meca3 = await fx.revise(ctx, errors, meca2, path.join(lots.dir, 'Mecanique_rev3.pert'), 'Conception raccourcie', () => {
    window.pertGraph._nodes.find(n => n.properties.label === 'Conception meca').properties.duration = 3;
  });
  await pm.evaluate(() => pertCloseStrategyDialog());
  await fx.sync(pm, [meca3]);
  await pm.click('#asm-apply');
  await pm.waitForSelector('#collab-dialog[style*="flex"]');
  await pm.click('#collab-close');
  r = await pm.evaluate(() => { const m = pertStratModel({ level: 2 }); return { bars: m.bars.map(b => b.label), lanes: m.lanes.map(l => l.title), ms: m.milestones.map(x => x.label), rev: pertMeta.assembly.lots.find(l => l.title === 'Mecanique').revision }; });
  check(r.rev === 3 && r.bars.includes('Prototype mecanique') && r.lanes[0] === 'Integration' && !r.ms.includes("Retour d'essais"),
        'apres synchronisation de la revision 3 : nom, ordre et masquage conserves');
  // Annuler une retouche ; recharger le fichier.
  r = await pm.evaluate(() => {
    pertHistoryCommit();
    const key = pertStratModel({ level: 2 }).bars.find(b => b.label === 'Prototype mecanique').key;
    pertStratEdit(r => { r.bars[key] = 'Nom provisoire'; });
    pertHistoryCommit();
    const before = pertStratModel({ level: 2 }).bars.map(b => b.label);
    pertUndo();
    const after = pertStratModel({ level: 2 }).bars.map(b => b.label);
    const data = JSON.parse(JSON.stringify(pertSerializeProject()));
    pertApplyProject(data);
    const reloaded = pertStratModel({ level: 2 }).bars.map(b => b.label);
    return { before, after, reloaded };
  });
  check(r.before.includes('Nom provisoire') && r.after.includes('Prototype mecanique') && r.reloaded.includes('Prototype mecanique'),
        'Ctrl+Z annule une retouche ; un fichier recharge rend ses retouches');
  // Le PowerPoint et l'Excel portent les retouches.
  r = await pm.evaluate(() => {
    const files = fflate.unzipSync(pertPptxBuild(pertBuildStrategyDeck({ mode: 'pilote' })));
    const t = Object.keys(files).filter(f => /slides\/slide\d+\.xml$/.test(f)).map(f => new TextDecoder().decode(files[f])).join(' ');
    return /Prototype mecanique/.test(t);
  });
  check(r, 'le PowerPoint reprend les retouches');
  // Un fichier hostile : retouches filtrees, rien ne casse.
  r = await pm.evaluate(() => {
    const data = JSON.parse(JSON.stringify(pertSerializeProject()));
    data.meta.strategy = { bars: { x: '<img src=x onerror=alert(1)>' }, groups: 'pas un objet', hidden: [1, null, {}, 'm:zzz'], order: 'non', junk: 42 };
    pertApplyProject(data);
    const s = pertMeta.strategy;
    pertOpenStrategyDialog();
    return { s: JSON.stringify(s), img: !!document.querySelector('#strategy-view img, #strategy-retouch img') };
  });
  check(r.s === JSON.stringify({ bars: { x: '<img src=x onerror=alert(1)>' }, hidden: ['m:zzz'] }) && !r.img,
        'retouches d\'un fichier hostile : filtrees (types, cles inconnues), jamais interpretees comme du HTML — vu ' + r.s);
  await pm.evaluate(() => pertCloseStrategyDialog());

  // « Tout masquer » / « Tout afficher », par famille (demande du 18/11/2026) : on decoche
  // tout, puis on ne recoche que ce qui sert le message. Par les VRAIS boutons du panneau.
  await pm.evaluate(() => { pertOpenStrategyDialog(); });
  await pm.click('#strategy-retouch-toggle');
  const state = () => pm.evaluate(() => { const m = pertStratModel({ level: 2 }); return { bars: m.bars.map(b => b.label), ms: m.milestones.map(x => x.label) }; });
  const msBefore = (await pm.evaluate(() => pertStratModel({ level: 2, keepHidden: true }).milestones.length));
  await pm.click('#strategy-retouch [data-act="hide-milestones"]');
  let st = await state();
  check(st.ms.length === 0 && st.bars.length === 3, 'jalons « Tout masquer » : plus aucun jalon, les barres restent — vu ' + st.ms.length + ' jalon(s), ' + st.bars.length + ' barre(s)');
  await pm.evaluate(() => {
    const row = Array.from(document.querySelectorAll('#strategy-retouch .sr-row')).find(r => /Livraison proto/.test(r.textContent));
    row.querySelector('input[type="checkbox"]').click();
  });
  st = await state();
  check(st.ms.join() === 'Livraison proto', 'puis on recoche UN jalon : lui seul revient — vu ' + st.ms);
  const barsBefore = st.bars.slice();
  await pm.click('#strategy-retouch [data-act="hide-bars"]');
  st = await state();
  const offBars = await pm.evaluate(() => document.querySelector('#strategy-retouch [data-act="hide-bars"]').disabled && !document.querySelector('#strategy-retouch [data-act="show-bars"]').disabled);
  check(st.bars.length === 0 && st.ms.join() === 'Livraison proto' && offBars, 'barres « Tout masquer » : plus aucune barre, le jalon recoche reste ; boutons a jour');
  await pm.click('#strategy-retouch [data-act="show-bars"]');
  st = await state();
  check(st.bars.join() === barsBefore.join() && st.ms.join() === 'Livraison proto',
        'barres « Tout afficher » : toutes reviennent avec leurs noms, sans toucher aux jalons — vu ' + st.bars);
  // Le commit differe de l'historique ne se declenche pas de facon fiable dans un onglet
  // d'arriere-plan : on fige l'etat avant et apres le geste dont on teste l'annulation.
  await pm.evaluate(() => pertHistoryCommit());
  await pm.click('#strategy-retouch [data-act="show-milestones"]');
  await pm.evaluate(() => pertHistoryCommit());
  st = await state();
  check(st.ms.length === msBefore && st.ms.includes("Retour d'essais"), 'jalons « Tout afficher » : tous reviennent (' + st.ms.length + '), y compris celui masque auparavant');
  await pm.evaluate(() => pertUndo());
  st = await state();
  check(st.ms.join() === 'Livraison proto', 'Ctrl+Z annule « Tout afficher » (un seul cran)');
  await pm.evaluate(() => pertCloseStrategyDialog());

  // Regrouper deux groupes d'un meme planning en les renommant pareil.
  r = await page.evaluate(() => {
    pertGraph.clear();
    return true;
  });
  await fx.build(page, { title: 'Lot seul', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['min', 'milestone', fx.jal('Entree', '2026-01-05'), 0, 0],
      ['a1', 'activity', fx.act('Etude', 2, { group: 'Algo', macro_task: 'Developpement' }), 100, 0],
      ['a2', 'activity', fx.act('Codage', 5, { group: 'Algo', macro_task: 'Developpement' }), 200, 0],
      ['h1', 'activity', fx.act('Banc', 3, { group: 'Moyens', macro_task: 'Developpement' }), 200, 120],
      ['out', 'milestone', fx.jal('Sortie', '2026-06-01'), 600, 0],
    ],
    links: [['min', 'a1'], ['a1', 'a2'], ['a2', 'out'], ['min', 'h1'], ['h1', 'out']],
    publish: ['min', 'out'],
  });
  r = await page.evaluate(() => {
    const before = pertStratModel({ level: 2 }).bars.map(b => b.label + '[' + b.count + ']');
    pertStratEdit(r => { r.groups = { '|Moyens': 'Algo' }; });
    const m = pertStratModel({ level: 2 });
    return { before, after: m.bars.map(b => b.label + '[' + b.count + ']'), groups: [...new Set(m.bars.map(b => b.group))] };
  });
  check(r.before.length === 2 && r.after.join() === 'Developpement[3]' && r.groups.join() === 'Algo',
        'deux groupes renommes pareil n\'en font plus qu\'un : une seule barre de 3 taches — vu ' + r.before + ' → ' + r.after);

  // ── 5) Le bundle ───────────────────────────────────────────────────────────────
  console.log('8) Bundle');
  const pb = await fx.newApp(ctx, errors, true);
  await fx.load(pb, meca2);
  r = await pb.evaluate(() => { const m = pertStratModel({ level: 2 }); return m.ok && m.bars.map(b => b.label).join(); });
  check(r === 'Prototype', 'le bundle calcule la vue d\'un lot (une barre « Prototype ») — vu ' + r);
  r = await pb.evaluate(() => fflate.unzipSync(pertPptxBuild(pertBuildStrategyDeck({ mode: 'pilote' })))['ppt/presentation.xml'] ? 'ok' : 'ko');
  check(r === 'ok', 'le bundle produit le PowerPoint');

  check(errors.length === 0, 'aucune erreur de page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(failures ? '\n' + failures + ' echec(s)' : '\nTout est OK');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

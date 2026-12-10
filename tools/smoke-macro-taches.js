// Test cible : champ « Macro-tâche » des Activités (v0.33, décision utilisateur du
// 25/11/2026) — l'étiquette qui regroupe les tâches en barres dans la vue stratégique
// (le regroupement lui-même est testé par smoke-vue-strategique.js).
//
// Ce qui est protégé ici, et pourquoi :
//   1) propriété « macro_task » vide sur une tâche neuve ; un .pert ANTÉRIEUR s'ouvre
//      avec une macro-tâche vide (aucune migration) ;
//   2) saisie dans le panneau, comme le responsable : champ juste avant les Notes,
//      liste des macro-tâches déjà saisies proposée par le bouton ▾ ;
//   3) NON-RÉGRESSION : la macro-tâche n'entre dans AUCUN calcul (dates, marges,
//      chemin critique, coût identiques) et n'est PAS rendue sur le nœud (taille et
//      pixels du canvas inchangés) ;
//   4) filtre « Macro-tâches » : section du menu, mise en évidence des seules tâches
//      de la macro-tâche, déclencheur, filtre levé quand la macro-tâche disparaît ;
//   5) menu de filtre REPLIABLE (crainte de l'utilisateur : groupes, couleurs,
//      responsables et macro-tâches mis bout à bout, la liste devient interminable) :
//      une seule section ouverte à la fois, les groupes par défaut, celle du filtre
//      actif à la réouverture, choix mémorisé, nombre de valeurs dans l'en-tête ;
//   6) export CSV : colonne « MacroTâche » en FIN de schéma ;
//   7) persistance : sauvegarde → rechargement.
// Usage : node tools/smoke-macro-taches.js

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

(async () => {
  const { browser, page } = await lib.launch({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await lib.openApp(page);

  // Planning de référence : quatre tâches, deux groupes, deux responsables.
  await page.evaluate(() => {
    const g = window.pertGraph; g.clear();
    Object.assign(window.pertMeta, { t0: '2026-01-05', unit: 'sem' });
    window.pertMeta.groups = { WP1: '#4A90D9', WP2: '#E67E22' };
    const mk = (label, dur, group, resp, x, y) => {
      const n = LiteGraph.createNode('pert/activity');
      Object.assign(n.properties, { label, duration: dur, group, responsible: resp });
      n.pos = [x, y]; g.add(n); return n;
    };
    const a = mk('Etude', 2, 'WP1', 'Alice', 100, 100);
    const b = mk('Codage', 4, 'WP1', 'Alice', 400, 100);
    const c = mk('Banc', 3, 'WP2', '', 400, 260);   // sans responsable : voir la taille
    const d = mk('Essais', 2, 'WP2', 'Bruno', 700, 180);
    const j = LiteGraph.createNode('pert/milestone');
    j.properties.label = 'Livraison'; j.pos = [950, 180]; g.add(j);
    a.connect(0, b, 0); a.connect(0, c, 0); b.connect(0, d, 0); c.connect(0, d, 0); d.connect(0, j, 0);
    pertRecalc();
    window.__ids = { a: a.id, b: b.id, c: c.id, d: d.id };
  });

  // ── 1) Propriété et rétrocompatibilité ────────────────────────────────────────
  console.log('1) Propriete et retrocompatibilite');
  let r = await page.evaluate(() => LiteGraph.createNode('pert/activity').properties.macro_task);
  check(r === '', 'une tache neuve a une macro-tache vide — vu ' + JSON.stringify(r));
  const old = path.join(lib.EXEMPLES, 'test_6.pert');
  r = await page.evaluate((txt) => {
    const data = JSON.parse(txt);
    const raw = (data.graph.nodes || []).filter(n => n.type === 'pert/activity');
    const had = raw.some(n => n.properties && 'macro_task' in n.properties);
    const snap = JSON.stringify(pertSerializeProject());
    pertApplyProject(data);
    const acts = pertGraph._nodes.filter(n => n.type === 'pert/activity');
    const out = { had, n: acts.length, empty: acts.every(n => n.properties.macro_task === '') };
    pertApplyProject(JSON.parse(snap));
    return out;
  }, fs.readFileSync(old, 'utf8'));
  check(!r.had && r.n > 0 && r.empty, 'un .pert anterieur (sans la propriete) s\'ouvre avec des macro-taches vides (' + r.n + ' taches)');

  // ── 3a) Empreinte du calcul et du rendu AVANT toute macro-tâche ──────────────
  // updateSize sur chaque nœud : sans lui, une macro-tache qui agrandirait le nœud ne
  // se verrait qu'au prochain redimensionnement (mutation passee inapercue).
  const empreinte = () => page.evaluate(() => {
    pertRecalc();
    pertGraph._nodes.forEach(n => { if (n.updateSize) n.updateSize(); });
    return JSON.stringify(pertGraph._nodes.map(n => [n.id, n.es, n.ef, n.ls, n.lf, n.slack, n.is_critical, n.size[0], n.size[1],
      n.type === 'pert/activity' ? pertActivityCost(n) : null]));
  });
  const pixels = () => page.evaluate(() => {
    pertCanvas.deselectAllNodes();
    pertCanvas.draw(true, true);
    return pertCanvas.canvas.toDataURL();
  });
  const calc0 = await empreinte();
  const px0 = await pixels();

  // ── 2) Saisie dans le panneau ─────────────────────────────────────────────────
  console.log('2) Saisie dans le panneau');
  r = await page.evaluate(() => {
    const g = window.pertGraph;
    const set = (id, v) => {
      showProperties(g.getNodeById(id));
      const row = Array.from(document.querySelectorAll('#properties-content > *'))
        .find(el => Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim() === 'Macro-tâche')
          || (el.querySelector('label') && el.querySelector('label').textContent.trim() === 'Macro-tâche'));
      if (!row) return null;
      const input = row.querySelector('input[type="text"]');
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return row;
    };
    const ok = !!set(window.__ids.a, 'Developpement');
    set(window.__ids.b, 'Developpement');
    set(window.__ids.c, 'Moyens');
    // Le bouton ▾ propose les valeurs deja saisies.
    const row = set(window.__ids.d, '');
    row.querySelector('.combo-toggle').click();
    const proposed = Array.from(row.querySelectorAll('.combo-menu *'))
      .filter(e => !e.children.length).map(e => e.textContent.trim()).filter(Boolean);
    document.body.click();
    return { ok, props: [window.__ids.a, window.__ids.b, window.__ids.c, window.__ids.d].map(id => g.getNodeById(id).properties.macro_task), proposed };
  });
  check(r.ok, 'le panneau d\'une Activite porte un champ « Macro-tâche »');
  check(r.props.join('|') === 'Developpement|Developpement|Moyens|', 'la saisie ecrit la propriete — vu ' + r.props.join('|'));
  check(r.proposed.includes('Developpement') && r.proposed.includes('Moyens'),
        'le bouton ▾ propose les macro-taches deja saisies — vu ' + r.proposed.join(','));

  // ── 3b) Non-régression : calcul et rendu ──────────────────────────────────────
  console.log('3) Aucun effet sur le calcul ni sur le nœud');
  check(await empreinte() === calc0, 'dates, marges, chemin critique, cout et TAILLE des nœuds identiques');
  check(await pixels() === px0, 'rendu du canvas identique au pixel pres (la macro-tache n\'est pas dessinee)');

  // ── 4) Filtre ─────────────────────────────────────────────────────────────────
  console.log('4) Filtre par macro-tache');
  r = await page.evaluate(() => {
    openFilterMenu();
    const fold = document.querySelector('#filter-options .filter-fold[data-section="macro"]');
    if (!fold) return { fold: false };
    const head = fold.querySelector('.filter-fold-head');
    const rows = Array.from(fold.querySelectorAll('.filter-menu-row')).map(e => e.textContent.trim());
    Array.from(fold.querySelectorAll('.filter-menu-row')).find(e => /Developpement/.test(e.textContent)).click();
    const vifs = pertGraph._nodes.filter(n => !pertNodeDimmed(n)).map(n => n.properties.label).sort();
    return { fold: true, head: head.textContent, rows, vifs, f: window.pertFilter && window.pertFilter.type + ':' + window.pertFilter.value,
             trig: document.getElementById('filter-current').textContent };
  });
  check(r.fold && /Macro-tâches/.test(r.head) && /2$/.test(r.head.trim()), 'section « Macro-tâches » dans le menu, avec son nombre de valeurs — vu ' + r.head);
  check(r.rows && r.rows.length === 2, 'une ligne par macro-tache saisie — vu ' + r.rows);
  check(r.f === 'macro:Developpement' && r.vifs.join() === 'Codage,Etude', 'filtre « macro:Developpement » : seules Etude et Codage restent vives — vu ' + r.vifs);
  check(/Developpement/.test(r.trig), 'le declencheur annonce la macro-tache — vu ' + r.trig);
  r = await page.evaluate(() => {
    const g = window.pertGraph;
    [window.__ids.a, window.__ids.b].forEach(id => { g.getNodeById(id).properties.macro_task = ''; });
    refreshFilterOptions();
    const out = window.pertFilter;
    g.getNodeById(window.__ids.a).properties.macro_task = 'Developpement';
    g.getNodeById(window.__ids.b).properties.macro_task = 'Developpement';
    return out;
  });
  check(r === null, 'la macro-tache filtree disparait du planning : le filtre est leve (rien ne reste estompe)');

  // ── 5) Menu replié en accordéon ───────────────────────────────────────────────
  console.log('5) Menu de filtre repliable');
  r = await page.evaluate(() => {
    applyFilter(null, true); updateFilterTrigger();
    window.pertFilterSection = undefined;
    closeFilterMenu(); openFilterMenu();
    const open = () => Array.from(document.querySelectorAll('#filter-options .filter-fold'))
      .filter(f => !f.querySelector('.filter-fold-body').hidden).map(f => f.dataset.section);
    const sections = Array.from(document.querySelectorAll('#filter-options .filter-fold')).map(f => f.dataset.section);
    const def = open();
    // Vraiment replie : aucune ligne d'une section fermee n'occupe de place.
    const hiddenRows = Array.from(document.querySelectorAll('#filter-options .filter-fold[data-section="responsible"] .filter-menu-row'))
      .every(e => e.getBoundingClientRect().height === 0);
    const head = (k) => document.querySelector('#filter-options .filter-fold[data-section="' + k + '"] .filter-fold-head');
    head('responsible').click();
    const afterClick = open();
    closeFilterMenu(); openFilterMenu();
    const remembered = open();
    head('responsible').click();
    const allClosed = open();
    closeFilterMenu(); openFilterMenu();
    const stillClosed = open();
    // Un filtre actif ouvre SA section a la reouverture.
    applyFilter({ type: 'color', value: collectActivityColors()[0] }, true);
    closeFilterMenu(); openFilterMenu();
    const active = open();
    applyFilter(null, true); updateFilterTrigger(); closeFilterMenu();
    return { sections, def, hiddenRows, afterClick, remembered, allClosed, stillClosed, active };
  });
  check(r.sections.join() === 'group,macro,responsible,color', 'sections repliables : groupes, macro-taches, responsables, couleurs — vu ' + r.sections);
  check(r.def.join() === 'group' && r.hiddenRows, 'a la premiere ouverture, seuls les groupes sont deplies ; les autres sections n\'occupent aucune place');
  check(r.afterClick.join() === 'responsible', 'ouvrir une section referme les autres (accordeon) — vu ' + r.afterClick);
  check(r.remembered.join() === 'responsible', 'la section ouverte est memorisee d\'une ouverture du menu a l\'autre');
  check(r.allClosed.length === 0 && r.stillClosed.length === 0, 'un second clic replie la section ; tout replie est aussi memorise');
  check(r.active.join() === 'color', 'un filtre actif deplie SA section a la reouverture — vu ' + r.active);

  // ── 6) Export CSV ─────────────────────────────────────────────────────────────
  console.log('6) Export CSV');
  r = await page.evaluate(() => {
    const lines = pertBuildCSV().replace(/^﻿/, '').trim().split('\r\n').map(l => l.split(';'));
    const h = lines[0];
    const col = h.indexOf('MacroTâche');
    const row = (lab) => lines.find(l => l[h.indexOf('Libellé')] === lab);
    return { last: col === h.length - 1, afterCharge: h[col - 1], etude: row('Etude')[col], essais: row('Essais')[col], jalon: row('Livraison')[col] };
  });
  check(r.last && r.afterCharge === 'Charge(h)', 'colonne « MacroTâche » en FIN de schema, apres Charge(h)');
  check(r.etude === 'Developpement' && r.essais === '' && r.jalon === '', 'valeurs : la macro-tache des Activites, vide sinon');

  // ── 7) Persistance ────────────────────────────────────────────────────────────
  console.log('7) Persistance');
  r = await page.evaluate(() => {
    const data = JSON.parse(JSON.stringify(pertSerializeProject()));
    pertApplyProject(data);
    return pertGraph._nodes.filter(n => n.type === 'pert/activity').map(n => n.properties.label + '=' + n.properties.macro_task).sort().join(',');
  });
  check(r === 'Banc=Moyens,Codage=Developpement,Essais=,Etude=Developpement', 'sauvegarde → rechargement : macro-taches conservees — vu ' + r);

  check(errors.length === 0, 'aucune erreur de page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(failures ? '\n' + failures + ' echec(s)' : '\nTout est OK');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

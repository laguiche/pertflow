// Test cible : « Vérifier le planning » (src/verify.js, v0.34) et refus d'une boucle
// au tracé d'un lien à la souris.
//
// Origine : un utilisateur voyait TOUTES ses tâches « Non calculé », sans pouvoir
// transmettre son planning. Ce qui est protégé ici, et pourquoi :
//   1. un lien TIRÉ À LA SOURIS qui fermerait une boucle est refusé (vrai glisser, pas
//      un appel de fonction) — et un lien sans boucle passe toujours : sans ce témoin,
//      un glisser raté ferait passer le refus pour réussi ;
//   2. une création PROGRAMMÉE (import, synchronisation) n'est pas filtrée : la boucle
//      importée reste visible, désignée, au lieu d'un lien perdu en silence ;
//   3. boucle → barre d'état cliquable, panneau qui le dit, fenêtre qui DÉSIGNE le
//      chemin ; le ciseau coupe le lien choisi, et lui seul ; Ctrl+Z le rend ;
//   4. lien NON DESSINÉ (présent pour le moteur, absent de l'écran) : signalé, et sa
//      réparation ne coupe PAS le lien sain qui occupe le port qu'il prétend occuper
//      (graph.removeLink le ferait) ;
//   5. liens vers un nœud disparu, références de ports, doublons, durées et cibles
//      illisibles : signalés ; les réparables réparés en UN cran d'annulation ;
//   6. une exception pendant le calcul est rattrapée, signalée, et son message (sans
//      donnée du planning) affiché par la fenêtre ;
//   7. un planning sain : « Aucune anomalie », rien à réparer.
// Usage : node tools/smoke-verification.js

const lib = require('./lib');

let fails = 0;
const check = (cond, msg) => { console.log((cond ? '  ok  ' : 'ECHEC ') + msg); if (!cond) fails++; };

(async () => {
  const { browser, page } = await lib.launch();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Erreur pendant le calcul PERT/.test(m.text())) errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('dialog', d => d.accept());   // confirmation de la réparation

  await lib.openApp(page);

  // Planning d'essai : P → A → B → C (Activités), C → J (Jalon). Liens créés par code.
  const build = () => page.evaluate(() => {
    const g = window.pertGraph; g.clear();
    window.pertMeta.t0 = '2026-01-05'; window.pertMeta.unit = 'j';
    const mk = (label, x, y, type) => {
      const n = LiteGraph.createNode(type || 'pert/activity');
      n.properties.label = label; if (n.properties.duration !== undefined) n.properties.duration = 2;
      n.updateSize(); g.add(n); n.pos = [x, y]; return n;
    };
    const P = mk('Préparation', 60, 120), A = mk('Analyse', 360, 120), B = mk('Bâti', 660, 120);
    const C = mk('Câblage', 660, 380), J = mk('Recette', 960, 380, 'pert/milestone');
    P.connect(0, A, 0); A.connect(0, B, 0); B.connect(0, C, 0); C.connect(0, J, 0);
    window.pertCanvas.ds.offset = [0, 0]; window.pertCanvas.ds.scale = 1;
    pertRecalc(); window.pertCanvas.setDirty(true, true);
    if (window.pertHistoryReset) pertHistoryReset();
    return { P: P.id, A: A.id, B: B.id, C: C.id, J: J.id };
  });
  let ids = await build();
  await page.waitForTimeout(200);

  const nbLinks = () => page.evaluate(() => Object.values(window.pertGraph.links).filter(Boolean).length);
  const hasLink = (o, t) => page.evaluate(([o, t]) => Object.values(window.pertGraph.links)
    .some(l => l && l.origin_id === o && l.target_id === t), [o, t]);
  const computed = () => page.evaluate(() => window.pertGraph._nodes
    .filter(n => n.type === 'pert/activity').every(n => n.ef !== null));

  // Glisser réel de la sortie de `from` vers le premier port libre de `to`.
  const drag = async (from, to) => {
    const pts = await page.evaluate(([f, t]) => {
      const g = window.pertGraph, cv = window.pertCanvas;
      const a = g.getNodeById(f), b = g.getNodeById(t);
      const slot = b.inputs.findIndex(i => i.link == null);
      const o = a.getConnectionPos(false, 0), i = b.getConnectionPos(true, slot < 0 ? 0 : slot);
      const r = cv.canvas.getBoundingClientRect();
      const co = cv.ds.convertOffsetToCanvas(o), ci = cv.ds.convertOffsetToCanvas(i);
      return { x1: r.left + co[0], y1: r.top + co[1], x2: r.left + ci[0], y2: r.top + ci[1] };
    }, [from, to]);
    await page.mouse.move(pts.x1, pts.y1);
    await page.mouse.down();
    await page.mouse.move((pts.x1 + pts.x2) / 2, (pts.y1 + pts.y2) / 2, { steps: 5 });
    await page.mouse.move(pts.x2, pts.y2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(150);
  };

  console.log('1. Lien tiré à la souris');
  let n0 = await nbLinks();
  await drag(ids.P, ids.C);   // P → C : aucune boucle, doit passer (témoin du glisser)
  check(await hasLink(ids.P, ids.C), 'un lien sans boucle tiré à la souris est créé (témoin)');
  check(await nbLinks() === n0 + 1, 'un lien de plus exactement');
  n0 = await nbLinks();
  await drag(ids.C, ids.A);   // C → A : A mène déjà à C → boucle
  check(!(await hasLink(ids.C, ids.A)), 'un lien qui fermerait une boucle est refusé');
  check(await nbLinks() === n0, 'aucun lien ajouté');
  const toast = await page.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  check(/Lien refusé/.test(toast) && /boucle/.test(toast), 'le refus est expliqué (toast) : ' + toast.slice(0, 80));
  check(await computed(), 'le planning reste calculé');

  console.log('2. Boucle créée par code (import, synchronisation) : non filtrée');
  ids = await build();
  await page.evaluate(([c, a]) => {
    const g = window.pertGraph; g.getNodeById(c).connect(0, g.getNodeById(a), 1);
  }, [ids.C, ids.A]);
  check(await hasLink(ids.C, ids.A), 'le lien programmé est conservé');
  check(!(await computed()), 'toutes les tâches sont « Non calculé »');
  const st = await page.evaluate(() => {
    const e = document.getElementById('status-pert'); return { t: e.textContent, c: e.className };
  });
  check(st.c === 'pert-error' && /Boucle/.test(st.t), 'barre d\'état en erreur : ' + st.t);

  console.log('3. Panneau, barre d\'état, fenêtre, ciseau');
  await page.evaluate((a) => {
    const n = window.pertGraph.getNodeById(a);
    window.pertCanvas.selectNode(n); showProperties(n);
  }, ids.A);
  const panel = await page.evaluate(() => {
    const s = document.getElementById('calc-section');
    return { t: s.textContent, b: !!s.querySelector('button.verify-open') };
  });
  check(/boucle/.test(panel.t) && panel.b, 'le panneau dit « boucle » et mène à la vérification');
  check(!/T0 absent/.test(panel.t), 'l\'ancien message trompeur (« T0 absent ? ») a disparu');
  await page.click('#status-pert');
  await page.waitForSelector('#verify-dialog[style*="flex"]');
  const loop = await page.evaluate(() => {
    const sec = document.querySelector('#verify-content [data-check="cycle"]');
    return sec ? { path: sec.querySelector('.verify-path').textContent,
                   cuts: Array.from(sec.querySelectorAll('.verify-cut')).map(b => b.textContent) } : null;
  });
  check(!!loop, 'la fenêtre s\'ouvre depuis la barre d\'état et signale la boucle');
  check(loop && /Analyse/.test(loop.path) && /Bâti/.test(loop.path) && /Câblage/.test(loop.path)
        && !/Préparation/.test(loop.path), 'le chemin désigne exactement A → B → C → A : ' + (loop && loop.path));
  check(loop && loop.cuts.length === 3, 'un ciseau par lien de la boucle (3)');
  await page.evaluate(() => {
    Array.from(document.querySelectorAll('#verify-content .verify-cut'))
      .find(b => /Câblage → Analyse/.test(b.textContent)).click();
  });
  check(!(await hasLink(ids.C, ids.A)), 'le ciseau retire le lien choisi');
  check(await hasLink(ids.A, ids.B) && await hasLink(ids.B, ids.C), 'et lui seul');
  check(await computed(), 'le planning est recalculé');
  check(await page.evaluate(() => /Aucune anomalie/.test(document.querySelector('.verify-summary').textContent)),
        'la fenêtre se met à jour : aucune anomalie');
  await page.evaluate(() => { pertHistoryCommit(); pertUndo(); });
  check(await hasLink(ids.C, ids.A), 'Ctrl+Z rend le lien coupé');
  await page.click('#verify-close');

  console.log('4. Lien non dessiné qui ferme une boucle cachée');
  ids = await build();
  await page.evaluate(([c, a]) => {
    // Lien C → A présent dans la table mais référencé par AUCUN port, et prétendant
    // occuper le port 0 de A — celui du lien sain P → A.
    const g = window.pertGraph;
    const L = new LiteGraph.LLink(++g.last_link_id, 'pert_flow', c, 0, a, 0);
    g.links[L.id] = L; pertRecalc();
  }, [ids.C, ids.A]);
  check(!(await computed()), 'la boucle cachée rend le planning incalculable');
  await lib.openSynthesisMenu(page, 'verifier');
  const ghost = await page.evaluate(() => ({
    ghost: !!document.querySelector('#verify-content [data-check="ghost"]'),
    hidden: Array.from(document.querySelectorAll('#verify-content .verify-cut')).some(b => /non dessiné/.test(b.textContent))
  }));
  check(ghost.ghost, 'le lien non dessiné est signalé (menu Synthèse ▾ → Vérifier)');
  check(ghost.hidden, 'le ciseau de la boucle le dit « non dessiné »');

  console.log('5. Autres défauts, réparés en un cran');
  await page.evaluate(([p, a, c, j]) => {
    const g = window.pertGraph;
    const O = new LiteGraph.LLink(++g.last_link_id, 'pert_flow', p, 0, 99999, 0);
    g.links[O.id] = O;                                          // vers un nœud disparu
    g.getNodeById(c).connect(0, g.getNodeById(j), g.getNodeById(j).inputs.length - 1); // doublon C → J
    g.getNodeById(j).inputs.push({ name: '', type: 'pert_flow', link: 4242 }); // port → lien absent
    g.getNodeById(a).properties.duration = 'abc';               // durée illisible
    const J = g.getNodeById(j); J.properties.due_mode = 'offset'; J.properties.due_offset = 'x';
    pertRecalc(); pertHistoryCommit();
  }, [ids.P, ids.A, ids.C, ids.J]);
  await page.click('#verify-rerun');
  const found = await page.evaluate(() => Array.from(document.querySelectorAll('#verify-content [data-check]')).map(s => s.dataset.check));
  ['cycle', 'ghost', 'orphan', 'slotref', 'duplicate', 'duration', 'due'].forEach(k =>
    check(found.indexOf(k) !== -1, 'contrôle « ' + k + ' » signalé'));
  const before = await nbLinks();
  await page.click('#verify-repair');
  await page.waitForTimeout(100);
  check(await hasLink(ids.P, ids.A), 'le lien SAIN P → A survit à la réparation du lien non dessiné');
  check(!(await hasLink(ids.C, ids.A)), 'le lien non dessiné est retiré');
  check(await computed(), 'la boucle cachée partie, le planning est calculé');
  const after = await page.evaluate(() => Array.from(document.querySelectorAll('#verify-content [data-check]')).map(s => s.dataset.check));
  check(after.join() === 'duration,due', 'restent seulement les défauts à corriger à la main : ' + after.join());
  check(await page.evaluate(() => document.getElementById('verify-repair').disabled), 'plus rien à réparer');
  const jSlots = await page.evaluate((j) => window.pertGraph.getNodeById(j).inputs.filter(i => i.link === 4242).length, ids.J);
  check(jSlots === 0, 'la référence de port vers un lien absent est effacée');
  await page.evaluate(() => { pertHistoryCommit(); pertUndo(); });
  check(await nbLinks() === before && await hasLink(ids.C, ids.A), 'UN Ctrl+Z annule toutes les réparations');
  await page.click('#verify-close');

  console.log('6. Exception pendant le calcul');
  ids = await build();
  await page.evaluate(() => {
    window.__dur = window.pertDuration;
    window.pertDuration = () => { throw new Error('panne simulee'); };
    pertRecalc();
  });
  const ex = await page.evaluate(() => ({
    st: document.getElementById('status-pert').textContent,
    err: window.pertRecalcError
  }));
  check(/Erreur de calcul/.test(ex.st), 'barre d\'état : ' + ex.st);
  check(ex.err && /panne simulee/.test(ex.err), 'message mémorisé : ' + ex.err);
  await lib.openSynthesisMenu(page, 'verifier');
  check(await page.evaluate(() => /panne simulee/.test((document.querySelector('#verify-content [data-check="calc"]') || {}).textContent || '')),
        'la fenêtre affiche le message transmissible');
  await page.evaluate(() => { window.pertDuration = window.__dur; pertRecalc(); });
  await page.click('#verify-close');

  console.log('7. Planning sain');
  ids = await build();
  await lib.openSynthesisMenu(page, 'verifier');
  const ok = await page.evaluate(() => ({
    s: document.querySelector('.verify-summary').textContent,
    dis: document.getElementById('verify-repair').disabled
  }));
  check(/Aucune anomalie/.test(ok.s) && ok.dis, 'aucune anomalie, rien à réparer : ' + ok.s);

  check(errors.length === 0, 'aucune erreur JS' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails ? `\n${fails} échec(s)` : '\nsmoke-verification : OK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

// Test cible : livrables des jalons (v0.29, src/livrables.js + MilestoneNode de nodes.js).
//
// Ce qui est protege ici, et pourquoi :
//   - LA REGLE ABSOLUE : un livrable n'entre dans AUCUN calcul. On compare l'integralite
//     du calcul PERT avant et apres l'ajout de livrables, et l'on verifie que la saisie
//     dans le panneau ne declenche jamais pertRecalc ;
//   - l'HERITAGE : un livrable n'a aucune date propre, il lit celles de son jalon. Le
//     modele doit donc suivre une replanification sans qu'on ait rien resynchronise ;
//   - chaque CONTROLE de l'analyse, dans les deux sens (signale / pas signale) : retard
//     par portee, marge faible (seuil reglable, hors chemin critique), chemin critique,
//     jalon non couvert par une activite (predecesseur DIRECT), concomitance par semaine ;
//   - les ATTENDUS (jalon entrant) : listes, mais jamais en retard ni a marge faible —
//     leur cible est une donnee d'entree, pas un engagement ;
//   - le PANNEAU : ajouter / saisir / changer la portee / retirer, puis annuler ;
//   - le nœud n'affiche la ligne « N livrables » que s'il en porte (planning inchange
//     sinon) ;
//   - un .pert est une DONNEE : liste forgee filtree a la lecture ; round-trip fidele ;
//   - les SEUILS : reglables dans Parametres, la marge memorisee PAR UNITE ;
//   - l'onglet « Livrables » de la synthese (badge, sections, lien vers le jalon) ;
//   - l'EXPORT Excel (en-tetes, valeurs, dates).
// Usage : node tools/smoke-livrables.js

const lib = require('./lib');

(async () => {
  const { browser, page } = await lib.launch({ timezoneId: 'Europe/Paris' });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await lib.openApp(page);

  const ko = [];
  const check = (cond, msg) => { if (!cond) ko.push(msg); };
  const eq = (a, b, msg) => check(JSON.stringify(a) === JSON.stringify(b),
    msg + '\n    attendu : ' + JSON.stringify(b) + '\n    obtenu  : ' + JSON.stringify(a));

  const empreintePert = () => page.evaluate(() => window.pertGraph._nodes
    .map(n => [n.properties.label || '?', n.es, n.ef, n.ls, n.lf, n.slack, !!n.is_critical,
               !!n.target_missed])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))));

  // ── Planning d'essai ─────────────────────────────────────────────────────────
  // T0 lundi 05/01/2026, unite jours ouvres.
  //   E  (jalon ENTRANT, cible 05/01) → A1 (10 j) → M1 (intermediaire) → A2 (5 j) → M2
  //   M2 (sortant, cible trop tot)                → EN RETARD, chemin critique
  //   M1 → M3 (sortant, alimente par un JALON seulement) → NON COUVERT
  //   E → A3 (12 j) → M4 (sortant, cible large) : marge 3 j (< seuil 5), hors critique
  await page.evaluate(() => {
    const g = window.pertGraph;
    g.clear();
    window.pertMeta.t0 = '2026-01-05';
    window.pertMeta.unit = 'j';
    const mk = (type, label, props, x, y) => {
      const n = LiteGraph.createNode(type);
      n.properties.label = label;
      Object.assign(n.properties, props || {});
      n.pos = [x, y];
      g.add(n);
      return n;
    };
    const link = (a, b) => {
      const slot = b.inputs.findIndex(i => i.link == null);
      a.connect(0, b, slot < 0 ? 0 : slot);
    };
    const E  = mk('pert/milestone', 'Recette fournisseur', { due_mode: 'date', due_date: '2026-01-05' }, 0, 0);
    const A1 = mk('pert/activity', 'Conception', { duration: 10 }, 200, 0);
    const M1 = mk('pert/milestone', 'Revue de conception', {}, 400, 0);
    const A2 = mk('pert/activity', 'Realisation', { duration: 5 }, 600, 0);
    const M2 = mk('pert/milestone', 'Livraison client', { due_mode: 'date', due_date: '2026-01-23' }, 800, 0);
    const M3 = mk('pert/milestone', 'Dossier de synthese', { due_mode: 'date', due_date: '2026-03-30' }, 600, 200);
    const A3 = mk('pert/activity', 'Essais', { duration: 12 }, 200, 300);
    const M4 = mk('pert/milestone', 'Rapports d essais', { due_mode: 'date', due_date: '2026-01-26' }, 400, 300);
    link(E, A1); link(A1, M1); link(M1, A2); link(A2, M2); link(M1, M3);
    link(E, A3); link(A3, M4);
    window.__ids = { E: E.id, M1: M1.id, M2: M2.id, M3: M3.id, M4: M4.id };
    pertRecalc();
  });

  const avant = await empreintePert();
  const tailleAvant = await page.evaluate(() => {
    const n = window.pertGraph.getNodeById(window.__ids.M4);
    return n.size[1];
  });

  // ── 1) Regle absolue : ajouter des livrables ne change aucun calcul ────────────
  await page.evaluate(() => {
    const byId = (id) => window.pertGraph.getNodeById(id);
    const I = window.__ids;
    byId(I.E).properties.deliverables = [{ ref: 'IN-01', name: 'Banc fournisseur', scope: 'PARTENAIRE' }];
    byId(I.M1).properties.deliverables = [{ ref: 'DOC-01', name: 'Dossier de conception', scope: 'INTERNE' }];
    byId(I.M2).properties.deliverables = [
      { ref: 'LIV-01', name: 'Equipement', scope: 'CLIENT' },
      { ref: 'LIV-02', name: 'Notice', scope: 'CLIENT' },
      { ref: 'LIV-03', name: 'Plan de maintenance', scope: 'INTERNE' }];
    byId(I.M3).properties.deliverables = [{ ref: 'SYN-01', name: 'Synthese', scope: 'INTERNE' }];
    byId(I.M4).properties.deliverables = [1, 2, 3, 4, 5].map(k =>
      ({ ref: 'RAP-0' + k, name: 'Rapport ' + k, scope: 'PARTENAIRE' }));
    window.pertGraph._nodes.forEach(n => n.updateSize && n.updateSize());
    pertRecalc();
  });
  eq(await empreintePert(), avant, 'les livrables ne doivent changer AUCUN calcul PERT');

  // Rendu du nœud : une ligne de plus seulement quand il y a des livrables.
  const tailleApres = await page.evaluate(() => window.pertGraph.getNodeById(window.__ids.M4).size[1]);
  check(tailleApres === tailleAvant + 15, 'jalon a livrables : +15 px de hauteur attendus (' + tailleAvant + ' → ' + tailleApres + ')');

  // ── 2) Modele d'analyse ───────────────────────────────────────────────────────
  const mod = () => page.evaluate(() => {
    pertRecalc();
    const m = pertBuildDeliverablesModel();
    const refs = (l) => l.map(r => r.ref);
    return {
      rows: m.rows.map(r => [r.ref, r.status, r.role, r.critical, r.orphan, r.slack,
        r.efDate ? pertIsoLocal(r.efDate) : null]),
      late: refs(m.late), low: refs(m.lowMargin), crit: refs(m.critical),
      orph: refs(m.orphans), exp: refs(m.expected),
      cc: m.concurrency.map(w => [pertIsoLocal(w.monday), w.week, w.rows.length]),
      scope: m.byScope.map(s => [s.scope, s.total, s.tenus, s.late, s.noTarget, s.expected]),
    };
  });
  let m = await mod();
  const M2info = await page.evaluate(() => {
    const n = window.pertGraph.getNodeById(window.__ids.M2);
    return { missed: n.target_missed, crit: n.is_critical };
  });
  check(M2info.missed && M2info.crit, 'prealable : M2 doit etre en retard et critique');
  eq(m.exp, ['IN-01'], 'attendus = livrables du jalon entrant');
  check(m.rows.find(r => r[0] === 'IN-01')[1] === 'ATTENDU', 'IN-01 : etat ATTENDU');
  eq(m.late.sort(), ['LIV-01', 'LIV-02', 'LIV-03'], 'livrables en retard');
  check(m.late.indexOf('IN-01') === -1, 'un attendu n\'est jamais en retard');
  eq(m.orph, ['SYN-01'], 'non couvert : jalon alimente par un jalon seulement');
  check(m.orph.indexOf('LIV-01') === -1 && m.orph.indexOf('DOC-01') === -1, 'couverts : M1 et M2 ont une tache en predecesseur direct');
  check(m.crit.indexOf('LIV-01') !== -1, 'LIV-01 sur le chemin critique');
  // M4 : A3 finit apres 12 j ouvres (21/01), cible 26/01 → marge 3 j < seuil 5.
  // M3 : fin 19/01, borne par la fin de projet (26/01) → marge 5 j = seuil (inclusif).
  // M1 est critique : sa liste propre, jamais « marge faible ».
  eq(m.low.sort(), ['RAP-01', 'RAP-02', 'RAP-03', 'RAP-04', 'RAP-05', 'SYN-01'], 'marge faible (seuil 5 j, inclusif)');
  // Semaine du 19/01 : 5 rapports (21/01) + DOC-01 et SYN-01 (19/01) = 7 ; la semaine
  // suivante (LIV-0x, 26/01) n'en compte que 3 et ne doit PAS etre signalee.
  check(m.cc.length === 1 && m.cc[0][2] === 7, 'concomitance : une seule semaine, a 7 livrables — vu ' + JSON.stringify(m.cc));
  check(m.cc.length === 1 && m.cc[0][0] === '2026-01-19' && m.cc[0][1] === 4,
    'concomitance : semaine du lundi 19/01/2026 = S04 — vu ' + JSON.stringify(m.cc));
  // [portee, total, tenus, en retard, sans cible, attendus]
  eq(m.scope, [['CLIENT', 2, 0, 2, 0, 0], ['PARTENAIRE', 6, 5, 0, 0, 1], ['INTERNE', 3, 1, 1, 1, 0]],
    'synthese par portee');

  // ── 3) Heritage : replanifier deplace les livrables sans resynchronisation ──────
  await page.evaluate(() => {
    const n = window.pertGraph._nodes.find(x => x.properties.label === 'Realisation');
    n.properties.duration = 1;      // M2 passe avant sa cible
  });
  m = await mod();
  check(m.late.length === 0, 'apres replanification, plus aucun livrable en retard — vu ' + m.late);
  check(m.rows.find(r => r[0] === 'LIV-01')[1] === 'TENU', 'LIV-01 devient TENU');
  await page.evaluate(() => {
    window.pertGraph._nodes.find(x => x.properties.label === 'Realisation').properties.duration = 5;
    pertRecalc();
  });

  // ── 4) Seuils dans Parametres (marge PAR UNITE, concomitance) ───────────────────
  await page.evaluate(() => openSettings());
  await page.click('.settings-tab[data-tab="livrables"]');
  check(await page.inputValue('#settings-deliv-margin') === '5', 'seuil de marge par defaut en jours : 5');
  await page.fill('#settings-deliv-margin', '2');
  await page.fill('#settings-deliv-concurrency', '8');
  await page.click('#settings-ok');
  m = await mod();
  eq(m.low, [], 'seuil 2 j : la marge de 3 j n\'est plus faible');
  eq(m.cc, [], 'seuil 8 : la semaine a 7 livrables n\'est plus saturee');
  const metaSeuils = await page.evaluate(() => [window.pertMeta.deliv_margin, window.pertMeta.deliv_concurrency]);
  eq(metaSeuils, [{ j: 2, sem: 1, mois: 1 }, 8], 'seuils memorises (marge par unite)');
  // Changer d'unite dans le dialogue montre le seuil de l'autre unite, sans perdre la saisie.
  await page.evaluate(() => openSettings());
  await page.click('.settings-tab[data-tab="projet"]');
  await page.selectOption('#settings-unit', 'mois');
  await page.click('.settings-tab[data-tab="livrables"]');
  check(await page.inputValue('#settings-deliv-margin') === '1', 'unite mois : seuil propre au mois (1)');
  await page.click('#settings-cancel');
  await page.evaluate(() => {
    window.pertMeta.deliv_margin = { j: 5, sem: 1, mois: 1 };
    window.pertMeta.deliv_concurrency = 5;
  });

  // ── 5) Panneau : ajouter, saisir, portee, retirer, annuler — sans recalcul ──────
  await page.evaluate(() => {
    window.__recalcs = 0;
    const orig = window.pertRecalc;
    window.pertRecalc = function () { window.__recalcs++; return orig.apply(this, arguments); };
    window.__origRecalc = orig;
    const n = window.pertGraph.getNodeById(window.__ids.M3);
    window.pertCanvas.selectNode(n);
    showProperties(n);
    pertSelectPanelTab('proprietes');
  });
  check(await page.locator('#properties-content .deliv-card').count() === 1, 'panneau : 1 carte pour M3');
  await page.click('#properties-content .deliv-add');
  check(await page.locator('#properties-content .deliv-card').count() === 2, 'panneau : 2 cartes apres ajout');
  const focusOk = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('deliv-ref'));
  check(focusOk, 'apres ajout, le curseur est dans la reference du nouveau livrable');
  await page.keyboard.type('SYN-02');
  // v0.29.1 : le livrable neuf s'insere EN TETE, sous le bouton d'ajout place au-dessus
  // de la liste (sur un jalon charge, plus de defilement jusqu'au bouton puis aux champs).
  await page.locator('#properties-content .deliv-name').nth(0).fill('Annexe <b>chiffree</b>');
  await page.locator('#properties-content .deliv-scope').nth(0).selectOption('CLIENT');
  let props = await page.evaluate(() => window.pertGraph.getNodeById(window.__ids.M3).properties.deliverables);
  eq(props[0], { ref: 'SYN-02', name: 'Annexe <b>chiffree</b>', scope: 'CLIENT' }, 'saisie du panneau (livrable neuf en tete)');
  check(props[1] && props[1].ref === 'SYN-01', 'le livrable existant est pousse vers le bas');
  const addAvant = await page.evaluate(() => {
    const add = document.querySelector('#properties-content .deliv-add');
    const list = document.querySelector('#properties-content .deliv-list');
    return !!(add && list && (add.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING));
  });
  check(addAvant, 'le bouton « + Ajouter un livrable » precede la liste');
  check(await page.evaluate(() => window.__recalcs) === 0, 'la saisie des livrables ne doit JAMAIS lancer pertRecalc');
  // Le nom est rendu en texte, jamais interprete.
  await page.evaluate(() => { pertHistoryCommit(); });
  await page.locator('#properties-content .deliv-del').nth(0).click();
  props = await page.evaluate(() => window.pertGraph.getNodeById(window.__ids.M3).properties.deliverables);
  eq(props.map(d => d.ref), ['SYN-01'], 'retrait de la premiere carte');
  await page.evaluate(() => { pertHistoryCommit(); pertUndo(); });
  props = await page.evaluate(() => window.pertGraph._nodes.find(n => n.properties.label === 'Dossier de synthese').properties.deliverables);
  eq(props.map(d => d.ref), ['SYN-02', 'SYN-01'], 'annuler restaure le livrable retire');
  await page.evaluate(() => { window.pertRecalc = window.__origRecalc; });
  await page.evaluate(() => { window.__ids.M3 = window.pertGraph._nodes.find(n => n.properties.label === 'Dossier de synthese').id; });

  // Recherche : un jalon se retrouve par la reference d'un de ses livrables.
  const trouve = await page.evaluate(() => {
    const n = window.pertGraph._nodes.find(x => x.properties.label === 'Livraison client');
    return pertNormalizeSearch(pertNodeSearchText(n)).indexOf('liv-02') !== -1;
  });
  check(trouve, 'la recherche trouve un jalon par la reference de son livrable');

  // ── 6) Fichier : round-trip fidele, liste forgee filtree ──────────────────────
  const rt = await page.evaluate(() => {
    const data = JSON.parse(JSON.stringify(pertSerializeProject()));
    // Liste forgee sur un jalon : non-objets, champs non textuels, portee inconnue,
    // caracteres de controle (construits par code : cf. piege du bundle).
    const ms = data.graph.nodes.find(n => n.properties.label === 'Revue de conception');
    ms.properties.deliverables = [null, 'texte', 42,
      { ref: 'A' + String.fromCharCode(7) + 'B', name: { x: 1 }, scope: 'PIRATE' },
      { ref: 'x'.repeat(500), name: 'ok', scope: 'INTERNE' }];
    const mr = data.graph.nodes.find(n => n.properties.label === 'Rapports d essais');
    mr.properties.deliverables = 'pas une liste';
    delete data.meta.deliv_margin;
    data.meta.deliv_concurrency = 'beaucoup';
    pertApplyProject(data);
    const get = (l) => window.pertGraph._nodes.find(n => n.properties.label === l).properties.deliverables;
    return {
      liv: get('Livraison client').map(d => d.ref),
      revue: get('Revue de conception'),
      rapports: get('Rapports d essais'),
      meta: [window.pertMeta.deliv_margin, window.pertMeta.deliv_concurrency],
    };
  });
  eq(rt.liv, ['LIV-01', 'LIV-02', 'LIV-03'], 'round-trip : livrables conserves');
  eq(rt.revue, [{ ref: 'AB', name: '', scope: 'CLIENT' }, { ref: 'x'.repeat(60), name: 'ok', scope: 'INTERNE' }],
    'liste forgee : seuls des objets propres, bornes, portee connue');
  eq(rt.rapports, [], 'liste forgee (chaine) : liste vide');
  eq(rt.meta, [{ j: 5, sem: 1, mois: 1 }, 5], 'seuils absents ou invalides → defauts');
  // Jalon d'un .pert anterieur (sans la propriete) : aucune ligne, aucun plantage.
  const ancien = await page.evaluate(() => {
    const data = JSON.parse(JSON.stringify(pertSerializeProject()));
    data.graph.nodes.forEach(n => { if (n.properties) delete n.properties.deliverables; });
    pertApplyProject(data);
    return pertBuildDeliverablesModel().rows.length;
  });
  check(ancien === 0, 'planning sans livrables : modele vide');

  // Restaure le planning d'essai complet pour la suite.
  await page.evaluate(() => {
    const byLabel = (l) => window.pertGraph._nodes.find(n => n.properties.label === l);
    byLabel('Recette fournisseur').properties.deliverables = [{ ref: 'IN-01', name: 'Banc fournisseur', scope: 'PARTENAIRE' }];
    byLabel('Livraison client').properties.deliverables = [
      { ref: 'LIV-01', name: 'Equipement', scope: 'CLIENT' },
      { ref: 'LIV-02', name: 'Notice', scope: 'CLIENT' }];
    byLabel('Dossier de synthese').properties.deliverables = [{ ref: 'SYN-01', name: 'Synthese', scope: 'INTERNE' }];
    byLabel('Revue de conception').properties.deliverables = [{ ref: 'DOC-01', name: 'Dossier de conception', scope: 'INTERNE' }];
    byLabel('Rapports d essais').properties.deliverables = [1, 2, 3, 4, 5].map(k =>
      ({ ref: 'RAP-0' + k, name: 'Rapport ' + k, scope: 'PARTENAIRE' }));
    window.pertGraph._nodes.forEach(n => n.updateSize && n.updateSize());
    pertRecalc();
  });

  // ── 7) Onglet « Livrables » de la synthese ─────────────────────────────────────
  await page.evaluate(() => pertOpenSynthesisDialog());
  const tabs = await page.$$eval('#synthesis-tabs .synth-tab', bs => bs.map(b => b.dataset.tab));
  eq(tabs, ['generique', 'sortants', 'entrants', 'livrables', 'analyse'], 'onglets de la synthese');
  const badge = await page.$eval('#synthesis-tabs .synth-tab[data-tab="livrables"]',
    b => (b.querySelector('.synth-tab-badge') || {}).textContent || '');
  check(badge === '2', 'badge = nombre de livrables en retard (2) — vu « ' + badge + ' »');
  await page.evaluate(() => pertSelectSynthTab('livrables'));
  const titres = await page.$$eval('#synthesis-content .synth-panel[data-panel="livrables"] h4', hs => hs.map(h => h.textContent));
  ['Par portée', 'En retard — Client (2)', 'Marge faible', 'Sur le chemin critique du projet',
   'Jalons non couverts par une activité', 'Livrables concomitants', 'Livrables attendus', 'Tous les livrables']
    .forEach(t => check(titres.some(x => x.indexOf(t) === 0), 'section « ' + t + ' » absente — vu ' + JSON.stringify(titres)));
  // Le nom du jalon mene au jalon.
  await page.locator('#synthesis-content .synth-panel[data-panel="livrables"] .synth-link', { hasText: 'Dossier de synthese' }).first().click();
  const sel = await page.evaluate(() => Object.values(window.pertCanvas.selected_nodes || {}).map(n => n.properties.label));
  eq(sel, ['Dossier de synthese'], 'le lien de la synthese selectionne le jalon');

  // ── 8) Export Excel ──────────────────────────────────────────────────────────
  const xl = await page.evaluate(() => {
    const u8 = pertBuildDeliverablesXlsx(pertBuildDeliverablesModel());
    const files = fflate.unzipSync(u8);
    const dec = (p) => new TextDecoder().decode(files[p]);
    const ss = Array.from(new DOMParser().parseFromString(dec('xl/sharedStrings.xml'), 'application/xml')
      .getElementsByTagName('si')).map(si => si.textContent);
    const sheet = new DOMParser().parseFromString(dec('xl/worksheets/sheet1.xml'), 'application/xml');
    const rows = Array.from(sheet.getElementsByTagName('row')).map(r =>
      Array.from(r.getElementsByTagName('c')).map(c => {
        const v = c.getElementsByTagName('v')[0];
        if (!v) return null;
        return c.getAttribute('t') === 's' ? ss[+v.textContent] : +v.textContent;
      }));
    return { rows, sheets: Object.keys(files).filter(f => /worksheets\/sheet\d/.test(f)).length };
  });
  check(xl.sheets === 2, 'export : 2 feuilles (Livrables, Par portée)');
  const head = xl.rows[0];
  const col = (h) => head.indexOf(h);
  ['Référence', 'Livrable', 'Portée', 'Jalon', 'Date prévue', 'Cible', 'Marge', 'État', 'Chemin critique']
    .forEach(h => check(col(h) !== -1, 'export : colonne « ' + h + ' » absente'));
  const liv1 = xl.rows.find(r => r[col('Référence')] === 'LIV-01');
  check(!!liv1, 'export : ligne LIV-01');
  if (liv1) {
    check(liv1[col('État')] === 'En retard' && liv1[col('Portée')] === 'Client', 'export : LIV-01 client en retard');
    // 23/01/2026 = serial Excel 46045 (cible saisie).
    check(liv1[col('Cible')] === 46045, 'export : cible en date Excel (46045) — vu ' + liv1[col('Cible')]);
    check(liv1[col('Chemin critique')] === 'Oui', 'export : LIV-01 critique');
  }
  check(xl.rows.length === 1 + 10, 'export : 10 livrables (+ en-tete) — vu ' + (xl.rows.length - 1));

  // Le format est bien dans la fenetre d'export.
  const fmt = await page.evaluate(() => (window.PERT_EXPORT_FORMATS || []).some(f => f.id === 'livrables')
    || !!document.querySelector('.export-format-row'));
  check(fmt, 'format « Livrables (Excel) » inscrit');

  check(errors.length === 0, 'erreurs JS : ' + errors.join(' / '));
  await browser.close();
  if (ko.length) {
    console.error('ÉCHEC smoke-livrables (' + ko.length + ') :\n  - ' + ko.join('\n  - '));
    process.exit(1);
  }
  console.log('OK smoke-livrables : regle absolue, heritage, 5 controles, panneau, fichier, seuils, synthese, export');
})().catch(e => { console.error('ERREUR:', e); process.exit(1); });

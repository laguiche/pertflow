// Test cible : copie anonymisée du planning (src/anonymize.js, v0.34 lot 2).
//
// Origine : un utilisateur dont le planning ne se calculait plus ne pouvait pas le
// transmettre (données personnelles). Ce qui est protégé ici, et pourquoi :
//   1. AUCUN texte saisi ne sort — libellés, notes, groupes, responsables, macro-tâches,
//      livrables, titre, auteur, historique, nom d'un planning lié, et une propriété
//      INCONNUE de PertFlow (la liste blanche doit la couvrir sans l'avoir déclarée) ;
//   2. la STRUCTURE sort intacte : table des liens identique octet pour octet (lien non
//      dessiné, doublon, lien vers un nœud disparu compris), ids, positions, durées,
//      dates, cibles, uid, rattachements de risques ;
//   3. remplacement cohérent : même groupe → même repère, registre des couleurs suivi ;
//      une valeur vide reste vide ;
//   4. le planning à l'écran n'est PAS modifié, sa révision n'avance pas ;
//   5. rouverte, la copie REPRODUIT le défaut (mêmes contrôles de la vérification) et,
//      sur un planning sain, les mêmes dates calculées.
// Usage : node tools/smoke-anonymisation.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('./lib');

let fails = 0;
const check = (cond, msg) => { console.log((cond ? '  ok  ' : 'ECHEC ') + msg); if (!cond) fails++; };

// Textes « personnels » semés dans le planning : aucun ne doit figurer dans la copie.
const SECRETS = ['Dupont', 'Durand', 'Martin', 'Confidentiel', 'SECRET-42', 'médical',
  'Cachottier', 'inconnue-sensible', 'Projet Hermès', '06 12 34 56 78', 'Planning RH'];

(async () => {
  const DL = fs.mkdtempSync(path.join(os.tmpdir(), 'pertflow-anon-'));
  const { browser, page } = await lib.launch();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/Erreur pendant le calcul PERT/.test(m.text())) errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('dialog', d => d.accept());   // confirmation de la copie

  await lib.openApp(page);

  // Planning d'essai : textes personnels partout, puis défauts de structure.
  const build = (withDefects) => page.evaluate((withDefects) => {
    const g = window.pertGraph; g.clear();
    const m = window.pertMeta;
    m.t0 = '2026-01-05'; m.unit = 'j'; m.title = 'Projet Hermès Confidentiel';
    m.author = 'Jean Dupont';
    m.history = [{ rev: 1, saved_at: '2026-12-01T10:00', saved_by: 'Jean Dupont', comment: 'Version Cachottier', fingerprint: 'abc' }];
    m.revision = 1;
    m.groups = { 'Équipe Martin': '#c0392b', 'Équipe Durand': '#2980b9' };
    const mk = (type, props, x, y) => {
      const n = LiteGraph.createNode(type);
      Object.assign(n.properties, props); g.add(n); n.pos = [x, y];
      if (n.updateSize) n.updateSize(); return n;
    };
    const P = mk('pert/activity', { label: 'Entretien Dupont', duration: 3, group: 'Équipe Martin',
      responsible: 'M. Durand', macro_task: 'Lot Cachottier', notes: 'Tél 06 12 34 56 78',
      custom_field: 'valeur inconnue-sensible' }, 60, 120);
    const A = mk('pert/activity', { label: 'Dossier médical', duration: 5, group: 'Équipe Martin',
      responsible: '' }, 360, 120);
    const B = mk('pert/activity', { label: 'Visite Martin', duration: 2, group: 'Équipe Durand' }, 660, 120);
    const J = mk('pert/milestone', { label: 'Recette Confidentiel', due_mode: 'date', due_date: '2026-03-02',
      deliverables: [{ ref: 'SECRET-42', name: 'Compte rendu médical', scope: 'CLIENT' }],
      shared: { owner: m.lot_id || 'p-essai', owner_title: 'Planning RH' } }, 960, 120);
    mk('pert/label', { text: 'Note Confidentiel Durand' }, 60, 400);
    const R = mk('pert/risk', { label: 'Absence Dupont', covers: [A.properties.uid] }, 360, 20);
    P.connect(0, A, 0); A.connect(0, B, 0); B.connect(0, J, 0);
    if (withDefects) {
      // Lien non dessiné B → A (boucle cachée), lien vers un nœud disparu, doublon B → J.
      const L = new LiteGraph.LLink(++g.last_link_id, 'pert_flow', B.id, 0, A.id, 0);
      g.links[L.id] = L;
      const O = new LiteGraph.LLink(++g.last_link_id, 'pert_flow', P.id, 0, 99999, 0);
      g.links[O.id] = O;
      B.connect(0, J, J.inputs.length - 1);
    }
    pertRecalc();
    if (window.pertHistoryReset) pertHistoryReset();
    return { risk: R.id };
  }, withDefects);

  const checkIds = () => page.evaluate(() => pertVerifyPlanning().checks.map(c => c.id).sort());
  const snapshot = () => page.evaluate(() => JSON.stringify(pertSerializeProject(window.pertGraph.serialize())));

  // Copie par le vrai geste : Vérifier → 📤 Copie anonymisée → confirmation → fichier.
  const exportAnon = async () => {
    await lib.openSynthesisMenu(page, 'verifier');
    await page.waitForSelector('#verify-dialog[style*="flex"]');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#verify-anon')]);
    const out = path.join(DL, 'anon-' + Date.now() + '.pert');
    await dl.saveAs(out);
    await page.click('#verify-close');
    return { name: dl.suggestedFilename(), raw: fs.readFileSync(out, 'utf8') };
  };

  console.log('1. Planning avec textes personnels et défauts de structure');
  await build(true);
  const before = await snapshot();
  const origChecks = await checkIds();
  check(['cycle', 'ghost', 'orphan', 'duplicate'].every(k => origChecks.indexOf(k) !== -1),
        'le planning d\'essai porte bien ses défauts : ' + origChecks.join(', '));
  const orig = JSON.parse(before);
  const { name, raw } = await exportAnon();
  const anon = JSON.parse(raw);

  console.log('2. Aucun texte saisi ne sort');
  check(name === 'planning_anonymise.pert', 'nom de fichier neutre (pas le titre du planning) : ' + name);
  SECRETS.forEach(s => check(raw.indexOf(s) === -1, 'absent de la copie : « ' + s + ' »'));
  check(anon.meta.history.length === 0, 'historique des sauvegardes vidé');
  check(!('strategy' in anon.meta) && !('review' in anon.meta), 'retouches et revue retirées');

  console.log('3. La structure sort intacte');
  check(JSON.stringify(anon.graph.links) === JSON.stringify(orig.graph.links),
        'table des liens identique (non dessiné, disparu, doublon compris)');
  const shape = d => d.graph.nodes.map(n => JSON.stringify([n.id, n.type, n.pos, n.size, n.inputs, n.outputs,
    n.properties.uid, n.properties.duration, n.properties.due_date, n.properties.due_mode,
    n.properties.covers, n.properties.color]));
  check(JSON.stringify(shape(anon)) === JSON.stringify(shape(orig)),
        'ids, ports, positions, durées, cibles, uid, rattachements, couleurs identiques');
  check(anon.meta.t0 === orig.meta.t0 && anon.meta.unit === orig.meta.unit && anon.meta.lot_id === orig.meta.lot_id,
        'T0, unité et identité du planning conservés');
  const acts = anon.graph.nodes.filter(n => n.type === 'pert/activity').map(n => n.properties);
  check(/^Tâche \d+$/.test(acts[0].label) && anon.graph.nodes.some(n => /^Jalon \d+$/.test(n.properties.label || '')),
        'libellés remplacés par un repère qui dit le type : ' + acts.map(p => p.label).join(', '));

  console.log('4. Remplacement cohérent');
  check(acts[0].group === acts[1].group && acts[0].group !== acts[2].group && /^Groupe \d+$/.test(acts[0].group),
        'même groupe → même repère, groupes distincts → repères distincts');
  check(anon.meta.groups[acts[0].group] === '#c0392b' && anon.meta.groups[acts[2].group] === '#2980b9',
        'le registre des couleurs suit les groupes renommés');
  check(acts[1].responsible === '', 'une valeur vide reste vide');
  check(acts[0].custom_field && acts[0].custom_field !== 'valeur inconnue-sensible',
        'propriété inconnue de PertFlow remplacée (liste blanche) : ' + acts[0].custom_field);
  const ms = anon.graph.nodes.find(n => n.type === 'pert/milestone').properties;
  check(ms.deliverables[0].scope === 'CLIENT' && /^LIV-\d+$/.test(ms.deliverables[0].ref),
        'livrable : portée gardée, référence remplacée');
  check(ms.shared.owner === orig.graph.nodes.find(n => n.type === 'pert/milestone').properties.shared.owner
        && /^Planning \d+$/.test(ms.shared.owner_title), 'jalon partagé : propriétaire gardé, titre remplacé');
  check(anon.meta.anonymized && anon.meta.anonymized.checks.some(c => c.id === 'cycle'),
        'le diagnostic accompagne la copie (contrôles de la vérification)');

  console.log('5. Le planning à l\'écran n\'a pas bougé');
  check(await snapshot() === before, 'sérialisation identique avant / après la copie');

  console.log('6. Rouverte, la copie reproduit le défaut');
  await page.evaluate(d => pertApplyProject(d), anon);
  const anonChecks = await checkIds();
  check(JSON.stringify(anonChecks) === JSON.stringify(origChecks),
        'mêmes contrôles en défaut : ' + anonChecks.join(', '));

  console.log('7. Planning sain : mêmes dates calculées');
  await build(false);
  const dates = () => page.evaluate(() => window.pertGraph._nodes
    .filter(n => n.type === 'pert/activity' || n.type === 'pert/milestone')
    .map(n => [n.properties.uid, n.es, n.ef, n.ls, n.lf, n.slack, n.is_critical]).sort());
  const d0 = await dates();
  check(d0.every(r => r[2] !== null), 'planning sain calculé');
  const clean = JSON.parse((await exportAnon()).raw);
  await page.evaluate(d => pertApplyProject(d), clean);
  check(JSON.stringify(await dates()) === JSON.stringify(d0), 'dates, marges et chemin critique identiques');
  check(!/abc/.test(clean.meta.history.map(h => h.fingerprint).join('')), 'empreintes de l\'historique parties');

  check(errors.length === 0, 'aucune erreur JS' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(fails ? '\n' + fails + ' échec(s)' : '\nOK');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

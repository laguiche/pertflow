// Test cible : JALON AFFICHÉ DANS LA VUE STRATÉGIQUE (v0.36, properties.strategic).
//
// Un jalon non partagé peut compter autant qu'un jalon partagé : une case du panneau,
// « Afficher dans la vue stratégique », le fait figurer dans la vue au même titre.
// Ce qui est protege ici, et pourquoi :
//   - sans la case, rien ne change : un jalon ordinaire reste hors de la vue ;
//   - cochee par le VRAI panneau, la case fait entrer le jalon dans la vue, pose sur la
//     barre de sa tache (regle existante, inchangee) ; Ctrl+Z la defait ; decochee, il sort ;
//   - les retouches de la vue peuvent encore le masquer ;
//   - PUBLIER coche la case, NE PLUS PARTAGER la laisse cochee (l'inverse n'est pas
//     vrai, demande utilisateur) — y compris pour un jalon publie avant la v0.36, qui ne
//     portait pas la propriete ; tant que le jalon est partage, la case est cochee et grisee ;
//   - une copie d'abonnement nait cochee et le reste une fois detachee ;
//   - la propriete est sauvegardee et relue ; un ancien fichier ne fait rien apparaitre ;
//   - dans un planning MAITRE, un jalon de lot coche dans son planning figure dans la vue,
//     sur la barre de sa tache ; son panneau reste en lecture seule (pas de case) ;
//   - le BUNDLE livre se comporte de meme.
// Usage : node tools/smoke-jalon-strategique.js

const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

// Petit planning ordinaire : Etude → ◆ Revue interne → Realisation → ◆ Point client ;
// ◆ Ancien publie en fin. Aucun jalon partage au depart.
const SPEC = {
  nodes: [
    ['et', 'activity', fx.act('Etude', 4, { group: 'Etudes', color: '#4A90D9' }), 80, 80],
    ['rev', 'milestone', fx.jal('Revue interne', '2026-02-02'), 380, 90],
    ['real', 'activity', fx.act('Realisation', 6, { group: 'Prod', color: '#E67E22' }), 600, 80],
    ['cli', 'milestone', fx.jal('Point client', '2026-03-30'), 960, 90],
    ['anc', 'milestone', fx.jal('Ancien publie', '2026-04-06'), 960, 260],
  ],
  links: [['et', 'rev'], ['rev', 'real'], ['real', 'cli'], ['real', 'anc']],
};
const META = { title: 'Planning seul', t0: '2026-01-05', unit: 'sem' };

// Etat de la vue : libelles des jalons retenus et barre qui porte chacun.
async function vue(page, opts) {
  return page.evaluate((o) => {
    const m = pertStratModel(Object.assign({ level: 2 }, o || {}));
    const byId = {};
    m.bars.forEach(b => { byId[b.id] = b; });
    const out = {};
    m.milestones.forEach(x => { out[x.label] = { host: x.host && byId[x.host] ? byId[x.host].label : null, hidden: !!x.hidden }; });
    return out;
  }, opts);
}

// Selectionne un jalon par son libelle et ouvre l'onglet Proprietes.
async function selectionner(page, label) {
  await page.evaluate((l) => {
    const n = pertGraph._nodes.find(x => x.properties && x.properties.label === l);
    pertCanvas.selectNode(n);
    showProperties(n);
    pertSelectPanelTab('proprietes');
  }, label);
  await page.waitForTimeout(60);
}

async function caseEtat(page) {
  return page.evaluate(() => {
    const cb = document.getElementById('milestone-strategic');
    if (!cb) return null;
    const r = cb.getBoundingClientRect();
    return { checked: cb.checked, disabled: cb.disabled, visible: r.width > 0 && r.height > 0 };
  });
}

const prop = (page, label) => page.evaluate((l) =>
  pertGraph._nodes.find(x => x.properties && x.properties.label === l).properties.strategic, label);

async function scenarioPlanning(page, quoi) {
  await fx.build(page, META, SPEC);

  // ── 1) Sans case : rien ne change ─────────────────────────────────────────────
  console.log('1) ' + quoi + ' : un jalon ordinaire reste hors de la vue');
  let v = await vue(page);
  check(Object.keys(v).length === 0, 'aucun jalon dans la vue d\'un planning sans partage ni case — vu ' + Object.keys(v));

  // ── 2) La case du panneau ─────────────────────────────────────────────────────
  console.log('2) ' + quoi + ' : la case du vrai panneau fait entrer le jalon');
  await selectionner(page, 'Revue interne');
  let c = await caseEtat(page);
  check(c && c.visible && !c.checked && !c.disabled, 'case presente, visible, decochee et active — vu ' + JSON.stringify(c));
  await page.evaluate(() => pertHistoryCommit());
  await page.click('#milestone-strategic');
  await page.evaluate(() => pertHistoryCommit());
  check(await prop(page, 'Revue interne') === true, 'cocher ecrit properties.strategic = true');
  v = await vue(page);
  check(!!v['Revue interne'], 'le jalon coche figure dans la vue');
  check(v['Revue interne'] && v['Revue interne'].host === 'Etude',
        'il se pose sur la barre de sa tache (regle existante) — vu ' + (v['Revue interne'] && v['Revue interne'].host));
  await page.evaluate(() => pertUndo());
  v = await vue(page);
  check(!v['Revue interne'], 'Ctrl+Z defait la case : le jalon quitte la vue');
  await page.evaluate(() => pertRedo());
  v = await vue(page);
  check(!!v['Revue interne'], 'Ctrl+Y la retablit');

  // ── 3) Retouches ──────────────────────────────────────────────────────────────
  console.log('3) ' + quoi + ' : les retouches peuvent encore le masquer');
  await page.evaluate(() => {
    const uid = pertGraph._nodes.find(x => x.properties.label === 'Revue interne').properties.uid;
    pertStratEdit(r => { r.hidden = ['m:' + uid]; });
  });
  v = await vue(page);
  const k = await vue(page, { keepHidden: true });
  check(!v['Revue interne'] && k['Revue interne'] && k['Revue interne'].hidden,
        'masque par la retouche : absent de la vue, liste pour etre reaffiche');
  await page.evaluate(() => pertStratEdit(r => { r.hidden = []; }));

  // Decocher : il sort.
  await selectionner(page, 'Revue interne');
  await page.click('#milestone-strategic');
  v = await vue(page);
  check(!v['Revue interne'] && await prop(page, 'Revue interne') === false, 'decoche : le jalon quitte la vue');

  // ── 4) Publier / ne plus partager ────────────────────────────────────────────
  console.log('4) ' + quoi + ' : publier coche la case, ne plus partager la laisse cochee');
  await selectionner(page, 'Point client');
  await page.click('#shared-publish');
  await page.waitForTimeout(60);
  c = await caseEtat(page);
  check(await prop(page, 'Point client') === true, 'publier ecrit strategic = true');
  check(c && c.checked && c.disabled, 'jalon partage : case cochee et grisee — vu ' + JSON.stringify(c));
  await page.click('#shared-publish');            // « Ne plus partager ce jalon »
  await page.waitForTimeout(60);
  c = await caseEtat(page);
  const partage = await page.evaluate(() => pertIsShared(pertGraph._nodes.find(x => x.properties.label === 'Point client')));
  check(!partage && await prop(page, 'Point client') === true, 'plus partage, strategic reste true');
  check(c && c.checked && !c.disabled, 'la case reste cochee et redevient active — vu ' + JSON.stringify(c));
  v = await vue(page);
  check(!!v['Point client'], 'le jalon reste dans la vue apres la fin du partage');

  // Jalon publie AVANT la v0.36 : partage sans la propriete.
  const ancien = await page.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Ancien publie');
    pertSharedPublish(n);
    delete n.properties.strategic;
    const dans = !!pertStratModel({ level: 2 }).milestones.find(x => x.label === 'Ancien publie');
    pertSharedUnpublish(n);
    return { dans, apres: n.properties.strategic,
             reste: !!pertStratModel({ level: 2 }).milestones.find(x => x.label === 'Ancien publie') };
  });
  check(ancien.dans, 'jalon publie avant la v0.36 (sans la propriete) : dans la vue tant qu\'il est partage');
  check(ancien.apres === true && ancien.reste, 'ne plus le partager le laisse coche et dans la vue');

  // ── 5) Copie d'abonnement ─────────────────────────────────────────────────────
  console.log('5) ' + quoi + ' : une copie nait cochee et le reste une fois detachee');
  const copie = await page.evaluate(() => {
    const p = pertSharedCopyProps({ props: { label: 'Copie X', due_mode: 'date', due_date: '2026-05-04' },
      owner: 'p-autre-lot', owner_title: 'Autre lot', dueISO: '2026-05-04' }, { revision: 2, title: 'Autre lot' });
    const n = LiteGraph.createNode('pert/milestone');
    Object.assign(n.properties, p);
    n.pos = [1200, 400];
    pertGraph.add(n);
    pertRecalc();
    const estCopie = pertSharedIsCopy(n);
    pertSharedUnsubscribe(n);
    return { props: p.strategic, estCopie, apres: n.properties.strategic, copieApres: pertSharedIsCopy(n),
             dans: !!pertStratModel({ level: 2 }).milestones.find(x => x.label === 'Copie X') };
  });
  check(copie.props === true && copie.estCopie, 'pertSharedCopyProps : une copie nait avec strategic = true');
  check(!copie.copieApres && copie.apres === true && copie.dans, 'detachee, elle reste cochee et dans la vue');

  // ── 6) Sauvegarde et relecture ────────────────────────────────────────────────
  console.log('6) ' + quoi + ' : sauvegarde, relecture, ancien fichier');
  const relu = await page.evaluate(() => {
    const data = pertSerializeProject();
    const n = data.graph.nodes.find(x => x.properties.label === 'Point client');
    pertApplyProject(JSON.parse(JSON.stringify(data)));
    return { ecrit: n.properties.strategic,
             vue: pertStratModel({ level: 2 }).milestones.map(x => x.label).sort() };
  });
  check(relu.ecrit === true, 'la propriete est ecrite dans le .pert');
  check(relu.vue.includes('Point client') && relu.vue.includes('Ancien publie') && relu.vue.includes('Copie X')
        && !relu.vue.includes('Revue interne'), 'relu : memes jalons dans la vue — vu ' + relu.vue);
}

(async () => {
  const { browser, ctx } = await lib.launch();
  const errors = [];

  const page = await fx.newApp(ctx, errors);
  await scenarioPlanning(page, 'sources');

  // Ancien fichier : aucun jalon n'apparait de lui-meme.
  const ancienFichier = JSON.parse(fs.readFileSync(path.join(lib.EXEMPLES, 'test_6.pert'), 'utf8'));
  const n6 = await page.evaluate((d) => { pertApplyProject(d); return pertStratModel({ level: 2 }).milestones.length; }, ancienFichier);
  check(n6 === 0, 'test_6.pert (anterieur) : aucun jalon dans la vue — vu ' + n6);
  await page.close();

  // ── 7) Planning maitre ────────────────────────────────────────────────────────
  console.log('7) Planning maitre : un jalon de lot coche dans son planning figure dans la vue');
  const lots = await fx.makeLots(ctx, errors);
  const integ2 = await fx.revise(ctx, errors, lots.integ, path.join(lots.dir, 'Integration_rev2.pert'),
    'Recette strategique', () => {
      pertGraph._nodes.find(n => n.properties.label === 'Recette').properties.strategic = true;
    });
  const pm = await fx.newApp(ctx, errors);
  await pm.evaluate(() => { window.pertMeta.title = 'Programme'; });
  await fx.sync(pm, [lots.meca, lots.elec, lots.integ]);
  await pm.click('#asm-apply');
  await pm.waitForSelector('#collab-dialog[style*="flex"]');
  await pm.click('#collab-close');
  let v = await vue(pm);
  check(!v['Recette'], 'sans la case dans le lot : Recette hors de la vue du maitre');
  await fx.sync(pm, [integ2]);
  await pm.click('#asm-apply');
  await pm.waitForSelector('#collab-dialog[style*="flex"]');
  await pm.click('#collab-close');
  v = await vue(pm);
  check(!!v['Recette'], 'cochee dans le lot : Recette figure dans la vue du maitre');
  check(v['Recette'] && v['Recette'].host === 'Integration et essais',
        'posee sur la barre de sa macro-tache — vu ' + (v['Recette'] && v['Recette'].host));
  await selectionner(pm, 'Recette');
  check(await caseEtat(pm) === null, 'jalon de lot dans le maitre : panneau en lecture seule, pas de case');
  await pm.close();

  // ── 8) Bundle ─────────────────────────────────────────────────────────────────
  console.log('8) Bundle livre');
  const pb = await fx.newApp(ctx, errors, true);
  await scenarioPlanning(pb, 'bundle');
  await pb.close();

  check(errors.length === 0, 'aucune erreur console / page' + (errors.length ? ' — ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(failures ? '\n' + failures + ' echec(s)' : '\nTout est OK');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

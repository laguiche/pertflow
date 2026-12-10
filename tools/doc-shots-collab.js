// Captures d'ecran — travail a plusieurs (v0.30) : jalons partages, planning maitre,
// revue. Le scenario est celui des tests (tools/collab-fixtures.js) : trois lots
// fabriques par l'application, puis synchronises dans un maitre.
//   collab-publier.png        le lot « Mecanique », un jalon publie et son panneau
//   collab-abonner.png        la fenetre « S'abonner » ouverte sur le fichier d'un lot
//   collab-abonne.png         le lot « Integration », ses abonnements en lecture seule
//   collab-synchro.png        premiere synchronisation : trois lots designes
//   collab-maitre.png         le planning maitre : cadres de lots, jalons fusionnes
//   collab-synchro-rev2.png   nouvelle revision d'un lot : differences et impact
//   collab-fenetre.png        fenetre « Jalons partages et lots » : engagements non tenus
//   collab-revue.png          revue pas a pas, dans le planning
//   collab-boucle.png         boucle entre lots : integration refusee
//   collab-lots.png           onglet « Lots »
//   collab-maj.png            compte rendu de mise a jour des abonnements
//   revue-journal.png         v0.32 onglet « Revues » : la revue close et son compte rendu
//   revue-cr.png              v0.32 une diapositive du compte rendu (rendu LibreOffice)
//   revue-appliquer.png       v0.32 un lot applique la revue depuis le fichier du pilote
// Usage : node tools/doc-shots-collab.js — sorties dans docs/images/manuel/.

const fs = require('fs');
const { execFileSync } = require('child_process');
const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

const OUT = path.join(lib.ROOT, 'docs', 'images', 'manuel');
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name) });

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser, ctx } = await lib.launch({ scale: 2, viewport: { width: 1440, height: 900 },
    timezoneId: 'Europe/Paris' });
  const errors = [];
  const lots = await fx.makeLots(ctx, errors);
  const D = lots.dir;
  const select = (page, label, tab) => page.evaluate(({ label, tab }) => {
    const n = pertGraph._nodes.find(x => x.properties.label === label);
    pertCanvas.selectNode(n); pertSelectPanelTab(tab || 'proprietes'); showProperties(n);
  }, { label, tab });

  // ── Cote lot ──
  const a = await fx.newApp(ctx, errors);
  await fx.load(a, lots.meca);
  await select(a, 'Livraison proto');
  await a.evaluate(() => { const b = document.getElementById('properties-body'); b.scrollTop = b.scrollHeight; });
  await shot(a, 'collab-publier.png');

  const c = await fx.newApp(ctx, errors);
  await fx.load(c, lots.integ);
  await fx.collabPick(c, /S'abonner/, lots.meca);
  await c.waitForSelector('#shared-sub-dialog');
  await shot(c, 'collab-abonner.png');
  await c.click('#shared-sub-close');
  await select(c, 'Livraison proto');
  await shot(c, 'collab-abonne.png');

  // ── Maitre ──
  const m = await fx.newApp(ctx, errors);
  await m.evaluate(() => { pertMeta.title = 'Programme X'; document.getElementById('project-title').textContent = 'Programme X'; });
  await fx.sync(m, [lots.meca, lots.elec, lots.integ]);
  await shot(m, 'collab-synchro.png');
  await m.click('#asm-apply');
  await m.waitForSelector('#collab-dialog[style*="flex"]');
  await m.click('#collab-close');
  // Le pilote aligne les lots sur le calendrier (les ordonnees restent celles des lots).
  await m.evaluate(() => {
    pertAutoLayoutTimeOnly();
    // Le jalon d'ancrage tombe a la date de la tache qu'il ancre : le pilote le remonte.
    const t0 = pertGraph._nodes.find(n => n.properties.label === 'T0 Integration');
    if (t0) { t0.pos[1] -= 120; pertCanvas.onNodeMoved(t0); }
    pertZoomToFit(); showProperties(null);
  });
  await m.waitForTimeout(300);
  await shot(m, 'collab-maitre.png');

  const meca2 = await fx.revise(ctx, errors, lots.meca, path.join(D, 'Mecanique_rev2.pert'),
    'Fabrication recalee apres retard fournisseur', () => {
      const g = window.pertGraph;
      const fab = g._nodes.find(n => n.properties.label === 'Fabrication proto');
      const liv = g._nodes.find(n => n.properties.label === 'Livraison proto');
      fab.properties.duration = 9;
      const x = LiteGraph.createNode('pert/activity');
      Object.assign(x.properties, { label: 'Metrologie', duration: 1, group: 'Mecanique', color: '#4A90D9' });
      x.color = '#4A90D9';
      x.pos = [fab.pos[0] + 380, fab.pos[1] + 190];
      g.add(x);
      fab.connect(0, x, 0);
      x.connect(0, liv, freeInputSlot(liv));
    });
  await fx.sync(m, [meca2]);
  await m.evaluate(() => { const d = document.querySelector('#asm-content details'); if (d) d.open = true; });
  await shot(m, 'collab-synchro-rev2.png');
  await m.click('#asm-apply');
  await m.waitForSelector('#collab-dialog[style*="flex"]');
  await shot(m, 'collab-fenetre.png');
  await m.evaluate(() => pertSelectCollabTab('lots'));
  await shot(m, 'collab-lots.png');
  await m.evaluate(() => pertSelectCollabTab('jalons'));
  await m.click('#collab-review-missed');
  await m.waitForTimeout(300);
  await m.evaluate(() => { pertCanvas.ds.changeScale(0.85); pertReviewStep(0); });
  await m.waitForTimeout(300);
  // v0.32 : une decision notee pendant la revue.
  await m.evaluate(() => {
    window.pertSuiviToday = '2026-11-20';
    const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change')); };
    set('review-ref', 'COPIL 12');
    set('review-due', pertSharedRows().find(r => r.label === 'Livraison proto').efISO);
    set('review-text', 'Fabrication allongée de 3 semaines.\nAccord Mécanique / Intégration, sans sous-traitance.');
    pertReviewEdit(pertSharedRows().find(r => r.label === 'Cartes disponibles').uid,
      { decision: 'instruire', text: 'Risque sur l\'approvisionnement des composants : à chiffrer pour le prochain COPIL.' });
    pertReviewEdit(pertSharedRows().find(r => r.label === 'Dossier fige').uid, { text: 'RAS.' });
    document.activeElement.blur();
  });
  await m.waitForTimeout(200);
  await shot(m, 'collab-revue.png');
  await m.click('#review-close');
  // Cloture, onglet Revues, compte rendu.
  await m.evaluate(() => { pertReviewClose(); pertOpenCollabDialog(); pertSelectCollabTab('revues'); });
  await m.waitForTimeout(200);
  await shot(m, 'revue-journal.png');
  await m.click('#collab-close');
  const b64 = await m.evaluate(() => {
    const e = pertMeta.review.journal[0];
    const u8 = pertPptxBuild(pertBuildReviewDeck(Object.assign({ closed: true }, e)));
    let bin = '';
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin);
  });
  const crDir = fs.mkdtempSync(path.join(D, 'cr-'));
  fs.writeFileSync(path.join(crDir, 'cr.pptx'), Buffer.from(b64, 'base64'));
  execFileSync('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', crDir, path.join(crDir, 'cr.pptx')], { stdio: 'ignore' });
  execFileSync('pdftoppm', ['-f', '3', '-l', '3', '-png', '-r', '110', '-singlefile', path.join(crDir, 'cr.pdf'), path.join(crDir, 'p3')]);
  fs.copyFileSync(path.join(crDir, 'p3.png'), path.join(OUT, 'revue-cr.png'));
  const masterFile = await fx.saveAs(m, path.join(D, 'Programme_X.pert'), 'revue COPIL 12');

  // Boucle entre lots
  const pm = await fx.newApp(ctx, errors);
  await fx.load(pm, meca2);
  await fx.subscribe(pm, lots.integ, ["Retour d'essais"]);
  await pm.evaluate(() => {
    const g = window.pertGraph;
    const ret = g._nodes.find(n => n.properties.label === "Retour d'essais");
    const conc = g._nodes.find(n => n.properties.label === 'Conception meca');
    ret.connect(0, conc, freeInputSlot(conc));
  });
  const meca3 = await fx.saveAs(pm, path.join(D, 'Mecanique_rev3.pert'), 'Reprise de conception apres essais');
  await fx.sync(m, [meca3]);
  await shot(m, 'collab-boucle.png');
  await m.click('#asm-cancel');

  // Mise a jour des abonnements, cote lot
  await fx.collabPick(c, /Mettre à jour/, [meca2, lots.elec]);
  await c.waitForSelector('#shared-refresh-dialog');
  await shot(c, 'collab-maj.png');
  await c.click('#shared-refresh-close');

  // v0.32 : le lot applique la revue en une passe.
  await fx.collabPick(c, /Appliquer une revue/, [masterFile]);
  await c.waitForSelector('#review-apply-dialog');
  await shot(c, 'revue-appliquer.png');

  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log('Captures ecrites dans ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });

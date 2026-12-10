// Captures d'ecran pour le manuel — livrables des jalons (v0.29) :
//   panneau-livrables.png    → le jalon et sa liste de livrables dans le panneau
//   synthese-livrables.png   → l'onglet « Livrables » de la synthese
//   parametres-livrables.png → l'onglet « Livrables » des Parametres (seuils)
// Partent du planning de demonstration (test_cases/pert_a_exporter.pert), auquel on
// ajoute des livrables EN MEMOIRE : la fixture sur disque n'est pas modifiee.
// Usage : node tools/doc-shots-livrables.js — sorties dans docs/images/manuel/.

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

const OUT = path.join(lib.ROOT, 'docs', 'images', 'manuel');
const FIXTURE = path.join(lib.EXEMPLES, 'pert_a_exporter.pert');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser, page } = await lib.launch({ scale: 2, viewport: { width: 1440, height: 940 },
    timezoneId: 'Europe/Paris' });
  await lib.openApp(page);
  const data = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  await page.evaluate((d) => { pertApplyProject(d); }, data);

  // Livrables de demonstration : un attendu sur le jalon d'entree, des livrables client
  // et internes sur les jalons de sortie. Une cible serree sur « Jalon sortie 1 » fait
  // apparaitre un retard, pour que la capture montre ce qu'on vient y chercher.
  await page.evaluate(() => {
    const g = window.pertGraph;
    const byLabel = (l) => g._nodes.find(n => n.properties.label === l);
    const ent = byLabel('Jalon entrée');
    if (ent) ent.properties.deliverables = [
      { ref: 'IN-01', name: 'Cahier des charges client', scope: 'CLIENT' }];
    const s1 = byLabel('Jalon sortie 1');
    if (s1) s1.properties.deliverables = [
      { ref: 'LIV-01', name: 'Prototype instrumenté', scope: 'CLIENT' },
      { ref: 'LIV-02', name: 'Rapport d\'essais', scope: 'CLIENT' },
      { ref: 'DOC-04', name: 'Dossier de justification', scope: 'INTERNE' }];
    const s2 = byLabel('Jalon sortie 2');
    if (s2) s2.properties.deliverables = [
      { ref: 'LIV-03', name: 'Plan de maintenance', scope: 'PARTENAIRE' },
      { ref: 'DOC-05', name: 'Retour d\'expérience', scope: 'INTERNE' }];
    // Retard demonstratif sur « Jalon sortie 1 » : cible un mois avant sa fin calculee.
    pertRecalc();
    if (s1 && s1.ef != null) {
      s1.properties.due_mode = 'offset';
      s1.properties.due_offset = Math.floor(s1.ef) - 1;
    }
    g._nodes.forEach(n => n.updateSize && n.updateSize());
    pertRecalc();
    window.__s1 = s1 ? s1.id : null;
  });

  // 1) Panneau du jalon : du libelle au dernier livrable de la liste.
  await page.evaluate(() => {
    const n = window.pertGraph.getNodeById(window.__s1);
    window.pertCanvas.selectNode(n);
    showProperties(n);
    pertSelectPanelTab('proprietes');
  });
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => {
    const panel = document.getElementById('properties-content').getBoundingClientRect();
    // v0.29.1 : le bouton d'ajout est en TETE de la liste → on recadre sous la liste.
    const list = document.querySelector('#properties-content .deliv-list').getBoundingClientRect();
    return { x: Math.round(panel.x), y: Math.round(panel.y), width: Math.round(panel.width),
             height: Math.round(list.bottom + 8 - panel.y) };
  });
  await page.screenshot({ path: path.join(OUT, 'panneau-livrables.png'), clip });
  console.log('  ✓ panneau-livrables.png');

  // 2) Onglet « Livrables » de la synthese.
  await page.evaluate(() => { pertOpenSynthesisDialog(); pertSelectSynthTab('livrables'); });
  await page.waitForTimeout(300);
  await page.locator('.synthesis-dialog-box').screenshot({ path: path.join(OUT, 'synthese-livrables.png') });
  console.log('  ✓ synthese-livrables.png');
  await page.evaluate(() => pertCloseSynthesisDialog());

  // 3) Parametres > Livrables.
  await page.evaluate(() => openSettings());
  await page.click('.settings-tab[data-tab="livrables"]');
  await page.waitForTimeout(200);
  await page.locator('#settings-box').screenshot({ path: path.join(OUT, 'parametres-livrables.png') });
  console.log('  ✓ parametres-livrables.png');
  await page.click('#settings-cancel');

  await browser.close();
  console.log('\nCaptures v0.29 generees dans docs/images/manuel/');
})().catch(e => { console.error('ECHEC :', e.message); process.exit(1); });

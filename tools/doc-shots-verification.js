// Captures pour le MANUEL — « Vérifier le planning » (v0.34) :
//   verifier-panneau.png  — un nœud « Non calculé » : le panneau dit pourquoi et mène
//                           à la vérification ; la barre d'état en erreur, en dessous
//   verifier-fenetre.png  — la fenêtre : une boucle désignée avec ses ciseaux, un lien
//                           non dessiné, une durée illisible, et le bilan en tête
//
// Le planning de démonstration reproduit le cas qui a motivé la fonctionnalité : une
// dépendance saisie à l'envers ferme une boucle, et TOUT le planning devient muet.
//
// Usage : node tools/doc-shots-verification.js — sortie dans docs/images/manuel/.

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

const OUT = path.join(lib.ROOT, 'docs', 'images', 'manuel');

function projet() {
  const g = window.pertGraph; g.clear();
  window.pertMeta.title = 'Nouveau produit';
  window.pertMeta.t0 = '2026-01-05';
  window.pertMeta.unit = 'j';
  window.pertMeta.groups = { 'Études': '#4A90D9', 'Achats': '#F5A623', 'Essais': '#7E57C2' };
  const link = (s, d) => s.connect(0, d, d.inputs.length - 1);
  const act = (label, dur, groupe, x, y) => {
    const n = LiteGraph.createNode('pert/activity');
    n.properties.label = label; n.properties.duration = dur;
    n.properties.group = groupe; n.properties.color = window.pertMeta.groups[groupe];
    n.color = n.properties.color;
    n.updateSize(); g.add(n); n.pos = [x, y];
    return n;
  };
  const spec   = act('Spécification', 3, 'Études', 40, 160);
  const concep = act('Conception détaillée', 4, 'Études', 420, 160);
  const achat  = act('Achat des composants', 5, 'Achats', 800, 160);
  const proto  = act('Montage du prototype', 3, 'Essais', 800, 420);
  const essais = act('Essais de qualification', 4, 'Essais', 1180, 420);
  const notice = act('Rédaction de la notice', '', 'Études', 420, 420);
  const fin = LiteGraph.createNode('pert/milestone');
  fin.properties.label = 'Mise sur le marché'; fin.updateSize(); g.add(fin); fin.pos = [1560, 420];
  link(spec, concep); link(concep, achat); link(achat, proto); link(proto, essais);
  link(essais, fin); link(concep, notice);
  // La faute : « les essais doivent précéder la conception » saisi à l'envers.
  link(essais, concep);
  // Un lien que le moteur compte mais que l'écran ne dessine pas (fichier abîmé).
  const L = new LiteGraph.LLink(++g.last_link_id, 'pert_flow', notice.id, 0, fin.id, 0);
  g.links[L.id] = L;
  pertRecalc();
  return concep.id;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser, page } = await lib.launch({ scale: 2, viewport: { width: 1500, height: 1000 } });
  await lib.openApp(page);
  const id = await page.evaluate(projet);
  await page.click('#btn-fit');
  await page.waitForTimeout(400);

  // 1) Un nœud sélectionné : panneau « Non calculé : boucle », barre d'état en erreur.
  //    Pleine page : les deux indices (panneau, barre d'état) et le planning muet
  //    se lisent ensemble.
  await page.evaluate((nid) => {
    const n = window.pertGraph.getNodeById(nid);
    window.pertCanvas.selectNode(n); showProperties(n);
    document.querySelector('#properties-tabs .prop-tab[data-tab="synthese"]').click();
  }, id);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'verifier-panneau.png') });
  console.log('  ✓ verifier-panneau.png');

  // 2) La fenêtre, ouverte par le vrai chemin (Synthèse ▾ → Vérifier le planning).
  await lib.openSynthesisMenu(page, 'verifier');
  await page.waitForTimeout(300);
  const box = await page.$('#verify-dialog .dialog');
  await box.screenshot({ path: path.join(OUT, 'verifier-fenetre.png') });
  console.log('  ✓ verifier-fenetre.png');

  await browser.close();
})();

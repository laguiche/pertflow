// Captures d'ecran — vue strategique (v0.31). Scenario des tests (collab-fixtures.js) :
// trois lots synchronises dans un maitre, le lot Mecanique en revision 2 (fabrication
// allongee → « Livraison proto » non tenu).
//   strategie-fenetre.png     niveau 2, mode pilote : couloirs, barres, jalons partages
//   strategie-lot.png         niveau 3 : detail du lot Mecanique et ses interfaces
//   strategie-diffusion.png   niveau 2, mode diffusion : jalons sur leurs engagements
//   strategie-retouches.png   panneau des retouches (une barre renommee)
// Usage : node tools/doc-shots-strategie.js — sorties dans docs/images/manuel/.

const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

const OUT = path.join(lib.ROOT, 'docs', 'images', 'manuel');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { browser, ctx } = await lib.launch({ scale: 2, viewport: { width: 1440, height: 900 }, timezoneId: 'Europe/Paris' });
  const errors = [];
  const lots = await fx.makeLots(ctx, errors);
  const meca2 = await fx.revise(ctx, errors, lots.meca, path.join(lots.dir, 'Mecanique_rev2.pert'), 'Fabrication allongee', () => {
    window.pertGraph._nodes.find(n => n.properties.label === 'Fabrication proto').properties.duration = 9;
  });
  const m = await fx.newApp(ctx, errors);
  await m.evaluate(() => { pertMeta.title = 'Programme X'; document.getElementById('project-title').textContent = 'Programme X'; });
  await fx.sync(m, [meca2, lots.elec, lots.integ]);
  await m.click('#asm-apply');
  await m.waitForSelector('#collab-dialog[style*="flex"]');
  await m.click('#collab-close');
  await m.evaluate(() => { pertAutoLayoutTimeOnly(); pertZoomToFit(); });

  const box = () => m.locator('#strategy-dialog .dialog');
  await lib.openSynthesisMenu(m, 'strategie');
  await m.waitForTimeout(200);
  await box().screenshot({ path: path.join(OUT, 'strategie-fenetre.png') });
  await m.selectOption('#strategy-level', '3');
  await m.waitForTimeout(150);
  await box().screenshot({ path: path.join(OUT, 'strategie-lot.png') });
  await m.selectOption('#strategy-level', '2');
  await m.selectOption('#strategy-mode', 'diffusion');
  await m.waitForTimeout(150);
  await m.locator('#strategy-view').screenshot({ path: path.join(OUT, 'strategie-diffusion.png') });
  await m.selectOption('#strategy-mode', 'pilote');
  await m.evaluate(() => {
    const key = pertStratModel({ level: 2 }).bars.find(b => b.label === 'Prototype').key;
    pertStratEdit(r => { r.bars = { [key]: 'Prototype mecanique' }; });
    pertRenderStrategy();
  });
  await m.click('#strategy-retouch-toggle');
  await m.waitForTimeout(150);
  await box().screenshot({ path: path.join(OUT, 'strategie-retouches.png') });

  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  await browser.close();
  console.log('Captures ecrites dans ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });

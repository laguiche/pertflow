// Test cible : trois correctifs d'ergonomie de la v0.29.1.
//
// Ce qui est protege ici, et pourquoi :
//   1) un nœud CREE est aussitot SELECTIONNE et ouvert sur l'onglet Proprietes — quel
//      que soit le chemin : menu « Insérer ▾ », clic droit sur le fond, « Dupliquer »,
//      collage d'un nœud seul. On cree un nœud pour le remplir : recliquer dessus etait
//      un geste perdu a chaque creation, et le panneau restait sur l'ancien nœud ;
//   2) la cible d'un jalon NEUF se saisit par defaut en « T0 + X » (strategie globale),
//      SANS changer le sens des fichiers existants : un .pert anterieur a la v0.16 n'a
//      pas de due_mode et ne porte qu'une date — il doit rester une cible en DATE
//      (test_6.pert, temoin de retro-compatibilite, est ouvert tel quel) ;
//   3) le fichier telecharge a la sauvegarde porte la revision en suffixe
//      (« Titre_rev2.pert ») et la numerotation ne s'empile pas (_rev2, jamais _rev1_rev2).
// Usage : node tools/smoke-creation-cible-sauvegarde.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('./lib');

const OLD_FILE = path.join(lib.EXEMPLES, 'test_6.pert');   // jalons sans due_mode

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

(async () => {
  const DL = fs.mkdtempSync(path.join(os.tmpdir(), 'pertflow-v0291-'));
  const { browser, page } = await lib.launch({ timezoneId: 'Europe/Paris' });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await lib.openApp(page);
  await page.evaluate(() => {
    window.pertMeta.t0 = '2026-01-05'; window.pertMeta.unit = 'j'; window.pertMeta.title = 'Essai livrables';
  });

  // Etat du panneau et de la selection, lu tel que l'utilisateur le voit.
  const etat = () => page.evaluate(() => {
    const sel = Object.values(window.pertCanvas.selected_nodes || {});
    const tab = document.querySelector('#properties-tabs .prop-tab.active');
    const panel = document.querySelector('#properties-panel, #properties-content');
    const input = document.querySelector('#properties-content input[type="text"], #properties-content textarea');
    return { sel: sel.map(n => n.id), tab: tab && tab.dataset.tab, panelValue: input ? input.value : null,
             n: window.pertGraph._nodes.length, last: window.pertGraph._nodes[window.pertGraph._nodes.length - 1].id };
  });
  // Place le panneau sur l'onglet Synthese et la selection ailleurs : un correctif qui se
  // contenterait de « ne rien changer » ne passerait pas.
  const brouiller = (otherId) => page.evaluate((id) => {
    const o = window.pertGraph.getNodeById(id);
    window.pertCanvas.selectNode(o); showProperties(o); pertSelectPanelTab('synthese');
  }, otherId);

  // ── 1) Selection a la creation ───────────────────────────────────────────────
  console.log('1) Un nœud cree est selectionne et ouvert');
  await lib.insererNoeud(page, 'activite');
  let e = await etat();
  check(e.sel.length === 1 && e.sel[0] === e.last, 'Insérer ▾ › Activité : la tache creee est selectionnee');
  check(e.tab === 'proprietes', 'Insérer : panneau sur l\'onglet Propriétés');
  const firstId = e.last;

  await brouiller(firstId);
  await lib.insererNoeud(page, 'jalon');
  e = await etat();
  check(e.sel.length === 1 && e.sel[0] === e.last && e.last !== firstId, 'Insérer ▾ › Jalon : le jalon cree est selectionne');
  check(e.tab === 'proprietes', 'Insérer : retour sur Propriétés meme si Synthèse etait affiche');
  const jalonId = e.last;

  await brouiller(firstId);
  const nAvant = (await etat()).n;
  await page.evaluate(() => {
    const opt = window.pertCanvas.getMenuOptions().find(o => o && /Ajouter un Label/.test(o.content));
    opt.callback();
  });
  e = await etat();
  check(e.n === nAvant + 1 && e.sel.length === 1 && e.sel[0] === e.last, 'clic droit › Ajouter un Label : le label cree est selectionne');
  check(e.tab === 'proprietes', 'clic droit : panneau sur Propriétés');

  await brouiller(firstId);
  await page.evaluate((id) => {
    const n = window.pertGraph.getNodeById(id);
    window.pertCanvas.getNodeMenuOptions(n).find(o => o && /Dupliquer/.test(o.content)).callback();
  }, jalonId);
  e = await etat();
  check(e.sel.length === 1 && e.sel[0] === e.last && e.last !== jalonId, 'Dupliquer : la COPIE est selectionnee, pas l\'original');
  check(e.tab === 'proprietes', 'Dupliquer : panneau sur Propriétés');
  const panelLabel = await page.evaluate(() => {
    const i = document.querySelector('#properties-content input');
    return i ? i.value : null;
  });
  check(panelLabel === 'Jalon', 'Dupliquer : le panneau montre la copie (libellé « Jalon »)');

  // Collage d'un nœud seul, par le clavier, canvas au focus (chemin LiteGraph).
  await page.evaluate((id) => {
    const n = window.pertGraph.getNodeById(id);
    window.pertCanvas.selectNode(n); showProperties(n);
  }, firstId);
  await page.click('#pertCanvas', { position: { x: 600, y: 400 } });
  await page.evaluate((id) => { const n = window.pertGraph.getNodeById(id); window.pertCanvas.selectNode(n); }, firstId);
  await page.keyboard.press('Control+c');
  await page.evaluate(() => pertSelectPanelTab('synthese'));
  const nPaste = (await etat()).n;
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(150);
  e = await etat();
  check(e.n === nPaste + 1, 'Ctrl+V colle UNE copie');
  check(e.sel.length === 1 && e.sel[0] === e.last && e.last !== firstId, 'Ctrl+V : la copie collee est selectionnee');
  check(e.tab === 'proprietes', 'Ctrl+V : panneau ouvert sur la copie (onglet Propriétés)');

  // ── 2) Cible en T0+X par defaut ──────────────────────────────────────────────
  console.log('2) Cible d\'un jalon neuf en « T0 + X » par defaut');
  await lib.insererNoeud(page, 'jalon');
  const modeSel = await page.evaluate(() => {
    const s = Array.from(document.querySelectorAll('#properties-content select'))
      .find(x => Array.from(x.options).some(o => o.value === 'offset'));
    return s ? s.value : null;
  });
  check(modeSel === 'offset', 'le selecteur de cible d\'un jalon neuf est sur « T0 + X »');
  const champ = page.locator('#properties-content input[type="number"]').first();
  await champ.fill('10');
  await champ.dispatchEvent('change');
  await champ.dispatchEvent('input');
  const cible = await page.evaluate(() => {
    const n = Object.values(window.pertCanvas.selected_nodes)[0];
    return { mode: n.properties.due_mode, off: pertMilestoneDueOffset(n), label: pertMilestoneDueLabel(n) };
  });
  check(cible.mode === 'offset', 'saisir un decalage fixe explicitement due_mode = "offset"');
  check(cible.off === 10 && /^T0\+10/.test(cible.label), 'cible lue T0+10 (' + cible.label + ')');
  // Un jalon neuf a qui l'on donne une DATE par programme (import, outil) la garde.
  const parDate = await page.evaluate(() => {
    const n = LiteGraph.createNode('pert/milestone');
    n.properties.due_date = '2026-03-02';
    return { mode: pertMilestoneDueMode(n), has: pertMilestoneHasDue(n), off: pertMilestoneDueOffset(n) };
  });
  check(parDate.mode === 'date' && parDate.has && parDate.off != null, 'jalon sans mode portant une date → cible en date');

  // Ancien fichier : jalons sans due_mode, cibles en date.
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btn-open')]);
  await fc.setFiles(OLD_FILE);
  await page.waitForTimeout(400);
  const old = await page.evaluate(() => window.pertGraph._nodes
    .filter(n => n.type === 'pert/milestone')
    .map(n => ({ l: n.properties.label, d: n.properties.due_date, mode: pertMilestoneDueMode(n), has: pertMilestoneHasDue(n),
                 lab: pertMilestoneDueLabel(n) })));
  const dated = old.filter(o => o.d);
  check(dated.length === 3 && dated.every(o => o.mode === 'date' && o.has && !/^T0/.test(o.lab)),
        'test_6.pert : ses 3 cibles restent des DATES (' + dated.map(o => o.lab).join(', ') + ')');
  check(old.filter(o => !o.d).every(o => !o.has), 'test_6.pert : le jalon sans cible reste sans cible');

  // ── 3) Revision en suffixe du fichier sauvegarde ────────────────────────────
  console.log('3) Nom du fichier sauvegarde');
  const save = async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => pertSaveProject())]);
    const out = path.join(DL, dl.suggestedFilename());
    await dl.saveAs(out);
    return { name: dl.suggestedFilename(), data: JSON.parse(fs.readFileSync(out, 'utf8')) };
  };
  await page.evaluate(() => { window.pertMeta.title = 'Projet Alpha'; });
  const s1 = await save();
  check(s1.name === 'Projet_Alpha_rev1.pert', 'premiere sauvegarde : ' + s1.name);
  const s2 = await save();
  check(s2.name === 'Projet_Alpha_rev2.pert' && s2.data.meta.revision === 2, 'deuxieme : ' + s2.name + ' (revision 2 dans le fichier)');
  check(s2.data.meta.title === 'Projet Alpha', 'le titre du projet n\'absorbe pas le suffixe');
  // Rouvrir le fichier _rev2 puis resauvegarder : _rev3, pas _rev2_rev3.
  const [fc2] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btn-open')]);
  await fc2.setFiles(path.join(DL, s2.name));
  await page.waitForTimeout(400);
  const s3 = await save();
  check(s3.name === 'Projet_Alpha_rev3.pert', 'rouvert puis resauvegarde : ' + s3.name);

  check(errors.length === 0, 'aucune erreur console' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  if (failures) { console.error('\nÉCHEC smoke-creation-cible-sauvegarde : ' + failures + ' controle(s)'); process.exit(1); }
  console.log('\nOK smoke-creation-cible-sauvegarde : selection a la creation, cible T0+X par defaut, revision dans le nom');
})().catch(err => { console.error('ECHEC :', err.message); process.exit(1); });

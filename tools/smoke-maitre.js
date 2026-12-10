// Test cible : planning MAITRE — synchronisation des lots (v0.30, src/assembly.js et
// src/assembly_ui.js).
//
// Ce qui est protege ici, et pourquoi :
//   - designer des fichiers n'ecrit RIEN : l'impact est calcule hors ecran, et annuler
//     laisse le planning strictement inchange ;
//   - les jalons partages sont FUSIONNES par uid : un seul nœud, qui reunit les liens du
//     lot qui le produit et de ceux qui l'attendent — sans aucun lien trace a la main ;
//   - un lot dont le T0 differe de celui du maitre garde ses dates (jalon d'ancrage) ;
//   - une nouvelle revision d'un lot met a jour son contenu SANS deplacer les nœuds que
//     le pilote a agences ; un nœud nouveau se pose pres de son voisin ;
//   - le contenu d'un lot ne se modifie pas dans le maitre : suppression, modification
//     de propriete et lien vers l'interieur d'un lot sont retablis par la garde, alors
//     que deplacer, relier un jalon partage a ses propres nœuds et dupliquer restent
//     permis ;
//   - les fichiers qui ne conviennent pas sont refuses AVEC LEUR RAISON (revision
//     anterieure, identite dupliquee, unite differente, planning maitre, jamais
//     sauvegarde) ;
//   - une BOUCLE ENTRE LOTS est detectee avant l'integration, qui est alors impossible ;
//   - la revue : engagements non tenus, chaine qui fixe leur date, parcours pas a pas ;
//   - annuler rend aussi la liste des lots ; le fichier du maitre se recharge a
//     l'identique ; un maitre retouche hors synchronisation est signale ;
//   - le BUNDLE livre sait synchroniser (le module y est inline).
// Usage : node tools/smoke-maitre.js

const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

// Etat du maitre lu dans la page, indexe par libelle.
const stateOf = (page) => page.evaluate(() => {
  const g = window.pertGraph, out = { nodes: {}, links: [], meta: null };
  const byId = {};
  g._nodes.forEach(n => {
    byId[n.id] = n;
    out.nodes[n.properties.label || n.properties.text] = {
      id: n.id, uid: n.properties.uid, lot: n.properties.lot || '', type: n.type,
      es: n.es, ef: n.ef, missed: !!n.target_missed, shared: !!n.properties.shared,
      pos: [Math.round(n.pos[0]), Math.round(n.pos[1])], duration: n.properties.duration,
      efDate: n.ef == null ? '' : pertIsoLocal(pertOffsetToDate(n.ef)),
    };
  });
  Object.values(g.links).forEach(l => {
    if (!l) return;
    out.links.push((byId[l.origin_id].properties.label) + '>' + (byId[l.target_id].properties.label));
  });
  out.links.sort();
  const a = window.pertMeta.assembly;
  out.meta = { t0: window.pertMeta.t0, unit: window.pertMeta.unit, lot_id: window.pertMeta.lot_id,
    lots: a ? a.lots.map(l => ({ title: l.title, revision: l.revision, id: l.lot_id })) : [] };
  out.count = g._nodes.length;
  return out;
});

const tick = (page) => page.waitForTimeout(120);

(async () => {
  const { browser, ctx } = await lib.launch();
  const errors = [];
  const lots = await fx.makeLots(ctx, errors);
  const D = lots.dir;

  // Revisions suivantes, fabriquees par l'application.
  //  Mecanique rev2 : la fabrication s'allonge (6 → 9) et une tache s'intercale.
  const meca2 = await fx.revise(ctx, errors, lots.meca, path.join(D, 'Mecanique_rev2.pert'),
    'Fabrication recalee', () => {
      const g = window.pertGraph;
      const fab = g._nodes.find(n => n.properties.label === 'Fabrication proto');
      const liv = g._nodes.find(n => n.properties.label === 'Livraison proto');
      fab.properties.duration = 9;
      const m = LiteGraph.createNode('pert/activity');
      Object.assign(m.properties, { label: 'Metrologie', duration: 1 });
      m.pos = [fab.pos[0] + 60, fab.pos[1] + 150];
      g.add(m);
      fab.connect(0, m, 0);
      m.connect(0, liv, freeInputSlot(liv));
    });
  //  Mecanique rev3 : s'abonne a « Retour d'essais » (Integration) et en fait dependre sa
  //  conception — chaque lot reste sain seul, mais l'ensemble boucle.
  const pm = await fx.newApp(ctx, errors);
  await fx.load(pm, meca2);
  await fx.subscribe(pm, lots.integ, ["Retour d'essais"]);
  await pm.evaluate(() => {
    const g = window.pertGraph;
    const ret = g._nodes.find(n => n.properties.label === "Retour d'essais");
    const conc = g._nodes.find(n => n.properties.label === 'Conception meca');
    ret.connect(0, conc, freeInputSlot(conc));
  });
  const meca3 = await fx.saveAs(pm, path.join(D, 'Mecanique_rev3.pert'), 'Boucle');
  await pm.close();
  //  Electronique rev2 : l'engagement « Cartes disponibles » recule ; Integration, non
  //  mis a jour, planifie encore sur l'ancienne date.
  const elec2 = await fx.revise(ctx, errors, lots.elec, path.join(D, 'Electronique_rev2.pert'),
    'Engagement renegocie', () => {
      const j = window.pertGraph._nodes.find(n => n.properties.label === 'Cartes disponibles');
      j.properties.due_date = '2026-04-06';
    });

  const page = await fx.newApp(ctx, errors);
  await page.evaluate(() => { window.pertMeta.title = 'Programme X'; });

  // ── 1) Designer des fichiers n'ecrit rien ────────────────────────────────────
  console.log('1) Fenetre de synchronisation : rien n\'est applique avant validation');
  const snap0 = await page.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  await fx.sync(page, [lots.meca, lots.elec, lots.integ]);
  const dlg1 = await page.evaluate(() => ({
    cards: Array.from(document.querySelectorAll('#asm-content .asm-lot')).map(c => ({
      title: c.querySelector('.asm-lot-title').textContent,
      status: c.querySelector('.asm-lot-status').textContent,
      checked: c.querySelector('input').checked })),
    apply: document.getElementById('asm-apply').textContent,
    disabled: document.getElementById('asm-apply').disabled,
    impact: document.getElementById('asm-impact').innerText,
  }));
  check(dlg1.cards.length === 3 && dlg1.cards.every(c => c.status === 'nouveau lot' && c.checked),
        'trois fichiers, trois nouveaux lots, coches d\'office');
  check(/Intégrer 3 lot/.test(dlg1.apply) && !dlg1.disabled, 'bouton « Intégrer 3 lot(s) » actif');
  check(/Livraison proto/.test(dlg1.impact) && /Cartes disponibles/.test(dlg1.impact)
        && /Dossier fige/.test(dlg1.impact), 'l\'impact liste les jalons partages');
  const snap1 = await page.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  check(snap0 === snap1, 'fenetre ouverte : planning et metadonnees strictement inchanges');
  await page.click('#asm-cancel');
  const snap2 = await page.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  check(snap0 === snap2 && !(await page.$('#asm-dialog')), 'Annuler ferme sans rien modifier');

  // ── 2) Premiere synchronisation ──────────────────────────────────────────────
  console.log('2) Premiere synchronisation : fusion des jalons partages par uid');
  await fx.sync(page, [lots.meca, lots.elec, lots.integ]);
  await page.click('#asm-apply');
  await page.waitForSelector('#collab-dialog[style*="flex"]');
  await page.click('#collab-close');
  let s = await stateOf(page);
  check(s.meta.lots.length === 3 && s.meta.lots.every(l => l.revision === 1),
        'meta.assembly : trois lots en revision 1');
  check(s.meta.unit === 'sem' && s.meta.t0 === '2026-01-05' && /^p-/.test(s.meta.lot_id),
        'maitre vide : adopte l\'unite des lots, leur T0 le plus precoce, et recoit une identite');
  const labels = Object.keys(s.nodes);
  const nbOf = (l) => labels.filter(x => x === l).length;
  const total = await page.evaluate(() => pertGraph._nodes.filter(n => n.properties.label === 'Livraison proto').length);
  check(total === 1 && nbOf('Cartes disponibles') === 1 && nbOf('Dossier fige') === 1,
        'chaque jalon partage n\'existe qu\'UNE fois (publie + copies fusionnes)');
  check(s.links.includes('Fabrication proto>Livraison proto') && s.links.includes('Livraison proto>Integration')
        && s.links.includes('Dossier fige>Routage carte') && s.links.includes('Cartes disponibles>Integration'),
        'le nœud fusionne reunit les liens du producteur ET des abonnes');
  // 4 + 6 semaines depuis le 05/01 ; l'engagement est au 23/03 → tenu.
  check(s.nodes['Livraison proto'].ef === 10 && s.nodes['Livraison proto'].efDate === '2026-03-16'
        && !s.nodes['Livraison proto'].missed, 'Livraison proto : prevue le 16/03 (4 + 6 sem), engagement tenu');
  // Integration attend max(Livraison 10, Cartes 11, Preparation banc 4+3) = 11.
  check(s.nodes['Cartes disponibles'].ef === 11 && s.nodes['Integration'].es === 11,
        'Integration demarre sur la date PREVUE des jalons (11 sem), pas sur l\'engagement');
  check(s.nodes['T0 Integration'] && s.nodes['T0 Integration'].efDate === '2026-02-02'
        && s.links.includes('T0 Integration>Preparation banc') && s.nodes['Preparation banc'].es === 4,
        'lot au T0 different : jalon d\'ancrage au 02/02, sa racine ne part pas au T0 du maitre');
  check(!s.nodes['T0 Mecanique'] && !s.nodes['T0 Electronique'], 'pas d\'ancrage pour un lot au T0 du maitre');
  check(s.nodes['Conception meca'].lot && s.nodes['Livraison proto'].lot === s.nodes['Conception meca'].lot
        && s.nodes['Integration'].lot !== s.nodes['Conception meca'].lot, 'chaque nœud porte la marque de son lot');
  const overlap = await page.evaluate(() => {
    const box = {};
    pertGraph._nodes.forEach(n => {
      const id = n.properties.lot; if (!id || n.properties.shared) return;
      const b = box[id] || (box[id] = [Infinity, -Infinity]);
      b[0] = Math.min(b[0], n.pos[1]); b[1] = Math.max(b[1], n.pos[1] + n.size[1]);
    });
    const v = Object.values(box).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < v.length; i++) if (v[i][0] < v[i - 1][1]) return true;
    return false;
  });
  check(!overlap, 'les lots arrivent en blocs empiles, sans se recouvrir');

  // ── 3) La garde ──────────────────────────────────────────────────────────────
  console.log('3) Le contenu d\'un lot ne se modifie que dans son fichier');
  // 3a — suppression
  await page.evaluate(() => {
    pertGraph.remove(pertGraph._nodes.find(n => n.properties.label === 'Fabrication proto'));
  });
  await tick(page);
  let g = await stateOf(page);
  check(!!g.nodes['Fabrication proto'] && g.nodes['Fabrication proto'].uid === s.nodes['Fabrication proto'].uid
        && g.links.includes('Fabrication proto>Livraison proto') && g.links.includes('Conception meca>Fabrication proto'),
        'tache de lot supprimee → retablie, avec son uid et ses liens');
  check(g.nodes['Livraison proto'].ef === 10, 'et le calcul est retabli');
  // 3b — propriete
  await page.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Schemas');
    n.properties.duration = 50; pertRecalc(); pertHistoryMark();
  });
  await tick(page);
  g = await stateOf(page);
  check(g.nodes['Schemas'].duration === 5, 'duree d\'une tache de lot modifiee → retablie');
  // 3c — lien du pilote vers l'INTERIEUR d'un lot
  await page.evaluate(() => {
    const p = LiteGraph.createNode('pert/activity');
    p.properties.label = 'Tache pilote';
    p.pos = [40, -160];
    pertGraph.add(p);
    const inside = pertGraph._nodes.find(x => x.properties.label === 'Routage carte');
    p.connect(0, inside, freeInputSlot(inside));
  });
  await tick(page);
  g = await stateOf(page);
  check(!!g.nodes['Tache pilote'] && !g.links.includes('Tache pilote>Routage carte'),
        'lien du pilote vers l\'interieur d\'un lot → retire (son nœud, lui, reste)');
  // 3d — ce qui reste permis
  await page.evaluate(() => {
    const p = pertGraph._nodes.find(x => x.properties.label === 'Tache pilote');
    const j = pertGraph._nodes.find(x => x.properties.label === 'Livraison proto');
    j.connect(0, p, freeInputSlot(p));                    // jalon partage → nœud du pilote
    const m = pertGraph._nodes.find(x => x.properties.label === 'Essais systeme');
    m.pos = [1500, 900]; pertCanvas.onNodeMoved(m);       // deplacement
  });
  await tick(page);
  g = await stateOf(page);
  check(g.links.includes('Livraison proto>Tache pilote'), 'relier un jalon partage a un nœud du pilote : permis');
  check(g.nodes['Essais systeme'].pos[0] === 1500 && g.nodes['Essais systeme'].pos[1] === 900,
        'deplacer un nœud de lot : permis (la position appartient au pilote)');
  await page.evaluate(() => {
    const m = pertGraph._nodes.find(x => x.properties.label === 'Essais systeme');
    const c = m.clone(); c.pos = [1500, 1100]; pertGraph.add(c); pertEnsureUids(); pertRecalc();
  });
  await tick(page);
  const clones = await page.evaluate(() => pertGraph._nodes
    .filter(n => n.properties.label === 'Essais systeme').map(n => ({ lot: n.properties.lot || '', uid: n.properties.uid })));
  check(clones.length === 2 && clones.filter(c => !c.lot).length === 1 && clones[0].uid !== clones[1].uid,
        'dupliquer un nœud de lot : la copie est un nœud du pilote (ni marque de lot, ni meme uid)');
  await page.evaluate(() => {
    pertGraph.remove(pertGraph._nodes.find(n => n.properties.label === 'Essais systeme' && !n.properties.lot));
  });
  await tick(page);
  // 3e — panneau en lecture seule
  const panel = await page.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Conception meca');
    pertCanvas.selectNode(n); pertSelectPanelTab('proprietes'); showProperties(n);
    return { locked: !!document.getElementById('collab-locked'),
             inputs: document.querySelectorAll('#properties-content input, #properties-content select, #properties-content textarea').length,
             del: !!document.getElementById('btn-delete-node'),
             text: document.getElementById('properties-content').innerText };
  });
  check(panel.locked && panel.inputs === 0 && !panel.del && /Mecanique/.test(panel.text),
        'panneau d\'un nœud de lot : lecture seule, nomme le lot, pas de bouton Supprimer');

  // ── 4) Nouvelle revision d'un lot ────────────────────────────────────────────
  console.log('4) Resynchronisation : contenu mis a jour, agencement du pilote conserve');
  await page.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Conception meca');
    n.pos = [-700, -400]; pertCanvas.onNodeMoved(n);
  });
  await tick(page);
  const before4 = await stateOf(page);
  await fx.sync(page, [meca2]);
  const dlg4 = await page.evaluate(() => ({
    title: document.querySelector('#asm-content .asm-lot-title').textContent,
    status: document.querySelector('#asm-content .asm-lot-status').textContent,
    diff: document.querySelector('#asm-content .asm-lot-diff').textContent,
    details: document.querySelector('#asm-content .asm-details').textContent,
    impact: document.getElementById('asm-impact').innerText,
  }));
  check(/rév\. 1 → 2/.test(dlg4.title) && dlg4.status === 'mise à jour', 'le lot est reconnu : rev. 1 → 2');
  check(/\+1 nœud/.test(dlg4.diff) && /1 modifié/.test(dlg4.diff) && /Metrologie/.test(dlg4.details)
        && /durée 6 → 9/.test(dlg4.details), 'differences : une tache ajoutee, une duree 6 → 9');
  check(/Livraison proto[^\n]*DEVIENT non tenu/.test(dlg4.impact) && /0 → 2/.test(dlg4.impact),
        'impact annonce AVANT validation : deux engagements deviennent non tenus (0 → 2)');
  await page.click('#asm-apply');
  await page.waitForSelector('#collab-dialog[style*="flex"]');
  s = await stateOf(page);
  check(s.meta.lots.find(l => l.title === 'Mecanique').revision === 2, 'le maitre porte la revision 2');
  check(s.nodes['Conception meca'].pos[0] === -700 && s.nodes['Conception meca'].pos[1] === -400
        && s.nodes['Essais systeme'].pos[0] === 1500, 'les nœuds agences par le pilote n\'ont pas bouge');
  const fab = s.nodes['Fabrication proto'], met = s.nodes['Metrologie'];
  check(!!met && Math.abs(met.pos[0] - (fab.pos[0] + 60)) <= 2 && Math.abs(met.pos[1] - (fab.pos[1] + 150)) <= 2,
        'la tache nouvelle est posee pres de sa voisine, avec l\'ecart qu\'elles ont dans le lot');
  check(s.nodes['Fabrication proto'].duration === 9 && s.nodes['Livraison proto'].ef === 14
        && s.nodes['Livraison proto'].missed, 'Livraison proto : 4 + 9 + 1 = 14 sem > engagement (11 sem) → non tenu');
  check(s.links.includes('Livraison proto>Tache pilote') && !!s.nodes['Tache pilote'],
        'les nœuds et les liens du pilote ont traverse la synchronisation');
  check(s.nodes['Fabrication proto'].id === before4.nodes['Fabrication proto'].id,
        'un nœud deja connu est mis a jour EN PLACE (meme nœud, pas un remplacement)');

  // ── 5) La revue ──────────────────────────────────────────────────────────────
  console.log('5) Revue des jalons partages');
  const collab = await page.evaluate(() => ({
    badge: (document.querySelector('#collab-tabs .synth-tab-badge') || {}).textContent,
    missed: document.getElementById('collab-missed').innerText,
    all: document.querySelectorAll('#collab-all tbody tr').length,
    tabs: Array.from(document.querySelectorAll('#collab-tabs .synth-tab')).map(t => t.dataset.tab),
    // Type du jalon : colonne « Type » des deux tableaux, pastille sur Livraison proto (COTD).
    typeHead: Array.from(document.querySelectorAll('#collab-all thead th')).map(t => t.textContent).indexOf('Type'),
    typeLiv: Array.from(document.querySelectorAll('#collab-all tbody tr')).map(tr => {
      const h = Array.from(document.querySelectorAll('#collab-all thead th')).map(t => t.textContent).indexOf('Type');
      return tr.cells[0].textContent + '=' + (tr.cells[h].querySelector('.synth-tag') ? tr.cells[h].textContent : '-');
    }),
    typeMissed: /COTD/.test(document.getElementById('collab-missed').innerText),
  }));
  check(collab.typeHead !== -1 && collab.typeLiv.includes('Livraison proto=COTD')
        && collab.typeLiv.includes('Dossier fige=-') && collab.typeMissed,
        'fenetre : colonne Type, pastille COTD sur Livraison proto (et dans les non tenus), rien sur un jalon sans type — vu ' + JSON.stringify(collab.typeLiv));
  check(collab.badge === '2' && /Livraison proto/.test(collab.missed) && /retard 3 sem/.test(collab.missed)
        && /Retour d'essais/.test(collab.missed),
        'fenetre : 2 engagements non tenus, dont « Livraison proto », retard 3 sem');
  check(/Metrologie/.test(collab.missed) && /Fabrication proto/.test(collab.missed),
        'la ligne remonte la chaine qui fixe la date (Metrologie ← Fabrication proto…)');
  check(/\+4 sem/.test(collab.missed), 'glissement depuis la synchronisation precedente : +4 sem');
  check(collab.all === 4 && collab.tabs.join() === 'jalons,lots', 'quatre jalons partages ; onglets Jalons et Lots');
  // Export Excel de la fenetre (retour d'essai du 16/11 : copier-coller vers un ERP).
  // Le bouton telecharge reellement ; le contenu est relu cellule par cellule, colonnes
  // reperees par leur en-tete.
  const [dlx] = await Promise.all([page.waitForEvent('download'), page.click('#collab-xlsx')]);
  check(/_jalons_partages\.xlsx$/.test(dlx.suggestedFilename()), 'bouton Excel : fichier telecharge — vu ' + dlx.suggestedFilename());
  const xl = await page.evaluate(() => {
    const files = fflate.unzipSync(pertBuildCollabXlsx());
    const dec = (p) => new TextDecoder().decode(files[p]);
    const ss = Array.from(new DOMParser().parseFromString(dec('xl/sharedStrings.xml'), 'application/xml')
      .getElementsByTagName('si')).map(si => si.textContent);
    const read = (i) => Array.from(new DOMParser().parseFromString(dec('xl/worksheets/sheet' + i + '.xml'), 'application/xml')
      .getElementsByTagName('row')).map(r => {
        const out = [];
        Array.from(r.getElementsByTagName('c')).forEach(c => {
          const col = c.getAttribute('r').replace(/\d+/g, '').charCodeAt(0) - 65;
          const v = c.getElementsByTagName('v')[0];
          out[col] = v ? (c.getAttribute('t') === 's' ? ss[+v.textContent] : +v.textContent) : null;
        });
        return out;
      });
    return { jal: read(1), lots: read(2), merges: /mergeCell/.test(dec('xl/worksheets/sheet1.xml')),
      shortDate: /numFmtId="14"/.test(dec('xl/styles.xml')) };
  });
  const xh = xl.jal[0], xc = (h) => xh.indexOf(h);
  ['Jalon', 'Identifiant', 'Propriétaire', 'Engagement', 'Prévu', 'Écart (+ = retard)', 'État', 'Ce qui fixe la date']
    .forEach(h => check(xc(h) !== -1, 'export Excel : colonne « ' + h + ' » absente'));
  check(xl.jal.length === 1 + 4 && !xl.merges, 'export Excel : une ligne par jalon partage (4), aucune cellule fusionnee');
  const xliv = xl.jal.find(r => r[xc('Jalon')] === 'Livraison proto') || [];
  // Engagement 23/03/2026 = 46104 ; prevu 4 + 9 + 1 = 14 sem apres le 05/01/2026 = 13/04/2026 = 46125.
  check(xc('Type') !== -1 && xliv[xc('Type')] === 'COTD'
        && (xl.jal.find(r => r[xc('Jalon')] === 'Dossier fige') || [])[xc('Type')] == null,
        'export Excel : colonne Type (COTD pour Livraison proto, vide sans type)');
  check(xliv[xc('État')] === 'Non tenu' && xliv[xc('Écart (+ = retard)')] === 3
        && xliv[xc('Glissement depuis synchro')] === 4,
        'export Excel : Livraison proto non tenu, ecart +3 (nombre), glissement +4 — vu ' + JSON.stringify(xliv));
  check(xliv[xc('Engagement')] === 46104 && xliv[xc('Prévu')] === 46125 && xl.shortDate,
        'export Excel : engagement et prevu en VRAIES dates (format court) — vu ' + xliv[xc('Engagement')] + ' / ' + xliv[xc('Prévu')]);
  check(/^j-/.test(xliv[xc('Identifiant')] || '') && /Metrologie/.test(xliv[xc('Ce qui fixe la date')] || ''),
        'export Excel : uid du jalon (cle pour l\'ERP) et chaine qui fixe la date');
  check(xl.lots.length === 1 + 3 && xl.lots[0][0] === 'Lot', 'export Excel : feuille Lots du maitre (3 lots)');
  await page.click('#collab-review-missed');
  await tick(page);
  let rev = await page.evaluate(() => {
    const sel = Object.values(pertCanvas.selected_nodes || {});
    const dim = (l) => pertNodeDimmed(pertGraph._nodes.find(n => n.properties.label === l));
    return { bar: !document.getElementById('review-bar').hidden,
      count: document.getElementById('review-count').textContent,
      name: document.getElementById('review-name').textContent,
      info: document.getElementById('review-info').textContent,
      who: document.getElementById('review-who').textContent,
      dialog: document.getElementById('collab-dialog').style.display,
      filter: window.pertFilter && window.pertFilter.type,
      selected: sel.length === 1 && sel[0].properties.label,
      section: (document.getElementById('shared-section') || {}).innerText || '',
      dims: { fab: dim('Fabrication proto'), integ: dim('Integration'), sch: dim('Schemas'), liv: dim('Livraison proto') } };
  });
  check(rev.bar && rev.dialog === 'none' && rev.count === '1 / 2' && rev.name === 'Livraison proto',
        'revue des non tenus : barre affichee, fenetre fermee, 1 / 2 « Livraison proto »');
  check(/^COTD · engagement/.test(rev.info) && /retard 3 sem/.test(rev.info) && /Mecanique → /.test(rev.who) && /Integration/.test(rev.who),
        'la barre dit l\'ecart, le proprietaire et qui attend');
  check(rev.filter === 'shared' && rev.selected === 'Livraison proto', 'le jalon est selectionne et mis en evidence');
  check(!rev.dims.liv && !rev.dims.fab && !rev.dims.integ && rev.dims.sch,
        'restent vifs : le jalon, ce qui fixe sa date, ceux qui l\'attendent — le reste est estompe');
  check(/Ce qui fixe sa date/i.test(rev.section) && /Metrologie/.test(rev.section) && /Engagement/i.test(rev.section),
        'le panneau s\'ouvre sur la synthese du jalon partage (engagement, ecart, chaine)');
  await page.evaluate(() => {
    const sel = document.getElementById('review-scope');
    sel.value = 'all';
    sel.dispatchEvent(new Event('change'));
  });
  await tick(page);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(await page.evaluate(() => document.getElementById('review-name').textContent));
    await page.click('#review-next');
    await tick(page);
  }
  // On reste sur le jalon courant en elargissant la revue ; l'ordre est celui des
  // engagements (02/03, 23/03 ×2, 11/05), parcouru en boucle.
  check(seen.join(' > ') === "Livraison proto > Retour d'essais > Dossier fige > Cartes disponibles",
        'toute la revue : les quatre jalons, un par un, dans l\'ordre des engagements');
  await page.click('#review-close');
  rev = await page.evaluate(() => ({ bar: !document.getElementById('review-bar').hidden, filter: window.pertFilter }));
  check(!rev.bar && !rev.filter, 'fin de revue : barre masquee, filtre leve');
  // Filtre par lot
  const lotDim = await page.evaluate(() => {
    const id = pertMeta.assembly.lots.find(l => l.title === 'Electronique').lot_id;
    applyFilter({ type: 'lot', value: id }, true);
    const dim = (l) => pertNodeDimmed(pertGraph._nodes.find(n => n.properties.label === l));
    const r = { sch: dim('Schemas'), fige: dim('Dossier fige'), conc: dim('Conception meca'), valid: pertFilterStillValid() };
    applyFilter(null, true);
    return r;
  });
  check(!lotDim.sch && !lotDim.fige && lotDim.conc && lotDim.valid,
        'filtre par lot : ses taches et les jalons partages qu\'il porte, le reste estompe');

  // ── 6) Fichiers refuses, avec leur raison ────────────────────────────────────
  console.log('6) Fichiers qui ne conviennent pas');
  const elec = JSON.parse(fs.readFileSync(lots.elec, 'utf8'));
  const copie = JSON.parse(JSON.stringify(elec));                 // « copie de fichier » : nouveau lot, memes uid
  copie.meta.lot_id = 'p-copie-000001'; copie.meta.title = 'Copie';
  const fCopie = path.join(D, 'copie.pert'); fs.writeFileSync(fCopie, JSON.stringify(copie));
  const mois = JSON.parse(JSON.stringify(elec));
  mois.meta.lot_id = 'p-mois-000001'; mois.meta.unit = 'mois'; mois.meta.title = 'En mois';
  mois.graph.nodes.forEach((n, i) => { n.properties.uid = 'x-mois-' + i; delete n.properties.shared; });
  const fMois = path.join(D, 'mois.pert'); fs.writeFileSync(fMois, JSON.stringify(mois));
  const jamais = JSON.parse(JSON.stringify(elec));
  jamais.meta.lot_id = ''; jamais.meta.revision = 0; jamais.meta.history = [];
  const fJamais = path.join(D, 'jamais.pert'); fs.writeFileSync(fJamais, JSON.stringify(jamais));
  const fMaitre = await fx.saveAs(page, path.join(D, 'Programme_X_rev1.pert'), 'Apres revue');
  const fIllisible = path.join(D, 'illisible.pert'); fs.writeFileSync(fIllisible, '{ pas du json');
  await fx.sync(page, [lots.meca, meca2, fCopie, fMois, fJamais, fMaitre, fIllisible, lots.elec]);
  const cards = await page.evaluate(() => Array.from(document.querySelectorAll('#asm-content .asm-lot')).map(c => ({
    sub: c.querySelector('.asm-lot-sub').textContent.split(' · ')[0],
    status: c.querySelector('.asm-lot-status').textContent,
    reason: (c.querySelector('.asm-lot-reason') || {}).textContent || '',
    disabled: c.querySelector('input').disabled })));
  const card = (f) => cards.find(c => c.sub === path.basename(f));
  check(card(lots.meca).status === 'refusé' && /autre révision du même lot/.test(card(lots.meca).reason),
        'deux revisions du meme lot dans la selection : la plus ancienne est refusee');
  check(card(meca2).status === 'déjà à jour' && card(meca2).disabled, 'revision deja integree : « deja a jour », non cochable');
  check(/mêmes identifiants/.test(card(fCopie).reason) && /Nouveau lot à partir/.test(card(fCopie).reason),
        'fichier recopie (identite dupliquee) : refuse, et la marche a suivre est dite');
  check(/unité/.test(card(fMois).reason), 'unite differente : refuse');
  check(/jamais sauvegardé/.test(card(fJamais).reason), 'jamais sauvegarde avec suivi : refuse');
  check(/planning maître/.test(card(fMaitre).reason), 'le maitre lui-meme : refuse');
  check(card(fIllisible).status === 'refusé', 'fichier illisible : refuse, sans erreur');
  check(card(lots.elec).status === 'déjà à jour', 'un lot inchange est reconnu');
  check(await page.evaluate(() => document.getElementById('asm-apply').disabled), 'rien a integrer : bouton inactif');
  await page.click('#asm-cancel');
  // Revision anterieure seule
  await fx.sync(page, [lots.meca]);
  const old = await page.evaluate(() => (document.querySelector('#asm-content .asm-lot-reason') || {}).textContent || '');
  check(/antérieure à celle déjà intégrée/.test(old), 'revision anterieure a celle integree : refusee');
  await page.click('#asm-cancel');

  // ── 7) Boucle entre lots ─────────────────────────────────────────────────────
  console.log('7) Boucle entre lots : detectee avant l\'integration');
  await fx.sync(page, [meca3]);
  const cyc = await page.evaluate(() => ({
    shown: !!document.getElementById('asm-cycle'),
    text: (document.getElementById('asm-cycle') || {}).innerText || '',
    disabled: document.getElementById('asm-apply').disabled }));
  check(cyc.shown && cyc.disabled, 'la boucle est annoncee et l\'integration est impossible');
  check(/Conception meca/.test(cyc.text) && /Retour d'essais/.test(cyc.text) && /Integration/.test(cyc.text)
        && /Mecanique/.test(cyc.text), 'la boucle est MONTREE, avec le lot de chaque maillon');
  await page.evaluate(() => { document.querySelector('#asm-content .asm-lot input').click(); });
  const unc = await page.evaluate(() => ({
    shown: !!document.getElementById('asm-cycle'), disabled: document.getElementById('asm-apply').disabled }));
  check(!unc.shown && unc.disabled, 'lot decoche : plus de boucle (et plus rien a integrer)');
  await page.click('#asm-cancel');
  const ok7 = await page.evaluate(() => pertRecalc().ok);
  check(ok7, 'le planning maitre est reste calculable');

  // ── 8) Engagement renegocie, abonnement perime ───────────────────────────────
  console.log('8) Engagement renegocie par son proprietaire');
  await fx.sync(page, [elec2]);
  const an = await page.evaluate(() => ({
    shared: Array.from(document.querySelectorAll('#asm-content .asm-lot-shared')).map(e => e.textContent).join(' | '),
    anomalies: (document.getElementById('asm-anomalies') || {}).innerText || '' }));
  check(/Cartes disponibles/.test(an.shared) && /23\/03\/26 → 06\/04\/26/.test(an.shared),
        'la carte du lot met en avant l\'engagement qui bouge');
  check(/Integration/.test(an.anomalies) && /écart à trancher en revue/.test(an.anomalies),
        'le lot abonne qui planifie encore sur l\'ancienne date est signale');
  await page.click('#asm-apply');
  await page.waitForSelector('#collab-dialog[style*="flex"]');
  await page.evaluate(() => pertSelectCollabTab('lots'));
  const lotsTab = await page.evaluate(() => ({
    rows: document.querySelectorAll('#collab-lots tbody tr').length,
    an: document.getElementById('collab-anomalies').innerText }));
  check(lotsTab.rows === 3 && /écart à trancher en revue/.test(lotsTab.an), 'onglet Lots : trois lots, constat rappele');
  await page.click('#collab-close');

  // ── 9) Annuler, sauvegarder, recharger ───────────────────────────────────────
  console.log('9) Annulation et persistance');
  await page.evaluate(() => pertUndo());
  // Une modification legitime APRES l'annulation : c'est elle qui reveille la garde. Si
  // l'annulation ne s'etait pas recalee, la garde « corrigerait » ici l'etat restaure.
  await page.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Tache pilote');
    n.pos[0] += 10; pertCanvas.onNodeMoved(n);
  });
  await tick(page);
  s = await stateOf(page);
  check(s.meta.lots.find(l => l.title === 'Electronique').revision === 1
        && s.nodes['Fabrication proto'].duration === 9, 'Ctrl+Z annule la derniere synchronisation, lots compris');
  check(!!s.nodes['Schemas'] && s.nodes['Cartes disponibles'].efDate === '2026-03-23'
        && await page.evaluate(() => pertGraph._nodes.find(n => n.properties.label === 'Cartes disponibles').properties.due_date === '2026-03-23'),
        'et la garde ne prend pas l\'annulation pour une retouche (engagement revenu au 23/03, et il y reste)');
  await page.evaluate(() => pertRedo());
  await tick(page);
  s = await stateOf(page);
  check(s.meta.lots.find(l => l.title === 'Electronique').revision === 2, 'Ctrl+Y la retablit');
  const fM2 = await fx.saveAs(page, path.join(D, 'Programme_X_rev2.pert'), 'Synchro 3');
  const saved = JSON.parse(fs.readFileSync(fM2, 'utf8'));
  check(saved.meta.assembly && saved.meta.assembly.lots.length === 3 && /^[0-9a-f]{14}$/.test(saved.meta.assembly.signature),
        'le fichier du maitre porte les lots et la signature de leur contenu');
  const p2 = await fx.newApp(ctx, errors);
  await fx.load(p2, fM2);
  const re = await stateOf(p2);
  const tam = await p2.evaluate(() => pertAsm.tampered);
  check(re.meta.lots.length === 3 && re.count === s.count && re.nodes['Livraison proto'].ef === s.nodes['Livraison proto'].ef
        && JSON.stringify(re.links) === JSON.stringify(s.links) && !tam,
        'recharge : memes lots, memes nœuds, memes liens, memes dates — aucune alerte');
  // Maitre retouche hors synchronisation
  const hack = JSON.parse(JSON.stringify(saved));
  hack.graph.nodes.find(n => n.properties.label === 'Schemas').properties.duration = 1;
  await p2.evaluate((d) => pertApplyProject(d), hack);
  await p2.waitForTimeout(150);
  check(await p2.evaluate(() => pertAsm.tampered), 'maitre retouche hors synchronisation : signale a l\'ouverture');
  // Un planning ordinaire n'est pas un maitre
  const plain = JSON.parse(fs.readFileSync(lots.meca, 'utf8'));
  await p2.evaluate((d) => pertApplyProject(d), plain);
  await p2.waitForTimeout(150);
  const ord = await p2.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Conception meca');
    n.properties.duration = 7; pertRecalc(); pertHistoryMark();
    return new Promise(r => setTimeout(() => r({ d: n.properties.duration, asm: pertMeta.assembly,
      key: 'assembly' in pertSerializeProject().meta, types: PERT_TYPES.join() }), 80));
  });
  check(ord.d === 7 && ord.asm === null && !ord.key, 'planning ordinaire : aucune garde, aucune cle « assembly » dans son fichier');
  check(ord.types === 'pert/activity,pert/milestone', 'le moteur ne connait toujours que ses deux types');
  await p2.close();

  // ── 10) Retirer un lot ───────────────────────────────────────────────────────
  console.log('10) Retirer un lot du maitre');
  await page.evaluate(() => {
    pertAsmRemoveLot(pertMeta.assembly.lots.find(l => l.title === 'Mecanique').lot_id);
  });
  await tick(page);
  s = await stateOf(page);
  check(s.meta.lots.length === 2 && !s.nodes['Conception meca'] && !s.nodes['Fabrication proto'],
        'le lot et ses taches ont disparu du maitre');
  check(!!s.nodes['Livraison proto'] && s.links.includes('Livraison proto>Integration')
        && !s.nodes['Livraison proto'].missed,
        'son jalon partage reste, porte par l\'abonne — plus rien ne l\'alimente, il vaut son engagement');
  check(!!s.nodes['Tache pilote'], 'les nœuds du pilote sont intacts');

  // ── 11) Le bundle livre ──────────────────────────────────────────────────────
  console.log('11) Bundle');
  const pb = await fx.newApp(ctx, errors, true);
  await fx.sync(pb, [lots.meca, lots.elec, lots.integ]);
  await pb.click('#asm-apply');
  await pb.waitForSelector('#collab-dialog[style*="flex"]');
  const bun = await stateOf(pb);
  check(bun.meta.lots.length === 3 && bun.nodes['Livraison proto'].ef === 10 && bun.nodes['Integration'].es === 11,
        'le bundle synchronise trois lots et calcule les memes dates');
  await pb.close();

  // ── 12) Jalons du pilote (jalons clients) ────────────────────────────────────
  // Le pilote publie SES jalons avant toute synchronisation ; un lot s'y abonne en lisant
  // le fichier du pilote et y mene une tache. Dans le maitre, le nœud du pilote fait foi.
  console.log('12) Jalons publies par le pilote');
  const pp = await fx.newApp(ctx, errors);
  await fx.build(pp, { title: 'Programme', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [['cli', 'milestone', fx.jal('Livraison client', '2026-03-02'), 600, 80]], links: [], publish: ['cli'] });
  const fProg = await fx.saveAs(pp, path.join(D, 'Programme_rev1.pert'), 'Jalons clients');
  const pl = await fx.newApp(ctx, errors);
  await pl.evaluate(() => Object.assign(window.pertMeta, { title: 'Lot Z', t0: '2026-01-05', unit: 'sem' }));
  await fx.collabPick(pl, /S'abonner/, fProg);
  await pl.waitForSelector('#shared-sub-dialog');
  const metaRow = await pl.evaluate(() => document.querySelector('#shared-sub-list .ls-meta').textContent);
  check(/engagement 02\/03\/26/.test(metaRow) && !/prévu/.test(metaRow),
        'un jalon que rien n\'alimente encore n\'affiche pas de date « prévue » trompeuse');
  await pl.click('#shared-sub-list button.ls-row');
  await pl.click('#shared-sub-close');
  await fx.build(pl, { title: 'Lot Z' }, {
    nodes: [['t', 'activity', fx.act('Travaux Z', 10), 100, 100]], links: [['t', '@Livraison client']] });
  const fZ = await fx.saveAs(pl, path.join(D, 'LotZ_rev1.pert'), 'x');
  await pl.close();
  await fx.sync(pp, [fZ]);
  await pp.click('#asm-apply');
  await pp.waitForSelector('#collab-dialog[style*="flex"]');
  await pp.click('#collab-close');
  const cli = () => pp.evaluate(() => {
    const l = pertGraph._nodes.filter(n => n.properties.label === 'Livraison client');
    const n = l[0];
    return { nb: l.length, mine: n && pertSharedIsMine(n), lot: n && (n.properties.lot || ''),
             locked: n && pertNodeLocked(n), ef: n && n.ef, missed: n && n.target_missed,
             fed: Object.values(pertGraph.links).filter(k => k && k.target_id === n.id).length };
  });
  let c12 = await cli();
  check(c12.nb === 1 && c12.mine && !c12.lot && !c12.locked, 'le jalon du pilote reste UN nœud, a lui, modifiable');
  check(c12.fed === 1 && c12.ef === 10 && c12.missed, 'la tache du lot y mene : prevu a 10 sem, cible a 8 → non tenu');
  await pp.evaluate(() => {
    const n = pertGraph._nodes.find(x => x.properties.label === 'Livraison client');
    n.properties.due_date = '2026-03-23'; pertRecalc(); pertHistoryMark();
  });
  await tick(pp);
  c12 = await cli();
  check(await pp.evaluate(() => pertGraph._nodes.find(x => x.properties.label === 'Livraison client').properties.due_date === '2026-03-23')
        && !c12.missed, 'le pilote deplace sa date client : accepte (ce n\'est pas le contenu d\'un lot), jalon tenu');
  await pp.evaluate(() => pertGraph.remove(pertGraph._nodes.find(x => x.properties.label === 'Livraison client')));
  await tick(pp);
  c12 = await cli();
  check(c12.nb === 1 && c12.fed === 1, 'jalon client supprime alors qu\'un lot y mene : retabli avec son lien');
  await pp.close();

  check(errors.length === 0, 'aucune erreur de page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(failures ? '\n' + failures + ' ECHEC(S)' : '\nTout est OK');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

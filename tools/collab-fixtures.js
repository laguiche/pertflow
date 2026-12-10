// Jeu d'essai du travail a plusieurs (v0.30) : trois lots et leurs revisions, FABRIQUES
// par l'application elle-meme, dans un vrai navigateur — publier, s'abonner et
// sauvegarder passent par le code livre. Rien n'est versionne : les fichiers sont
// reconstruits a chaque execution dans un repertoire temporaire, donc toujours au
// format courant (aucun risque de fixture qui decroche).
//
// Utilise par smoke-jalons-partages.js, smoke-maitre.js et doc-shots-collab.js.
//
//   Mecanique (T0 05/01/2026)    Conception meca (4) → Fabrication proto (6) → ◈ Livraison proto  [publie, 23/03]
//                                Conception meca → Dossier de definition (3) → ◈ Dossier fige    [publie, 02/03]
//   Electronique (T0 05/01/2026) Schemas (5) → Routage carte (4) → ◈ Cartes disponibles           [publie, 23/03]
//                                ◈ Dossier fige (abonnement) → Routage carte
//   Integration (T0 02/02/2026)  ◈ Livraison proto + ◈ Cartes disponibles (abonnements)
//                                → Integration (5) → Essais systeme (4) → ◈ Recette [cible 15/06]
//                                Preparation banc (3) → Integration ; Integration → ◈ Retour d'essais [publie, 11/05]
//
// Unite : semaines. Le troisieme lot a un AUTRE T0 : c'est lui qui exerce l'ancrage.

const fs = require('fs');
const path = require('path');
const os = require('os');
const lib = require('./lib');

// Ouvre une page neuve sur l'application ; les erreurs sont collectees dans `errors`.
async function newApp(ctx, errors, bundle) {
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  if (bundle) await lib.openBundle(page); else await lib.openApp(page);
  return page;
}

// Sauvegarde (vrai chemin d'ecriture : pertSaveProject → telechargement).
async function saveAs(page, file, comment) {
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate((c) => pertSaveProject({ author: 'Test', comment: c || '' }), comment),
  ]);
  await dl.saveAs(file);
  return file;
}

// Charge un .pert dans la page (meme code que « Ouvrir »).
async function load(page, file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  await page.evaluate((d) => pertApplyProject(d), data);
  await page.waitForTimeout(150);
}

// Choisit une entree du menu « Partage ▾ » de la toolbar.
async function collabMenu(page, motif) {
  await page.click('#btn-collab');
  await page.waitForSelector('.litegraph.litecontextmenu .litemenu-entry');
  await page.evaluate((src) => {
    const re = new RegExp(src);
    const e = Array.from(document.querySelectorAll('.litegraph.litecontextmenu .litemenu-entry'))
      .find(x => re.test(x.textContent));
    if (!e) throw new Error('entree absente du menu Partage : ' + src);
    e.click();
  }, motif.source);
}

// Entree du menu Partage qui ouvre un selecteur de fichiers, puis designation.
async function collabPick(page, motif, files) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), collabMenu(page, motif)]);
  await fc.setFiles(files);
  await page.waitForTimeout(250);
}

// S'abonne, par la vraie fenetre, aux jalons dont le libelle figure dans `labels`.
async function subscribe(page, file, labels) {
  await collabPick(page, /S'abonner/, file);
  await page.waitForSelector('#shared-sub-dialog');
  for (const label of labels) {
    await page.evaluate((l) => {
      const row = Array.from(document.querySelectorAll('#shared-sub-list button.ls-row'))
        .find(r => r.querySelector('.lk-name').textContent === l);
      if (!row) throw new Error('jalon partage introuvable dans la fenetre : ' + l);
      row.click();
    }, label);
  }
  await page.click('#shared-sub-close');
}

// Synchronise des lots dans le maitre et valide (toutes cases laissees telles quelles).
async function sync(page, files) {
  await collabPick(page, /Synchroniser/, files);
  await page.waitForSelector('#asm-dialog');
}

// Construit des nœuds dans la page. spec : { nodes: [[cle, type, props, x, y]], links: [[de, vers]] }
// Une cle « @Libelle » designe un nœud DEJA present (un abonnement).
async function build(page, meta, spec) {
  await page.evaluate(({ meta, spec }) => {
    Object.assign(window.pertMeta, meta);
    const g = window.pertGraph;
    const byKey = {};
    spec.nodes.forEach(([key, type, props, x, y]) => {
      const n = LiteGraph.createNode('pert/' + type);
      Object.assign(n.properties, props);
      if (type === 'activity') n.color = n.properties.color;
      n.pos = [x, y];
      if (n.updateSize) n.updateSize();
      g.add(n);
      byKey[key] = n;
    });
    const find = (k) => k[0] === '@'
      ? g._nodes.find(n => n.properties.label === k.slice(1)) : byKey[k];
    spec.links.forEach(([a, b]) => {
      const src = find(a), dst = find(b);
      if (!src || !dst) throw new Error('lien impossible : ' + a + ' → ' + b);
      src.connect(0, dst, freeInputSlot(dst));
    });
    (spec.place || []).forEach(([k, x, y]) => { find(k).pos = [x, y]; });
    (spec.publish || []).forEach(k => {
      if (!pertSharedPublish(find(k))) throw new Error('publication refusee : ' + k);
    });
    document.getElementById('project-title').textContent = window.pertMeta.title;
    pertRecalc();
  }, { meta, spec });
}

const act = (label, duration, extra) => Object.assign({ label, duration }, extra || {});
const jal = (label, date) => ({ label, due_mode: 'date', due_date: date });

// Fabrique les trois lots (revision 1). Rend { dir, meca, elec, integ }.
// Les taches de chaque lot portent une MACRO-TACHE (v0.33) : c'est elle qui les
// regroupe en une barre dans la vue strategique — une barre par lot, ici.
async function makeLots(ctx, errors, dir) {
  dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'pertflow-collab-'));
  const out = { dir };

  const a = await newApp(ctx, errors);
  await build(a, { title: 'Mecanique', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['conc', 'activity', act('Conception meca', 4, { macro_task: 'Prototype', group: 'Mecanique', color: '#4A90D9', responsible: 'Alice' }), 80, 80],
      ['fab', 'activity', act('Fabrication proto', 6, { macro_task: 'Prototype', group: 'Mecanique', color: '#4A90D9', responsible: 'Alice' }), 400, 80],
      ['liv', 'milestone', Object.assign(jal('Livraison proto', '2026-03-23'), { tag: 'COTD' }), 860, 90],
      ['dos', 'activity', act('Dossier de definition', 3, { macro_task: 'Prototype', group: 'Mecanique', color: '#4A90D9' }), 400, 260],
      ['fige', 'milestone', jal('Dossier fige', '2026-03-02'), 700, 270],
    ],
    links: [['conc', 'fab'], ['fab', 'liv'], ['conc', 'dos'], ['dos', 'fige']],
    publish: ['liv', 'fige'],
  });
  out.meca = await saveAs(a, path.join(dir, 'Mecanique_rev1.pert'), 'Premier jet');
  await a.close();

  const b = await newApp(ctx, errors);
  await b.evaluate(() => Object.assign(window.pertMeta, { title: 'Electronique', t0: '2026-01-05', unit: 'sem' }));
  await subscribe(b, out.meca, ['Dossier fige']);
  await build(b, { title: 'Electronique', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['sch', 'activity', act('Schemas', 5, { macro_task: 'Cartes', group: 'Electronique', color: '#E67E22', responsible: 'Bruno' }), 80, 80],
      ['rout', 'activity', act('Routage carte', 4, { macro_task: 'Cartes', group: 'Electronique', color: '#E67E22', responsible: 'Bruno' }), 480, 150],
      ['cart', 'milestone', jal('Cartes disponibles', '2026-03-23'), 800, 160],
    ],
    links: [['sch', 'rout'], ['@Dossier fige', 'rout'], ['rout', 'cart']],
    place: [['@Dossier fige', 200, 260]],
    publish: ['cart'],
  });
  out.elec = await saveAs(b, path.join(dir, 'Electronique_rev1.pert'), 'Premier jet');
  await b.close();

  const c = await newApp(ctx, errors);
  await c.evaluate(() => Object.assign(window.pertMeta, { title: 'Integration', t0: '2026-02-02', unit: 'sem' }));
  await subscribe(c, out.meca, ['Livraison proto']);
  await subscribe(c, out.elec, ['Cartes disponibles']);
  await build(c, { title: 'Integration', t0: '2026-02-02', unit: 'sem' }, {
    nodes: [
      ['banc', 'activity', act('Preparation banc', 3, { macro_task: 'Integration et essais', group: 'Integration', color: '#27AE60', responsible: 'Chloe' }), 80, 300],
      ['int', 'activity', act('Integration', 5, { macro_task: 'Integration et essais', group: 'Integration', color: '#27AE60', responsible: 'Chloe' }), 420, 150],
      ['ess', 'activity', act('Essais systeme', 4, { macro_task: 'Integration et essais', group: 'Integration', color: '#27AE60', responsible: 'Chloe' }), 780, 150],
      ['rec', 'milestone', jal('Recette', '2026-06-15'), 1100, 160],
      ['ret', 'milestone', jal("Retour d'essais", '2026-05-11'), 780, 330],
    ],
    links: [['@Livraison proto', 'int'], ['@Cartes disponibles', 'int'], ['banc', 'int'],
            ['int', 'ess'], ['ess', 'rec'], ['int', 'ret']],
    place: [['@Livraison proto', 80, 60], ['@Cartes disponibles', 80, 180]],
    publish: ['ret'],
  });
  out.integ = await saveAs(c, path.join(dir, 'Integration_rev1.pert'), 'Premier jet');
  await c.close();
  return out;
}

// Nouvelle revision d'un lot : rouvre le fichier, applique `mutate` (fonction evaluee
// dans la page), sauvegarde sous un autre nom.
async function revise(ctx, errors, file, outFile, comment, mutate, arg) {
  const p = await newApp(ctx, errors);
  await load(p, file);
  await p.evaluate(mutate, arg);
  await p.evaluate(() => pertRecalc());
  await saveAs(p, outFile, comment);
  await p.close();
  return outFile;
}

module.exports = { newApp, saveAs, load, collabMenu, collabPick, subscribe, sync, build,
                   makeLots, revise, act, jal };

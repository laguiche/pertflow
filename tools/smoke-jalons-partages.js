// Test cible : jalons partages entre plannings, cote LOT (v0.30, src/shared.js).
//
// Ce qui est protege ici, et pourquoi :
//   - publier exige une date-cible (publier, c'est s'engager) et ne change AUCUNE date ;
//   - un planning sans partage est ecrit et rendu comme avant (ni cle, ni ligne) ;
//   - s'abonner, par la vraie fenetre, insere une copie de MEME uid, calee sur
//     l'engagement en DATE calendaire — y compris quand le proprietaire l'a saisi en
//     « T0 + X » et que les deux plannings n'ont pas le meme T0 ;
//   - la copie est en lecture seule, et c'est un jalon ENTRANT : la tache qui en depend
//     demarre a l'engagement ;
//   - ce qui est impossible reste affiche et motive (deja abonne, jalon a soi) ;
//   - mettre a jour ses abonnements reprend libelle, type et prevision SANS toucher a
//     ses liens ni a sa position, et dit ce qui a bouge ; depuis la v0.32 l'ENGAGEMENT
//     n'est pas repris (il ne change qu'en revue, cf. smoke-revue-engagements.js), un
//     engagement publie different est seulement signale ; un jalon que son
//     proprietaire ne partage plus est signale ;
//   - dupliquer une copie ou s'en desabonner donne un jalon ordinaire, d'un autre uid
//     (un evenement = un jalon = un uid) ;
//   - « Nouveau lot a partir de ce planning » tire une identite neuve et garde les
//     abonnements ;
//   - un fichier est une DONNEE : un titre ou un libelle contenant du HTML est affiche
//     tel quel ;
//   - correctif moteur : un jalon atteint PILE a sa date, de l'autre cote d'un
//     changement d'heure, est tenu (fuseau impose).
// Usage : node tools/smoke-jalons-partages.js

const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}

const dates = (page) => page.evaluate(() => JSON.stringify(pertGraph._nodes.map(n =>
  [n.properties.label, n.es, n.ef, n.ls, n.lf, n.slack, n.is_critical, !!n.target_missed])));

(async () => {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'pertflow-partage-'));
  const { browser, ctx } = await lib.launch({ timezoneId: 'Europe/Paris' });
  const errors = [];

  // ── 1) Publier ───────────────────────────────────────────────────────────────
  console.log('1) Publier un jalon');
  const a = await fx.newApp(ctx, errors);
  await fx.build(a, { title: 'Lot A', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [
      ['t1', 'activity', fx.act('Etude', 4), 80, 80],
      ['t2', 'activity', fx.act('Realisation', 14), 380, 80],
      ['j1', 'milestone', { label: 'Livraison A' }, 900, 90],
      ['j2', 'milestone', { label: 'Point fixe', due_mode: 'offset', due_offset: 6 }, 380, 260],
      ['j3', 'milestone', fx.jal('Jalon prive', '2026-04-06'), 80, 260],
    ],
    links: [['t1', 't2'], ['t2', 'j1'], ['t1', 'j2']],
  });
  const plain = await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Jalon prive');
    return { line: pertSharedLine(j), key: 'shared' in j.properties,
             asm: 'assembly' in pertSerializeProject().meta, h: j.size[1] };
  });
  check(plain.line === '' && !plain.key && !plain.asm, 'sans partage : ni ligne sur le nœud, ni cle dans le fichier');
  const refused = await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    return { ok: pertSharedPublish(j), shared: !!j.properties.shared,
             toast: document.getElementById('toast').textContent };
  });
  check(!refused.ok && !refused.shared && /date-cible/.test(refused.toast), 'publier sans date-cible : refuse, et pourquoi');
  // Cible PILE atteinte, de l'autre cote du passage a l'heure d'ete (29/03/2026) :
  // 4 + 14 = 18 semaines depuis le 05/01 = 11/05.
  await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    j.properties.due_mode = 'date'; j.properties.due_date = '2026-05-11'; pertRecalc();
  });
  const dst = await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    return { ef: j.ef, due: pertMilestoneDueOffset(j), missed: j.target_missed };
  });
  check(dst.ef === 18 && dst.due === 18 && !dst.missed,
        'correctif moteur : cible atteinte pile apres un changement d\'heure → 18 sem exactement, jalon tenu');
  const before = await dates(a);
  // Par le vrai geste : bouton du panneau.
  await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    pertCanvas.selectNode(j); pertSelectPanelTab('proprietes'); showProperties(j);
  });
  await a.click('#shared-publish');
  await a.evaluate(() => pertSharedPublish(pertGraph._nodes.find(n => n.properties.label === 'Point fixe')));
  const pub = await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    return { owner: j.properties.shared && j.properties.shared.owner, lot: pertMeta.lot_id,
             mine: pertSharedIsMine(j), line: pertSharedLine(j), locked: pertNodeLocked(j),
             btn: document.getElementById('shared-publish').textContent, h: j.size[1] };
  });
  check(/^p-/.test(pub.lot) && pub.owner === pub.lot && pub.mine && !pub.locked,
        'publie : le jalon porte l\'identite du planning (tiree pour l\'occasion), il reste modifiable');
  check(pub.line === 'Partagé (publié)' && /Ne plus partager/.test(pub.btn), 'le nœud et le panneau le disent');
  const ordre = await a.evaluate(() => {
    const t = Array.from(document.querySelectorAll('#properties-content .prop-subtitle, #properties-content .calc-title'))
      .map(e => e.textContent.trim().toUpperCase());
    return { p: t.findIndex(x => /PARTAGE/.test(x)), l: t.findIndex(x => /LIVRABLES/.test(x)), t };
  });
  check(ordre.p !== -1 && ordre.l !== -1 && ordre.p < ordre.l, 'panneau du jalon : « Partage entre plannings » AVANT « Livrables » (' + ordre.t.join(' / ') + ')');
  check(before === await dates(a), 'publier ne change AUCUNE date, marge ni chemin critique');
  const fA = await fx.saveAs(a, path.join(D, 'A1.pert'), 'publication');
  const dataA = JSON.parse(fs.readFileSync(fA, 'utf8'));
  const sA = dataA.graph.nodes.find(n => n.properties.label === 'Livraison A').properties;
  check(sA.shared.owner === dataA.meta.lot_id && sA.shared.owner_title === 'Lot A', 'fichier : proprietaire et son titre');

  // ── 2) S'abonner ─────────────────────────────────────────────────────────────
  console.log('2) S\'abonner depuis un autre planning (T0 different)');
  const b = await fx.newApp(ctx, errors);
  await b.evaluate(() => Object.assign(window.pertMeta, { title: 'Lot B', t0: '2026-03-02', unit: 'sem' }));
  await fx.collabPick(b, /S'abonner/, fA);
  await b.waitForSelector('#shared-sub-dialog');
  const list = await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list .ls-row')).map(r => ({
    tag: r.tagName, name: r.querySelector('.lk-name').textContent,
    meta: r.querySelector('.ls-meta').textContent, tail: r.querySelector('.ls-tail').textContent })));
  check(list.length === 2 && list.every(r => r.tag === 'BUTTON' && r.tail === "s'abonner"),
        'la fenetre liste les deux jalons publies (le jalon prive n\'y est pas)');
  const rowA = list.find(r => r.name === 'Livraison A'), rowP = list.find(r => r.name === 'Point fixe');
  check(/Lot A/.test(rowA.meta) && /engagement 11\/05\/26/.test(rowA.meta), 'proprietaire et engagement affiches');
  // « T0 + 6 sem » chez A (T0 05/01) = 16/02 ; prevu a 4 sem = 02/02.
  check(/engagement 16\/02\/26/.test(rowP.meta) && /prévu 02\/02\/26/.test(rowP.meta),
        'un engagement saisi en T0 + X est presente en DATE, avec la date prevue lue dans le fichier');
  await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list button.ls-row'))
    .find(r => r.querySelector('.lk-name').textContent === 'Livraison A').click());
  await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list button.ls-row'))
    .find(r => r.querySelector('.lk-name').textContent === 'Point fixe').click());
  const after = await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list .ls-row')).map(r =>
    [r.tagName, r.querySelector('.ls-tail').textContent]));
  check(after.every(r => r[0] === 'BUTTON' && r[1] === 'abonné · retirer ✕'),
        'la fenetre reste ouverte ; les lignes passent en « abonné · retirer »');
  // Erreur de clic : un second clic retire la copie (non reliee : sans confirmation),
  // un troisieme la remet.
  const nbOf = () => b.evaluate(() => pertGraph._nodes.filter(n => n.properties.label === 'Point fixe').length);
  await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list .ls-row'))
    .find(r => r.querySelector('.lk-name').textContent === 'Point fixe').click());
  const retire = { nb: await nbOf(), tail: await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list .ls-row'))
    .find(r => r.querySelector('.lk-name').textContent === 'Point fixe').querySelector('.ls-tail').textContent) };
  check(retire.nb === 0 && retire.tail === "s'abonner", 'erreur de clic : un second clic retire l\'abonnement, la ligne redevient « s\'abonner »');
  await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list button.ls-row'))
    .find(r => r.querySelector('.lk-name').textContent === 'Point fixe').click());
  check(await nbOf() === 1, 'et un nouveau clic le reprend');
  await b.click('#shared-sub-close');
  const cp = await b.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    const p = pertGraph._nodes.find(n => n.properties.label === 'Point fixe');
    pertCanvas.selectNode(j); pertSelectPanelTab('proprietes'); showProperties(j);
    return { uid: j.properties.uid, mode: j.properties.due_mode, date: j.properties.due_date,
      pMode: p.properties.due_mode, pDate: p.properties.due_date, copy: pertSharedIsCopy(j), locked: pertNodeLocked(j),
      line: pertSharedLine(j), forecast: j.properties.shared.forecast, rev: j.properties.shared.rev,
      panel: !!document.getElementById('collab-locked'),
      inputs: document.querySelectorAll('#properties-content input, #properties-content select, #properties-content textarea').length,
      nb: pertGraph._nodes.length };
  });
  check(cp.uid === sA.uid && cp.copy && cp.locked && cp.nb === 2, 'la copie garde le MEME uid que l\'original');
  check(cp.mode === 'date' && cp.date === '2026-05-11' && cp.pMode === 'date' && cp.pDate === '2026-02-16',
        'elle porte l\'engagement en date calendaire, meme saisi en T0 + X chez un proprietaire au T0 different');
  check(cp.line === 'Partagé par Lot A' && cp.forecast === '2026-05-11' && cp.rev === 1,
        'elle nomme son proprietaire, et retient la prevision et la revision lues');
  check(cp.panel && cp.inputs === 0, 'panneau en lecture seule');
  // Jalon entrant : la tache qui en depend demarre a l'engagement.
  await fx.build(b, { title: 'Lot B' }, {
    nodes: [['x', 'activity', fx.act('Montage', 3), 500, 300]],
    links: [['@Livraison A', 'x']],
    place: [['@Livraison A', 120, 300]],
  });
  const entry = await b.evaluate(() => {
    const x = pertGraph._nodes.find(n => n.properties.label === 'Montage');
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    return { es: pertIsoLocal(pertOffsetToDate(x.es)), missed: j.target_missed };
  });
  check(entry.es === '2026-05-11' && !entry.missed, 'jalon ENTRANT : « Montage » demarre le 11/05, a l\'engagement');
  // Ce planning publie a son tour : son propre jalon apparait « à vous » s'il se relit.
  await fx.build(b, { title: 'Lot B' }, {
    nodes: [['fin', 'milestone', fx.jal('Fin B', '2026-07-06'), 860, 310]],
    links: [['@Montage', 'fin']], publish: ['fin'],
  });
  const fB = await fx.saveAs(b, path.join(D, 'B1.pert'), 'abonnements');
  await fx.collabPick(b, /S'abonner/, fB);
  await b.waitForSelector('#shared-sub-dialog');
  const self = await b.evaluate(() => Array.from(document.querySelectorAll('#shared-sub-list .ls-row')).map(r =>
    r.querySelector('.lk-name').textContent + ':' + r.querySelector('.ls-tail').textContent));
  check(self.includes('Fin B:à vous') && self.includes('Livraison A:abonné · retirer ✕'),
        'relire son propre fichier : son jalon est « à vous », ses abonnements « abonné » — rien a prendre');
  await b.click('#shared-sub-close');

  // ── 3) Mettre a jour ses abonnements ─────────────────────────────────────────
  console.log('3) Mettre a jour ses abonnements');
  await a.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    j.properties.due_date = '2026-06-01'; j.properties.label = 'Livraison A (v2)'; j.properties.tag = 'DOTD';
    pertSharedUnpublish(pertGraph._nodes.find(n => n.properties.label === 'Point fixe'));
    pertRecalc();
  });
  const fA2 = await fx.saveAs(a, path.join(D, 'A2.pert'), 'engagement renegocie');
  // L'etat d'avant est fige dans l'historique (le commit differe ne se declenche pas de
  // facon fiable dans un onglet d'arriere-plan : deux pages sont ouvertes ici).
  await b.evaluate(() => pertHistoryCommit());
  const pre = await b.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A');
    return { id: j.id, pos: [j.pos[0], j.pos[1]], links: Object.keys(pertGraph.links).length };
  });
  await fx.collabPick(b, /Mettre à jour/, [fA2]);
  await b.waitForSelector('#shared-refresh-dialog');
  const rep = await b.evaluate(() => document.getElementById('shared-refresh-dialog').innerText);
  check(/engagement publié 01\/06\/26 ≠ engagement retenu 11\/05\/26/.test(rep) && /se change en revue/.test(rep)
        && /libellé/.test(rep) && /type aucun → DOTD/.test(rep),
        'le compte rendu dit ce qui a bouge (libellé, type) et signale l\'engagement publie different');
  check(/Point fixe/.test(rep) && /n'est plus partagé par « Lot A »/.test(rep), 'un jalon que son proprietaire ne partage plus est signale');
  await b.click('#shared-refresh-close');
  const post = await b.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)');
    const x = pertGraph._nodes.find(n => n.properties.label === 'Montage');
    const p = pertGraph._nodes.find(n => n.properties.label === 'Point fixe');
    return j && { id: j.id, pos: [j.pos[0], j.pos[1]], links: Object.keys(pertGraph.links).length,
      date: j.properties.due_date, rev: j.properties.shared.rev, tag: j.properties.tag, es: pertIsoLocal(pertOffsetToDate(x.es)),
      pDate: p.properties.due_date, pShared: !!p.properties.shared };
  });
  check(post && post.tag === 'DOTD', 'la copie reprend le type fixe par le proprietaire');
  check(post && post.date === '2026-05-11' && post.rev === 2 && post.es === '2026-05-11',
        'v0.32 : la copie GARDE l\'engagement retenu (il ne change qu\'en revue), la tache en aval aussi');
  check(post && post.id === pre.id && post.pos.join() === pre.pos.join() && post.links === pre.links,
        'meme nœud, meme position, memes liens : rien a recabler');
  check(post && post.pDate === '2026-02-16' && post.pShared, 'le jalon orphelin garde son dernier engagement');
  await b.evaluate(() => pertUndo());
  const undone = await b.evaluate(() => !!pertGraph._nodes.find(n => n.properties.label === 'Livraison A'));
  check(undone, 'Ctrl+Z annule la mise a jour');
  await b.evaluate(() => pertRedo());

  // ── 4) Un evenement = un jalon = un uid ──────────────────────────────────────
  console.log('4) Dupliquer, se desabonner, nouveau lot');
  const dup = await b.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)');
    const c = j.clone(); c.pos = [j.pos[0], j.pos[1] + 200]; pertGraph.add(c); pertEnsureUids(); pertRecalc();
    const r = { same: c.properties.uid === j.properties.uid, shared: !!c.properties.shared, orig: !!j.properties.shared };
    pertGraph.remove(c);
    return r;
  });
  check(!dup.same && !dup.shared && dup.orig, 'dupliquer une copie : jalon ordinaire, autre uid — l\'original reste partage');
  // Retirer une copie RELIEE par le bouton du panneau : il dit ce qu'il fait, demande
  // confirmation (ses liens partent avec elle), et Ctrl+Z la rend.
  const pv = await b.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)');
    pertCanvas.selectNode(j); showProperties(j);
    return document.getElementById('btn-delete-node').textContent;
  });
  check(pv === "Supprimer (retirer l'abonnement)", 'panneau d\'une copie : « Supprimer (retirer l\'abonnement) »');
  let dialogMsg = '';
  b.once('dialog', d => { dialogMsg = d.message(); d.accept(); });
  await b.click('#btn-delete-node');
  await b.waitForTimeout(150);
  const gone = await b.evaluate(() => !pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)'));
  check(gone && /1 lien/.test(dialogMsg), 'copie reliee : confirmation qui annonce ses liens, puis retrait');
  await b.evaluate(() => { pertHistoryCommit(); pertUndo(); });
  const back = await b.evaluate(() => {
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)');
    return !!j && pertSharedIsCopy(j) && Object.values(pertGraph.links).some(l => l && l.origin_id === j.id);
  });
  check(back, 'Ctrl+Z rend la copie et son lien');
  const uns = await b.evaluate(() => {
    const p = pertGraph._nodes.find(n => n.properties.label === 'Point fixe');
    const old = p.properties.uid;
    pertSharedUnsubscribe(p);
    return { changed: p.properties.uid !== old, shared: !!p.properties.shared, locked: pertNodeLocked(p) };
  });
  check(uns.changed && !uns.shared && !uns.locked, 'se desabonner : jalon ordinaire et modifiable, autre uid');
  const idn = await b.evaluate(() => {
    const before = { lot: pertMeta.lot_id, uids: pertGraph._nodes.map(n => n.properties.uid) };
    const copyUid = pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)').properties.uid;
    pertSharedNewIdentity();
    const j = pertGraph._nodes.find(n => n.properties.label === 'Livraison A (v2)');
    const fin = pertGraph._nodes.find(n => n.properties.label === 'Fin B');
    const x = pertGraph._nodes.find(n => n.properties.label === 'Montage');
    return { lot: pertMeta.lot_id !== before.lot && /^p-/.test(pertMeta.lot_id), rev: pertMeta.revision,
      copyKept: j.properties.uid === copyUid && pertSharedIsCopy(j), finPlain: !fin.properties.shared,
      xNew: before.uids.indexOf(x.properties.uid) === -1 };
  });
  check(idn.lot && idn.rev === 0 && idn.xNew, 'nouveau lot : identite et uid neufs, revision 0');
  check(idn.copyKept && idn.finPlain, 'les abonnements sont gardes ; un jalon publie redevient ordinaire');

  // ── 5) Un fichier est une donnee ─────────────────────────────────────────────
  console.log('5) Titre et libelle hostiles');
  const evil = JSON.parse(JSON.stringify(dataA));
  evil.meta.title = '<img src=x onerror="window.__pwn=1">';
  evil.graph.nodes.forEach(n => {
    if (n.properties.shared) { n.properties.label = '<b id="pwn">gras</b>'; n.properties.shared.owner_title = '<i id="pwn2">x</i>'; }
  });
  const fE = path.join(D, 'evil.pert');
  fs.writeFileSync(fE, JSON.stringify(evil));
  const c = await fx.newApp(ctx, errors);
  await fx.collabPick(c, /S'abonner/, fE);
  await c.waitForSelector('#shared-sub-dialog');
  await c.click('#shared-sub-list button.ls-row');
  await c.click('#shared-sub-close');
  const inj = await c.evaluate(() => {
    const j = pertGraph._nodes[0];
    pertCanvas.selectNode(j); showProperties(j); pertSelectPanelTab('synthese');
    return { pwn: !!window.__pwn, el: !!document.getElementById('pwn') || !!document.getElementById('pwn2'),
             img: document.querySelectorAll('#properties-panel img, #shared-sub-dialog img').length,
             text: document.getElementById('properties-content').innerText };
  });
  check(!inj.pwn && !inj.el && inj.img === 0 && /<b id="pwn">/.test(inj.text),
        'le HTML d\'un fichier est affiche tel quel, jamais interprete');
  await c.close();

  check(errors.length === 0, 'aucune erreur de page' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  await browser.close();
  console.log(failures ? '\n' + failures + ' ECHEC(S)' : '\nTout est OK');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

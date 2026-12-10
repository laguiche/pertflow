// Test cible : REVUE DES ENGAGEMENTS (v0.32, src/review.js + barre de revue de
// src/assembly_ui.js).
//
// Ce qui est protege ici, et pourquoi (demande utilisateur du 20/11/2026) :
//   - trois perimetres de revue : tous, non tenus, non tenus ET marge faible (seuil des
//     Parametres) ;
//   - les regles de saisie : un jalon est « maintenu » par defaut et n'est PAS enregistre ;
//     saisir un engagement passe la decision a « modifie » ; repasser a « maintenu »
//     efface l'engagement ; un texte seul suffit a enregistrer un jalon ; Ctrl+Z annule ;
//   - le compte rendu PowerPoint : nom « [Ref_]AAAA_MM_JJ_CR_NomDuPERT.pptx », XML bien
//     forme, seuls les jalons changes, lots concernes (porteurs ET abonnes a appliquer),
//     synthese apres decisions (non tenu → tenu, restent non tenus, marge faible) ; et
//     l'export ne modifie RIEN ;
//   - la cloture : relevé fige dans le journal, engagements du pilote modifies aussitot,
//     ceux des lots NON (un fichier = un proprietaire), un seul cran d'annulation ;
//   - le maitre signale ce qui n'est pas encore applique, chez le porteur comme chez
//     l'abonne ;
//   - cote lot, « Appliquer une revue » en UNE passe depuis le fichier du pilote : jalons
//     publies ET abonnements, une seule fois (re-appliquer ne fait rien), un « a
//     instruire » est seulement rapporte ;
//   - Q1 : « Mettre a jour mes abonnements » ne touche plus l'engagement ;
//   - resynchronisation : engagement venu d'une revue annonce comme tel, un engagement
//     modifie HORS revue est signale ; plus de constat une fois la revue appliquee ;
//   - le relevé est une DONNEE : filtre a la lecture, persiste, affiche en texte ;
//   - un jalon regle en T0 + X chez son porteur se decide en T0 + X (T0 du porteur), le
//     porteur l'applique en T0 + X, l'abonne recoit la date equivalente ;
//   - (04/12/2026) appliquer une revue met aussi les abonnements a jour depuis le fichier
//     du pilote, sans prendre l'engagement decide pour un ecart ni effacer une prevision ;
//     retirer un lot : decisions perdues et jalons sans calcul annonces (retrait, cloture),
//     jalons sans calcul marques dans la barre et parcourus par le perimetre « risque » ;
//   - le BUNDLE livre porte le module.
// Usage : node tools/smoke-revue-engagements.js

const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const fx = require('./collab-fixtures');

let failures = 0;
function check(cond, msg) {
  console.log((cond ? '  OK   ' : '  FAIL ') + msg);
  if (!cond) failures++;
}
const tick = (page) => page.waitForTimeout(120);
const TODAY = '2026-11-20';

// Pose une valeur dans un champ de la barre et declenche « change » (comme a la sortie
// du champ).
async function setField(page, id, value) {
  await page.evaluate(([id, v]) => {
    const e = document.getElementById(id);
    e.value = v;
    e.dispatchEvent(new Event('change'));
  }, [id, value]);
  await tick(page);
}

// Avance dans la revue jusqu'au jalon de ce nom.
async function goTo(page, label) {
  for (let i = 0; i < 20; i++) {
    if (await page.evaluate(() => document.getElementById('review-name').textContent) === label) return;
    await page.click('#review-next');
    await tick(page);
  }
  throw new Error('jalon absent de la revue : ' + label);
}

// Textes de chaque diapositive d'un .pptx telecharge (lu dans la page : fflate + DOMParser).
async function slidesOf(page, file) {
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate((b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const files = fflate.unzipSync(u8);
    const bad = Object.keys(files).filter(f => /\.xml$|\.rels$/.test(f)).filter(f =>
      new DOMParser().parseFromString(fflate.strFromU8(files[f]), 'application/xml').getElementsByTagName('parsererror').length);
    const names = Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
      .sort((a, b) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10));
    const slides = names.map(f => {
      const doc = new DOMParser().parseFromString(fflate.strFromU8(files[f]), 'application/xml');
      return Array.from(doc.getElementsByTagName('a:t')).map(t => t.textContent).join(' | ');
    });
    return { bad: bad, slides: slides, declared: (fflate.strFromU8(files['ppt/presentation.xml']).match(/<p:sldId /g) || []).length };
  }, b64);
}

(async () => {
  const { browser, ctx } = await lib.launch({ timezoneId: 'Europe/Paris' });
  const errors = [];
  const lots = await fx.makeLots(ctx, errors);
  const D = lots.dir;
  // Mecanique rev2 : la fabrication s'allonge → « Livraison proto » non tenu (+3 sem).
  const meca2 = await fx.revise(ctx, errors, lots.meca, path.join(D, 'Mecanique_rev2.pert'), 'Fabrication recalee', () => {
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

  const page = await fx.newApp(ctx, errors);
  await page.evaluate((t) => { window.pertSuiviToday = t; window.pertMeta.title = 'Programme X'; }, TODAY);
  await fx.sync(page, [meca2, lots.elec, lots.integ]);
  await page.click('#asm-apply');
  await page.waitForSelector('#collab-dialog[style*="flex"]');
  await page.click('#collab-close');
  // Un engagement PORTE PAR LE PILOTE : « Jalon client », alimente par « Retour d'essais ».
  await page.evaluate(() => {
    const g = window.pertGraph;
    const ret = g._nodes.find(n => n.properties.label === "Retour d'essais");
    const a = LiteGraph.createNode('pert/activity');
    Object.assign(a.properties, { label: 'Analyse client', duration: 2 });
    a.pos = [ret.pos[0] + 260, ret.pos[1] + 120];
    g.add(a);
    const j = LiteGraph.createNode('pert/milestone');
    Object.assign(j.properties, { label: 'Jalon client', due_mode: 'date', due_date: '2026-05-25' });
    j.pos = [a.pos[0] + 260, a.pos[1]];
    g.add(j);
    // … et un engagement CONFORTABLE (beaucoup de marge) : hors du perimetre « a risque ».
    const k = LiteGraph.createNode('pert/milestone');
    Object.assign(k.properties, { label: 'Bilan annuel', due_mode: 'date', due_date: '2026-12-14' });
    k.pos = [a.pos[0] + 260, a.pos[1] + 160];
    g.add(k);
    ret.connect(0, a, 0);
    a.connect(0, j, freeInputSlot(j));
    a.connect(0, k, freeInputSlot(k));
    pertRecalc();
    if (!pertSharedPublish(j) || !pertSharedPublish(k)) throw new Error('publication refusee');
    pertRecalc();
    pertHistoryCommit();
  });
  const rowsOf = () => page.evaluate(() => pertSharedRows().map(r => ({ uid: r.uid, label: r.label, missed: r.missed,
    fed: r.fed, slack: r.slack, due: r.dueISO, ef: r.efISO, gap: r.gap })));
  const rows0 = await rowsOf();
  const R = (l) => rows0.find(r => r.label === l);
  check(R('Livraison proto').missed && R('Jalon client').missed && !R('Cartes disponibles').missed,
        'jeu d\'essai : « Livraison proto » et « Jalon client » non tenus, « Cartes disponibles » tenu');

  // ── 1) Perimetres de revue ───────────────────────────────────────────────────
  console.log('1) Perimetres : tous, non tenus, non tenus et marge faible');
  await page.evaluate(() => pertOpenCollabDialog());
  await page.click('#collab-review-risk');
  await tick(page);
  const listOf = () => page.evaluate(() => pertReviewList().map(r => r.label));
  const thr = await page.evaluate(() => pertDelivMarginThreshold());
  const expRisk = rows0.filter(r => r.missed || (r.fed && r.slack !== null && r.slack <= thr)).map(r => r.label);
  const risk = await listOf();
  check(risk.join() === expRisk.join() && risk.length < rows0.length && risk.length > rows0.filter(r => r.missed).length,
        'non tenus et marge faible (seuil ' + thr + ' sem) : ' + risk.join(', '));
  check(await page.evaluate(() => document.getElementById('review-scope').value) === 'risk', 'le perimetre est affiche dans la barre');
  await setField(page, 'review-scope', 'missed');
  check((await listOf()).join() === rows0.filter(r => r.missed).map(r => r.label).join(), 'perimetre « non tenus seulement »');
  await setField(page, 'review-scope', 'all');
  check((await listOf()).length === rows0.length, 'perimetre « tous les jalons partages »');
  check(await page.evaluate(() => !pertMeta.review), 'parcourir sans rien noter n\'ecrit rien dans le fichier');

  // ── 2) Regles de saisie ──────────────────────────────────────────────────────
  console.log('2) Decisions : regles de saisie');
  const before = await page.evaluate(() => JSON.stringify(pertGraph.serialize()));
  const LIV_NEW = R('Livraison proto').ef;              // engagement aligne sur la prevision
  await goTo(page, 'Livraison proto');
  await setField(page, 'review-due', LIV_NEW);
  let it = await page.evaluate(() => ({ sel: document.getElementById('review-decision').value,
    item: pertMeta.review && pertMeta.review.draft.items[pertReview.uid] }));
  check(it.sel === 'modifie' && it.item && it.item.decision === 'modifie' && it.item.due === LIV_NEW,
        'saisir un engagement passe la decision a « modifie »');
  await setField(page, 'review-decision', 'maintenu');
  it = await page.evaluate(() => ({ due: document.getElementById('review-due').value,
    item: pertMeta.review.draft.items[pertReview.uid] }));
  check(it.due === '' && !it.item, 'repasser a « maintenu » efface l\'engagement (et le jalon n\'est plus note)');
  await setField(page, 'review-due', R('Livraison proto').due);
  check(await page.evaluate(() => !pertMeta.review.draft.items[pertReview.uid]),
        'un engagement egal a l\'actuel n\'est pas une modification');
  await setField(page, 'review-due', LIV_NEW);
  await setField(page, 'review-text', 'Fabrication allongee de 3 sem.\nAccord Mecanique / Integration : <b>pas</b> de sous-traitance.');
  await goTo(page, 'Cartes disponibles');
  check(await page.evaluate(() => document.getElementById('review-decision').value === 'maintenu'
        && document.getElementById('review-text').value === ''), 'chaque jalon a SA decision : le suivant est vierge');
  await setField(page, 'review-due', '2026-04-06');
  await setField(page, 'review-decision', 'instruire');
  it = await page.evaluate(() => pertMeta.review.draft.items[pertReview.uid]);
  check(it && it.decision === 'instruire' && it.due === '', '« a instruire » : pas d\'engagement saisi');
  await setField(page, 'review-text', 'Risque approvisionnement composants, a chiffrer');
  await goTo(page, 'Dossier fige');
  await setField(page, 'review-text', 'RAS, maintenu');
  await goTo(page, 'Jalon client');
  await setField(page, 'review-due', '2026-06-01');
  await setField(page, 'review-ref', '  COPIL Système #12 ');
  const draft = await page.evaluate(() => pertMeta.review.draft);
  const labelsOf = (items) => page.evaluate((items) => Object.keys(items).map(u => pertSharedNodeByUid(u).properties.label).sort(), items);
  check((await labelsOf(draft.items)).join() === 'Cartes disponibles,Dossier fige,Jalon client,Livraison proto',
        'seuls les jalons changes sont notes (un texte seul suffit)');
  check(draft.date === TODAY && draft.ref === 'COPIL Système #12', 'date du jour et reference (espaces retires)');
  check(await page.evaluate(() => /4 décisions/.test(document.getElementById('review-summary').textContent)), 'la barre compte les decisions notees');
  check(await page.evaluate(() => JSON.stringify(pertGraph.serialize())) === before, 'noter des decisions ne touche pas au planning');
  // Ctrl+Z annule la derniere saisie.
  await page.evaluate(() => { pertHistoryCommit(); pertUndo(); });
  await tick(page);
  check(await page.evaluate(() => pertMeta.review.draft.ref === ''), 'Ctrl+Z annule la derniere saisie (la reference)');
  await page.evaluate(() => { pertRedo(); });
  await tick(page);
  check(await page.evaluate(() => pertMeta.review.draft.ref === 'COPIL Système #12'), 'Ctrl+Y la retablit');

  // ── 3) Compte rendu du relevé en cours ───────────────────────────────────────
  console.log('3) Compte rendu PowerPoint');
  const snapA = await page.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta }));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#review-pptx')]);
  const crName = dl.suggestedFilename();
  check(crName === 'COPIL_Systeme_12_2026_11_20_CR_Programme_X.pptx', 'nom « Ref_AAAA_MM_JJ_CR_NomDuPERT.pptx » — vu ' + crName);
  const crFile = path.join(D, crName);
  await dl.saveAs(crFile);
  let cr = await slidesOf(page, crFile);
  check(!cr.bad.length && cr.declared === cr.slides.length && cr.slides.length >= 5,
        'pptx : parties XML bien formees, ' + cr.slides.length + ' diapositives declarees' + (cr.bad.length ? ' — ' + cr.bad.join() : ''));
  const all = cr.slides.join(' || ');
  check(/Revue des engagements/.test(cr.slides[0]) && /relevé en cours/.test(cr.slides[0]) && /COPIL Système #12/.test(cr.slides[0]),
        'page de garde : titre, reference, relevé non clos signale');
  const dec = cr.slides.filter(s => /^Décisions/.test(s)).join(' ');
  check(/Livraison proto/.test(dec) && /Cartes disponibles/.test(dec) && /Dossier fige/.test(dec) && /Jalon client/.test(dec)
        && !/Retour d'essais/.test(dec), 'decisions : les quatre jalons changes, et eux seuls');
  check(/Modifié/.test(dec) && /À instruire/.test(dec) && /Maintenu/.test(dec) && /<b>pas<\/b>/.test(dec)
        && /Fabrication allongee de 3 sem\. \| Accord/.test(dec), 'decision, commentaire sur deux lignes (deux paragraphes), texte non interprete');
  const lotsSlide = cr.slides.find(s => /^Lots concernés/.test(s)) || '';
  check(/Mecanique/.test(lotsSlide) && /Electronique/.test(lotsSlide) && /Integration/.test(lotsSlide) && /Programme X/.test(lotsSlide),
        'lots concernes : porteurs (Mecanique, Electronique, Integration, pilote)');
  check(/Integration \| Retour d'essais \| Livraison proto/.test(lotsSlide) || /Integration[^|]*\|[^|]*\|\s*Livraison proto/.test(lotsSlide),
        'Integration doit appliquer la revue pour son abonnement a « Livraison proto » — vu ' + lotsSlide.slice(0, 300));
  const held = cr.slides.filter(s => /^Passent de « non tenu » à « tenu »/.test(s)).join(' ');
  check(/Livraison proto/.test(held) && /Jalon client/.test(held), 'synthese : « Livraison proto » et « Jalon client » passent a « tenu »');
  check(/restent non tenus/.test(all) && /à marge faible/.test(all), 'synthese : compteurs non tenus et marge faible');
  check(await page.evaluate(() => JSON.stringify({ g: pertGraph.serialize(), m: pertMeta })) === snapA,
        'exporter le compte rendu ne modifie ni le planning ni le fichier');

  // ── 4) Cloture ───────────────────────────────────────────────────────────────
  console.log('4) Cloture de la revue');
  await page.evaluate(() => pertHistoryCommit());
  let answers = [true, false];                 // clore : oui ; telecharger le CR : non
  const onDialog = d => { const a = answers.shift(); if (a) d.accept(); else d.dismiss(); };
  page.on('dialog', onDialog);
  await page.click('#review-closeout');
  await tick(page);
  page.off('dialog', onDialog);
  let st = await page.evaluate(() => ({ review: pertMeta.review, bar: !document.getElementById('review-bar').hidden,
    client: pertGraph._nodes.find(n => n.properties.label === 'Jalon client').properties.due_date,
    liv: pertDueISO(pertGraph._nodes.find(n => n.properties.label === 'Livraison proto')),
    clientMissed: pertGraph._nodes.find(n => n.properties.label === 'Jalon client').target_missed }));
  const entry = st.review && st.review.journal[0];
  check(st.review && !st.review.draft && st.review.journal.length === 1 && !st.bar, 'revue close : relevé fige dans le journal, barre fermee');
  check(entry && Object.keys(entry.items).length === 4 && entry.date === TODAY && entry.ref === 'COPIL Système #12',
        'le journal garde les quatre decisions, la date et la reference');
  check(entry && entry.items[R('Livraison proto').uid].before === R('Livraison proto').due
        && entry.items[R('Livraison proto').uid].due === LIV_NEW, 'chaque decision garde l\'engagement d\'avant');
  check(st.client === '2026-06-01' && !st.clientMissed, 'l\'engagement PORTE PAR LE PILOTE est modifie a la cloture (et tenu)');
  check(st.liv === R('Livraison proto').due, 'celui d\'un LOT ne l\'est pas : son fichier fait foi jusqu\'a ce qu\'il applique la revue');
  check(st.review.applied.indexOf(entry.id) !== -1, 'le planning du pilote compte la revue comme appliquee');
  await page.evaluate(() => { pertHistoryCommit(); pertUndo(); });
  await tick(page);
  st = await page.evaluate(() => ({ review: pertMeta.review,
    client: pertGraph._nodes.find(n => n.properties.label === 'Jalon client').properties.due_date }));
  check(st.review.draft && !st.review.journal.length && st.client === '2026-05-25', 'Ctrl+Z : la cloture est annulee en UN cran');
  await page.evaluate(() => pertRedo());
  await tick(page);
  check(await page.evaluate(() => pertMeta.review.journal.length === 1 && !pertMeta.review.draft), 'Ctrl+Y : la revue est de nouveau close');

  // Onglet Revues et constats du maitre.
  await page.evaluate(() => { pertOpenCollabDialog(); pertSelectCollabTab('revues'); });
  const tab = await page.evaluate(() => ({ journal: document.getElementById('collab-review-journal').innerText,
    btn: document.querySelectorAll('#collab-review-journal button.synth-goto').length }));
  check(/COPIL Système #12/.test(tab.journal) && tab.btn === 1, 'onglet Revues : la revue close et son compte rendu');
  const [dl2] = await Promise.all([page.waitForEvent('download'),
    page.click('#collab-review-journal button.synth-goto')]);
  const crFile2 = path.join(D, 'cr2.pptx');
  await dl2.saveAs(crFile2);
  cr = await slidesOf(page, crFile2);
  check(dl2.suggestedFilename() === crName && !/relevé en cours/.test(cr.slides[0]) && /^Décisions/.test(cr.slides[2] || ''),
        'compte rendu de la revue close : meme nom, plus « en cours »');
  await page.evaluate(() => pertSelectCollabTab('lots'));
  const an = await page.evaluate(() => document.getElementById('collab-anomalies').innerText);
  check(/« Mecanique » n'a pas appliqué la revue du 20\/11\/26 \(COPIL Système #12\) sur « Livraison proto »/.test(an),
        'le maitre signale le porteur qui n\'a pas encore applique la revue');
  check(/« Integration » planifie « Livraison proto » au 23\/03\/26, la revue du 20\/11\/26 \(COPIL Système #12\) l'a fixé au/.test(an)
        && /revue à appliquer dans ce lot/.test(an), '… et l\'abonne qui planifie encore sur l\'ancien engagement');
  await page.click('#collab-close');
  const master = await fx.saveAs(page, path.join(D, 'Programme_X.pert'), 'revue');

  // ── 5) Cote lot : appliquer la revue en une passe ───────────────────────────
  console.log('5) Les lots appliquent la revue depuis le fichier du pilote');
  // Q1 d'abord : la mise a jour des abonnements ne touche plus l'engagement.
  const pi = await fx.newApp(ctx, errors);
  await fx.load(pi, lots.integ);
  const pm = await fx.newApp(ctx, errors);
  await fx.load(pm, meca2);
  await fx.collabPick(pm, /Appliquer une revue/, [master]);
  await pm.waitForSelector('#review-apply-dialog');
  let rep = await pm.evaluate(() => ({ text: document.getElementById('review-apply-dialog').innerText,
    due: pertDueISO(pertGraph._nodes.find(n => n.properties.label === 'Livraison proto')),
    applied: pertMeta.review && pertMeta.review.applied }));
  check(rep.due === LIV_NEW && /publié par ce planning/.test(rep.text) && /Fabrication allongee/.test(rep.text),
        'Mecanique : son engagement publie prend la date decidee ; le compte rendu cite le commentaire');
  check(rep.applied && rep.applied.length === 1 && rep.applied[0] === entry.id, 'la revue est notee comme appliquee');
  await pm.click('#review-apply-close');
  await fx.collabPick(pm, /Appliquer une revue/, [master]);
  await pm.waitForSelector('#review-apply-dialog');
  rep = await pm.evaluate(() => document.getElementById('review-apply-dialog').innerText);
  check(/Aucune revue nouvelle/.test(rep), 're-appliquer la meme revue ne fait rien');
  await pm.click('#review-apply-close');
  const meca3 = await fx.saveAs(pm, path.join(D, 'Mecanique_rev3.pert'), 'revue COPIL 12 appliquee');

  await pi.evaluate(() => pertHistoryCommit());
  await fx.collabPick(pi, /Mettre à jour/, [meca3]);
  await pi.waitForSelector('#shared-refresh-dialog');
  rep = await pi.evaluate(() => ({ text: document.getElementById('shared-refresh-dialog').innerText,
    due: pertDueISO(pertGraph._nodes.find(n => n.properties.label === 'Livraison proto')) }));
  check(rep.due === '2026-03-23' && /engagement publié 06\/04\/26|engagement publié \d\d\/\d\d\/26 ≠ engagement retenu 23\/03\/26/.test(rep.text)
        && /se change en revue/.test(rep.text), 'Q1 : mettre a jour ses abonnements GARDE l\'engagement retenu, et le dit');
  await pi.click('#shared-refresh-close');
  await fx.collabPick(pi, /Appliquer une revue/, [master]);
  await pi.waitForSelector('#review-apply-dialog');
  rep = await pi.evaluate(() => {
    const integ = pertGraph._nodes.find(n => n.properties.label === 'Integration');
    return { text: document.getElementById('review-apply-dialog').innerText,
      due: pertDueISO(pertGraph._nodes.find(n => n.properties.label === 'Livraison proto')),
      es: pertIsoLocal(pertOffsetToDate(integ.es)) };
  });
  check(rep.due === LIV_NEW && /abonnement/.test(rep.text), 'Integration : son ABONNEMENT prend la date decidee, en une passe');
  check(rep.es >= LIV_NEW, 'et la tache qui en depend se cale dessus (' + rep.es + ')');
  // 04/12/2026 : appliquer la revue met aussi les abonnements a jour depuis le fichier du
  // pilote. Celui-ci porte encore l'ANCIEN engagement de « Livraison proto » (Mecanique
  // ne l'a pas encore integre au maitre) : ce n'est PAS un ecart, c'est la revue.
  rep = await pi.evaluate(() => {
    const t = document.getElementById('review-apply-refresh');
    const rows = t ? Array.from(t.querySelectorAll('tr')).map(r => r.innerText) : [];
    return { liv: rows.find(r => /Livraison proto/.test(r)) || '', cart: rows.find(r => /Cartes disponibles/.test(r)) || '',
      fc: (pertSharedInfo(pertGraph._nodes.find(n => n.properties.label === 'Cartes disponibles')) || {}).forecast_from || '' };
  });
  check(/décidé en revue du 20\/11\/26/.test(rep.liv) && !/≠/.test(rep.liv),
        'application : abonnements mis a jour dans la foulee, l\'engagement decide n\'est pas pris pour un ecart — vu « ' + rep.liv + ' »');
  check(!!rep.cart && /Programme X/.test(rep.fc), 'la prevision est relue dans le fichier du pilote (' + rep.fc + ')');
  await pi.click('#review-apply-close');
  const integ2 = await fx.saveAs(pi, path.join(D, 'Integration_rev2.pert'), 'revue appliquee');

  const pe = await fx.newApp(ctx, errors);
  await fx.load(pe, lots.elec);
  await pe.evaluate(() => pertHistoryCommit());
  const dueE = await pe.evaluate(() => pertDueISO(pertGraph._nodes.find(n => n.properties.label === 'Cartes disponibles')));
  await fx.collabPick(pe, /Appliquer une revue/, [master]);
  await pe.waitForSelector('#review-apply-dialog');
  rep = await pe.evaluate(() => ({ text: document.getElementById('review-apply-dialog').innerText,
    due: pertDueISO(pertGraph._nodes.find(n => n.properties.label === 'Cartes disponibles')) }));
  check(rep.due === dueE && /À instruire/.test(rep.text) && /approvisionnement/.test(rep.text),
        'Electronique : « a instruire » est rapporte avec son commentaire, sans rien modifier');
  await pe.click('#review-apply-close');
  // Un engagement change HORS revue.
  await pe.evaluate(() => {
    pertGraph._nodes.find(n => n.properties.label === 'Cartes disponibles').properties.due_date = '2026-03-30';
    pertRecalc();
  });
  const elec2 = await fx.saveAs(pe, path.join(D, 'Electronique_rev2.pert'), 'hors revue');

  // ── 6) Resynchronisation ─────────────────────────────────────────────────────
  console.log('6) Resynchronisation du maitre');
  await fx.sync(page, [meca3, integ2, elec2]);
  const sy = await page.evaluate(() => ({
    shared: Array.from(document.querySelectorAll('#asm-content .asm-lot-shared')).map(e => e.textContent).join(' | '),
    anomalies: (document.getElementById('asm-anomalies') || {}).innerText || '' }));
  check(/Livraison proto/.test(sy.shared) && /\(décision de la revue du 20\/11\/26 \(COPIL Système #12\)\)/.test(sy.shared),
        'l\'engagement venu de la revue est annonce comme tel');
  check(/Cartes disponibles/.test(sy.shared) && /modifié hors revue/.test(sy.shared), 'un engagement modifie HORS revue est signale');
  check(!/n'a pas appliqué/.test(sy.anomalies) && !/revue à appliquer/.test(sy.anomalies),
        'la revue appliquee partout : plus de constat a son sujet');
  check(/Integration/.test(sy.anomalies) && /Cartes disponibles/.test(sy.anomalies) && /écart à trancher en revue/.test(sy.anomalies),
        'l\'abonne d\'un engagement modifie hors revue : ecart « a trancher en revue »');
  await page.click('#asm-apply');
  await page.waitForSelector('#collab-dialog[style*="flex"]');
  await page.click('#collab-close');

  // ── 7) Le relevé est une donnee ──────────────────────────────────────────────
  console.log('7) Lecture d\'un fichier : filtre, persistance');
  const persisted = await page.evaluate(() => {
    const data = pertSerializeProject();
    const j = JSON.stringify(data.meta.review);
    pertApplyProject(JSON.parse(JSON.stringify(data)));
    return { same: JSON.stringify(pertMeta.review) === j, n: pertMeta.review.journal.length };
  });
  check(persisted.same && persisted.n === 1, 'le journal des revues est sauvegarde et relu a l\'identique');
  const hostile = await page.evaluate(() => {
    const r = pertReviewSanitize({
      draft: { id: 'rv-x', date: '2026-13-45', ref: 'R'.repeat(300), items: {
        'j-ok': { decision: 'modifie', due: '2026-05-04', text: 'a' + String.fromCharCode(7) + 'b' },
        'pas un uid !': { decision: 'modifie', due: '2026-05-04' },
        'j-vide': { decision: 'maintenu', text: '' },
        'j-bizarre': { decision: 'supprimer', text: 'x' } } },
      journal: [{ id: '<script>', items: {} }, 'n importe quoi'],
      applied: ['ok-1', { a: 1 }, '../x'] });
    return { ok: r.draft.items['j-ok'], bad: !!r.draft.items['pas un uid !'], vide: !!r.draft.items['j-vide'],
             bizarre: r.draft.items['j-bizarre'], date: r.draft.date, ref: r.draft.ref.length,
             journal: r.journal.length, applied: r.applied.join() };
  });
  check(hostile.ok && hostile.ok.text === 'ab' && !hostile.bad && !hostile.vide && hostile.bizarre.decision === 'maintenu'
        && hostile.date === '' && hostile.ref === 40 && hostile.journal === 0 && hostile.applied === 'ok-1',
        'champs venus d\'un fichier filtres (uid, decision, date, longueur, caracteres de controle, identifiants)');
  check(await page.evaluate(() => { const d = pertSerializeProject(); return !('review' in d.meta) || !!d.meta.review; })
        && await pi.evaluate(() => { pertGraph.clear(); pertApplyProject(JSON.parse(JSON.stringify(Object.assign(pertSerializeProject(), { meta: { title: 'vierge', unit: 'j' } })))); return !('review' in pertSerializeProject().meta); }),
        'un planning sans revue s\'ecrit sans la cle');

  // ── 9) Engagement en T0 + X (demande utilisateur du 21/11/2026) ──────────────
  console.log('9) Jalon regle en T0 + X : engagement saisi et affiche en T0 + X');
  // Lot « Optique » (T0 02/02/26) publie un jalon en T0+5 sem, non tenu (polissage 6 sem) ;
  // lot « Banc » (T0 05/01/26) s'y abonne ; le pilote porte « Revue client » en T0+10.
  const po = await fx.newApp(ctx, errors);
  await fx.build(po, { title: 'Optique', t0: '2026-02-02', unit: 'sem' }, {
    nodes: [['pol', 'activity', { label: 'Polissage', duration: 6 }, 80, 80],
            ['opt', 'milestone', { label: 'Optiques livrees', due_mode: 'offset', due_offset: 5 }, 400, 90]],
    links: [['pol', 'opt']], publish: ['opt'] });
  const opt1 = await fx.saveAs(po, path.join(D, 'Optique_rev1.pert'), 'Premier jet');
  const pk = await fx.newApp(ctx, errors);
  await pk.evaluate(() => Object.assign(window.pertMeta, { title: 'Banc', t0: '2026-01-05', unit: 'sem' }));
  await fx.subscribe(pk, opt1, ['Optiques livrees']);
  await fx.build(pk, { title: 'Banc', t0: '2026-01-05', unit: 'sem' }, {
    nodes: [['mont', 'activity', { label: 'Montage optique', duration: 2 }, 400, 80]],
    links: [['@Optiques livrees', 'mont']] });
  const banc1 = await fx.saveAs(pk, path.join(D, 'Banc_rev1.pert'), 'Premier jet');
  const copyMode = await pk.evaluate(() => pertGraph._nodes.find(n => n.properties.label === 'Optiques livrees').properties.due_mode);
  const py = await fx.newApp(ctx, errors);
  await py.evaluate((t) => { window.pertSuiviToday = t; Object.assign(window.pertMeta, { title: 'Programme Y', t0: '2026-01-05', unit: 'sem' }); }, TODAY);
  await fx.sync(py, [opt1, banc1]);
  await py.click('#asm-apply');
  await py.waitForSelector('#collab-dialog[style*="flex"]');
  await py.click('#collab-close');
  await py.evaluate(() => {
    const g = window.pertGraph;
    const mont = g._nodes.find(n => n.properties.label === 'Montage optique');
    const j = LiteGraph.createNode('pert/milestone');
    Object.assign(j.properties, { label: 'Revue client', due_mode: 'offset', due_offset: 10 });
    j.pos = [mont.pos[0] + 300, mont.pos[1]];
    g.add(j);
    mont.connect(0, j, freeInputSlot(j));
    pertRecalc();
    if (!pertSharedPublish(j)) throw new Error('publication refusee');
    pertRecalc();
    pertHistoryCommit();
  });
  let o = await py.evaluate(() => {
    const opt = pertSharedNodeByUid(pertSharedRows().find(r => r.label === 'Optiques livrees').uid);
    const ref = pertReviewOffsetRef(opt);
    return { ref: ref && { offset: ref.offset, t0: ref.t0 }, due: pertDueISO(opt), lotNode: pertIsLotNode(opt) };
  });
  check(copyMode === 'date' && o.lotNode && o.ref && o.ref.offset === 5 && o.ref.t0 === '2026-02-02' && o.due === '2026-03-09',
        'le maitre connait le reglage T0+5 du lot porteur (son T0 a lui), la copie de l\'abonne reste en date');
  await py.evaluate(() => pertReviewStart('all'));
  await tick(py);
  await goTo(py, 'Optiques livrees');
  o = await py.evaluate(() => ({ info: document.getElementById('review-info').textContent,
    off: getComputedStyle(document.getElementById('review-offset-field')).display !== 'none',
    date: getComputedStyle(document.getElementById('review-due-field')).display !== 'none',
    t0: document.getElementById('review-offset-t0').textContent }));
  check(/engagement T0\+5 sem \(09\/03\/26\)/.test(o.info) && o.off && !o.date && /02\/02\/26/.test(o.t0),
        'barre : engagement affiche en T0+5 sem, saisie en T0 + X depuis le T0 du lot');
  await setField(py, 'review-offset', '7');
  o = await py.evaluate(() => ({ it: pertReviewItem(pertReview.uid), eq: document.getElementById('review-offset-date').textContent }));
  check(o.it.decision === 'modifie' && o.it.offset === 7 && o.it.due === '2026-03-23' && /23\/03\/26/.test(o.eq),
        'T0+7 saisi : decision « modifie », date equivalente calculee dans le repere du lot (23/03/26)');
  await setField(py, 'review-offset', '5');
  check(await py.evaluate(() => !(pertReviewDraft(false) || { items: {} }).items[pertReview.uid]),
        'T0+X egal a l\'engagement actuel : pas une modification');
  await setField(py, 'review-offset', '7');
  await goTo(py, 'Revue client');
  check(await py.evaluate(() => /T0\+10 sem/.test(document.getElementById('review-info').textContent)
        && getComputedStyle(document.getElementById('review-offset-field')).display !== 'none'),
        'un engagement du pilote en T0 + X se saisit aussi en T0 + X');
  await setField(py, 'review-offset', '12');
  await py.evaluate(() => pertReviewStop());
  o = await py.evaluate(() => {
    const deck = pertBuildReviewDeck(pertReviewReport());
    return deck.slides.map(sl => sl.shapes.map(sh => (sh.paras || []).join('') + JSON.stringify(sh.rows || '')).join(' ')).join(' ');
  });
  check(/T0\+5 sem \(09\/03\/26\)/.test(o) && /T0\+7 sem \(23\/03\/26\)/.test(o) && /T0\+12 sem \(30\/03\/26\)/.test(o),
        'compte rendu : engagement et nouvel engagement en T0 + X, date equivalente entre parentheses');
  await py.evaluate(() => { pertHistoryCommit(); pertReviewClose(); });
  o = await py.evaluate(() => { const p = pertGraph._nodes.find(n => n.properties.label === 'Revue client').properties;
    return { mode: p.due_mode, off: p.due_offset }; });
  check(o.mode === 'offset' && o.off === 12, 'cloture : l\'engagement du pilote reste en T0 + X, au nouveau decalage');
  await py.evaluate(() => { pertOpenCollabDialog(); pertSelectCollabTab('lots'); });
  o = await py.evaluate(() => document.getElementById('collab-anomalies').innerText);
  check(/« Optique » n'a pas appliqué .* engagement décidé à T0\+7 sem \(23\/03\/26\), son fichier porte T0\+5 sem/.test(o),
        'le maitre signale le porteur en retard d\'application, en T0 + X');
  await py.click('#collab-close');
  const masterY = await fx.saveAs(py, path.join(D, 'Programme_Y.pert'), 'revue');
  await fx.collabPick(po, /Appliquer une revue/, [masterY]);
  await po.waitForSelector('#review-apply-dialog');
  o = await po.evaluate(() => { const p = pertGraph._nodes.find(n => n.properties.label === 'Optiques livrees').properties;
    return { mode: p.due_mode, off: p.due_offset, text: document.getElementById('review-apply-dialog').innerText }; });
  check(o.mode === 'offset' && o.off === 7 && /T0\+5 sem \(09\/03\/26\) → T0\+7 sem \(23\/03\/26\)/.test(o.text),
        'le lot porteur applique la revue en T0 + X : son jalon reste regle en T0 + X (T0+7)');
  await po.click('#review-apply-close');
  const opt2 = await fx.saveAs(po, path.join(D, 'Optique_rev2.pert'), 'revue appliquee');
  await fx.collabPick(pk, /Appliquer une revue/, [masterY]);
  await pk.waitForSelector('#review-apply-dialog');
  o = await pk.evaluate(() => { const p = pertGraph._nodes.find(n => n.properties.label === 'Optiques livrees').properties;
    return { mode: p.due_mode, date: p.due_date }; });
  check(o.mode === 'date' && o.date === '2026-03-23', 'l\'abonne recoit la date equivalente (regle 2 : une copie porte une date)');
  await pk.click('#review-apply-close');
  const banc2 = await fx.saveAs(pk, path.join(D, 'Banc_rev2.pert'), 'revue appliquee');
  await fx.sync(py, [opt2, banc2]);
  o = await py.evaluate(() => ({
    shared: Array.from(document.querySelectorAll('#asm-content .asm-lot-shared')).map(e => e.textContent).join(' | '),
    anomalies: (document.getElementById('asm-anomalies') || {}).innerText || '' }));
  check(/Optiques livrees/.test(o.shared) && /décision de la revue/.test(o.shared) && !/hors revue/.test(o.shared)
        && !/n'a pas appliqué|revue à appliquer/.test(o.anomalies),
        'resynchronisation : engagement venu de la revue, plus aucun constat');
  await py.click('#asm-apply');
  await py.waitForSelector('#collab-dialog[style*="flex"]');
  await py.click('#collab-close');
  o = await py.evaluate(() => pertReviewOffsetRef(pertSharedNodeByUid(pertSharedRows().find(r => r.label === 'Optiques livrees').uid)));
  check(o && o.offset === 7, 'apres integration, le maitre lit le nouveau reglage T0+7 du lot');

  // ── 10) Retrait d'un lot pendant une revue (04/12/2026) ──────────────────────
  console.log('10) Retrait d\'un lot : decisions perdues, jalons que plus rien ne calcule');
  // Relevé en cours sur deux jalons : « Retour d'essais » (publie par Integration, attendu
  // par aucun autre lot) et « Livraison proto » (publie par Mecanique, attendu par Integration).
  await page.evaluate(() => {
    pertHistoryCommit();
    pertReviewEdit(pertSharedRows().find(r => r.label === "Retour d'essais").uid, { text: 'a suivre' });
    pertReviewEdit(pertSharedRows().find(r => r.label === 'Livraison proto').uid, { text: 'tendu' });
    pertHistoryCommit();
  });
  o = await page.evaluate(() => {
    const id = t => pertMeta.assembly.lots.find(l => l.title === t).lot_id;
    return { integ: pertReviewRemovalImpact(id('Integration')), meca: pertReviewRemovalImpact(id('Mecanique')) };
  });
  check(o.integ.lost.join() === "Retour d'essais" && !o.integ.unbound.length,
        'retirer Integration ferait PERDRE la decision sur « Retour d\'essais » — vu ' + JSON.stringify(o.integ));
  check(o.meca.unbound.indexOf('Livraison proto') !== -1 && !o.meca.lost.length,
        'retirer Mecanique laisserait « Livraison proto » SANS CALCUL — vu ' + JSON.stringify(o.meca));
  // Le bouton ✕ du tableau des lots le dit dans sa confirmation (refusee ici).
  await page.evaluate(() => { pertOpenCollabDialog(); pertSelectCollabTab('lots'); });
  let msg = '';
  page.once('dialog', d => { msg = d.message(); d.dismiss(); });
  await page.evaluate(() => {
    const row = Array.from(document.querySelectorAll('#collab-dialog tr')).find(r => /^Mecanique/.test(r.innerText));
    Array.from(row.querySelectorAll('button')).find(b => b.textContent === '✕').click();
  });
  await tick(page);
  check(/plus rien ne calculera : .*Livraison proto/.test(msg), 'confirmation du retrait : avertissement sur la revue en cours');
  await page.click('#collab-close');
  // Retrait effectif de Mecanique : « Livraison proto » reste (Integration l'attend), sans calcul.
  await page.evaluate(() => { pertAsmRemoveLot(pertMeta.assembly.lots.find(l => l.title === 'Mecanique').lot_id); });
  o = await page.evaluate(() => {
    const r = pertSharedRows().find(x => x.label === 'Livraison proto');
    return r && { unbound: r.unbound, fed: r.fed, risk: pertReviewInScope(r, 'risk'), missed: pertReviewInScope(r, 'missed') };
  });
  check(o && /Mecanique/.test(o.unbound) && !o.fed && o.risk && !o.missed,
        'jalon sans calcul : marque, et parcouru par le perimetre « non tenus et marge faible » — vu ' + JSON.stringify(o));
  await page.evaluate(() => pertReviewStart('risk'));
  await tick(page);
  await goTo(page, 'Livraison proto');
  check(await page.evaluate(() => /plus rien ne calcule sa date \(lot propriétaire « Mecanique » non synchronisé\)/
        .test(document.getElementById('review-info').textContent)), 'la barre de revue le dit');
  await page.evaluate(() => pertReviewStop());
  // « Dossier fige » (Mecanique, attendu par Electronique) l'est aussi ; rien d'autre.
  check(await page.evaluate(() => pertSharedRows().filter(r => r.unbound).map(r => r.label).sort().join()) === 'Dossier fige,Livraison proto',
        'seuls les jalons publies par le lot retire et encore attendus sont marques (pas ceux du pilote ni des lots integres)');
  // Un lot qui applique la revue depuis un maitre ou le jalon n'est plus calcule garde la
  // prevision qu'il connaissait (la copie du maitre n'en porte plus).
  const masterNoMeca = await fx.saveAs(page, path.join(D, 'Programme_X_sans_meca.pert'), 'Mecanique retire');
  const pj = await fx.newApp(ctx, errors);
  await fx.load(pj, integ2);
  const fc0 = await pj.evaluate(() => (pertSharedInfo(pertGraph._nodes.find(n => n.properties.label === 'Livraison proto')) || {}).forecast || '');
  await fx.collabPick(pj, /Appliquer une revue/, [masterNoMeca]);
  await pj.waitForSelector('#review-apply-dialog');
  o = await pj.evaluate(() => ({ fc: (pertSharedInfo(pertGraph._nodes.find(n => n.properties.label === 'Livraison proto')) || {}).forecast || '',
    refresh: !!document.getElementById('review-apply-refresh') }));
  check(!!fc0 && o.fc === fc0 && o.refresh, 'prevision conservee quand la copie lue n\'en porte plus (' + fc0 + ' / ' + o.fc + ')');
  await pj.click('#review-apply-close');
  // On retire maintenant Integration : « Retour d'essais » disparait, et « Livraison proto »
  // aussi (plus aucun lot ne l'attend) — deux decisions perdues.
  await page.evaluate(() => { pertAsmRemoveLot(pertMeta.assembly.lots.find(l => l.title === 'Integration').lot_id); });
  check(await page.evaluate(() => pertReviewLostItems().length === 2), 'la cloture saura dire que deux decisions seront abandonnees');
  msg = '';
  page.once('dialog', d => { msg = d.message(); d.dismiss(); });
  await page.evaluate(() => pertReviewOnClose());
  await tick(page);
  check(/2 décision\(s\) portent sur des jalons qui ne sont plus dans ce planning/.test(msg),
        'confirmation de cloture : la decision perdue est annoncee');

  // ── 8) Bundle ────────────────────────────────────────────────────────────────
  console.log('8) Bundle livre');
  const pb = await fx.newApp(ctx, errors, true);
  await fx.load(pb, master);
  const b = await pb.evaluate(() => {
    const e = pertMeta.review && pertMeta.review.journal[0];
    const deck = e && pertBuildReviewDeck(Object.assign({ closed: true }, e));
    return { n: deck ? deck.slides.length : 0, zip: deck ? !!fflate.unzipSync(pertPptxBuild(deck))['ppt/presentation.xml'] : false,
             menu: typeof pertReviewStartApply === 'function' };
  });
  check(b.n >= 5 && b.zip && b.menu, 'le bundle relit le journal et produit le compte rendu (' + b.n + ' diapositives)');

  if (errors.length) { console.log(errors.join('\n')); failures++; }
  await browser.close();
  console.log(failures ? '\n' + failures + ' echec(s)' : '\nTout est OK');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

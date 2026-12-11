// Projet de reference ALCYON : un programme fictif complet (bouee oceanographique
// autonome), FABRIQUE PAR L'APPLICATION ELLE-MEME dans un vrai navigateur — creer,
// publier, s'abonner, synchroniser, mener et appliquer une revue, sauvegarder passent
// par le code livre. Il exerce toutes les fonctions de PertFlow et les subtilites du
// moteur, et sert de jeu de comparaison « dos a dos » avec une autre implementation.
//
//   node tools/projet-reference.js [repertoire]    (defaut : exemples/projet-reference)
//
// REPRODUCTIBLE : l'horloge de la page est FIGEE (chaque sauvegarde est datee de
// l'etape de l'histoire qu'elle represente) et le hasard est TIRE D'UNE GRAINE (uid,
// lot_id). Deux executions donnent des fichiers identiques octet pour octet, tant que
// l'application ne change pas. Recit, intervenants et etat du planning : LISEZMOI.md.

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

const OUT = path.resolve(process.argv[2] || path.join(lib.ROOT || path.resolve(__dirname, '..'), 'exemples', 'projet-reference'));
const TMP = path.join(OUT, '.etapes');           // revisions intermediaires (supprimees a la fin)
const errors = [];
let seedCounter = 1;

// ─── Page figee : horloge et hasard deterministes ────────────────────────────────
function freeze(arg) {
  const RealDate = Date;
  let now = RealDate.parse(arg.now);
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(now); else super(...a); }
    static now() { return now; }
  }
  window.Date = FakeDate;
  window.refSetNow = (s) => { now = RealDate.parse(s); };
  let t = arg.seed >>> 0;
  Math.random = function () {                       // mulberry32
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  // Pas de sauvegarde de recuperation : elle ferait dependre une page de la precedente.
  try { localStorage.clear(); } catch (e) { /* file:// sans stockage */ }
}

// Fonctions de construction, definies DANS la page.
function helpers() {
  window.N = (label) => {
    const n = pertGraph._nodes.find(x => (x.properties.label || x.properties.text) === label);
    if (!n) throw new Error('noeud introuvable : ' + label);
    return n;
  };
  window.Nopt = (label) => pertGraph._nodes.find(x => (x.properties.label || x.properties.text) === label) || null;
  // spec : { meta, groups, nodes:[{k,t,p,pre,at}], publish:[k], layout:bool }
  window.refBuild = (spec) => {
    const g = pertGraph, by = {};
    if (spec.meta) Object.assign(pertMeta, spec.meta);
    if (spec.groups) Object.assign(pertGroups(), spec.groups);
    const find = (k) => k[0] === '@' ? N(k.slice(1)) : (by[k] || (() => { throw new Error('cle inconnue ' + k); })());
    spec.nodes.forEach(s => {
      const n = LiteGraph.createNode('pert/' + s.t);
      const p = Object.assign({}, s.p);
      if (s.t === 'activity' && p.group && spec.groups && spec.groups[p.group]) p.color = spec.groups[p.group];
      Object.assign(n.properties, p);
      if (s.t === 'activity') n.color = n.properties.color;
      n.pos = [0, 0];
      if (n.updateSize) n.updateSize();
      g.add(n);
      by[s.k] = n;
    });
    spec.nodes.forEach(s => (s.pre || []).forEach(k => {
      const src = find(k), dst = by[s.k];
      src.connect(0, dst, freeInputSlot(dst));
    }));
    spec.nodes.filter(s => s.t === 'risk').forEach(s => {
      by[s.k].properties.covers = (s.covers || []).map(k => find(k).properties.uid);
    });
    pertRecalc();
    if (spec.layout !== false) pertAutoLayout();
    // Labels (et positions imposees) poses apres la reorganisation, pres d'un noeud.
    spec.nodes.forEach(s => {
      if (!s.at) return;
      const ref = s.at[0] ? find(s.at[0]) : null;
      by[s.k].pos = ref ? [ref.pos[0] + s.at[1], ref.pos[1] + s.at[2]] : [s.at[1], s.at[2]];
    });
    (spec.publish || []).forEach(k => { if (!pertSharedPublish(find(k))) throw new Error('publication refusee : ' + k); });
    document.getElementById('project-title').textContent = pertMeta.title;
    pertRecalc();
    pertHistoryCommit();
    return Object.keys(by).length;
  };
  // Avancement deduit de la date du point : termine avant, en cours a cheval, puis
  // les exceptions nommees (retards et avances voulus par le recit).
  window.refProgress = (today, overrides) => {
    const t = pertDateToOffset(today);
    pertGraph._nodes.filter(n => n.type === 'pert/activity' && !n.properties.lot).forEach(n => {
      let st = 'NON_COMMENCE';
      if (n.ef !== null && n.ef <= t) st = 'TERMINE';
      else if (n.es !== null && n.es < t) st = 'EN_COURS';
      n.properties.progress = st;
    });
    Object.keys(overrides || {}).forEach(l => { N(l).properties.progress = overrides[l]; });
    pertRecalc();
  };
  // Dates calculees des jalons (pour regler le recit).
  window.refReport = () => pertGraph._nodes.filter(n => n.type === 'pert/milestone').map(n => ({
    label: n.properties.label, efo: n.ef, dueo: pertMilestoneHasDue(n) ? pertMilestoneDueOffset(n) : null, ef: pertIsoLocal ? (n.ef === null ? null : pertIsoLocal(pertOffsetToDate(n.ef))) : null,
    due: pertDueISO ? pertDueISO(n) : '', slack: n.slack, missed: n.target_missed, crit: n.is_critical,
    shared: n.properties.shared ? (pertSharedIsCopy(n) ? 'copie' : 'publie') : '',
  }));
}

async function newApp(ctx, now) {
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('dialog', d => d.accept());
  await page.addInitScript(freeze, { now, seed: 1000 + seedCounter++ });
  await lib.openApp(page);
  await page.evaluate(helpers);
  return page;
}

async function at(page, now) { await page.evaluate((s) => refSetNow(s), now); }

async function save(page, file, author, comment, now) {
  if (now) await at(page, now);
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(([a, c]) => { pertHistoryCommit(); pertSaveProject({ author: a, comment: c }); }, [author, comment]),
  ]);
  await dl.saveAs(file);
  return file;
}

async function load(page, file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  await page.evaluate((d) => pertApplyProject(d), data);
  await page.waitForTimeout(150);
  await page.evaluate(() => pertHistoryCommit());
}

async function collabMenu(page, motif) {
  await page.click('#btn-collab');
  await page.waitForSelector('.litegraph.litecontextmenu .litemenu-entry');
  await page.evaluate((src) => {
    const re = new RegExp(src);
    const e = Array.from(document.querySelectorAll('.litegraph.litecontextmenu .litemenu-entry')).find(x => re.test(x.textContent));
    if (!e) throw new Error('entree absente du menu Partage : ' + src);
    e.click();
  }, motif.source);
}
async function collabPick(page, motif, files) {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), collabMenu(page, motif)]);
  await fc.setFiles(files);
  await page.waitForTimeout(300);
}
async function subscribe(page, file, labels) {
  await collabPick(page, /S'abonner/, file);
  await page.waitForSelector('#shared-sub-dialog');
  for (const label of labels) {
    await page.evaluate((l) => {
      const row = Array.from(document.querySelectorAll('#shared-sub-list button.ls-row')).find(r => r.querySelector('.lk-name').textContent === l);
      if (!row) throw new Error('jalon partage introuvable : ' + l);
      row.click();
    }, label);
  }
  await page.click('#shared-sub-close');
  await page.evaluate(() => pertHistoryCommit());
}
async function sync(page, files) {
  await collabPick(page, /Synchroniser/, files);
  await page.waitForSelector('#asm-dialog');
  await page.click('#asm-apply');
  await page.waitForSelector('#collab-dialog[style*="flex"]');
  await page.click('#collab-close');
  await page.evaluate(() => pertHistoryCommit());
}

// ─── Petit langage de description ────────────────────────────────────────────────
// A(cle, libelle, duree, groupe, responsable, macro, predecesseurs, extra)
const A = (k, label, duration, group, responsible, macro, pre, extra) =>
  ({ k, t: 'activity', pre, p: Object.assign({ label, duration, group, responsible, macro_task: macro || '' }, extra || {}) });
// M(cle, libelle, cible, predecesseurs, extra) — cible : 'AAAA-MM-JJ' (date), nombre (T0 + X), null
const M = (k, label, due, pre, extra) => {
  const p = { label };
  if (typeof due === 'string') Object.assign(p, { due_mode: 'date', due_date: due });
  else if (typeof due === 'number') Object.assign(p, { due_mode: 'offset', due_offset: due });
  return { k, t: 'milestone', pre, p: Object.assign(p, extra || {}) };
};
const L = (k, text, at, extra) => ({ k, t: 'label', at, p: Object.assign({ text }, extra || {}) });
const R = (k, label, covers, extra) => ({ k, t: 'risk', covers, p: Object.assign({ label }, extra || {}) });
const D = (ref, name, scope) => ({ ref, name, scope });

const UNIT = 'j';
module.exports = { A, M, L, R, D };

// Les plannings eux-memes sont decrits dans projet-reference-donnees.js.
const data = require('./projet-reference-donnees');

(async () => {
  fs.mkdirSync(TMP, { recursive: true });
  const { browser, ctx } = await lib.launch({ timezoneId: 'Europe/Paris' });
  try {
    await data.scenario({ ctx, newApp, at, save, load, subscribe, sync, collabPick, collabMenu, OUT, TMP, UNIT });
  } finally {
    await browser.close();
  }
  if (errors.length) { console.error('Erreurs de page :\n  ' + errors.join('\n  ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });

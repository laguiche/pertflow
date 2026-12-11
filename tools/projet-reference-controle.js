// Controle du projet de reference ALCYON : rouvre chaque planning dans l'application,
// releve son etat (comptes, jalons, analyse, verification, suivi, anomalies du maitre)
// et declenche CHAQUE export disponible, pour prouver qu'il produit un fichier.
//
//   node tools/projet-reference-controle.js [repertoire] [--json fichier]
//
// Date du point imposee : 11/12/2026 (window.pertSuiviToday), fuseau Europe/Paris.

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

const args = process.argv.slice(2);
const jsonOut = args.indexOf('--json') !== -1 ? args[args.indexOf('--json') + 1] : null;
const DIR = path.resolve(args.find((a, i) => a[0] !== '-' && args[i - 1] !== '--json') || path.join(lib.ROOT, 'exemples', 'projet-reference'));
const TODAY = '2026-12-11';

async function grab(page, trigger, arg) {
  const dl = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await page.evaluate(trigger, arg);
  const d = await dl;
  if (!d) return null;
  const f = await d.path();
  return { name: d.suggestedFilename(), size: fs.statSync(f).size };
}

(async () => {
  const { browser, ctx } = await lib.launch({ timezoneId: 'Europe/Paris' });
  const out = {};
  let failures = 0;
  const files = fs.readdirSync(DIR).filter(f => /^ALCYON_.*\.pert$/.test(f)).sort();
  for (const file of files) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await lib.openApp(page);
    const data = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8'));
    await page.evaluate(([d, t]) => { window.pertSuiviToday = t; pertApplyProject(d); }, [data, TODAY]);
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => {
      const g = pertGraph, m = pertMeta;
      const by = (t) => g._nodes.filter(n => n.type === 'pert/' + t);
      const iso = (o) => (o === null || o === undefined) ? '' : pertIsoLocal(pertOffsetToDate(o));
      const v = pertVerifyPlanning();
      const an = pertBuildAnalyses(g, pertBuildAdjacency(g));
      const acts = by('activity');
      return {
        title: m.title, t0: m.t0, unit: m.unit, revision: m.revision, history: (m.history || []).length,
        lot_id: m.lot_id, master: !!(m.assembly && m.assembly.lots && m.assembly.lots.length),
        lots: m.assembly && m.assembly.lots ? m.assembly.lots.length : 0,
        counts: { activites: acts.length, jalons: by('milestone').length, labels: by('label').length, risques: by('risk').length,
                  liens: Object.keys(g.links).length },
        recalcError: window.pertRecalcError ? String(window.pertRecalcError) : '',
        fin: iso(Math.max.apply(null, g._nodes.filter(n => n.ef !== null && n.ef !== undefined).map(n => n.ef))),
        verify: v.checks.map(c => c.title + ' (' + (c.items ? c.items.length : '?') + ')'),
        analyses: an.map(a => a.title + ' (' + a.rows.length + ')'),
        progress: ['TERMINE', 'EN_COURS', 'NON_COMMENCE'].map(s => acts.filter(n => !n.properties.lot && n.properties.progress === s).length),
        review: m.review ? { journal: (m.review.journal || []).length, draft: m.review.draft ? Object.keys(m.review.draft.items || {}).length : 0,
                             applied: (m.review.applied || []).length } : null,
        strategy: m.strategy ? Object.keys(m.strategy) : [],
        milestones: by('milestone').map(n => ({ label: n.properties.label, ef: iso(n.ef), due: pertDueISO(n), slack: n.slack,
          missed: !!n.target_missed, crit: !!n.is_critical, tag: n.properties.tag || '',
          shared: n.properties.shared ? (pertSharedIsCopy(n) ? 'abonnement' : 'publié') : '',
          strategic: n.properties.strategic === true, deliv: (n.properties.deliverables || []).length })),
      };
    });
    // Anomalies et revues d'un maitre.
    if (st.master) {
      st.anomalies = await page.evaluate(() => { pertOpenCollabDialog(); pertSelectCollabTab('lots');
        const t = document.getElementById('collab-anomalies').innerText; document.getElementById('collab-close').click(); return t; });
    }
    // Suivi d'avancement (texte de la fenetre).
    st.suivi = await page.evaluate(() => { pertOpenSuiviDialog(); const d = document.getElementById('suivi-dialog');
      const t = d ? d.innerText.split('\n').filter(l => /retard|en cours|à lancer|alerte|Aucun|aucune/i.test(l)).slice(0, 12) : [];
      if (d) d.style.display = 'none'; return t; });
    // Exports : chaque format de la fenetre Exporter, puis ceux des fenetres dediees.
    st.exports = {};
    const fmts = await page.evaluate(() => PERT_EXPORT_FORMATS.map(f => f.id));
    for (const id of fmts) {
      st.exports[id] = await grab(page, (i) => PERT_EXPORT_FORMATS.find(f => f.id === i).run(), id).catch(e => 'ERREUR ' + e.message);
    }
    if (st.master) {
      await page.evaluate(() => pertOpenStrategyDialog());
      await page.waitForTimeout(300);
      st.exports['vue-strategique-pptx'] = await grab(page, () => pertExportStrategyPptx());
      st.exports['vue-strategique-xlsx'] = await grab(page, () => pertExportStrategyXlsx());
      st.exports['jalons-partages-xlsx'] = await grab(page, () => pertExportCollabXlsx());
    }
    st.exports['copie-anonymisee'] = await grab(page, () => pertExportAnonymized()).catch(e => 'ERREUR ' + e.message);
    st.pageErrors = errors;
    Object.keys(st.exports).forEach(k => { if (!st.exports[k] || typeof st.exports[k] === 'string') { failures++; console.log('  ÉCHEC export ' + k + ' sur ' + file + ' : ' + st.exports[k]); } });
    if (errors.length) { failures++; console.log('  ERREURS de page sur ' + file + ' : ' + errors.join(' | ')); }
    out[file] = st;
    console.log(file + ' : ' + st.counts.activites + ' activités, ' + st.counts.jalons + ' jalons, rév. ' + st.revision
      + ', fin ' + st.fin + (st.recalcError ? ', ' + st.recalcError : '') + ', ' + Object.keys(st.exports).length + ' exports');
    await page.close();
  }
  await browser.close();
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 2));
  console.log(failures ? failures + ' échec(s)' : 'Contrôle complet : aucun échec');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

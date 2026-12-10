// ─── Nomenclature logicielle (SBOM) et dépendances intégrées ────────────────────
//
// POURQUOI CE MODULE. Une DSI qui homologue PertFlow demande un SBOM : la liste de
// TOUT le code tiers que contient le fichier livré, avec versions, licences et
// vulnérabilités connues. L'audit (tools/audit-securite.js) savait déjà prouver la
// provenance des trois bibliothèques de lib/ ; il ne voyait pas ce qu'elles
// contiennent ELLES-MÊMES. Or jsPDF intègre à son build quatre paquets npm (fflate,
// fast-png, pako, iobuffer) et une dizaine de fichiers tiers recopiés dans ses sources.
// Le 06/10/2026, c'est là, et seulement là, qu'OSV signalait une vulnérabilité
// (fflate 0.8.1, GHSA-px8p-9vwx-vf98) — invisible de l'audit du 15/09.
//
// Ce module est PUR (ni réseau, ni navigateur, ni écriture) : l'audit lui fournit ce
// qu'il a vérifié, il en tire l'inventaire et les deux formats de SBOM. C'est ce qui
// le rend testable hors ligne par tools/smoke-sbom.js.
//
// MÊMES RÈGLES QUE L'AUDIT :
//   - aucun attendu codé en dur : versions, licences et dépôts sont LUS dans les
//     paquets officiels et dans la carte de sources (source map) publiée avec le build ;
//   - les deux tables ci-dessous portent des EXPLICATIONS, jamais des attendus : une
//     ligne périmée ou manquante devient un constat, elle ne fait pas passer un contrôle.

'use strict';

// Code tiers RECOPIÉ (sans paquet npm, donc sans version publiée) dans une bibliothèque
// embarquée, ou dans PertFlow lui-même. La carte de sources de jsPDF le laisse voir
// (fichiers de src/libs/ qui portent un en-tête de licence ou d'auteur), mais pas sa
// licence : celle-ci se lit dans l'en-tête, par un humain, une fois. D'où la table.
//
// Un fichier tiers repéré dans une carte SANS ligne ici devient un constat BLOQUANT :
// c'est du code apparu depuis le dernier audit, dont personne n'a lu la licence. Même
// logique que les capacités « sans origine » de API_SENSIBLES.
//
// `licence` = identifiant SPDX quand l'en-tête en désigne une ; sinon `licenceTexte`,
// citation fidèle de l'en-tête — ne pas la « normaliser » : c'est précisément ce qu'un
// service juridique voudra lire.
const CODE_RECOPIE = [
  { conteneur: 'jspdf', source: 'src/libs/FileSaver.js', nom: 'FileSaver.js', auteur: 'Eli Grey', licence: 'MIT' },
  { conteneur: 'jspdf', source: 'src/libs/omggif.js', nom: 'omggif', auteur: 'Dean McNamee', licence: 'MIT' },
  { conteneur: 'jspdf', source: 'src/libs/JPEGEncoder.js', nom: 'JPEGEncoder (as3corelib)',
    auteur: 'Adobe Systems Incorporated', licence: 'BSD-3-Clause' },
  { conteneur: 'jspdf', source: 'src/libs/WebPDecoder.js', nom: 'WebPDecoder (libwebp)', auteur: 'Google Inc.',
    licence: 'BSD-3-Clause', note: 'Licence WebM (BSD-3-Clause) et concession de brevets WebM.' },
  { conteneur: 'jspdf', source: 'src/libs/bidiEngine.js', nom: 'Unicode Bidi Engine', auteur: 'Alex Shensis',
    licence: 'MIT' },
  { conteneur: 'jspdf', source: 'src/libs/pdfsecurity.js', nom: 'PDFSecurity (d\'après pdfkit)',
    auteur: 'Owen Leong', licence: 'MIT' },
  { conteneur: 'jspdf', source: 'src/libs/md5.js', nom: 'md5.js', auteur: 'Joseph Myers',
    licenceTexte: '« Joseph Myers does not specify a particular license for his work. » — redistribué par jsPDF sous MIT' },
  { conteneur: 'jspdf', source: 'src/libs/rgbcolor.js', nom: 'RGBColor', auteur: 'Stoyan Stefanov',
    licenceTexte: '« Use it if you like it » — redistribué par jsPDF sous MIT' },
  { conteneur: 'jspdf', source: 'src/libs/rc4.js', nom: 'RC4 (script FPDF)', auteur: 'FPDF',
    licenceTexte: '« FPDF is released under a permissive license: there is no usage restriction. »' },
  { conteneur: 'jspdf', source: 'src/libs/BMPDecoder.js', nom: 'BMPDecoder', auteur: 'shaozilee',
    licenceTexte: 'Aucune licence dans l\'en-tête — redistribué par jsPDF sous MIT' },
  // Dans PertFlow lui-même : `temoin` doit figurer dans `fichier`, sinon la ligne est
  // périmée (le code a été retiré ou remplacé) et l'audit le signale.
  { conteneur: 'pertflow', fichier: 'src/revisions.js', temoin: 'cyrb53', nom: 'cyrb53', auteur: 'bryc',
    licenceTexte: 'Domaine public',
    note: 'Fonction de hachage non cryptographique (empreinte de révision d\'un planning).' },
];

// Vulnérabilités INSTRUITES : publiées sur une version embarquée, mais dont le code
// fautif est absent du fichier livré. Une vulnérabilité connue reste un constat
// BLOQUANT tant qu'elle n'est pas ici — ET que la preuve n'a pas été refaite.
//
// La preuve se fait sur la carte de sources du build qui intègre la dépendance : son
// tableau `names` recense les identifiants d'origine du code CONSERVÉ après
// minification (le code éliminé par le bundler n'y laisse aucun nom). On exige :
//   - `absents` : aucun de ces identifiants dans `names` — le code fautif n'est pas là ;
//   - `temoin`  : cet identifiant, lui, présent — la carte parle bien de ce paquet.
//     Sans témoin, une carte vide ou étrangère « prouverait » n'importe quelle absence.
// Si la bibliothèque change de build, la preuve est refaite automatiquement : elle
// tombe d'elle-même si le code fautif réapparaît.
const VULNS_INSTRUITES = [
  { id: 'GHSA-px8p-9vwx-vf98', paquet: 'fflate', conteneur: 'jspdf',
    absents: ['unzipSync', 'z64e'], temoin: 'zlibSync',
    detail: 'Boucle infinie de unzipSync() sur une archive ZIP64 malformée. jsPDF n\'importe de '
      + 'fflate que zlibSync (compression des flux PDF) : la lecture d\'archives ZIP est éliminée '
      + 'de son build. La copie de fflate qu\'emploie PertFlow pour écrire ses classeurs Excel et '
      + 'PowerPoint est une autre, à jour.' },
];

// ─── Carte de sources ──────────────────────────────────────────────────────────

// Paquets npm intégrés au build, tels que la carte les nomme (`…/node_modules/<p>/…`,
// paquets à portée `@x/y` compris), avec le contenu de chaque fichier source. C'est le
// DERNIER `node_modules/` du chemin qui désigne le paquet : `a/node_modules/b/x.js` est
// un fichier de b (dépendance de a installée sous a), pas de a.
function dependancesIntegrees(carte) {
  const parPaquet = new Map();
  (carte.sources || []).forEach((s, i) => {
    const m = s.match(/(?:^|.*\/)node_modules\/((?:@[^/]+\/)?[^/]+)\/(.+)$/);
    if (!m) return;
    if (!parPaquet.has(m[1])) parPaquet.set(m[1], []);
    parPaquet.get(m[1]).push({ chemin: m[2], contenu: (carte.sourcesContent || [])[i] });
  });
  return [...parPaquet].map(([paquet, fichiers]) => ({ paquet, fichiers }));
}

// Fichiers tiers recopiés : sous src/libs/, hors node_modules, et portant un en-tête
// de licence, d'auteur ou de copyright dans leurs 40 premières lignes. Le reste de
// src/libs/ est du code de la bibliothèque elle-même (utilitaires sans en-tête).
function codeTiersRecopie(carte) {
  const r = [];
  (carte.sources || []).forEach((s, i) => {
    if (/node_modules/.test(s)) return;
    const m = s.match(/(?:^|\/)(src\/libs\/.+)$/);
    if (!m) return;
    const tete = String((carte.sourcesContent || [])[i] || '').split('\n').slice(0, 40).join('\n');
    if (/@license|@author|copyright|\(c\)/i.test(tete)) r.push(m[1]);
  });
  return r;
}

// Preuve de neutralisation d'une vulnérabilité instruite (cf. VULNS_INSTRUITES).
function neutralisation(instruite, carte) {
  const noms = new Set((carte && carte.names) || []);
  if (!noms.has(instruite.temoin)) {
    return { ok: false, raison: 'témoin « ' + instruite.temoin + ' » absent de la carte : preuve impossible' };
  }
  const presents = instruite.absents.filter(n => noms.has(n));
  if (presents.length) {
    return { ok: false, raison: 'code fautif présent dans le build : ' + presents.join(', ') };
  }
  return { ok: true, raison: 'absents du build : ' + instruite.absents.join(', ')
    + ' (témoin « ' + instruite.temoin + ' » présent)' };
}

// Statut d'une vulnérabilité relevée sur `paquet` intégré à `conteneur` (null pour une
// bibliothèque embarquée directement : aucune carte ne peut alors prouver l'absence).
function statutVulnerabilite(vuln, paquet, conteneur, carte) {
  const ids = [vuln.id].concat(vuln.alias || []);
  const instruite = VULNS_INSTRUITES.find(x => ids.includes(x.id) && x.paquet === paquet
    && x.conteneur === conteneur);
  if (!instruite) return { neutralisee: false, raison: 'non instruite' };
  const n = neutralisation(instruite, carte);
  return { neutralisee: n.ok, raison: n.raison, detail: instruite.detail };
}

// ─── Licences ──────────────────────────────────────────────────────────────────

// Champ `license` d'un package.json → forme CycloneDX. Identifiant simple → id ;
// expression (AND/OR) → expression ; tout le reste → nom libre, cité tel quel.
function licenceCdx(texte) {
  if (!texte) return undefined;
  const t = String(texte).trim();
  if (/^[A-Za-z0-9.+-]+$/.test(t)) return [{ license: { id: t } }];
  if (/\b(AND|OR|WITH)\b/.test(t)) return [{ expression: t.replace(/^\((.*)\)$/, '$1') }];
  return [{ license: { name: t } }];
}

// Même chose pour SPDX : une licence non standard devient une LicenseRef déclarée.
function licenceSpdx(texte, refs, nomRef) {
  const t = String(texte || '').trim();
  if (!t) return 'NOASSERTION';
  if (/^[A-Za-z0-9.+-]+$/.test(t)) return t;
  if (/\b(AND|OR|WITH)\b/.test(t)) return t.replace(/^\((.*)\)$/, '$1');
  const id = 'LicenseRef-' + nomRef.replace(/[^A-Za-z0-9.-]/g, '-');
  refs.push({ licenseId: id, name: nomRef, extractedText: t });
  return id;
}

const licenceRecopie = c => c.licence || c.licenceTexte;

// ─── SBOM ──────────────────────────────────────────────────────────────────────
//
// Entrée : ce que l'audit a vérifié.
//   r.application  { nom, version (sans « v »), auteur, licence, commit? }
//   r.fichiers     [{ nom, empreinte, description, bibliotheques: [paquet] }]
//   r.bibliotheques [{ paquet, version, licence, auteur, depot, fichiers: [{fichier,
//                     empreinte}], vulns, carte?, integrees: [{ paquet, version,
//                     licence, depot, vulns }], recopies: [ligne de CODE_RECOPIE],
//                     nonIntegrees: [paquet] }]
//   r.recopiesApplication [ligne de CODE_RECOPIE]
//   r.csp, r.horodatage (ISO)
// Les vulnérabilités portent { id, alias, resume, gravite, vecteur } ; leur statut est
// recalculé ici, par la même fonction que l'audit — le SBOM ne peut donc pas déclarer
// « non affecté » ce que l'audit n'a pas prouvé.

const refNpm = (p, v) => 'npm:' + p + '@' + v;
const purl = (p, v) => 'pkg:npm/' + (p[0] === '@' ? '%40' + p.slice(1) : p) + '@' + v;
const prop = (name, value) => ({ name, value });

function composantNpm(b, portee) {
  const c = {
    'bom-ref': refNpm(b.paquet, b.version), type: 'library', name: b.paquet, version: b.version,
    scope: portee, purl: purl(b.paquet, b.version),
    externalReferences: [{ type: 'distribution', url: 'https://www.npmjs.com/package/' + b.paquet + '/v/' + b.version }],
  };
  if (b.auteur) c.authors = [{ name: b.auteur }];
  const l = licenceCdx(b.licence);
  if (l) c.licenses = l;
  if (b.depot) c.externalReferences.push({ type: 'vcs', url: b.depot });
  return c;
}

function composantRecopie(x) {
  const c = { 'bom-ref': 'recopie:' + x.conteneur + ':' + x.nom, type: 'library', name: x.nom, scope: 'required',
    authors: [{ name: x.auteur }],
    licenses: x.licence ? [{ license: { id: x.licence } }] : [{ license: { name: x.licenceTexte } }],
    pedigree: { notes: 'Code tiers recopié dans les sources de ' + x.conteneur
      + (x.source ? ' (' + x.source + ')' : x.fichier ? ' (' + x.fichier + ')' : '')
      + ', sans version publiée distincte.' } };
  if (x.note) c.properties = [prop('pertflow:note', x.note)];
  return c;
}

// Toutes les vulnérabilités relevées, avec leur statut, une seule fois chacune.
function toutesVulnerabilites(r) {
  const out = [];
  for (const b of r.bibliotheques) {
    (b.vulns || []).forEach(v => out.push({ v, paquet: b.paquet, version: b.version,
      statut: statutVulnerabilite(v, b.paquet, null, null) }));
    (b.integrees || []).forEach(d => (d.vulns || []).forEach(v => out.push({ v, paquet: d.paquet,
      version: d.version, statut: statutVulnerabilite(v, d.paquet, b.paquet, b.carte) })));
  }
  return out;
}

function sbomCycloneDx(r, uuid) {
  const app = r.application;
  const refApp = 'application:' + app.nom + '@' + app.version;
  const composants = [], dependances = [];

  r.fichiers.forEach(f => {
    composants.push({ 'bom-ref': 'fichier:' + f.nom, type: 'file', name: f.nom, version: app.version,
      description: f.description, hashes: [{ alg: 'SHA-256', content: f.empreinte }],
      licenses: [{ license: { id: app.licence } }] });
    dependances.push({ ref: 'fichier:' + f.nom, dependsOn: f.bibliotheques.map(p => {
      const b = r.bibliotheques.find(x => x.paquet === p);
      return refNpm(b.paquet, b.version);
    }).concat(f.nom === r.fichierPrincipal
      ? r.recopiesApplication.map(x => 'recopie:' + x.conteneur + ':' + x.nom) : []) });
  });
  r.recopiesApplication.forEach(x => {
    composants.push(composantRecopie(x));
    dependances.push({ ref: 'recopie:' + x.conteneur + ':' + x.nom, dependsOn: [] });
  });

  for (const b of r.bibliotheques) {
    const c = composantNpm(b, 'required');
    c.hashes = [{ alg: 'SHA-256', content: b.fichiers[0].empreinte }];
    c.properties = b.fichiers.map(f => prop('pertflow:sha256:' + f.fichier, f.empreinte))
      .concat([prop('pertflow:provenance', 'Identique octet pour octet à l\'artefact du paquet npm officiel.')]);
    if (b.nonIntegrees && b.nonIntegrees.length) {
      c.properties.push(prop('pertflow:dependances-non-integrees', b.nonIntegrees.join(', ')
        + ' — déclarées par le paquet, absentes de son build (carte de sources).'));
    }
    const sous = [];
    (b.integrees || []).forEach(d => {
      const s = composantNpm(d, 'required');
      s.properties = [prop('pertflow:provenance', 'Intégré au build de ' + b.paquet + ' ' + b.version
        + ' ; version prouvée : sources de sa carte identiques au paquet npm de cette version.')];
      sous.push(s);
      dependances.push({ ref: refNpm(d.paquet, d.version), dependsOn: [] });
    });
    (b.recopies || []).forEach(x => {
      sous.push(composantRecopie(x));
      dependances.push({ ref: 'recopie:' + x.conteneur + ':' + x.nom, dependsOn: [] });
    });
    if (sous.length) c.components = sous;
    composants.push(c);
    dependances.push({ ref: refNpm(b.paquet, b.version), dependsOn:
      (b.integrees || []).map(d => refNpm(d.paquet, d.version))
        .concat((b.recopies || []).map(x => 'recopie:' + x.conteneur + ':' + x.nom)) });
  }
  dependances.unshift({ ref: refApp, dependsOn: r.fichiers.map(f => 'fichier:' + f.nom) });

  const vulnerabilites = toutesVulnerabilites(r).map(({ v, paquet, version, statut }) => {
    const x = { 'bom-ref': 'vuln:' + v.id + ':' + paquet + '@' + version, id: v.id,
      source: { name: 'OSV', url: 'https://osv.dev/vulnerability/' + v.id },
      description: v.resume,
      affects: [{ ref: refNpm(paquet, version) }],
      analysis: statut.neutralisee
        ? { state: 'not_affected', justification: 'code_not_present',
            detail: statut.detail + ' Preuve refaite à chaque audit : ' + statut.raison + '.' }
        : { state: 'in_triage', detail: 'Vulnérabilité ' + statut.raison + '.' } };
    if (v.alias && v.alias.length) {
      x.references = v.alias.map(a => ({ id: a, source: { name: 'OSV', url: 'https://osv.dev/vulnerability/' + a } }));
    }
    if (v.vecteur || v.gravite) {
      const note = { source: { name: 'OSV' } };
      if (v.gravite) note.severity = ({ MODERATE: 'medium' })[v.gravite] || String(v.gravite).toLowerCase();
      if (v.vecteur) { note.vector = v.vecteur; note.method = /^CVSS:3/.test(v.vecteur) ? 'CVSSv31' : /^CVSS:4/.test(v.vecteur) ? 'CVSSv4' : 'other'; }
      x.ratings = [note];
    }
    return x;
  });

  const bom = {
    bomFormat: 'CycloneDX', specVersion: '1.6', serialNumber: 'urn:uuid:' + uuid, version: 1,
    metadata: {
      timestamp: r.horodatage, lifecycles: [{ phase: 'build' }],
      authors: [{ name: app.auteur }],
      tools: { components: [{ type: 'application', name: 'audit-securite.js (PertFlow)' }] },
      component: { 'bom-ref': refApp, type: 'application', name: app.nom, version: app.version,
        authors: [{ name: app.auteur }], copyright: '© ' + app.auteur,
        licenses: [{ license: { id: app.licence } }],
        properties: [
          prop('pertflow:execution', 'Fichiers HTML autonomes ouverts en file:// dans Chrome/Edge : '
            + 'aucun serveur, aucune installation, aucune ressource externe.'),
        ].concat(r.csp ? [prop('pertflow:csp', r.csp)] : [])
          .concat(app.commit ? [prop('pertflow:commit', app.commit)] : []) },
    },
    components: composants,
    dependencies: dependances,
  };
  if (vulnerabilites.length) bom.vulnerabilities = vulnerabilites;
  return bom;
}

function sbomSpdx(r, uuid) {
  const app = r.application;
  const id = s => 'SPDXRef-' + s.replace(/[^A-Za-z0-9.-]/g, '-');
  const paquets = [], liens = [], refs = [];
  const racine = id('application-' + app.nom + '-' + app.version);
  paquets.push({ SPDXID: racine, name: app.nom, versionInfo: app.version, supplier: 'Person: ' + app.auteur,
    downloadLocation: 'NOASSERTION', filesAnalyzed: false, licenseConcluded: app.licence,
    licenseDeclared: app.licence, copyrightText: '© ' + app.auteur, primaryPackagePurpose: 'APPLICATION' });
  liens.push({ spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: racine });

  const vulns = toutesVulnerabilites(r);
  const npm = (b, comment) => {
    const p = { SPDXID: id(refNpm(b.paquet, b.version)), name: b.paquet, versionInfo: b.version,
      supplier: b.auteur ? 'Person: ' + b.auteur : 'NOASSERTION',
      downloadLocation: 'https://registry.npmjs.org/' + b.paquet + '/-/' + b.paquet.split('/').pop() + '-' + b.version + '.tgz',
      filesAnalyzed: false, licenseConcluded: licenceSpdx(b.licence, refs, b.paquet),
      licenseDeclared: licenceSpdx(b.licence, [], b.paquet), copyrightText: 'NOASSERTION',
      primaryPackagePurpose: 'LIBRARY', comment,
      externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: purl(b.paquet, b.version) }] };
    if (b.depot) p.homepage = b.depot;
    vulns.filter(x => x.paquet === b.paquet && x.version === b.version).forEach(({ v, statut }) => {
      p.externalRefs.push({ referenceCategory: 'SECURITY', referenceType: 'advisory',
        referenceLocator: 'https://osv.dev/vulnerability/' + v.id,
        comment: statut.neutralisee ? 'Non affecté (code absent du build) : ' + statut.raison + '.'
          : 'Vulnérabilité ' + statut.raison + '.' });
    });
    return p;
  };
  const recopie = x => ({ SPDXID: id('recopie-' + x.conteneur + '-' + x.nom), name: x.nom,
    versionInfo: 'NOASSERTION', supplier: 'Person: ' + x.auteur, downloadLocation: 'NOASSERTION',
    filesAnalyzed: false, licenseConcluded: licenceSpdx(licenceRecopie(x), refs, x.nom),
    licenseDeclared: licenceSpdx(licenceRecopie(x), [], x.nom), copyrightText: 'NOASSERTION',
    primaryPackagePurpose: 'LIBRARY',
    comment: 'Code tiers recopié dans ' + x.conteneur + ' (' + (x.source || x.fichier) + ').' });

  r.fichiers.forEach(f => {
    const fid = id('fichier-' + f.nom);
    paquets.push({ SPDXID: fid, name: f.nom, versionInfo: app.version, supplier: 'Person: ' + app.auteur,
      downloadLocation: 'NOASSERTION', filesAnalyzed: false, licenseConcluded: app.licence,
      licenseDeclared: app.licence, copyrightText: '© ' + app.auteur, primaryPackagePurpose: 'FILE',
      description: f.description, checksums: [{ algorithm: 'SHA256', checksumValue: f.empreinte }] });
    liens.push({ spdxElementId: racine, relationshipType: 'CONTAINS', relatedSpdxElement: fid });
    f.bibliotheques.forEach(p => {
      const b = r.bibliotheques.find(x => x.paquet === p);
      liens.push({ spdxElementId: fid, relationshipType: 'CONTAINS', relatedSpdxElement: id(refNpm(b.paquet, b.version)) });
    });
    if (f.nom === r.fichierPrincipal) r.recopiesApplication.forEach(x => {
      paquets.push(recopie(x));
      liens.push({ spdxElementId: fid, relationshipType: 'CONTAINS', relatedSpdxElement: id('recopie-' + x.conteneur + '-' + x.nom) });
    });
  });
  for (const b of r.bibliotheques) {
    const p = npm(b, 'Identique octet pour octet à l\'artefact du paquet npm officiel.'
      + (b.nonIntegrees && b.nonIntegrees.length ? ' Dépendances déclarées mais absentes du build : '
        + b.nonIntegrees.join(', ') + '.' : ''));
    p.checksums = [{ algorithm: 'SHA256', checksumValue: b.fichiers[0].empreinte }];
    paquets.push(p);
    (b.integrees || []).forEach(d => {
      paquets.push(npm(d, 'Intégré au build de ' + b.paquet + ' ' + b.version + ' (version prouvée par sa carte de sources).'));
      liens.push({ spdxElementId: id(refNpm(b.paquet, b.version)), relationshipType: 'CONTAINS',
        relatedSpdxElement: id(refNpm(d.paquet, d.version)) });
    });
    (b.recopies || []).forEach(x => {
      paquets.push(recopie(x));
      liens.push({ spdxElementId: id(refNpm(b.paquet, b.version)), relationshipType: 'CONTAINS',
        relatedSpdxElement: id('recopie-' + x.conteneur + '-' + x.nom) });
    });
  }
  const doc = {
    spdxVersion: 'SPDX-2.3', dataLicense: 'CC0-1.0', SPDXID: 'SPDXRef-DOCUMENT',
    name: app.nom + '-' + app.version + '-SBOM',
    documentNamespace: 'https://github.com/laguiche/pertflow/sbom/v' + app.version + '/' + uuid,
    creationInfo: { created: r.horodatage, creators: ['Person: ' + app.auteur, 'Tool: audit-securite.js-PertFlow'] },
    packages: paquets, relationships: liens,
  };
  if (refs.length) doc.hasExtractedLicensingInfos = refs;
  return doc;
}

module.exports = {
  CODE_RECOPIE, VULNS_INSTRUITES,
  dependancesIntegrees, codeTiersRecopie, neutralisation, statutVulnerabilite,
  sbomCycloneDx, sbomSpdx,
};

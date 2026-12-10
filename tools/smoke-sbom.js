// Smoke : nomenclature logicielle (SBOM) et dépendances intégrées — tools/nomenclature.js.
//
// CE QU'IL PROTÈGE. Le SBOM part chez une DSI qui instruit une homologation. Deux
// erreurs y seraient invisibles à la lecture et graves :
//   1. déclarer « non affecté » une vulnérabilité dont le code fautif est bien là ;
//   2. rendre un document que les outils de la DSI refusent ou lisent de travers
//      (référence orpheline, licence déclarée nulle part).
// Le test porte donc sur la PREUVE de neutralisation (dans les deux sens : elle tombe
// dès que le code fautif réapparaît, ou dès que la carte ne parle plus du paquet), sur
// le lien entre cette preuve et le statut écrit dans les deux formats, et sur la
// cohérence interne des deux documents.
//
// Il tourne HORS LIGNE, sans navigateur : les fonctions de nomenclature.js sont pures,
// et l'audit (qui, lui, interroge npm et OSV) leur passe ce qu'il a vérifié. Les
// données ci-dessous sont fabriquées : aucune ne doit être lue dans un paquet réel,
// sinon le test dépendrait du réseau et de la version du jour.

'use strict';

const n = require('./nomenclature');

let echecs = 0;
function verifier(cond, message) {
  console.log((cond ? '  ok   ' : '  ECHEC ') + message);
  if (!cond) echecs++;
}

// ─── 1. Preuve de neutralisation ──────────────────────────────────────────────
console.log('1. Preuve de neutralisation (carte de sources, tableau names)');
const instruite = { id: 'GHSA-test', paquet: 'zlib-x', conteneur: 'pdf-x',
  absents: ['lireArchive', 'boucle64'], temoin: 'compresser', detail: 'Détail.' };
verifier(n.neutralisation(instruite, { names: ['compresser', 'autre'] }).ok,
  'code fautif absent + témoin présent → neutralisée');
verifier(!n.neutralisation(instruite, { names: ['compresser', 'boucle64'] }).ok,
  'code fautif PRÉSENT → preuve refusée');
verifier(!n.neutralisation(instruite, { names: ['autre'] }).ok,
  'témoin absent (carte étrangère au paquet) → preuve refusée');
verifier(!n.neutralisation(instruite, {}).ok && !n.neutralisation(instruite, null).ok,
  'carte vide ou absente → preuve refusée');

// ─── 2. Table des vulnérabilités instruites : appariement ─────────────────────
console.log('2. Appariement avec VULNS_INSTRUITES');
const vraie = n.VULNS_INSTRUITES[0];
const carteOk = { names: [vraie.temoin] };
const vuln = { id: vraie.id, alias: [] };
verifier(n.statutVulnerabilite(vuln, vraie.paquet, vraie.conteneur, carteOk).neutralisee,
  'la vulnérabilité instruite est reconnue sur son paquet et son conteneur');
verifier(n.statutVulnerabilite({ id: 'CVE-autre', alias: [vraie.id] }, vraie.paquet, vraie.conteneur, carteOk).neutralisee,
  'reconnue aussi quand OSV la rend sous un autre identifiant (alias)');
verifier(!n.statutVulnerabilite(vuln, vraie.paquet, null, null).neutralisee,
  'la même vulnérabilité sur la bibliothèque embarquée DIRECTEMENT → non neutralisée');
// L'explication instruite vaut pour UN build : la même dépendance intégrée ailleurs,
// même avec une carte qui passerait la preuve, doit être instruite à nouveau.
verifier(!n.statutVulnerabilite(vuln, vraie.paquet, 'autre-conteneur', carteOk).neutralisee,
  'même paquet intégré dans une AUTRE bibliothèque → non neutralisée (explication propre à un build)');
verifier(!n.statutVulnerabilite(vuln, 'autre-paquet', vraie.conteneur, carteOk).neutralisee,
  'sur un autre paquet → non neutralisée');
verifier(!n.statutVulnerabilite({ id: 'GHSA-inconnue', alias: [] }, vraie.paquet, vraie.conteneur, carteOk).neutralisee,
  'vulnérabilité non instruite → non neutralisée');
verifier(n.VULNS_INSTRUITES.every(x => x.absents.length && x.temoin && x.detail),
  'chaque ligne instruite porte des identifiants absents, un témoin et une explication');
verifier(n.CODE_RECOPIE.every(x => x.nom && x.auteur && (x.licence || x.licenceTexte)
  && (x.conteneur === 'pertflow' ? x.fichier && x.temoin : x.source)),
  'chaque ligne de CODE_RECOPIE porte nom, auteur, licence et localisation');

// ─── 3. Lecture de la carte de sources ────────────────────────────────────────
console.log('3. Lecture de la carte de sources');
const carte = {
  sources: ['../src/main.js', '../node_modules/zlib-x/esm/a.js', '../node_modules/zlib-x/esm/b.js',
    '../node_modules/@portee/img/lib/c.js', '../node_modules/png-x/node_modules/buf-x/d.js',
    '../src/libs/tiers.js', '../src/libs/maison.js', '../src/modules/module.js'],
  sourcesContent: ['main', 'A', 'B', 'C', 'D',
    '/**\n * @license MIT\n * (c) Quelqu\'un\n */\nfunction f() {}', 'function g() {}',
    '/** @license MIT */'],
  names: ['compresser'],
};
const deps = n.dependancesIntegrees(carte);
const dep = p => deps.find(d => d.paquet === p);
verifier(deps.length === 3, 'trois paquets intégrés repérés (' + deps.map(d => d.paquet).join(', ') + ')');
verifier(dep('zlib-x') && dep('zlib-x').fichiers.length === 2 && dep('zlib-x').fichiers[1].contenu === 'B',
  'fichiers d\'un paquet regroupés, avec leur contenu');
verifier(!!dep('@portee/img'), 'paquet à portée (@x/y) nommé en entier');
verifier(dep('buf-x') && dep('buf-x').fichiers[0].chemin === 'd.js' && !dep('png-x'),
  'node_modules imbriqué : le fichier revient au paquet le plus profond');
const recopies = n.codeTiersRecopie(carte);
verifier(recopies.length === 1 && recopies[0] === 'src/libs/tiers.js',
  'code recopié = src/libs/ AVEC en-tête de licence (ni le code maison, ni les modules)');

// ─── 4. SBOM : statut écrit = preuve faite ────────────────────────────────────
console.log('4. Construction des SBOM');
function donnees(names) {
  const v = { id: instruite.id, alias: ['CVE-2099-0001'], resume: 'Boucle infinie.',
    gravite: 'MODERATE', vecteur: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H' };
  return {
    application: { nom: 'App', version: '1.2.3', auteur: 'Auteur', licence: 'MIT' },
    fichierPrincipal: 'app.html',
    fichiers: [
      { nom: 'app.html', empreinte: 'a'.repeat(64), bibliotheques: ['pdf-x', 'img-y'], description: 'App.' },
      { nom: 'outil.html', empreinte: 'b'.repeat(64), bibliotheques: [], description: 'Outil.' },
    ],
    bibliotheques: [
      { paquet: 'pdf-x', version: '4.0.0', licence: 'MIT', auteur: null, depot: 'https://exemple.test/pdf-x',
        fichiers: [{ fichier: 'lib/pdf.js', empreinte: 'c'.repeat(64) }], vulns: [],
        carte: { names }, nonIntegrees: ['optionnel-z'],
        integrees: [
          { paquet: 'zlib-x', version: '0.8.1', licence: 'MIT', depot: null, vulns: [v] },
          { paquet: 'inflate-x', version: '2.1.0', licence: '(MIT AND Zlib)', depot: null, vulns: [] },
        ],
        recopies: [{ conteneur: 'pdf-x', source: 'src/libs/r.js', nom: 'R', auteur: 'X',
                     licenceTexte: '« Use it if you like it »' }] },
      { paquet: 'img-y', version: '1.0.0', licence: 'MIT', auteur: 'Y', depot: null,
        fichiers: [{ fichier: 'lib/img.js', empreinte: 'd'.repeat(64) },
                   { fichier: 'lib/img.css', empreinte: 'e'.repeat(64) }],
        vulns: [{ id: instruite.id, alias: [], resume: 'Même faille, embarquée directement.' }],
        carte: null, integrees: [], recopies: [], nonIntegrees: [] },
    ],
    recopiesApplication: [{ conteneur: 'pertflow', fichier: 'src/x.js', temoin: 'h', nom: 'hachage',
                            auteur: 'Z', licenceTexte: 'Domaine public' }],
    csp: "default-src 'none'", horodatage: '2026-10-06T12:00:00Z',
  };
}
// La table réelle ne connaît pas « GHSA-test » : on l'y glisse le temps du test, pour
// éprouver le chemin complet avec des données maîtrisées, puis on la remet en l'état.
n.VULNS_INSTRUITES.push(instruite);
let cdxOk, cdxKo, spdxOk, spdxKo;
try {
  cdxOk = n.sbomCycloneDx(donnees(['compresser']), '00000000-0000-4000-8000-000000000000');
  cdxKo = n.sbomCycloneDx(donnees(['compresser', 'lireArchive']), '00000000-0000-4000-8000-000000000000');
  spdxOk = n.sbomSpdx(donnees(['compresser']), '00000000-0000-4000-8000-000000000000');
  spdxKo = n.sbomSpdx(donnees(['compresser', 'lireArchive']), '00000000-0000-4000-8000-000000000000');
} finally {
  n.VULNS_INSTRUITES.pop();
}

const vulnSur = (bom, paquet) => (bom.vulnerabilities || []).find(v => v.affects[0].ref.indexOf('npm:' + paquet + '@') === 0);
verifier(vulnSur(cdxOk, 'zlib-x').analysis.state === 'not_affected'
  && vulnSur(cdxOk, 'zlib-x').analysis.justification === 'code_not_present',
  'CycloneDX : preuve faite → not_affected / code_not_present');
verifier(vulnSur(cdxKo, 'zlib-x').analysis.state === 'in_triage',
  'CycloneDX : code fautif présent → in_triage, JAMAIS not_affected');
verifier(vulnSur(cdxOk, 'img-y').analysis.state === 'in_triage',
  'CycloneDX : même faille sur une bibliothèque directe (sans carte) → in_triage');
const commentaire = (doc, p) => doc.packages.find(x => x.name === p).externalRefs
  .filter(r => r.referenceCategory === 'SECURITY').map(r => r.comment).join(' ');
verifier(/^Non affecté/.test(commentaire(spdxOk, 'zlib-x')) && !/^Non affecté/.test(commentaire(spdxKo, 'zlib-x')),
  'SPDX : « Non affecté » seulement quand la preuve est faite');

// Contenu : tout ce qui est fourni se retrouve, avec ses empreintes.
const tousCdx = [];
(function parcourir(cs) { cs.forEach(c => { tousCdx.push(c); if (c.components) parcourir(c.components); }); })(cdxOk.components);
const nomme = nom => tousCdx.find(c => c.name === nom);
verifier(['app.html', 'outil.html', 'pdf-x', 'img-y', 'zlib-x', 'inflate-x', 'R', 'hachage'].every(nomme),
  'CycloneDX : fichiers, bibliothèques, dépendances intégrées et code recopié présents');
verifier(nomme('app.html').hashes[0].content === 'a'.repeat(64) && nomme('pdf-x').hashes[0].content === 'c'.repeat(64)
  && nomme('img-y').properties.some(p => p.value === 'e'.repeat(64)),
  'CycloneDX : empreintes reprises des données (fichier secondaire d\'une bibliothèque compris)');
verifier(nomme('pdf-x').components.some(c => c.name === 'zlib-x'),
  'CycloneDX : une dépendance intégrée est un sous-composant de sa bibliothèque');
verifier(nomme('inflate-x').licenses[0].expression === 'MIT AND Zlib',
  'licence composée → expression SPDX');
verifier(nomme('pdf-x').properties.some(p => /optionnel-z/.test(p.value)),
  'dépendances déclarées mais absentes du build mentionnées');

// Cohérence interne (ce que les outils de la DSI vérifieront).
const refs = tousCdx.map(c => c['bom-ref']).concat([cdxOk.metadata.component['bom-ref']]);
verifier(new Set(refs).size === refs.length, 'CycloneDX : bom-ref uniques');
const deps2 = cdxOk.dependencies.flatMap(d => [d.ref].concat(d.dependsOn));
verifier(deps2.every(r => refs.includes(r)), 'CycloneDX : toute référence de dépendance désigne un composant');
verifier(cdxOk.vulnerabilities.every(v => refs.includes(v.affects[0].ref)),
  'CycloneDX : toute vulnérabilité désigne un composant');
const ids = spdxOk.packages.map(p => p.SPDXID);
verifier(new Set(ids).size === ids.length, 'SPDX : SPDXID uniques');
verifier(spdxOk.relationships.every(r => (r.spdxElementId === 'SPDXRef-DOCUMENT' || ids.includes(r.spdxElementId))
  && ids.includes(r.relatedSpdxElement)), 'SPDX : toute relation désigne des paquets existants');
const declarees = (spdxOk.hasExtractedLicensingInfos || []).map(l => l.licenseId);
const employees = spdxOk.packages.flatMap(p => [p.licenseConcluded, p.licenseDeclared])
  .flatMap(l => String(l).match(/LicenseRef-[A-Za-z0-9.-]+/g) || []);
verifier(employees.length >= 2 && employees.every(l => declarees.includes(l)),
  'SPDX : toute licence non standard (LicenseRef) est déclarée avec son texte');
verifier(spdxOk.packages.find(p => p.name === 'app.html').checksums[0].checksumValue === 'a'.repeat(64),
  'SPDX : empreinte des fichiers livrés reprise');

console.log(echecs ? '\n' + echecs + ' échec(s).' : '\nSBOM : tout est conforme.');
process.exit(echecs ? 1 : 0);

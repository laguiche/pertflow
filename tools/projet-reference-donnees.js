// Donnees et recit du projet de reference ALCYON (cf. projet-reference.js et
// exemples/projet-reference/LISEZMOI.md). Tous les noms sont FICTIFS.
//
// Unite : MOIS calendaires ; cibles en T0 + X autant que possible (une seule date : la
// livraison annoncee par un fournisseur). T0 du programme : lundi 02/03/2026. Date du point : 11/12/2026.

const path = require('path');
const fs = require('fs');
const { A, M, L, R, D } = require('./projet-reference');

const T0 = '2026-03-02';
const TODAY = '2026-12-11';

// Couleurs des groupes, par lot (le registre meta.groups de chaque fichier).
const G = {
  pilote: { 'Management': '#5D6D7E', 'Ingénierie système': '#2E86C1', 'Exploitation': '#16A085' },
  structure: { 'Coque': '#1F618D', 'Flotteur': '#2874A6', 'Ancrage': '#7D3C98' },
  energie: { 'Solaire': '#D4AC0D', 'Stockage': '#CA6F1E', 'Distribution': '#AF601A' },
  instru: { 'Capteurs physico-chimiques': '#148F77', 'Courantométrie': '#117A65', 'Météo': '#1ABC9C', 'Acquisition': '#0E6655' },
  logiciel: { 'Embarqué': '#6C3483', 'Télétransmission': '#A93226', 'Plateforme données': '#884EA0' },
  essais: { 'Intégration': '#B9770E', 'Bassin': '#2471A3', 'Mer': '#1A5276' },
};

// ─── Pilote (rev1, avant toute synchronisation) ──────────────────────────────────
const pilote = {
  meta: { title: 'ALCYON — Programme', t0: T0, unit: 'mois', time_grid: true, link_mode: 'courbe' },
  groups: G.pilote,
  nodes: [
    M('notif', 'Notification du marché', -0.25, [], { tag: 'DOTD',
      notes: 'Jalon d\'ENTRÉE daté AVANT T0 : la tâche qui le suit démarre avant T0 sans être « anticipée ».',
      deliverables: [D('MKT-01', 'Acte d\'engagement signé', 'CLIENT')] }),
    A('lanc', 'Lancement et organisation du programme', 0.5, 'Management', 'Hélène Marchand', 'Pilotage', ['notif'], { etp: 2 }),
    A('pmp', 'Plan de management du programme', 0.75, 'Management', 'Bastien Roy', 'Pilotage', ['lanc'], { etp: 1 }),
    A('af', 'Analyse fonctionnelle du besoin', 1, 'Ingénierie système', 'Inès Fabre', 'Ingénierie système', ['lanc'], { etp: 2 }),
    A('spec', 'Spécification système', 1.25, 'Ingénierie système', 'Inès Fabre', 'Ingénierie système', ['af'], { etp: 2.5 }),
    M('specok', 'Spécification système validée', 3, ['spec'], { tag: 'ING',
      notes: 'Cible en T0 + 3 mois chez son porteur.',
      deliverables: [D('SYS-01', 'Spécification technique de besoin', 'CLIENT'), D('SYS-02', 'Matrice de conformité', 'INTERNE')] }),
    A('paq', 'Plan d\'assurance qualité', 0.5, 'Management', 'Bastien Roy', 'Pilotage', ['lanc'], { etp: 0.5 }),
    M('aot', 'Autorisation d\'occupation du domaine maritime', 11.5, [], { tag: 'ING',
      notes: 'Délivrée par l\'autorité maritime (fictive) : jalon d\'entrée externe.' }),
    A('secmar', 'Dossier de sécurité maritime', 1, 'Exploitation', 'Rémi Collin', 'Mise en service', ['aot'], { etp: 0.5 }),
    A('comm', 'Communication et site du programme', 1.5, 'Management', 'Bastien Roy', '', ['lanc'], { etp: 0.3 }),
    A('drcp', 'Dossiers de revue RCP', 0.5, 'Management', 'Bastien Roy', 'Revues', ['specok', 'pmp', 'paq'], { etp: 1 }),
    M('rcp', 'Revue de conception préliminaire (RCP)', 3.75, ['drcp'], { tag: 'COTD',
      deliverables: [D('RCP-01', 'Dossier de conception préliminaire', 'CLIENT'), D('RCP-02', 'Plan de développement', 'CLIENT')] }),
    A('drcd', 'Dossiers de revue RCD', 0.5, 'Management', 'Bastien Roy', 'Revues', ['rcp'], { etp: 1 }),
    M('rcd', 'Revue de conception détaillée (RCD)', 7.5, ['drcd'], { tag: 'DOTD',
      deliverables: [D('RCD-01', 'Dossier de conception détaillée', 'CLIENT'), D('RCD-02', 'Plan de qualification', 'CLIENT'),
                     D('RCD-03', 'Analyse de sûreté de fonctionnement', 'PARTENAIRE')] }),
    M('qualb', 'Bouée qualifiée en bassin', 15, [], { tag: 'COTD',
      deliverables: [D('QUA-01', 'Rapport de qualification en bassin', 'CLIENT')] }),
    M('eau', 'Mise à l\'eau sur site', 15.75, [], { tag: 'DOTD' }),
    A('form', 'Formation des exploitants', 0.75, 'Exploitation', 'Rémi Collin', 'Mise en service', ['eau'], { etp: 1.5 }),
    A('manu', 'Rédaction du manuel d\'exploitation', 1, 'Exploitation', 'Rémi Collin', 'Mise en service', ['rcd'],
      { charge_mode: 'heures', charge_hours: 320 }),
    M('mes', 'Mise en service opérationnelle', 17.75, ['form', 'manu', 'secmar'], { tag: 'DOTD',
      deliverables: [D('MES-01', 'Procès-verbal de mise en service', 'CLIENT'), D('MES-02', 'Manuel d\'exploitation', 'CLIENT'),
                     D('MES-03', 'Dossier de fin de programme', 'INTERNE')] }),
    A('clot', 'Clôture administrative', 0.5, 'Management', 'Hélène Marchand', 'Pilotage', ['mes'], { etp: 0.5 }),
    M('fin', 'Programme clos', null, ['clot'], {}),
    L('titre', 'PROGRAMME ALCYON\nBouée océanographique autonome — planning du pilote', ['notif', 0, -150],
      { font_size: 20, bold: true, text_align: 'center', text_color: '#ffffff', bg_color: '#1F3A5F' }),
    L('note', 'Les cinq jalons clients sont publiés AVANT toute synchronisation :\nles lots s\'y abonnent dès leur premier planning.',
      ['rcp', 0, 130], { font_size: 12, text_align: 'left', bg_color: '#FCF3CF', text_color: '#7D6608' }),
    R('rfin', 'Retard de versement des financements', ['lanc', 'af'], { color: '#c0392b' }),
  ],
  publish: ['specok', 'rcp', 'rcd', 'qualb', 'eau', 'mes'],
};


// ─── Structure (T0 du programme) ─────────────────────────────────────────────────
const structure = {
  meta: { title: 'ALCYON — Structure', t0: T0, unit: 'mois', link_mode: 'coude' },
  groups: G.structure,
  nodes: [
    A('hydro', 'Études hydrodynamiques', 1, 'Coque', 'Erwan Kerdraon', 'Conception structure', ['@Spécification système validée'], { etp: 1.5 }),
    A('coque', 'Conception de la coque', 1.25, 'Coque', 'Erwan Kerdraon', 'Conception structure', ['hydro'], { etp: 2 }),
    A('flot', 'Conception du flotteur', 1, 'Flotteur', 'Nadia Belkacem', 'Conception structure', ['hydro'], { etp: 1 }),
    A('stab', 'Calculs de stabilité', 0.5, 'Coque', 'Nadia Belkacem', 'Conception structure', ['coque', 'flot'], { etp: 1 }),
    M('stabok', 'Calculs de stabilité validés', 6, ['stab'], { tag: 'ING' }),
    A('plans', 'Plans de la coque et du flotteur', 0.5, 'Coque', 'Erwan Kerdraon', 'Conception structure', ['stabok'], { etp: 2 }),
    M('figes', 'Plans de structure figés', 6.5, ['plans'], { tag: 'ING',
      deliverables: [D('STR-01', 'Plans d\'ensemble coque et flotteur', 'PARTENAIRE'), D('STR-02', 'Note de calcul de stabilité', 'CLIENT')] }),
    A('consult', 'Consultation des chantiers navals', 0.75, 'Coque', 'Erwan Kerdraon', 'Fabrication', ['figes'], { etp: 0.5 }),
    A('inox', 'Approvisionnement acier inox', 1.5, 'Coque', 'Nadia Belkacem', 'Fabrication', ['consult'], { etp: 0.2 }),
    A('fabc', 'Fabrication de la coque', 2.25, 'Coque', 'Chantier naval (sous-traitant)', 'Fabrication', ['inox'],
      { charge_mode: 'heures', charge_hours: 2400 }),
    A('fabf', 'Fabrication du flotteur', 1.75, 'Flotteur', 'Chantier naval (sous-traitant)', 'Fabrication', ['inox'],
      { charge_mode: 'heures', charge_hours: 1300 }),
    A('anticor', 'Traitement anticorrosion', 0.5, 'Coque', 'Chantier naval (sous-traitant)', 'Fabrication', ['fabc', 'fabf'], { etp: 1 }),
    A('ctrl', 'Contrôle dimensionnel', 0.25, 'Coque', 'Nadia Belkacem', 'Fabrication', ['anticor'], { etp: 1 }),
    M('livs', 'Structure livrée à l\'intégration', 12, ['antif', 'signal'], { tag: 'COTD',
      notes: 'Engagement en T0 + X chez son porteur : la revue le décide en T0 + X.',
      deliverables: [D('STR-03', 'Coque et flotteur assemblés', 'INTERNE'), D('STR-04', 'PV de contrôle dimensionnel', 'CLIENT')] }),
    A('ancr', 'Étude d\'ancrage (houle centennale)', 0.75, 'Ancrage', 'Lucas Morvan', 'Ancrage', ['hydro'], { etp: 1 }),
    A('ligne', 'Dimensionnement de la ligne de mouillage', 0.5, 'Ancrage', 'Lucas Morvan', 'Ancrage', ['ancr'], { etp: 1 }),
    A('chaine', 'Approvisionnement chaîne et corps-mort', 2, 'Ancrage', 'Lucas Morvan', 'Ancrage', ['ligne'], { etp: 0.2 }),
    M('ancrok', 'Ancrage disponible sur quai', 12.75, ['chaine'], {}),
    A('puits', 'Conception du puits instrument', 0.5, 'Coque', 'Nadia Belkacem', 'Conception structure', ['coque'], { etp: 1 }),
    A('passe', 'Conception des passe-coques et presse-étoupes', 0.5, 'Coque', 'Nadia Belkacem', 'Conception structure', ['coque'], { etp: 0.5 }),
    A('fpuits', 'Fabrication du puits instrument', 0.75, 'Coque', 'Atelier mécanique', 'Fabrication', ['puits', 'figes'], { etp: 1 }),
    A('antif', 'Peinture antifouling', 0.25, 'Coque', 'Chantier naval (sous-traitant)', 'Fabrication', ['ctrl'], { etp: 2 }),
    A('signal', 'Marquage et feu de signalisation maritime', 0.25, 'Flotteur', 'Lucas Morvan', 'Fabrication', ['fpuits'], { etp: 1 }),
    A('veille', 'Veille normative (société de classification)', 0.25, 'Coque', 'Nadia Belkacem', '', [], { etp: 0.5,
      notes: 'Tâche ISOLÉE, volontairement : elle apparaît dans l\'onglet Analyse.' }),
    L('hyp', 'Hypothèse : le chantier naval est retenu\nà l\'issue de la consultation (S29).', ['consult', 0, 110],
      { font_size: 12, bg_color: '#FDEBD0', text_color: '#784212' }),
    R('rinox', 'Hausse du prix de l\'acier inox', ['inox', 'fabc'], { color: '#cb4335' }),
  ],
  publish: ['figes', 'livs', 'ancrok', 'stabok'],
};

// ─── Energie ─────────────────────────────────────────────────────────────────────
const energie = {
  meta: { title: 'ALCYON — Énergie', t0: T0, unit: 'mois', link_mode: 'droit' },
  groups: G.energie,
  nodes: [
    A('bilan', 'Bilan énergétique', 0.5, 'Distribution', 'Sofia Almeida', 'Architecture énergie', ['@Spécification système validée'], { etp: 1 }),
    A('pan', 'Choix des panneaux solaires', 0.5, 'Solaire', 'Tom Garnier', 'Architecture énergie', ['bilan'], { etp: 0.5 }),
    A('pack', 'Conception du pack batteries', 1, 'Stockage', 'Sofia Almeida', 'Architecture énergie', ['bilan'], { etp: 1.5 }),
    A('cmd', 'Notification de commande des cellules', 0, 'Stockage', 'Sofia Almeida', 'Stockage', ['pack'], {
      notes: 'Durée NULLE, volontairement : signalée par l\'onglet Analyse.' }),
    M('cell', 'Cellules lithium livrées (fournisseur)', '2026-09-14', [], {
      notes: 'Jalon d\'ENTRÉE daté APRÈS T0 : contrainte externe qui retient l\'assemblage.' }),
    A('integp', 'Intégration mécanique des panneaux', 0.5, 'Solaire', 'Tom Garnier', 'Intégration énergie', ['@Plans de structure figés', 'pan'], { etp: 1 }),
    A('carte', 'Carte de gestion d\'énergie', 1.5, 'Distribution', 'Tom Garnier', 'Intégration énergie', ['pack'],
      { charge_mode: 'heures', charge_hours: 600 }),
    A('assem', 'Assemblage du pack batteries', 0.5, 'Stockage', 'Sofia Almeida', 'Stockage', ['cmd', 'cell'], { etp: 2 }),
    A('cycl', 'Essais de cyclage des batteries', 1, 'Stockage', 'Sofia Almeida', 'Stockage', ['assem'], { etp: 0.5 }),
    A('cabl', 'Câblage et distribution', 0.75, 'Distribution', 'Tom Garnier', 'Intégration énergie', ['carte', 'integp'], { etp: 1 }),
    M('livE', 'Sous-système énergie livré', 9.5, ['cycl', 'foudre', 'eoli'], { tag: 'COTD',
      deliverables: [D('ENE-01', 'Pack batteries qualifié', 'INTERNE'), D('ENE-02', 'Rapport d\'essais de cyclage', 'CLIENT')] }),
    A('eol', 'Étude d\'une éolienne d\'appoint', 0.5, 'Solaire', 'Tom Garnier', 'Production d\'appoint', ['bilan'], { etp: 0.5 }),
    A('eolc', 'Commande de l\'éolienne', 1.25, 'Solaire', 'Tom Garnier', 'Production d\'appoint', ['eol'], { etp: 0.1 }),
    A('eoli', 'Intégration de l\'éolienne sur le mât', 0.25, 'Solaire', 'Tom Garnier', 'Production d\'appoint', ['eolc', 'integp'], { etp: 1 }),
    A('foudre', 'Protection contre la foudre', 0.5, 'Distribution', 'Tom Garnier', 'Intégration énergie', ['cabl'], { etp: 0.5 }),
    A('therm', 'Étude thermique du caisson', 0.5, 'Stockage', 'Sofia Almeida', 'Architecture énergie', ['pack'], { etp: 0.5,
      notes: 'Fin de chaîne SANS jalon, volontairement (onglet Analyse).' }),
    R('rcell', 'Pénurie de cellules lithium', ['assem', 'cycl'], { color: '#e67e22' }),
  ],
  publish: ['livE'],
};

const BIOGEO = [['o2', 'd\'oxygène dissous', 1, 0.25], ['turb', 'de turbidité', 0.75, 0.25], ['chl', 'de chlorophylle-a', 1.25, 0.25],
                ['ph', 'de pH', 0.75, 0.25], ['no3', 'de nitrates', 1.75, 0.25]];

// ─── Instrumentation ─────────────────────────────────────────────────────────────
const instru = {
  meta: { title: 'ALCYON — Instrumentation', t0: T0, unit: 'mois', link_mode: 'coude' },
  groups: G.instru,
  nodes: [
    M('accord', 'Accord d\'approvisionnement anticipé', -1.5, [], { tag: 'ING',
      notes: 'Jalon d\'entrée en T0 − 1,5 mois : débloque les commandes à long délai AVANT T0.' }),
    A('prelim', 'Étude préliminaire des capteurs', 0.75, 'Acquisition', 'Claire Vasseur', 'Conception instrumentation', [], { etp: 1 }),
    A('demo', 'Achat d\'une sonde CTD de démonstration', 1, 'Capteurs physico-chimiques', 'Claire Vasseur', 'Approvisionnements', ['accord'],
      { etp: 0.3, anticipated: true, notes: 'Tâche ANTICIPÉE qui commence AVANT T0 : planifiée au plus tard, juste à temps pour les essais préliminaires.' }),
    A('tprel', 'Essais préliminaires de la sonde CTD', 0.25, 'Capteurs physico-chimiques', 'Julie Perrin', 'Conception instrumentation', ['prelim', 'demo'], { etp: 1 }),
    A('specc', 'Spécification des capteurs', 0.75, 'Acquisition', 'Claire Vasseur', 'Conception instrumentation', ['@Spécification système validée', 'tprel'], { etp: 1 }),
    A('chaine', 'Conception de la chaîne d\'acquisition', 1.5, 'Acquisition', 'Julie Perrin', 'Conception instrumentation', ['specc'], { etp: 2 }),
    M('itf', 'Interfaces capteurs figées', 5.5, ['chaine'], { tag: 'ING',
      notes: 'Point de passage (prédécesseur ET successeur) dont la cible borne la date au plus tard.',
      deliverables: [D('INS-01', 'Document de définition des interfaces', 'PARTENAIRE')] }),
    A('ctd', 'Commande des capteurs CTD (long délai)', 2, 'Capteurs physico-chimiques', 'Claire Vasseur', 'Approvisionnements', ['accord'],
      { etp: 0.2, anticipated: true, notes: 'Tâche ANTICIPÉE faisable : planifiée au plus tard, en partie avant T0.' }),
    A('etal', 'Étalonnage des capteurs CTD', 0.5, 'Capteurs physico-chimiques', 'Claire Vasseur', 'Capteurs', ['ctd', 'itf'], { etp: 1 }),
    A('adcp', 'Commande du courantomètre ADCP', 1.5, 'Courantométrie', 'Mehdi Haddad', 'Approvisionnements', ['accord'],
      { etp: 0.2, anticipated: true }),
    A('iadcp', 'Intégration du courantomètre ADCP', 0.75, 'Courantométrie', 'Mehdi Haddad', 'Capteurs', ['adcp', 'itf'], { etp: 1 }),
    A('selm', 'Sélection de la station météo', 1.5, 'Météo', 'Julie Perrin', 'Météo', ['specc'], { etp: 0.5 }),
    A('cmdm', 'Commande de la station météo', 1, 'Météo', 'Julie Perrin', 'Approvisionnements', ['selm'],
      { etp: 0.2, anticipated: true, notes: 'Tâche ANTICIPÉE INFAISABLE : la sélection finit trop tard, elle est rétrogradée au plus tôt.' }),
    A('mat', 'Conception du mât instrumenté', 0.5, 'Météo', 'Julie Perrin', 'Météo', ['specc'], { etp: 1 }),
    A('fmat', 'Fabrication du mât', 1, 'Météo', 'Atelier mécanique', 'Météo', ['mat'], { etp: 1 }),
    A('imet', 'Intégration de la station météo', 0.5, 'Météo', 'Julie Perrin', 'Capteurs', ['fmat', 'cmdm'], { etp: 1 }),
    ...BIOGEO.flatMap(([k, nom, d1, d2]) => [
      A('sel' + k, 'Sélection du capteur ' + nom, 0.25, 'Capteurs physico-chimiques', 'Claire Vasseur', 'Capteurs biogéochimiques', ['specc'], { etp: 0.5 }),
      A('cmd' + k, 'Commande du capteur ' + nom, d1, 'Capteurs physico-chimiques', 'Claire Vasseur', 'Approvisionnements', ['sel' + k], { etp: 0.1 }),
      A('int' + k, 'Intégration du capteur ' + nom, d2, 'Capteurs physico-chimiques', 'Julie Perrin', 'Capteurs biogéochimiques', ['cmd' + k, 'itf'], { etp: 1 }),
    ]),
    A('cem', 'Essais de compatibilité électromagnétique', 0.5, 'Acquisition', 'Julie Perrin', 'Capteurs',
      ['etal', 'iadcp', 'imet'].concat(BIOGEO.map(b => 'int' + b[0])), { etp: 1.5 }),
    M('livI', 'Charge utile instrumentée livrée', 8.75, ['cem'], { tag: 'COTD',
      deliverables: [D('INS-02', 'Charge utile instrumentée', 'INTERNE')] }),
    A('dq', 'Dossier de qualification des capteurs', 0.5, 'Acquisition', 'Claire Vasseur', 'Capteurs', ['cem'],
      { charge_mode: 'heures', charge_hours: 180 }),
    M('dqok', 'Dossier capteurs remis', 9.5, ['dq'], {
      notes: 'Six livrables la même semaine : l\'onglet Livrables signale la concomitance.',
      deliverables: [D('INS-03', 'Certificats d\'étalonnage CTD', 'CLIENT'), D('INS-04', 'Certificat d\'étalonnage ADCP', 'CLIENT'),
                     D('INS-05', 'Fiche de recette station météo', 'CLIENT'), D('INS-06', 'Rapport CEM', 'CLIENT'),
                     D('INS-07', 'Notice de maintenance des capteurs', 'PARTENAIRE'), D('INS-08', 'Liste des pièces de rechange', 'INTERNE')] }),
    Object.assign(M('point', 'Point d\'étape fournisseur ADCP', 3, [], {
      notes: 'Jalon ORPHELIN (ni entrée ni sortie), oublié SOUS la note voisine : deux constats de l\'onglet Analyse.' }), { at: ['accord', 20, 140] }),
    L('lg', 'Commandes à long délai lancées avant T0\n(budget d\'anticipation accordé le 26/01).', ['accord', 0, 120],
      { font_size: 13, bold: true, bg_color: '#D6EAF8', text_color: '#1B4F72' }),
    R('retal', 'Dérive d\'étalonnage des capteurs', ['etal'], { color: '#8e44ad' }),
    R('radcp', 'Délai du fournisseur ADCP', ['adcp'], { color: '#2c3e50', start_offset: -1 }),
  ],
  publish: ['itf', 'livI'],
};

const DRIVERS = [['dctd', 'de la sonde CTD', 0.5], ['dadcp', 'du courantomètre ADCP', 0.75], ['dmet', 'de la station météo', 0.5],
                 ['dgnss', 'du récepteur GNSS', 0.25], ['dbio', 'des capteurs biogéochimiques', 1], ['dais', 'du transpondeur AIS', 0.25]];

// ─── Logiciel (T0 PROPRE : 06/04/2026) ───────────────────────────────────────────
const logiciel = {
  meta: { title: 'ALCYON — Logiciel', t0: '2026-03-31', unit: 'mois', link_mode: 'courbe' },
  groups: G.logiciel,
  nodes: [
    A('archi', 'Architecture logicielle', 0.75, 'Embarqué', 'Antoine Dubreuil', 'Logiciel embarqué', ['@Spécification système validée'], { etp: 2 }),
    ...DRIVERS.map(([k, nom, d]) => A(k, 'Pilote ' + nom, d, 'Embarqué', 'Lina Chevalier', 'Logiciel embarqué', ['archi', '@Interfaces capteurs figées'], { etp: 1 })),
    A('tu', 'Tests unitaires des pilotes', 0.5, 'Embarqué', 'Lina Chevalier', 'Logiciel embarqué', DRIVERS.map(d => d[0]), { etp: 1 }),
    A('gene', 'Gestion d\'énergie embarquée', 1, 'Embarqué', 'Lina Chevalier', 'Logiciel embarqué', ['archi'], { etp: 1 }),
    A('ordo', 'Ordonnanceur de mesures', 1.25, 'Embarqué', 'Antoine Dubreuil', 'Logiciel embarqué', ['tu'], { etp: 1.5 }),
    A('sat', 'Protocole de télétransmission satellite', 1.75, 'Télétransmission', 'Yanis Lefort', 'Télétransmission', ['archi'], { etp: 1 }),
    A('radio', 'Liaison radio côtière', 1, 'Télétransmission', 'Yanis Lefort', 'Télétransmission', ['archi'], { etp: 1 }),
    A('bdd', 'Base de données des mesures', 1.5, 'Plateforme données', 'Margaux Petit', 'Plateforme données', ['archi'], { etp: 1 }),
    A('portail', 'Portail de diffusion des données', 2, 'Plateforme données', 'Margaux Petit', 'Plateforme données', ['bdd'],
      { charge_mode: 'heures', charge_hours: 520 }),
    A('api', 'API d\'accès aux mesures', 1, 'Plateforme données', 'Margaux Petit', 'Plateforme données', ['bdd'], { etp: 1 }),
    A('dash', 'Tableaux de bord de surveillance', 0.75, 'Plateforme données', 'Margaux Petit', 'Plateforme données', ['api'], { etp: 1 }),
    A('arch', 'Archivage long terme des mesures', 0.5, 'Plateforme données', 'Margaux Petit', 'Plateforme données', ['bdd'], { etp: 0.5 }),
    A('secu', 'Sécurité et authentification du portail', 0.5, 'Plateforme données', 'Yanis Lefort', 'Plateforme données', ['api'], { etp: 0.5 }),
    M('portok', 'Portail de données ouvert', null, ['portail', 'dash', 'arch', 'secu'], { strategic: true,
      notes: 'Jalon NON partagé mais affiché dans la vue stratégique (case cochée).' }),
    A('integ', 'Intégration logicielle', 0.75, 'Embarqué', 'Antoine Dubreuil', 'Logiciel embarqué', ['ordo', 'gene', 'sat', 'radio'], { etp: 2 }),
    M('v1', 'Logiciel embarqué V1 livré', 8.25, ['integ'], { tag: 'COTD',
      deliverables: [D('LOG-01', 'Logiciel embarqué V1 (binaire et sources)', 'INTERNE'), D('LOG-02', 'Dossier de tests unitaires', 'CLIENT')] }),
    R('rsat', 'Disponibilité de la constellation satellite', ['sat'], { color: '#2471a3' }),
  ],
  publish: ['v1'],
};

// ─── Essais (T0 PROPRE : 07/09/2026), bassin ET mer avant le decoupage ──────────
const essais = {
  meta: { title: 'ALCYON — Essais', t0: '2026-09-01', unit: 'mois', link_mode: 'courbe' },
  groups: G.essais,
  nodes: [
    A('hall', 'Préparation du hall d\'intégration', 0.5, 'Intégration', 'Paul Lemaire', 'Intégration', [], { etp: 1 }),
    A('proc', 'Rédaction des procédures d\'essais', 1, 'Bassin', 'Paul Lemaire', 'Intégration', ['@Revue de conception détaillée (RCD)'],
      { charge_mode: 'heures', charge_hours: 250 }),
    A('imeca', 'Intégration mécanique', 0.75, 'Intégration', 'Paul Lemaire', 'Intégration',
      ['@Structure livrée à l\'intégration', '@Sous-système énergie livré', 'hall'], { etp: 3 }),
    A('ielec', 'Intégration électrique et instrumentation', 0.75, 'Intégration', 'Paul Lemaire', 'Intégration',
      ['imeca', '@Charge utile instrumentée livrée'], { etp: 3 }),
    A('tf', 'Chargement du logiciel et tests fonctionnels', 0.5, 'Intégration', 'Paul Lemaire', 'Intégration',
      ['ielec', '@Logiciel embarqué V1 livré'], { etp: 2 }),
    A('resa', 'Réservation du bassin d\'essais', 0.25, 'Bassin', 'Paul Lemaire', 'Essais en bassin', ['hall'], { etp: 0.2 }),
    A('flott', 'Essais de flottabilité en bassin', 0.5, 'Bassin', 'Paul Lemaire', 'Essais en bassin', ['tf', 'resa'], { etp: 2 }),
    A('c1', 'Campagne de mesures en bassin n°1', 0.25, 'Bassin', 'Paul Lemaire', 'Essais en bassin', ['flott'], { etp: 2 }),
    A('c2', 'Campagne de mesures en bassin n°2', 0.25, 'Bassin', 'Paul Lemaire', 'Essais en bassin', ['c1'], { etp: 2 }),
    A('c3', 'Campagne de mesures en bassin n°3', 0.25, 'Bassin', 'Paul Lemaire', 'Essais en bassin', ['c2'], { etp: 2 }),
    A('houle', 'Essais de tenue à la houle (bassin)', 0.5, 'Bassin', 'Paul Lemaire', 'Essais en bassin', ['flott', 'proc'], { etp: 2 }),
    A('depou', 'Dépouillement des essais en bassin', 0.25, 'Bassin', 'Inès Fabre', 'Essais en bassin', ['houle', 'c3'], { etp: 1 }),
    M('finb', 'Fin des essais en bassin', 9.75, ['depou'], { tag: 'ING',
      deliverables: [D('ESS-01', 'Rapport d\'essais en bassin', 'CLIENT')] }),
    A('transp', 'Transport de la bouée vers le port', 0.25, 'Mer', 'Maëlle Guérin', 'Essais en mer', ['finb'], { etp: 1 }),
    A('pose', 'Pose de l\'ancrage', 0.25, 'Mer', 'Maëlle Guérin', 'Essais en mer', ['transp'], { etp: 3 }),
    A('mise', 'Mise à l\'eau et amarrage', 0.25, 'Mer', 'Maëlle Guérin', 'Essais en mer', ['pose'], { etp: 4 }),
    M('eauok', 'Mise à l\'eau effectuée', 10.5, ['mise'], { tag: 'COTD',
      notes: 'Cible en T0 + X dans le T0 hérité du lot Essais (01/09/2026), dont ce lot est issu.' }),
    A('endur', 'Essais en mer (endurance)', 1.5, 'Mer', 'Maëlle Guérin', 'Essais en mer', ['eauok'], { etp: 1 }),
    A('plong', 'Inspection par plongeurs', 0.25, 'Mer', 'Maëlle Guérin', 'Essais en mer', ['eauok'], { etp: 3 }),
    A('maint', 'Maintenance intermédiaire', 0.25, 'Mer', 'Maëlle Guérin', 'Essais en mer', ['plong'], { etp: 2 }),
    A('calib', 'Calibration croisée avec le navire océanographique', 0.25, 'Mer', 'Claire Vasseur', 'Essais en mer', ['eauok'], { etp: 2 }),
    A('anal', 'Analyse des données d\'endurance', 0.5, 'Mer', 'Inès Fabre', 'Essais en mer', ['endur', 'maint', 'calib'], { etp: 1 }),
    M('merok', 'Essais en mer concluants', 12.5, ['anal'], { tag: 'COTD',
      deliverables: [D('ESS-02', 'Rapport d\'endurance en mer', 'CLIENT'), D('ESS-03', 'Données brutes des essais', 'PARTENAIRE')] }),
    R('rmeteo', 'Fenêtre météo défavorable', ['pose', 'mise', 'endur'], { color: '#1a5276' }),
    R('rbassin', 'Indisponibilité du bassin d\'essais', ['flott', 'houle'], { color: '#5b2c6f' }),
  ],
  publish: ['finb', 'eauok', 'merok'],
};

async function scenario(env) {
  const { ctx, newApp, at, save, load, subscribe, sync, OUT, TMP } = env;
  const T = (n) => path.join(TMP, n);
  const report = async (p, title) => {
    const r = await p.evaluate(() => refReport());
    console.log('── ' + title);
    r.forEach(x => console.log('   ' + [x.label.padEnd(48), (x.ef || '-').padEnd(11), (x.due || '').padEnd(11), String(x.efo === null ? '' : Math.round(x.efo*100)/100).padStart(6), String(x.dueo === null ? '' : x.dueo).padStart(6),
      x.slack === null ? '' : String(Math.round(x.slack * 10) / 10).padStart(6), x.missed ? 'NON TENU' : '', x.crit ? 'crit' : '', x.shared].join(' ')));
  };

  // 1) Le pilote : son planning et ses jalons clients, publies avant tout.
  let p = await newApp(ctx, '2026-02-16T09:30:00');
  await p.evaluate((s) => refBuild(s), pilote);
  await report(p, 'Pilote rev1');
  const pil1 = await save(p, T('Pilote_rev1.pert'), 'Hélène Marchand', 'Premier planning du pilote : jalons clients publiés');
  await p.close();

  // 2) Structure : s'abonne a la specification du pilote.
  p = await newApp(ctx, '2026-03-09T10:00:00');
  await subscribe(p, pil1, ['Spécification système validée']);
  await p.evaluate((s) => refBuild(s), structure);
  await report(p, 'Structure rev1');
  const str1 = await save(p, T('Structure_rev1.pert'), 'Erwan Kerdraon', 'Premier planning de la structure');
  await p.close();

  // 3) Energie.
  p = await newApp(ctx, '2026-03-11T14:00:00');
  await subscribe(p, pil1, ['Spécification système validée']);
  await subscribe(p, str1, ['Plans de structure figés']);
  await p.evaluate((s) => refBuild(s), energie);
  await report(p, 'Energie rev1');
  const ene1 = await save(p, T('Energie_rev1.pert'), 'Sofia Almeida', 'Premier planning énergie');
  await p.close();

  // 4) Instrumentation.
  p = await newApp(ctx, '2026-03-12T09:00:00');
  await subscribe(p, pil1, ['Spécification système validée']);
  await p.evaluate((s) => refBuild(s), instru);
  await report(p, 'Instrumentation rev1');
  const ins1 = await save(p, T('Instrumentation_rev1.pert'), 'Claire Vasseur', 'Premier planning instrumentation');
  await p.close();

  // 5) Logiciel (T0 propre).
  p = await newApp(ctx, '2026-04-08T11:00:00');
  await subscribe(p, pil1, ['Spécification système validée']);
  await subscribe(p, ins1, ['Interfaces capteurs figées']);
  await p.evaluate((s) => refBuild(s), logiciel);
  await report(p, 'Logiciel rev1');
  const log1 = await save(p, T('Logiciel_rev1.pert'), 'Antoine Dubreuil', 'Premier planning logiciel');
  await p.close();

  // 6) Essais (T0 propre) : bassin et mer dans un seul planning.
  p = await newApp(ctx, '2026-09-08T09:00:00');
  await subscribe(p, pil1, ['Revue de conception détaillée (RCD)']);
  await subscribe(p, str1, ['Structure livrée à l\'intégration']);
  await subscribe(p, ene1, ['Sous-système énergie livré']);
  await subscribe(p, ins1, ['Charge utile instrumentée livrée']);
  await subscribe(p, log1, ['Logiciel embarqué V1 livré']);
  await p.evaluate((s) => refBuild(s), essais);
  await report(p, 'Essais rev1');
  const ess1 = await save(p, T('Essais_rev1.pert'), 'Paul Lemaire', 'Premier planning des essais (bassin et mer)');
  await p.close();

  // 7) Le lot Essais devient trop gros : la partie « mer » en sortira. D'abord Essais
  //    rev2, sans la mer.
  const MER = ['Transport de la bouée vers le port', 'Pose de l\'ancrage', 'Mise à l\'eau et amarrage', 'Mise à l\'eau effectuée',
               'Inspection par plongeurs', 'Maintenance intermédiaire', 'Calibration croisée avec le navire océanographique',
               'Essais en mer (endurance)', 'Analyse des données d\'endurance', 'Essais en mer concluants', 'Fenêtre météo défavorable'];
  p = await newApp(ctx, '2026-09-15T16:00:00');
  await load(p, ess1);
  await p.evaluate((mer) => { mer.forEach(l => pertGraph.remove(N(l))); pertRecalc(); pertHistoryCommit(); }, MER);
  const ess2 = await save(p, T('Essais_rev2.pert'), 'Paul Lemaire', 'Les essais en mer passent dans un lot à part');
  await p.close();

  // 8) Logiciel rev2 : correctifs apres le bassin, version de mer publiee ; un
  //    abonnement a l'energie, pris puis DETACHE (garde comme jalon ordinaire).
  p = await newApp(ctx, '2026-09-16T10:30:00');
  await load(p, log1);
  await subscribe(p, ess2, ['Fin des essais en bassin']);
  await subscribe(p, ene1, ['Sous-système énergie livré']);
  await p.evaluate(() => {
    pertSharedUnsubscribe(N('Sous-système énergie livré'));
    N('Sous-système énergie livré').properties.label = 'Pack batteries disponible (repère interne)';
  });
  await p.evaluate((s) => refBuild(s), { layout: false, nodes: [
    A('corr', 'Correctifs après les essais en bassin', 0.5, 'Embarqué', 'Antoine Dubreuil', 'Logiciel embarqué', ['@Fin des essais en bassin'], { etp: 1.5 }),
    M('v2', 'Logiciel V2 (version de mer) livré', 15.5, ['corr'], { tag: 'COTD' }),
    A('conso', 'Essais de consommation sur pack réel', 0.25, 'Embarqué', 'Lina Chevalier', 'Logiciel embarqué',
      ['@Pack batteries disponible (repère interne)'], { etp: 1 }),
  ], publish: ['v2'] });
  await p.evaluate(() => { pertAutoLayout(); pertRecalc(); pertHistoryCommit(); });
  await report(p, 'Logiciel rev2');
  const log2 = await save(p, T('Logiciel_rev2.pert'), 'Antoine Dubreuil', 'Version de mer ; abonnement énergie détaché');
  await p.close();

  // 9) Essais en mer : « Nouveau lot à partir de ce planning » sur Essais rev1.
  p = await newApp(ctx, '2026-09-17T09:00:00');
  await load(p, ess1);
  await env.collabMenu(p, /Nouveau lot/);
  await p.waitForTimeout(200);
  await p.evaluate((mer) => {
    pertGraph._nodes.slice().forEach(n => {
      const l = n.properties.label || n.properties.text;
      if (mer.indexOf(l) === -1) pertGraph.remove(n);
    });
    pertMeta.title = 'ALCYON — Essais en mer';
    pertRecalc(); pertHistoryCommit();
  }, MER);
  await subscribe(p, ess2, ['Fin des essais en bassin']);
  await subscribe(p, log2, ['Logiciel V2 (version de mer) livré']);
  await subscribe(p, str1, ['Ancrage disponible sur quai']);
  await p.evaluate((s) => refBuild(s), { layout: false, nodes: [
    M('mso', 'Mise en service opérationelle', null, ['@Essais en mer concluants'], {
      notes: 'Saisi ici au lieu de s\'abonner au jalon du pilote (et avec une faute de frappe) : le maître le signale en « noms similaires ».' }),
  ] });
  await p.evaluate(() => {
    const c = (a, b) => N(a).connect(0, N(b), freeInputSlot(N(b)));
    c('Fin des essais en bassin', 'Transport de la bouée vers le port');
    c('Ancrage disponible sur quai', 'Pose de l\'ancrage');
    c('Logiciel V2 (version de mer) livré', 'Mise à l\'eau et amarrage');
    ['Mise à l\'eau effectuée', 'Essais en mer concluants'].forEach(l => { if (!pertSharedPublish(N(l))) throw new Error('publication ' + l); });
    N('Transport de la bouée vers le port').properties.responsible = 'Maëlle Guérin';
    pertAutoLayout(); pertRecalc(); pertHistoryCommit();
  });
  await report(p, 'Essais en mer rev1');
  const mer1 = await save(p, T('EssaisMer_rev1.pert'), 'Maëlle Guérin', 'Lot créé à partir du planning des essais');
  await p.close();

  // 10) Revisions de l'ete : Structure retire une publication, Instrumentation glisse.
  p = await newApp(ctx, '2026-06-22T17:00:00');
  await load(p, str1);
  await p.evaluate(() => { pertSharedUnpublish(N('Calculs de stabilité validés')); pertRecalc(); pertHistoryCommit(); });
  const str2 = await save(p, T('Structure_rev2.pert'), 'Erwan Kerdraon', 'Calculs de stabilité : plus partagés (jalon interne)');
  await p.close();

  p = await newApp(ctx, '2026-07-20T11:00:00');
  await load(p, ins1);
  await p.evaluate(() => { N('Conception de la chaîne d\'acquisition').properties.duration = 2; pertRecalc(); pertAutoLayout();
    // Le jalon orphelin reste oublie sous la note (la reorganisation l'en avait sorti).
    const note = N('Commandes à long délai lancées avant T0\n(budget d\'anticipation accordé le 26/01).');
    N('Point d\'étape fournisseur ADCP').pos = [note.pos[0] + 20, note.pos[1] + 8];
    pertCanvas.bringToFront(note);
    pertRecalc(); pertHistoryCommit(); });
  await report(p, 'Instrumentation rev2');
  const ins2 = await save(p, T('Instrumentation_rev2.pert'), 'Claire Vasseur', 'Chaîne d\'acquisition : +0,5 mois (choix du convertisseur)');
  await p.close();

  // 11) Premiere synchronisation : le planning du pilote devient le MAITRE. Le pilote
  //     relie les jalons des lots a ses jalons clients (lien libre : jalon partage ↔
  //     noeud du pilote) et retouche la vue strategique.
  p = await newApp(ctx, '2026-09-21T08:30:00');
  await load(p, pil1);
  await sync(p, [str2, ene1, ins2, log2, ess2, mer1]);
  const linkPilot = () => {
    const c = (a, b) => { const B = N(b); N(a).connect(0, B, freeInputSlot(B)); };
    c('Plans de structure figés', 'Dossiers de revue RCD');
    c('Interfaces capteurs figées', 'Dossiers de revue RCD');
    c('Fin des essais en bassin', 'Bouée qualifiée en bassin');
    c('Mise à l\'eau effectuée', 'Mise à l\'eau sur site');
    c('Essais en mer concluants', 'Mise en service opérationnelle');
    N('Spécification système').properties.duration = 2;
    N('Spécification système').properties.notes = 'Allongée de trois quarts de mois : deux itérations avec le client.';
    pertRecalc(); pertAutoLayout();
    pertRecalc(); pertHistoryCommit();
  };
  await p.evaluate(linkPilot);
  await p.evaluate(() => {
    pertStratEdit(st => {
      st.order = ['', 'ALCYON — Structure', 'ALCYON — Énergie', 'ALCYON — Instrumentation', 'ALCYON — Logiciel',
                  'ALCYON — Essais', 'ALCYON — Essais en mer'];
    });
    pertHistoryCommit();
  });
  await report(p, 'Maitre rev2 (premiere synchronisation)');
  const pil2 = await save(p, T('Programme_rev2.pert'), 'Hélène Marchand', 'Première synchronisation des six lots');
  await p.close();

  // 12) Revue des engagements COPIL n°3 (15/10/2026), close dans le maitre.
  p = await newApp(ctx, '2026-10-15T14:00:00');
  await load(p, pil2);
  await p.evaluate(() => {
    const U = (l) => N(l).properties.uid;
    pertReviewStart('all');
    pertReviewSetRef('COPIL ALCYON n°3');
    pertReviewEdit(U('Interfaces capteurs figées'), { offset: 6, text: 'Glissement acté : choix du convertisseur analogique-numérique.' });
    pertReviewEdit(U('Structure livrée à l\'intégration'), { offset: 12.5, text: 'Consultation des chantiers plus longue que prévu.' });
    pertReviewEdit(U('Sous-système énergie livré'), { decision: 'maintenu', text: 'Maintenu malgré la tension sur les cellules.' });
    pertReviewEdit(U('Logiciel embarqué V1 livré'), { decision: 'instruire', text: 'Impact du protocole satellite à chiffrer pour le COPIL n°4.' });
    pertReviewEdit(U('Bouée qualifiée en bassin'), { offset: 15.5, text: 'Aligné sur la nouvelle date de livraison de la structure.' });
    pertHistoryCommit();
  });
  {
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await p.click('#review-closeout');
    const f = await dl;
    if (f) await f.saveAs(T('CR_COPIL_3.pptx'));
  }
  await p.evaluate(() => pertHistoryCommit());
  await report(p, 'Maitre rev3 (COPIL n°3 clos)');
  const pil3 = await save(p, T('Programme_rev3.pert'), 'Hélène Marchand', 'COPIL n°3 : revue des engagements close');
  await p.close();

  // Application d'une revue dans un lot (une passe : jalons publies ET abonnements).
  const applyReview = async (page, master) => {
    await env.collabPick(page, /Appliquer une revue/, [master]);
    await page.waitForSelector('#review-apply-dialog');
    await page.click('#review-apply-close');
    await page.evaluate(() => pertHistoryCommit());
  };

  // 13) Structure applique la revue ; Essais aussi ; Instrumentation et Logiciel NON.
  p = await newApp(ctx, '2026-10-20T09:15:00');
  await load(p, str2);
  await applyReview(p, pil3);
  const str3 = await save(p, T('Structure_rev3.pert'), 'Erwan Kerdraon', 'Revue COPIL n°3 appliquée');
  await p.close();

  p = await newApp(ctx, '2026-10-21T10:00:00');
  await load(p, ess2);
  await applyReview(p, pil3);
  const ess3 = await save(p, T('Essais_rev3.pert'), 'Paul Lemaire', 'Revue COPIL n°3 appliquée');
  await p.close();

  // 14) Revisions de decembre : retards de fabrication et de cablage, avancement au 11/12.
  p = await newApp(ctx, '2026-12-07T16:30:00');
  await load(p, str3);
  await p.evaluate((today) => {
    N('Fabrication de la coque').properties.duration = 3.25;
    N('Fabrication de la coque').properties.notes = 'Chantier en retard d\'un mois (soudures reprises).';
    pertRecalc(); pertAutoLayout(); pertRecalc();
    refProgress(today, { 'Approvisionnement chaîne et corps-mort': 'EN_COURS' });
    pertHistoryCommit();
  }, TODAY);
  await report(p, 'Structure rev4');
  const str4 = await save(p, T('Structure_rev4.pert'), 'Nadia Belkacem', 'Avancement au 11/12 ; fabrication de la coque +1 mois');
  await p.close();

  p = await newApp(ctx, '2026-12-02T11:00:00');
  await load(p, ene1);
  await p.evaluate((today) => {
    N('Câblage et distribution').properties.duration = 3;
    N('Câblage et distribution').properties.notes = 'Reprise du faisceau après l\'intégration des panneaux.';
    // Le porteur deplace SEUL son engagement : le maitre le signalera « hors revue ».
    N('Sous-système énergie livré').properties.due_offset = 10.5;
    pertRecalc(); pertAutoLayout(); pertRecalc();
    refProgress(today, { 'Essais de cyclage des batteries': 'EN_COURS', 'Étude thermique du caisson': 'NON_COMMENCE' });
    pertHistoryCommit();
  }, TODAY);
  await report(p, 'Energie rev2');
  const ene2 = await save(p, T('Energie_rev2.pert'), 'Tom Garnier', 'Câblage repris : la livraison glisse');
  await p.close();

  p = await newApp(ctx, '2026-12-04T15:00:00');
  await load(p, ins2);
  await p.evaluate((today) => {
    refProgress(today, { 'Essais de compatibilité électromagnétique': 'EN_COURS', 'Dossier de qualification des capteurs': 'NON_COMMENCE' });
    pertHistoryCommit();
  }, TODAY);
  await report(p, 'Instrumentation rev3');
  const ins3 = await save(p, T('Instrumentation_rev3.pert'), 'Mehdi Haddad', 'Avancement au 11/12 (revue COPIL n°3 pas encore appliquée)');
  await p.close();

  p = await newApp(ctx, '2026-11-12T09:00:00');
  await load(p, log2);
  await env.collabPick(p, /Mettre à jour mes abonnements/, [ess3, ins2]);
  await p.waitForSelector('#shared-refresh-dialog');
  await p.click('#shared-refresh-close');
  await at(p, '2026-12-08T10:00:00');
  await p.evaluate((today) => {
    refProgress(today, { 'Protocole de télétransmission satellite': 'EN_COURS', 'Portail de diffusion des données': 'EN_COURS' });
    pertHistoryCommit();
  }, TODAY);
  await report(p, 'Logiciel rev3');
  const log3 = await save(p, T('Logiciel_rev3.pert'), 'Antoine Dubreuil', 'Abonnements mis à jour ; avancement au 11/12');
  await p.close();

  p = await newApp(ctx, '2026-12-08T14:00:00');
  await load(p, ess3);
  await p.evaluate((today) => { refProgress(today, {}); pertHistoryCommit(); }, TODAY);
  const ess4 = await save(p, T('Essais_rev4.pert'), 'Paul Lemaire', 'Avancement au 11/12 : hall prêt');
  await p.close();

  // 15) Maitre au 10/12 : resynchronisation, avancement du pilote, retouches de la vue
  //     strategique, et revue COPIL n°4 EN COURS (releve non clos).
  p = await newApp(ctx, '2026-12-09T17:00:00');
  await load(p, pil3);
  await sync(p, [str4, ene2, ins3, log3, ess4, mer1]);
  await p.evaluate((today) => {
    // Les durees ont change dans les lots : le pilote reorganise son planning maitre.
    pertAutoLayout();
    refProgress(today, { 'Rédaction du manuel d\'exploitation': 'EN_COURS' });
    pertHistoryCommit();
  }, TODAY);
  await at(p, '2026-12-10T09:00:00');
  await p.evaluate(() => {
    const U = (l) => N(l).properties.uid;
    pertReviewStart('risk');
    pertReviewSetRef('COPIL ALCYON n°4');
    pertReviewEdit(U('Sous-système énergie livré'), { offset: 10.75, text: 'Câblage repris : proposition de décaler d\'un mois.' });
    pertReviewEdit(U('Logiciel embarqué V1 livré'), { decision: 'maintenu', text: 'Protocole satellite chiffré : pas d\'impact sur la V1.' });
    pertReviewEdit(U('Mise à l\'eau sur site'), { decision: 'instruire',
      text: 'Trois semaines de dérive : étudier une mise à l\'eau avec la V1 et des correctifs à distance.' });
    pertReviewStop();
    pertHistoryCommit();
    // Retouches de la vue strategique (meta.strategy) : ordre des couloirs, deux groupes
    // reunis sous un meme nom, un groupe et une barre renommes, une barre et un jalon masques.
    const lot = (l) => pertStratLotOf(N(l));
    const S = lot('Conception de la coque'), E = lot('Bilan énergétique'), I = lot('Spécification des capteurs'),
          Lg = lot('Architecture logicielle'), Es = lot('Préparation du hall d\'intégration'), Me = lot('Pose de l\'ancrage');
    pertStratEdit(st => {
      st.order = ['', S, E, I, Lg, Es, Me];
      st.groups = { [S + '|Coque']: 'Coque et flotteur', [S + '|Flotteur']: 'Coque et flotteur',
                    [E + '|Distribution']: 'Distribution électrique' };
      st.bars = { [Lg + '|Plateforme données|m:Plateforme données']: 'Plateforme de diffusion des mesures' };
      const veille = N('Veille normative (société de classification)');
      st.hidden = ['b:' + S + '|Coque|t:' + veille.properties.uid, 'm:' + N('Point d\'étape fournisseur ADCP').properties.uid];
    });
    pertHistoryCommit();
  });
  await report(p, 'Maitre rev4 (COPIL n°4 en cours)');
  const pil4 = await save(p, T('Programme_rev4.pert'), 'Hélène Marchand', 'Synchronisation de décembre ; COPIL n°4 en préparation');
  await p.close();


  // 16) Une copie DEFECTUEUSE recue du sous-traitant logiciel : un lien « non dessine »
  //     (present dans graph.links, absent des ports) ferme une boucle — tout le planning
  //     devient « Non calcule » — plus un lien en double. A ouvrir avec « Vérifier le planning ».
  const bad = JSON.parse(fs.readFileSync(log3, 'utf8'));
  const byLabel = (l) => bad.graph.nodes.find(n => n.properties && n.properties.label === l);
  const integ = byLabel('Intégration logicielle'), archi = byLabel('Architecture logicielle');
  const ordo = byLabel('Ordonnanceur de mesures');
  let lid = bad.graph.last_link_id;
  bad.graph.links.push([++lid, integ.id, 0, archi.id, 0, 'pert_flow']);
  const dup = bad.graph.links.find(l => l[1] === ordo.id);
  bad.graph.links.push([++lid, dup[1], dup[2], dup[3], dup[4], dup[5]]);
  bad.graph.last_link_id = lid;
  const badFile = T('Logiciel_copie_defectueuse.pert');
  fs.writeFileSync(badFile, JSON.stringify(bad, null, 2));

  // 17) Livraison : l'etat courant sous des noms stables, l'historique a cote.
  const FINAL = { 'ALCYON_Programme.pert': pil4, 'ALCYON_Structure.pert': str4, 'ALCYON_Energie.pert': ene2,
    'ALCYON_Instrumentation.pert': ins3, 'ALCYON_Logiciel.pert': log3, 'ALCYON_Essais.pert': ess4,
    'ALCYON_Essais_en_mer.pert': mer1, 'ALCYON_Logiciel_copie_defectueuse.pert': badFile };
  fs.readdirSync(OUT).filter(f => /^ALCYON_.*\.pert$/.test(f)).forEach(f => fs.unlinkSync(path.join(OUT, f)));
  Object.keys(FINAL).forEach(f => fs.copyFileSync(FINAL[f], path.join(OUT, f)));
  const REV = path.join(OUT, 'revisions');
  fs.rmSync(REV, { recursive: true, force: true });
  fs.mkdirSync(REV);
  fs.readdirSync(TMP).filter(f => f !== 'Logiciel_copie_defectueuse.pert').forEach(f => fs.copyFileSync(path.join(TMP, f), path.join(REV, f)));
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log('Projet de référence écrit dans ' + OUT);
}

module.exports = { scenario, T0, TODAY };

// ─── Constantes de rendu — Session 2.5 ─────────────────────────────────────────
//
// Echelle horizontale partagee : sert a la fois a la largeur proportionnelle a la
// duree (#2) et au placement chronologique du layout automatique (#1, pert_engine).
// Avec une echelle commune, une chaine de taches se "carrele" comme un Gantt :
// le successeur demarre la ou le predecesseur finit.
const PERT_PX_PER_UNIT = 60;   // pixels par unite de duree (jour/semaine/mois)
const ACT_MIN_W = 140;         // largeur mini d'une activite : doit loger la ligne
                               // calculee la plus large ("Fin t.tot : 28/11/26").
                               // En-dessous (taches courtes) la proportionnalite cede
                               // a la lisibilite du texte (plancher).
const ACT_MAX_W = 3000;        // garde-fou de securite uniquement (taille de canvas).
                               // L'ancien plafond a 480 (= 8 unites) saturait des 8
                               // mois : une tache de 15 et une de 30 avaient la meme
                               // largeur (#2 inoperant au-dela). 3000 = 50 unites laisse
                               // la largeur ∝ duree sur toute la plage realiste, et cale
                               // la barre sur son empan temporel (es × PERT_PX_PER_UNIT)
                               // → coherence avec le layout facon Gantt.
const ACT_LABEL_LH = 18;       // hauteur de ligne du libelle (police bold 13px)
const ACT_PROGRESS_BADGE_W = 22; // place reservee au marqueur d'avancement dans
                               // l'en-tete (pastille + respiration). Retranchee de la
                               // largeur utile du libelle UNIQUEMENT quand un marqueur
                               // est effectivement dessine (cf. updateSize).

// #20 Seuil de marge (en unites de temps) au-dela duquel une date-cible de Jalon
// est consideree "tenue confortablement" → coin vert (sinon orange si juste tenue,
// rouge si non tenue). Exprime dans l'unite courante (j / sem / mois).
const MILESTONE_GREEN_MARGIN = 1;

// #17 Tags de type de Jalon (importance contractuelle). La valeur stockee
// (properties.tag) est un code ASCII court ("" = aucun) ; le rendu affiche une
// PASTILLE coloree + texte sous le libelle. La couleur du tag est INDEPENDANTE du
// code couleur de tenue de cible (#20 : rouge/vert/orange sur corps/bordure/coin) —
// elle ne fait qu'identifier la nature du jalon. Ordre = ordre du menu deroulant.
const PERT_MILESTONE_TAGS = [
  { value: "DOTD", label: "DOTD",       color: "#3b6fb0" }, // bleu
  { value: "COTD", label: "COTD",       color: "#8e44ad" }, // violet
  { value: "ING",  label: "Ingénierie", color: "#0f8a8a" }  // turquoise fonce
];

// Retourne la definition du tag (label + couleur) pour un code donne, ou null si
// aucun/inconnu (robuste aux anciens .pert sans tag ou a un code obsolete).
function pertMilestoneTag(value) {
  if (!value) return null;
  return PERT_MILESTONE_TAGS.find(t => t.value === value) || null;
}

// ─── Livrables d'un Jalon (v0.29) ─────────────────────────────────────────────
//
// Un jalon porte une LISTE de livrables : ce qui doit etre remis (ou recu, pour un jalon
// entrant) a cette echeance. Un livrable n'a AUCUNE date propre : il HERITE de son jalon
// — date prevue (EF), cible, marge, tenue de cible, appartenance au chemin critique. Les
// stocker l'aurait expose a diverger du jalon au premier deplacement ; deduites, elles
// sont toujours justes (meme principe que la fin d'un risque).
//
// REGLE ABSOLUE (meme rang que l'avancement et les risques) : un livrable n'entre dans
// AUCUN calcul. Ni dates, ni marges, ni chemin critique, ni cout, ni layout. On le
// saisit, on le rend, on l'analyse, on l'exporte — jamais il ne declenche pertRecalc().
//
// Un livrable = { ref, name, scope }. La portee est un vocabulaire FERME, code ASCII
// stocke, libelle accentue a l'affichage seulement (regle du depot). Ordre = ordre du menu.
const PERT_DELIVERABLE_SCOPES = [
  { value: "CLIENT",     label: "Client" },
  { value: "PARTENAIRE", label: "Partenaire" },
  { value: "INTERNE",    label: "Interne" }
];
const PERT_DELIVERABLE_SCOPE_DEFAULT = "CLIENT";
// Bornes de saisie : un .pert peut venir d'un tiers, on ne garde que des chaines courtes.
const PERT_DELIVERABLE_REF_MAX = 60;
const PERT_DELIVERABLE_NAME_MAX = 200;
const PERT_DELIVERABLES_MAX = 200;   // par jalon

function pertDeliverableScopeDef(value) {
  return PERT_DELIVERABLE_SCOPES.find(s => s.value === value) || null;
}
function pertDeliverableScopeLabel(value) {
  const d = pertDeliverableScopeDef(value);
  return d ? d.label : "";
}

// Retire les caracteres de controle. Ecrit PAR CODE et non par une classe d'echappement
// dans une regex : l'outil d'edition convertit ces sequences en vrais caracteres de
// controle, que le navigateur remplace une fois le script inline dans le bundle — le
// module entier cesse alors de se charger (piege documente dans docs/maintenance.md).
function pertStripControls(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 32) out += s.charAt(i);
  }
  return out;
}

// Normalise une liste de livrables venue du panneau, d'un fichier ou d'un snapshot
// d'annulation : ne garde que des objets { ref, name, scope } de forme attendue.
// Un livrable entierement vide (ni reference ni nom) est CONSERVE : c'est une ligne en
// cours de saisie dans le panneau, l'effacer ferait disparaitre la case sous le curseur.
function pertSanitizeDeliverables(list) {
  if (!Array.isArray(list)) return [];
  const str = (v, max) => (typeof v === "string" || typeof v === "number")
    ? pertStripControls(String(v)).slice(0, max) : "";
  const out = [];
  list.forEach(d => {
    if (!d || typeof d !== "object" || out.length >= PERT_DELIVERABLES_MAX) return;
    out.push({
      ref: str(d.ref, PERT_DELIVERABLE_REF_MAX),
      name: str(d.name, PERT_DELIVERABLE_NAME_MAX),
      scope: pertDeliverableScopeDef(d.scope) ? d.scope : PERT_DELIVERABLE_SCOPE_DEFAULT
    });
  });
  return out;
}

// SEUL point de lecture des livrables d'un nœud : jamais null, toujours une liste propre.
// Un jalon d'un .pert anterieur n'a pas la propriete → liste vide, aucune migration.
function pertMilestoneDeliverables(node) {
  if (!node || node.type !== "pert/milestone" || !node.properties) return [];
  return Array.isArray(node.properties.deliverables) ? node.properties.deliverables : [];
}

// Livrables « comptables » : ceux qui ont au moins une reference ou un nom. Une ligne
// vide du panneau n'est pas un livrable — ni rendue sur le nœud, ni analysee, ni exportee.
function pertMilestoneDeliverablesFilled(node) {
  // Defensif : onPropertyChanged (donc updateSize) est appele PENDANT configure(), avant
  // le filtrage d'onConfigure — la liste peut encore etre celle, brute, du fichier.
  return pertMilestoneDeliverables(node).filter(d => d && typeof d === "object"
    && (String(d.ref == null ? "" : d.ref).trim() || String(d.name == null ? "" : d.name).trim()));
}

// ─── Avancement d'une Activite (suivi leger, 29/07/2026) ──────────────────────
//
// TROIS etats, et seulement trois : le besoin est le pilotage « ordre de grandeur »
// du working level, une fois le PERT realise et acte. Ce n'est deliberement NI un
// pourcentage d'avancement, NI de la valeur acquise, NI un ordonnancement re-planifie
// facon MS Project / Primavera — PertFlow reste un PERT.
//
// REGLE ABSOLUE : l'avancement n'entre dans AUCUN calcul. Ni es/ef/ls/lf, ni marge,
// ni chemin critique, ni cout, ni layout, ni tenue de cible des jalons. Le PERT est
// et reste l'objectif prioritaire : cet etat ne fait que se SAISIR, se RENDRE et se
// FILTRER. Aucun appel a pertRecalc() ne doit etre declenche par sa modification.
//
// La valeur stockee (properties.progress) est un code ASCII sans accent (regle du
// depot) ; le libelle accentue n'est que de l'affichage. Ordre = ordre du menu.
//
// `mark` designe la marque DESSINEE dans la pastille du nœud (cf. drawProgressBadge).
// Elle est tracee geometriquement, et non ecrite avec un caractere « ◐ » / « ✔ » :
// l'app tourne sur un PC d'entreprise verrouille dont on ne maitrise pas les polices,
// et un glyphe absent s'afficherait en carre « tofu » — un marqueur casse a l'ecran,
// sans la moindre erreur. Un trace Canvas2D ne depend d'aucune police et reste net a
// tous les zooms.
const PERT_PROGRESS_STATES = [
  // NON_COMMENCE = defaut. Pas de marque : un planning que personne ne suit ne doit
  // porter AUCUNE decoration.
  { value: "NON_COMMENCE", label: "Non commencé", mark: null,      color: "#8a94a6" },
  { value: "EN_COURS",     label: "En cours",     mark: "half",    color: "#d68910" },
  { value: "TERMINE",      label: "Terminé",      mark: "check",   color: "#1a7a1a" }
];
const PERT_PROGRESS_DEFAULT = PERT_PROGRESS_STATES[0].value;

// Definition (libelle + glyphe + couleur) d'un code d'avancement. Toute valeur
// absente, vide ou inconnue retombe sur l'etat par defaut : les .pert anterieurs a
// cette evolution n'ont pas la propriete, et ils doivent s'ouvrir en « non commence »
// sans migration ni message.
function pertProgressDef(value) {
  return PERT_PROGRESS_STATES.find(s => s.value === value) || PERT_PROGRESS_STATES[0];
}

// Code d'avancement NORMALISE d'un nœud : "" pour tout ce qui n'est pas une Activite
// (les Jalons sont des echeances, les Labels de la documentation — ni l'un ni l'autre
// ne « s'avance »), sinon toujours un des trois codes du vocabulaire.
function pertActivityProgress(node) {
  if (!node || node.type !== "pert/activity" || !node.properties) return "";
  return pertProgressDef(node.properties.progress).value;
}

// REGROUPEMENTS proposes au FILTRE seulement. Ce ne sont PAS des etats : ils ne sont ni
// stockes dans properties, ni saisissables dans le panneau, ni exportes — les melanger
// au vocabulaire des etats ferait apparaitre « En cours ou non commencé » comme une
// valeur possible d'une tache, ce qu'elle n'est pas. « Reste a faire » repond a la
// question la plus frequente d'une revue : que reste-t-il, tout confondu ?
const PERT_PROGRESS_FILTER_GROUPS = [
  { value: "RESTE_A_FAIRE", label: "En cours ou non commencé",
    hint: "Le reste à faire, tout confondu",
    states: ["EN_COURS", "NON_COMMENCE"] }
];

function pertProgressFilterGroup(value) {
  return PERT_PROGRESS_FILTER_GROUPS.find(gp => gp.value === value) || null;
}

// Pastille d'un regroupement : les couleurs des etats qu'il couvre, en bandes. Un
// regroupement n'a pas de teinte propre, et en emprunter UNE laisserait croire a un
// filtre plus etroit qu'il ne l'est. Un degrade CSS plutot qu'un glyphe (◑, ◐…) :
// meme raison que les marqueurs des nœuds — on ne maitrise pas les polices du poste.
function pertProgressGroupSwatch(gp) {
  const cols = gp.states.map(v => pertProgressDef(v).color);
  const pas = Math.round(100 / cols.length);
  const bandes = cols.map((c, i) => c + " " + (i * pas) + "% " + ((i + 1) * pas) + "%");
  return "linear-gradient(135deg, " + bandes.join(", ") + ")";
}

// Une valeur de filtre d'avancement est-elle connue ? (un des trois etats, ou un
// regroupement). Sert a valider un filtre courant.
function pertProgressFilterKnown(value) {
  return PERT_PROGRESS_STATES.some(s => s.value === value) || !!pertProgressFilterGroup(value);
}

// Libelle affichable d'une valeur de filtre d'avancement (etat ou regroupement).
function pertProgressFilterLabel(value) {
  const gp = pertProgressFilterGroup(value);
  return gp ? gp.label : pertProgressDef(value).label;
}

// Le nœud correspond-il a cette valeur de filtre d'avancement ? Seules les Activites
// peuvent correspondre (cf. pertActivityProgress).
function pertProgressFilterMatch(value, node) {
  const st = pertActivityProgress(node);
  if (!st) return false;
  const gp = pertProgressFilterGroup(value);
  return gp ? gp.states.indexOf(st) !== -1 : st === value;
}

// ─── Mesure de texte (canvas offscreen partage) ───────────────────────────────

let _offscreenCtx = null;
function measureText(text, font) {
  if (!_offscreenCtx) {
    _offscreenCtx = document.createElement("canvas").getContext("2d");
  }
  _offscreenCtx.font = font;
  return _offscreenCtx.measureText(String(text || "")).width;
}

// Decoupe un texte en lignes qui tiennent dans maxWidth (retour a la ligne sur
// les espaces). Un mot plus large que maxWidth est laisse tel quel (debordement
// accepte plutot que coupure au milieu d'un mot). Renvoie au moins une ligne.
function wrapText(text, font, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(w => w.length);
  if (!words.length) return [""];
  const lines = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = current + " " + words[i];
    if (measureText(candidate, font) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

// Tronque un texte avec une ellipse pour qu'il tienne dans maxWidth (mesure avec
// la police courante de ctx). Sert au responsable dans l'en-tete (#8) : un nom
// trop long est ecourte plutot que de deborder du nœud.
function ellipsize(ctx, text, maxWidth) {
  text = String(text || "");
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

// ─── #16 Filtre / mise en évidence (S7) ─────────────────────────────────────────
//
// window.pertFilter (defini dans ui.js, etat de vue non serialise) :
//   null | { type:"group", value } | { type:"color", value } | { type:"responsible", value }
//   | { type:"macro", value } (macro-tache, v0.33)
//        | { type:"text", value }  (recherche par nom/notes, v0.20)
//        | { type:"progress", value } (avancement, v0.21)
//        | { type:"risk", value }  (uid d'un Risque, 03/09/2026 — met en evidence le
//                                   bandeau ET les taches qu'il couvre)
// Un nœud "estompe" recoit un voile translucide (pertDrawDimVeil), dessine en
// onDrawForeground → par-dessus le contenu ET les slots (l'avant-plan est rendu en
// dernier par LiteGraph). Sans filtre actif, rien n'est estompe. Seules les
// Activites peuvent "correspondre" a un filtre groupe/couleur ; les Jalons et
// Labels sont donc estompes des qu'un filtre est actif (ils ne portent ni groupe
// ni couleur de groupe), ce qui concentre l'œil sur l'ensemble selectionne.

// Normalisation de recherche : minuscules ET sans accents, pour que « etude » trouve
// « Étude ». Un planning se saisit avec accents et se cherche souvent sans.
function pertNormalizeSearch(s) {
  return String(s == null ? "" : s)
    // ̀-ͯ = marques diacritiques isolees par NFD. Ecrites en echappement :
    // en clair, ce sont des caracteres combinants invisibles dans le source.
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

// Texte d'un nœud offert a la recherche : son NOM et sa DESCRIPTION, quel que soit le
// type. Un Label n'a que son texte, qui tient lieu des deux ; un Risque n'a que son
// libelle.
function pertNodeSearchText(node) {
  const p = (node && node.properties) || {};
  // v0.29 : la reference et le nom des livrables d'un jalon sont cherchables — on
  // retrouve ainsi le jalon qui porte « LIV-012 » sans savoir a quelle echeance il est.
  const deliv = (node && node.type === "pert/milestone")
    ? pertMilestoneDeliverables(node).map(d => d.ref + " " + d.name) : [];
  return [p.label, p.notes, p.text].concat(deliv).filter(Boolean).join(" ");
}

function pertNodeDimmed(node) {
  const f = window.pertFilter;
  if (!f) return false;
  const isAct = node.type === "pert/activity" && node.properties;
  // Recherche par nom : le SEUL filtre qui concerne TOUS les types de nœuds (Risques
  // compris) — on cherche « ou est passe X », pas « quelles taches appartiennent a X ».
  if (f.type === "text") {
    const needle = pertNormalizeSearch(f.value);
    if (!needle) return false;
    return pertNormalizeSearch(pertNodeSearchText(node)).indexOf(needle) === -1;
  }
  if (f.type === "group") {
    return !(isAct && (node.properties.group || "").trim() === f.value);
  }
  if (f.type === "color") {
    return !(isAct && (node.properties.color || "").toLowerCase() === String(f.value).toLowerCase());
  }
  if (f.type === "responsible") {
    return !(isAct && (node.properties.responsible || "").trim() === f.value);
  }
  if (f.type === "macro") {
    return !(isAct && (node.properties.macro_task || "").trim() === f.value);
  }
  // Avancement : comme groupe/couleur/responsable, ne « matche » que des Activites —
  // ni les Jalons ni les Labels n'ont d'avancement (cf. pertActivityProgress). La
  // valeur peut etre un etat OU un regroupement (« reste a faire »).
  if (f.type === "progress") {
    return !(isAct && pertProgressFilterMatch(f.value, node));
  }
  // Risque (03/09/2026) : le filtre met en evidence UN risque et les taches qu'il
  // couvre — c'est-a-dire tout ce sur quoi il pese, et rien d'autre. Le bandeau
  // lui-meme reste vif : l'estomper reviendrait a effacer le sujet de la question.
  // Les AUTRES risques sont estompes, sinon on ne saurait plus lequel on regarde.
  if (f.type === "risk") {
    if (node.type === "pert/risk") {
      return ((node.properties && node.properties.uid) || "") !== f.value;
    }
    if (!isAct) return true;
    return !(typeof pertRiskCovers === "function"
             && pertRiskCovers(f.value, node.properties.uid));
  }
  // Travail a plusieurs (v0.30) : filtres « lot » et « jalons partages », resolus par
  // src/assembly_ui.js (ils portent sur les quatre types de nœuds).
  if (f.type === "lot" || f.type === "shared") {
    return typeof pertCollabFilterDims === "function" ? pertCollabFilterDims(f, node) : false;
  }
  return false;
}

function pertDrawDimVeil(ctx, node) {
  if (!pertNodeDimmed(node)) return;
  ctx.save();
  ctx.fillStyle = "rgba(18,18,42,0.72)"; // voile sombre (thème sombre) : estompe sans masquer
  ctx.fillRect(0, 0, node.size[0], node.size[1]);
  ctx.restore();
}

// ─── Nœud Activité ────────────────────────────────────────────────────────────

function ActivityNode() {
  this.addInput("", "pert_flow");  // slot initial — d'autres s'ajoutent dynamiquement
  this.addOutput("", "pert_flow");

  this.properties = {
    // #34 Identifiant unique d'Activite — genere automatiquement, NI visible NI
    // editable par l'utilisateur. Brique de fondation pour le micro-jalonnement et
    // les exports Excel/Gantt a venir (S9). Stocke dans properties → serialise
    // nativement par graph.serialize(), donc stable a la sauvegarde/chargement.
    uid: pertGenUid(),
    label: "Nouvelle activité",
    duration: 1,
    // Estimation de coût (Session 8.5) : nombre d'ETP (Equivalent Temps Plein) estime
    // pour realiser la tache. Modifiable (panneau). Le cout financier en decoule
    // (cf. pertActivityCost) mais N'est PAS stocke (recalcule, comme es/ef). Affiches
    // dans le panneau lateral uniquement — JAMAIS sur le nœud (PERT != outil de chiffrage).
    etp: 1,
    // Mode d'expression de la charge (31/07/2026) : "etp" (historique) ou "heures"
    // (phase Offre). Le mode designe la valeur SAISIE ; l'autre en est deduite via
    // l'elongation et les parametres globaux de cout (cf. le bloc « Mode de charge »
    // de pert_engine.js — ne JAMAIS lire etp / charge_hours en direct, passer par
    // pertActivityEtp / pertActivityHours).
    charge_mode: "etp",
    // Charge globale en heures homme — saisie de reference quand charge_mode vaut
    // "heures", simple reflet de l'ETP sinon. null = jamais saisie (le panneau la
    // pre-remplit alors depuis l'ETP courant au premier passage en mode heures).
    charge_hours: null,
    responsible: "",
    // Macro-tache (v0.33, decision utilisateur du 25/11/2026) : etiquette libre, saisie
    // comme le responsable (combobox enrichissable). C'est ELLE qui regroupe les taches
    // en barres dans la vue strategique : l'utilisateur y raconte sa strategie au lieu
    // de subir un regroupement calcule. Vide = la tache reste une barre a elle seule.
    // N'entre dans AUCUN calcul et n'est PAS rendue sur le nœud (en-tete deja charge).
    // Absente d'un .pert anterieur : LiteGraph fusionne sur ce defaut, rien a migrer.
    macro_task: "",
    // #2 Dimension "groupe" (WP / metier / service) au-dela du responsable. Texte
    // libre saisi via un combobox enrichissable (cf. ui.js). Couleur du groupe
    // memorisee dans pertMeta.groups (#14) ; harmonisation visuelle #4.
    group: "",
    // #12 Note libre (hypotheses de duree, contenu reel de la tache). Saisie dans le
    // panneau propriete uniquement, JAMAIS rendue sur le nœud (peut etre longue et ne
    // doit pas agrandir/encombrer la boite). Serialisee nativement via properties.
    notes: "",
    // Tache ANTICIPEE (24/07/2026) : engagee AVANT T0 pour gagner de la marge en
    // aval. Cochee, la tache est planifiee au plus tard (juste-a-temps) — elle recule
    // dans les offsets negatifs jusqu'a finir pile quand son successeur en a besoin,
    // sans decaler celui-ci. Cf. le bloc « Anticipation » de pert_engine.js.
    anticipated: false,
    // Avancement (29/07/2026) : suivi leger post-PERT, trois etats (cf.
    // PERT_PROGRESS_STATES). SANS AUCUN effet sur l'ordonnancement — la propriete
    // n'est lue que par le rendu du marqueur, le filtre et les exports.
    progress: PERT_PROGRESS_DEFAULT,
    color: "#4A90D9"
  };

  // Valeurs calculées (Session 2)
  this.es = null; this.ef = null;
  this.ls = null; this.lf = null;
  this.slack = null;
  this.is_critical = false;

  // Rendu custom : pas de barre de titre LiteGraph (cf. ActivityNode.title_mode),
  // on dessine notre propre en-tete (permet le libelle multi-lignes #4).
  this.color = this.properties.color;
  this.bgcolor = "#ffffff";
  this._labelLines = [this.properties.label];
  this._headerH = ACT_LABEL_LH + 12;
  this._calcTop = 0;
  this.size = [ACT_MIN_W, 120];
  this.updateSize();
}

ActivityNode.title = "Activité";
// Masque la barre de titre LiteGraph : le titre est pilote par title_mode du
// constructeur, PAS par flags.no_title (qui n'a aucun effet sur le rendu).
ActivityNode.title_mode = LiteGraph.NO_TITLE;

ActivityNode.prototype.onPropertyChanged = function(name, value) {
  if (name === "color") this.color = value;
  this.updateSize();
  this.setDirtyCanvas(true, true);
};

// Recalcule largeur (∝ duree, bornee), libelle multi-lignes, hauteur et slots.
ActivityNode.prototype.updateSize = function() {
  // #2 largeur proportionnelle a la duree, bornee [MIN, MAX].
  // #18 La proportionnalite est OPTIONNELLE (meta.prop_width, defaut true) : quand elle
  // est desactivee, toutes les Activites prennent la largeur plancher ACT_MIN_W (boites
  // de taille uniforme, lecture facilitee quand la proportionnalite gene). Le placement
  // chronologique du layout (abscisse ∝ ES) reste inchange — seule la largeur varie.
  const dur = parseFloat(this.properties.duration) || 0;
  const propWidth = !(window.pertMeta && window.pertMeta.prop_width === false);
  const width = propWidth
    ? Math.max(ACT_MIN_W, Math.min(ACT_MAX_W, dur * PERT_PX_PER_UNIT))
    : ACT_MIN_W;

  // #4 libelle multi-lignes si trop long pour la largeur. Quand un marqueur
  // d'avancement est dessine, il occupe le coin haut-droit de l'en-tete : on lui
  // reserve sa place AVANT le decoupage en lignes, sinon le libelle passe dessous.
  const badgeW = pertProgressDef(this.properties.progress).mark ? ACT_PROGRESS_BADGE_W : 0;
  this._labelLines = wrapText(this.properties.label, "bold 13px sans-serif", width - 20 - badgeW);
  // #8 En-tete = libelle + (si renseigne) ligne responsable, dans le bandeau colore.
  // Le responsable est ainsi nettement separe des lignes de dates calculees (avant,
  // meme police/taille et colle a "Fin t.tot" → les deux infos se confondaient).
  const respLineH = this.properties.responsible ? 16 : 0;
  const headerH = this._labelLines.length * ACT_LABEL_LH + respLineH + 12;

  // Section info : ligne duree seulement (le responsable est passe dans l'en-tete)
  const infoH = 28;
  // Section calculs : EF + marge
  const calcH = 48;

  this._headerH = headerH;
  this._calcTop = headerH + infoH;

  const nbInputs = this.inputs ? this.inputs.length : 1;
  const slotsH = headerH + 12 + nbInputs * 20 + 8;

  this.size[0] = width;
  this.size[1] = Math.max(headerH + infoH + calcH, slotsH);
  this.positionSlots();
};

// Positions explicites des slots : entrees empilees sur le bord gauche sous
// l'en-tete, sortie sur le bord droit a hauteur de la premiere entree.
ActivityNode.prototype.positionSlots = function() {
  const baseY = this._headerH + 12;
  if (this.inputs) {
    for (let i = 0; i < this.inputs.length; i++) {
      this.inputs[i].pos = [0, baseY + i * 20];
    }
  }
  if (this.outputs && this.outputs[0]) {
    this.outputs[0].pos = [this.size[0], baseY];
  }
};

// v0.34 — Un lien TIRÉ À LA SOURIS qui fermerait une boucle est refusé (LiteGraph
// annule la connexion quand onConnectInput rend false). Le contrôle lui-même vit dans
// src/verify.js (pertLinkGuard) ; il ne joue que pour un geste interactif, cf. là-bas.
ActivityNode.prototype.onConnectInput = function(slot, type, output, originNode) {
  return window.pertLinkGuard ? window.pertLinkGuard(originNode, this) : true;
};

ActivityNode.prototype.onConnectionsChange = function(type) {
  if (type !== LiteGraph.INPUT) return;
  manageDynamicInputs(this, "pert_flow");
  this.updateSize();
};

ActivityNode.prototype.onDrawBackground = function(ctx) {
  const w = this.size[0];
  const h = this.size[1];
  const headerH = this._headerH;
  const calcTop = this._calcTop;
  const unit = (window.pertMeta && window.pertMeta.unit) ? window.pertMeta.unit : "j";

  // En-tete colore + libelle multi-lignes (blanc)
  ctx.fillStyle = this.properties.color;
  ctx.fillRect(0, 0, w, headerH);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "left";
  this._labelLines.forEach((ln, i) => {
    ctx.fillText(ln, 10, 16 + i * ACT_LABEL_LH);
  });

  // Marqueur d'avancement en haut a droite de l'en-tete (29/07/2026).
  this.drawProgressBadge(ctx);

  // #8 Responsable dans l'en-tete (texte blanc + icone 👤), tronque si trop long.
  // Place sous le libelle, dans le bandeau colore → distinct des dates calculees.
  if (this.properties.responsible) {
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    const respY = this._labelLines.length * ACT_LABEL_LH + 13;
    ctx.fillText(ellipsize(ctx, "👤 " + this.properties.responsible, w - 16), 10, respY);
  }

  // Section info : durée (le responsable est desormais dans l'en-tete)
  ctx.fillStyle = "#f0f4f8";
  ctx.fillRect(0, headerH, w, calcTop - headerH);

  // Section calculs : rouge clair si critique (marge nulle) ou marge négative
  // (délai/cible infaisable en aval), vert clair si marge positive
  const alert = this.is_critical || (this.slack !== null && this.slack < 0);
  const calcBg = alert
    ? "#ffe5e5"
    : (this.slack !== null ? "#e5f5e5" : "#f8f8f8");
  ctx.fillStyle = calcBg;
  ctx.fillRect(0, calcTop, w, h - calcTop);

  // Separateur en-tete / info / calculs
  ctx.strokeStyle = "#cdd5df";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, calcTop); ctx.lineTo(w, calcTop);
  ctx.stroke();

  // Bordure critique
  if (this.is_critical) {
    ctx.strokeStyle = "#cc0000";
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, w, h);
  }

  // Texte section info
  ctx.fillStyle = "#2c3e50";
  ctx.font = "12px sans-serif";
  ctx.fillText("Durée : " + this.properties.duration + " " + unit, 10, headerH + 18);

  // Texte section calculs : EF converti en date calendaire
  ctx.font = "11px sans-serif";
  if (this.ef !== null) {
    ctx.fillStyle = "#2c3e50";
    const efDate = pertOffsetToDate(this.ef);
    const efTxt = efDate ? pertFormatDate(efDate) : ("+" + this.ef + " " + unit);
    ctx.fillText("Fin t.tôt : " + efTxt, 10, calcTop + 18);
  } else {
    ctx.fillStyle = "#aaa";
    ctx.fillText("Non calculé", 10, calcTop + 18);
  }

  if (this.slack !== null) {
    ctx.fillStyle = (this.is_critical || this.slack < 0) ? "#cc0000" : "#1a7a1a";
    ctx.font = "bold 11px sans-serif";
    const slackTxt = pertFormatSlack(this.slack);
    ctx.fillText("Marge : " + slackTxt + " " + unit, 10, calcTop + 36);
  }
};

// Marqueur d'avancement (29/07/2026) : pastille ronde dans le coin haut-droit de
// l'en-tete, dessinee UNIQUEMENT pour « En cours » et « Terminé ».
//
// Rien n'est dessine pour « Non commencé » (l'etat par defaut), et c'est la regle
// centrale de ce rendu : tant que personne ne saisit d'avancement, un planning est
// rendu EXACTEMENT comme avant cette evolution. Marquer les trois etats aurait
// couvert de pastilles tous les PERT existants — du bruit pur pour les utilisateurs
// qui ne font pas de suivi, alors que le PERT reste l'objectif prioritaire.
//
// La pastille est cerclee de blanc : l'en-tete porte la couleur libre de la tache
// (ou de son groupe), le marqueur doit rester lisible sur n'importe quelle teinte.
ActivityNode.prototype.drawProgressBadge = function(ctx) {
  const state = pertProgressDef(this.properties.progress);
  if (!state.mark) return;

  const r = 8;
  const cx = this.size[0] - r - 5;
  const cy = r + 4;

  ctx.save();

  // Disque de fond a la couleur de l'etat, cercle de blanc.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = state.color;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";
  if (state.mark === "half") {
    // « En cours » : demi-disque blanc (moitie gauche remplie) — la metaphore du
    // travail entame, lisible meme a tres petit zoom ou aucun symbole ne tiendrait.
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI / 2, -Math.PI / 2);
    ctx.closePath();
    ctx.fill();
  } else {
    // « Terminé » : coche en trois points (descente courte, remontee longue).
    ctx.beginPath();
    ctx.moveTo(cx - 3.6, cy);
    ctx.lineTo(cx - 1.2, cy + 2.8);
    ctx.lineTo(cx + 3.8, cy - 3);
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }

  ctx.restore();
  // save/restore obligatoire : fillStyle, lineWidth et lineCap sont des etats du
  // contexte partages par tout le rendu qui suit (libelle, duree, dates, bordures) —
  // les laisser modifies alterait silencieusement les traces suivants du nœud.
};

// #16 Voile d'estompage si un filtre est actif et que cette Activite n'y correspond
// pas (dessine en avant-plan → recouvre contenu et slots).
ActivityNode.prototype.onDrawForeground = function(ctx) {
  pertDrawDimVeil(ctx, this);
};

// ─── Nœud Jalon ───────────────────────────────────────────────────────────────
//
// Session 2.5 (#5) : refonte de la forme. Le losange etait trop exigu pour le
// texte → rectangle arrondi avec un coin "drapeau" (marqueur de jalon) en haut
// a droite et un losange glyphe devant le libelle.

function MilestoneNode() {
  this.addInput("", "pert_flow");  // slot initial — d'autres s'ajoutent dynamiquement
  this.addOutput("", "pert_flow");

  this.properties = {
    // Identifiant stable du Jalon (v0.26.1, prefixe « j- »), comme l'uid d'Activite :
    // genere a la creation, invisible, serialise nativement. Il sert a reconnaitre le
    // MEME jalon d'un fichier a l'autre (comparaison de deux .pert, jalons partages
    // entre plannings) — ce que l'id LiteGraph, renumerote a chaque import, ne permet pas.
    uid: pertGenMilestoneUid(),
    label: "Jalon",
    // Date-cible « a tenir ». Deux modes de saisie exclusifs (evolution 24/07/2026) :
    //   due_mode = "date"   → due_date  (date calendaire "YYYY-MM-DD", mode historique)
    //   due_mode = "offset" → due_offset (nombre d'unites depuis T0, negatif admis)
    // Les deux valeurs coexistent : basculer de mode ne detruit pas la saisie
    // precedente. TOUJOURS passer par pertMilestoneHasDue / pertMilestoneDueOffset /
    // pertMilestoneDueLabel (pert_engine.js), jamais relire due_date directement.
    due_date: "",
    // v0.29.1 : "" = mode non choisi → T0+X par defaut (cf. pertMilestoneDueMode, qui
    // lit aussi « date » pour un ancien fichier ne portant qu'une date).
    due_mode: "",
    due_offset: null,
    // #17 Type de jalon (importance contractuelle) : "" | "DOTD" | "COTD" | "ING".
    // Rendu en pastille coloree (cf. PERT_MILESTONE_TAGS) ; sans incidence sur le
    // calcul PERT ni sur la couleur de tenue de cible.
    tag: "",
    // Note libre (comme l'Activite, #12) : panneau uniquement, jamais rendue sur le nœud.
    notes: "",
    // v0.29 Livrables remis (ou recus) a cette echeance : [{ ref, name, scope }].
    // Lire via pertMilestoneDeliverables / pertMilestoneDeliverablesFilled. Aucune date
    // stockee : un livrable herite tout de son jalon (cf. PERT_DELIVERABLE_SCOPES).
    deliverables: []
  };

  this.ef = null; this.lf = null;
  this.slack = null;
  this.is_critical = false;
  this.target_missed = false;

  this.bgcolor = "#ffffff";
  this._labelLines = [this.properties.label];
  this.size = [180, 70];
  this.updateSize();
}

MilestoneNode.title = "Jalon";
MilestoneNode.title_mode = LiteGraph.NO_TITLE;

// Un .pert est une DONNEE et peut venir d'un tiers : la liste de livrables est filtree
// des sa lecture (fichier, snapshot d'annulation, collage). Appele par LiteGraph a la fin
// de configure(), donc avant tout rendu et toute analyse.
MilestoneNode.prototype.onConfigure = function() {
  this.properties.deliverables = pertSanitizeDeliverables(this.properties.deliverables);
};

MilestoneNode.prototype.onPropertyChanged = function() {
  this.updateSize();
  this.setDirtyCanvas(true, true);
};

MilestoneNode.prototype.updateSize = function() {
  const efTxt  = this.ef !== null ? "Fin : 00/00/00" : "";
  // Largeur reservee a la ligne « Cible » : on mesure le VRAI libelle (un « T0−12 mois »
  // est plus long qu'une date), sinon le texte deborderait en mode offset.
  const dueTxt = pertMilestoneHasDue(this) ? "Cible : " + pertMilestoneDueLabel(this) : "";
  const labelW = measureText("◆ " + this.properties.label, "bold 12px sans-serif");
  // #17 La pastille de tag (texte 10px gras + padding interne) elargit le nœud si besoin.
  const tag = pertMilestoneTag(this.properties.tag);
  const tagW = tag ? measureText(tag.label, "bold 10px sans-serif") + 16 : 0;
  // v0.29 ligne « Livrables : N », presente SEULEMENT si le jalon en porte : un planning
  // sans livrable doit etre rendu exactement comme avant.
  const nbDeliv = pertMilestoneDeliverablesFilled(this).length;
  const delivTxt = nbDeliv ? pertMilestoneDeliverablesText(nbDeliv) : "";
  // v0.30 ligne « Partagé … », presente SEULEMENT sur un jalon partage entre plannings
  // (src/shared.js) : un planning sans partage est rendu exactement comme avant.
  const sharedTxt = typeof pertSharedLine === "function" ? pertSharedLine(this) : "";
  const lineW  = Math.max(labelW, tagW, measureText(efTxt, "10px sans-serif"),
                          measureText(dueTxt, "10px sans-serif"),
                          measureText(delivTxt, "10px sans-serif"),
                          measureText(sharedTxt, "bold 10px sans-serif"));
  // bord gauche reserve au slot d'entree (~24px) + marge droite
  const width = Math.max(160, Math.min(300, lineW + 44));

  this._labelLines = wrapText("◆ " + this.properties.label, "bold 12px sans-serif", width - 32);
  const nbExtra = (this.ef !== null ? 1 : 0) + (pertMilestoneHasDue(this) ? 1 : 0)
    + (nbDeliv ? 1 : 0) + (sharedTxt ? 1 : 0);
  // #17 ligne de pastille reservee (hauteur ~20px) quand un tag est present
  const tagH = tag ? 20 : 0;
  const textH = 14 + this._labelLines.length * 16 + tagH + nbExtra * 15 + 10;

  // Hauteur minimale pour loger TOUS les slots d'entree (sinon le Jalon plafonne
  // visuellement a ~3 liens entrants) : LiteGraph empile les slots a
  // y = (i + 0.7) * NODE_SLOT_HEIGHT, titre masque. On garde une demi-marge basse.
  const nbInputs = this.inputs ? this.inputs.length : 1;
  const slotsH = (nbInputs + 0.3) * LiteGraph.NODE_SLOT_HEIGHT;

  this.size[0] = width;
  this.size[1] = Math.max(textH, slotsH);
};

// v0.34 — même refus de boucle que l'Activité (cf. ActivityNode.prototype.onConnectInput).
MilestoneNode.prototype.onConnectInput = function(slot, type, output, originNode) {
  return window.pertLinkGuard ? window.pertLinkGuard(originNode, this) : true;
};

MilestoneNode.prototype.onConnectionsChange = function(type) {
  if (type !== LiteGraph.INPUT) return;
  manageDynamicInputs(this, "pert_flow");
  this.updateSize();
};

// Etat d'exergue du Jalon (#20) : reflete la TENUE DE LA CIBLE (echeance
// contractuelle du jalon), INDEPENDAMMENT de l'appartenance au chemin critique.
// Un jalon est avant tout un marqueur d'echeance : sa couleur doit dire "la cible
// est-elle tenue ?", pas "suis-je sur le chemin critique ?" (ce dernier est porte
// par le rouge des LIENS). Etats :
//   "alert"   (rouge)  : cible non tenue (EF > cible).
//   "safe"    (vert)   : cible tenue avec marge confortable (dateCible - EF >= seuil).
//   "neutral" (orange) : juste tenue (0 <= marge < seuil) ou aucune cible.
// La marge consideree est celle vis-a-vis de la cible (dateCible - EF), pas le slack
// (qui peut etre borne par l'aval du graphe). Un jalon terminal largement en avance
// sur sa cible apparait donc en vert, meme s'il est sur le chemin critique.
MilestoneNode.prototype.targetState = function() {
  if (this.target_missed) return "alert";
  if (pertMilestoneHasDue(this) && this.ef !== null) {
    const dueOff = pertMilestoneDueOffset(this);
    if (dueOff !== null && (dueOff - this.ef) >= MILESTONE_GREEN_MARGIN) return "safe";
  }
  return "neutral";
};

// Rectangle arrondi dessine en fond → les slots (rendus ensuite) restent visibles.
MilestoneNode.prototype.onDrawBackground = function(ctx) {
  const w = this.size[0], h = this.size[1];
  const r = 8;

  const state = this.targetState();
  const alert = state === "alert";
  const safe  = state === "safe";

  // Couleurs selon l'etat : rouge (alerte) / vert (cible confortable) / orange (neutre)
  const bodyFill   = alert ? "#ffe5e5" : (safe ? "#e9f7e9" : "#fff8e1");
  const strokeCol  = alert ? "#cc0000" : (safe ? "#2e9e2e" : "#d0a000");
  const strokeW    = alert ? 3 : (safe ? 2 : 1.5);
  const cornerCol  = alert ? "#cc0000" : (safe ? "#2e9e2e" : "#f5a623");

  // Corps arrondi
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.arcTo(w, 0, w, r, r);
  ctx.lineTo(w, h - r);
  ctx.arcTo(w, h, w - r, h, r);
  ctx.lineTo(r, h);
  ctx.arcTo(0, h, 0, h - r, r);
  ctx.lineTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.closePath();
  ctx.fillStyle = bodyFill;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Coin "drapeau" en haut a droite : marqueur visuel du type Jalon
  ctx.beginPath();
  ctx.moveTo(w - 18, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, 18);
  ctx.closePath();
  ctx.fillStyle = cornerCol;
  ctx.fill();

  // Libellé (losange glyphe prepende sur la 1re ligne, multi-lignes #4/#5)
  ctx.fillStyle = "#333";
  ctx.font = "bold 12px sans-serif";
  ctx.textAlign = "left";
  let y = 18;
  this._labelLines.forEach(ln => {
    ctx.fillText(ln, 12, y);
    y += 16;
  });

  // #17 Pastille de type (DOTD / COTD / Ingenierie) sous le libelle : rectangle
  // arrondi a fond colore + texte blanc. Couleur propre au type, distincte du code
  // couleur de tenue de cible (corps/bordure/coin).
  const tag = pertMilestoneTag(this.properties.tag);
  if (tag) {
    ctx.font = "bold 10px sans-serif";
    const txtW = ctx.measureText(tag.label).width;
    const chipH = 15, padX = 6;
    const chipW = txtW + padX * 2;
    const chipR = 4;
    const cx = 12, cy = y - 2;
    ctx.beginPath();
    ctx.moveTo(cx + chipR, cy);
    ctx.lineTo(cx + chipW - chipR, cy);
    ctx.arcTo(cx + chipW, cy, cx + chipW, cy + chipR, chipR);
    ctx.lineTo(cx + chipW, cy + chipH - chipR);
    ctx.arcTo(cx + chipW, cy + chipH, cx + chipW - chipR, cy + chipH, chipR);
    ctx.lineTo(cx + chipR, cy + chipH);
    ctx.arcTo(cx, cy + chipH, cx, cy + chipH - chipR, chipR);
    ctx.lineTo(cx, cy + chipR);
    ctx.arcTo(cx, cy, cx + chipR, cy, chipR);
    ctx.closePath();
    ctx.fillStyle = tag.color;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(tag.label, cx + padX, cy + chipH / 2 + 0.5);
    ctx.textBaseline = "alphabetic"; // restaure le defaut pour les lignes suivantes
    y += 20;
  }

  // Fin calculée (date au plus tôt d'atteinte du jalon)
  if (this.ef !== null) {
    const efDate = pertOffsetToDate(this.ef);
    ctx.font = "10px sans-serif";
    ctx.fillStyle = this.target_missed ? "#cc0000" : "#1a7a1a";
    ctx.fillText("Fin : " + (efDate ? pertFormatDate(efDate) : "+" + this.ef), 12, y + 2);
    y += 15;
  }

  // Date-cible « à tenir »
  if (pertMilestoneHasDue(this)) {
    // Le libelle suit le MODE de saisie : « T0+6 mois » en strategie globale, la date
    // calendaire une fois celle-ci arretee (cf. pertMilestoneDueLabel).
    ctx.font = "10px sans-serif";
    ctx.fillStyle = this.target_missed ? "#cc0000" : "#666";
    ctx.fillText("Cible : " + pertMilestoneDueLabel(this), 12, y + 2);
    y += 15;
  }

  // v0.29 Nombre de livrables (le detail vit dans le panneau et la synthese). Meme
  // couleur que la cible : un livrable partage le sort de son jalon.
  const nbDeliv = pertMilestoneDeliverablesFilled(this).length;
  if (nbDeliv) {
    ctx.font = "10px sans-serif";
    ctx.fillStyle = this.target_missed ? "#cc0000" : "#666";
    ctx.fillText(pertMilestoneDeliverablesText(nbDeliv), 12, y + 2);
    y += 15;
  }

  // v0.30 Jalon partage entre plannings : une ligne qui dit par qui, et un lisere
  // interieur — on doit le reconnaitre de loin, sans lire. Du texte et un trait, pas de
  // pictogramme (police du poste non maitrisee, cf. marqueur d'avancement).
  const sharedTxt = typeof pertSharedLine === "function" ? pertSharedLine(this) : "";
  if (sharedTxt) {
    ctx.font = "bold 10px sans-serif";
    ctx.fillStyle = "#335c99";
    ctx.fillText(sharedTxt, 12, y + 2);
    ctx.strokeStyle = "#335c99";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.setLineDash([]);
  }
};

// Libelle de la ligne « livrables » du nœud (singulier / pluriel).
function pertMilestoneDeliverablesText(n) {
  return n + (n > 1 ? " livrables" : " livrable");
}

// #16 Voile d'estompage (un Jalon est estompe des qu'un filtre groupe/couleur est actif).
MilestoneNode.prototype.onDrawForeground = function(ctx) {
  pertDrawDimVeil(ctx, this);
};

// ─── Nœud Label ───────────────────────────────────────────────────────────────

function LabelNode() {
  this.properties = {
    // Identifiant stable du Label (v0.26.1, prefixe « l- ») : meme role que celui des
    // Jalons — reconnaitre une note d'un fichier a l'autre. Invisible, non editable.
    uid: pertGenLabelUid(),
    text: "Note libre...",
    // Taille de police d'affichage (nice-to-have) — pilotee par les boutons +/- du
    // panneau. Le rendu ET l'auto-dimensionnement s'y adaptent.
    font_size: LABEL_DEFAULT_FONT,
    // Peaufinage visuel du Label (sans notion de filtre associee — decision
    // utilisateur). Tout vit dans properties → serialise nativement (round-trip .pert
    // gratuit, aucun changement dans storage.js).
    text_align: "left",             // justification : "left" | "center" | "right"
    bold: false,                    // gras applique a tout le texte (optionnel)
    text_color: LABEL_DEFAULT_TEXT, // couleur du texte
    bg_color: LABEL_DEFAULT_BG,     // couleur de fond de la boite
    // Redimensionnement manuel : passe a true des que l'utilisateur tire la poignee
    // (onResize). Gele alors l'auto-dimensionnement (le visuel prime sur l'auto-fit) —
    // sinon toute frappe ramenait le Label a sa taille "texte" (bug corrige).
    // Serialise nativement (node.properties) → conserve au round-trip .pert.
    manual_size: false
  };
  this.size = [200, 80];
  this.bgcolor = "#1a1a2e";
  this.updateSize();
}

// Police par defaut du Label + bornes des boutons +/- (nice-to-have visuel).
const LABEL_DEFAULT_FONT = 12;
const LABEL_MIN_FONT = 8;
const LABEL_MAX_FONT = 48;
// Couleurs par defaut du Label (equivalent opaque de l'ancien creme translucide et
// de l'ancien gris de texte en dur). Configurables via le panneau.
const LABEL_DEFAULT_TEXT = "#444444";
const LABEL_DEFAULT_BG = "#fffedc";

LabelNode.title = "Label";
LabelNode.title_mode = LiteGraph.NO_TITLE;

// NB : on n'appelle PAS updateSize ici. onPropertyChanged est declenche par LiteGraph
// pour CHAQUE propriete pendant configure() (chargement/undo/clone), dans l'ordre de
// serialisation — donc AVANT que manual_size ne soit restaure. Y recalculer la taille
// ecraserait la taille manuelle restauree (size est deserialise avant properties).
// L'auto-dimensionnement est pilote explicitement : handler de saisie + stepper de
// police (ui.js) et rejeu apres chargement (storage.js), tous posterieurs a manual_size.
LabelNode.prototype.onPropertyChanged = function() {
  this.setDirtyCanvas(true, true);
};

// L'utilisateur tire la poignee de redimensionnement → il "s'approprie" la taille :
// on gele l'auto-dimensionnement pour que l'edition du texte ne la reinitialise plus.
LabelNode.prototype.onResize = function() {
  this.properties.manual_size = true;
};

LabelNode.prototype.updateSize = function() {
  // Taille manuelle assumee → on n'y touche plus (le visuel choisi par l'utilisateur
  // prime, y compris a la frappe et au rechargement du .pert).
  if (this.properties.manual_size) return;
  const fs = this.properties.font_size || LABEL_DEFAULT_FONT;
  const lineH = Math.round(fs * 1.33);
  const lines = (this.properties.text || "").split("\n");
  // Le gras elargit le texte → l'auto-fit doit mesurer avec la meme graisse.
  const fontSpec = (this.properties.bold ? "bold " : "") + fs + "px sans-serif";
  const maxW = Math.max(...lines.map(l => measureText(l, fontSpec)));
  this.size[0] = Math.max(160, maxW + 20);
  this.size[1] = Math.max(50, lines.length * lineH + 20);
};

LabelNode.prototype.onDrawBackground = function(ctx) {
  ctx.fillStyle = this.properties.bg_color || LABEL_DEFAULT_BG;
  ctx.fillRect(0, 0, this.size[0], this.size[1]);
};

LabelNode.prototype.onDrawForeground = function(ctx) {
  const w = this.size[0], h = this.size[1];

  ctx.fillStyle = this.properties.bg_color || LABEL_DEFAULT_BG;
  ctx.fillRect(0, 0, w, h);

  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = "#bbb";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.setLineDash([]);

  const fs = this.properties.font_size || LABEL_DEFAULT_FONT;
  const lineH = Math.round(fs * 1.33);
  ctx.fillStyle = this.properties.text_color || LABEL_DEFAULT_TEXT;
  ctx.font = (this.properties.bold ? "bold " : "") + fs + "px sans-serif";

  // Justification : abscisse d'ancrage selon l'alignement (marge 10 px de chaque bord).
  const align = this.properties.text_align || "left";
  ctx.textAlign = align;
  const tx = align === "center" ? Math.round(w / 2)
           : align === "right"  ? w - 10
           : 10;

  const lines = (this.properties.text || "").split("\n");
  lines.forEach((line, i) => {
    ctx.fillText(line, tx, Math.round(fs * 1.2) + 4 + i * lineH, w - 20);
  });

  // #16 Voile d'estompage (un Label est estompe des qu'un filtre est actif).
  pertDrawDimVeil(ctx, this);
};

// ─── Nœud Risque (gestion des risques, 03/09/2026) ────────────────────────────
//
// POURQUOI UN QUATRIEME TYPE DE NŒUD. Un risque n'est ni une tache (il ne se
// realise pas, il se surveille), ni un jalon (il n'a pas de date d'atteinte a
// tenir), ni un label (il porte des donnees et une periode calculee). Il se lit
// comme une PERIODE : du moment ou l'on s'expose jusqu'au moment ou la derniere
// tache exposee est bouclee au plus tard.
//
// TROIS DECISIONS DE CADRAGE (arbitrees avec l'utilisateur le 03/09/2026) — ne pas
// les defaire sans nouvel arbitrage, chacune commande tout le reste :
//
//  1. LE RISQUE N'ENTRE DANS AUCUN CALCUL PERT. Meme regle absolue que
//     l'avancement (cf. PERT_PROGRESS_STATES) : ni es/ef/ls/lf, ni marge, ni chemin
//     critique, ni cout, ni layout. La dependance est a SENS UNIQUE — c'est le
//     risque qui LIT le PERT, jamais l'inverse. Techniquement il est hors de
//     PERT_TYPES (pert_engine.js), donc invisible de pertBuildAdjacency : le moteur
//     ne peut pas le voir, meme par accident, meme si un jour on l'oubliait.
//
//  2. IL NE PORTE NI ENTREE NI SORTIE (comme le Label). Le rattachement aux taches
//     couvertes est une LISTE d'uid dans properties (`covers`), et non des liens
//     LiteGraph : un lien de risque dans graph.links aurait impose d'ajouter un slot
//     « risque » sur CHAQUE Activite — donc de changer la hauteur et la position des
//     slots de tous les plannings existants, y compris ceux qui ne portent aucun
//     risque. Le trait de rattachement est DESSINE (pointille, cf. src/risks.js)
//     sans jamais exister dans le graphe.
//     Corollaire : `covers` reference l'uid d'Activite (#34), PAS l'id LiteGraph —
//     l'uid survit a la sauvegarde, au copier-coller et a l'undo, l'id non.
//
//  3. C'EST UN BANDEAU TEMPOREL. Son abscisse et sa largeur SONT sa periode : elles
//     sont CALCULEES (pertRiskSyncGeometry, src/risks.js) et non placees a la main.
//     L'utilisateur ne regle que l'ordonnee — la hauteur a laquelle il pose la bande.
//     Ecrire les deux dates dans une boite libre aurait laisse la geometrie mentir
//     sur la periode, alors qu'un risque se juge d'abord a son empan.

const PERT_RISK_H = 34;          // hauteur fixe d'un bandeau (une seule ligne de texte)
const PERT_RISK_MIN_W = 120;     // largeur plancher : un risque de periode nulle doit
                                 // rester saisissable et lisible (meme parti pris que
                                 // ACT_MIN_W pour les taches tres courtes).
const PERT_RISK_DEFAULT_COLOR = "#c0392b";

// Teinte translucide derivee de la couleur du risque. La couleur pleine est reservee
// a la bordure et au texte : un bandeau opaque de la largeur d'un projet masquerait
// tout ce qu'il survole, alors qu'il doit se lire AVEC le planning, pas a sa place.
function pertRiskTint(hex, alpha) {
  const h = String(hex || PERT_RISK_DEFAULT_COLOR).replace("#", "");
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
}

function RiskNode() {
  // NI addInput NI addOutput : cf. decision 2 ci-dessus. Un risque ne peut donc
  // physiquement pas entrer dans graph.links.
  this.properties = {
    // Identifiant stable du risque — genere a la creation, ni visible ni editable.
    // Sert de valeur au filtre « Risques » et de cle des rapports.
    uid: pertGenRiskUid(),
    label: "Nouveau risque",
    // Debut du risque, en OFFSET d'unites depuis T0 — comme TOUTE date interne du
    // moteur (cf. « Conventions » de CLAUDE.md). Saisi par l'utilisateur sous forme
    // de date calendaire dans le panneau, mais stocke en offset : le planning peut
    // etre rejoue avec un autre T0 sans que les risques se decalent de travers.
    // La valeur est BORNEE a la lecture (pertRiskStart), jamais ecrasee ici : si un
    // detachement rouvre la plage, la saisie d'origine revient d'elle-meme.
    start_offset: 0,
    // uid des Activites couvertes (cf. decision 2). Tableau serialise nativement.
    covers: [],
    // Couleur : COSMETIQUE seulement, elle n'a aucune signification metier (a la
    // difference de la couleur d'une Activite, qui suit son groupe). Elle sert a
    // distinguer deux bandeaux qui se superposent et a reconnaitre un risque dans la
    // liste du filtre.
    color: PERT_RISK_DEFAULT_COLOR
  };
  this.size = [PERT_RISK_MIN_W, PERT_RISK_H];
}

RiskNode.title = "Risque";
RiskNode.title_mode = LiteGraph.NO_TITLE;

// La geometrie du bandeau est entierement deduite des dates (decision 3) : elle est
// donc recalculee par src/risks.js, jamais posee ici. updateSize existe quand meme,
// parce que tout le reste du code (addNodeAt, chargement, undo) l'appelle par
// convention sur n'importe quel nœud.
RiskNode.prototype.updateSize = function() {
  if (typeof pertRiskSyncGeometry === "function") pertRiskSyncGeometry(this);
  else this.size = [Math.max(PERT_RISK_MIN_W, this.size[0]), PERT_RISK_H];
};

RiskNode.prototype.onPropertyChanged = function() {
  this.updateSize();
  this.setDirtyCanvas(true, true);
};

// Le redimensionnement manuel n'a pas de sens : la largeur EST la duree du risque.
// On rend la poignee inoperante plutot que de laisser l'utilisateur produire un
// bandeau qui ment sur sa periode.
RiskNode.prototype.onResize = function() {
  this.size[0] = Math.max(PERT_RISK_MIN_W, this.size[0]);
  this.size[1] = PERT_RISK_H;
};

RiskNode.prototype.onDrawBackground = function(ctx) {
  const w = this.size[0], h = this.size[1];
  const col = this.properties.color || PERT_RISK_DEFAULT_COLOR;
  const r = 6;

  // Bandeau : fond translucide + bordure pleine, coins arrondis.
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.arcTo(w, 0, w, r, r);
  ctx.lineTo(w, h - r);
  ctx.arcTo(w, h, w - r, h, r);
  ctx.lineTo(r, h);
  ctx.arcTo(0, h, 0, h - r, r);
  ctx.lineTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.closePath();
  ctx.fillStyle = pertRiskTint(col, 0.20);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Marqueur « risque » : triangle d'alerte TRACE, jamais le glyphe « ⚠ ». Meme
  // raison que les marqueurs d'avancement — on ne maitrise pas les polices du poste
  // DSI, et un glyphe absent s'afficherait en carre « tofu » sans la moindre erreur.
  const cx = 14, cy = h / 2, s = 7;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s, cy + s * 0.8);
  ctx.lineTo(cx - s, cy + s * 0.8);
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(cx - 1, cy - 3.5, 2, 5.5);
  ctx.fillRect(cx - 1, cy + 3.5, 2, 2);
};

RiskNode.prototype.onDrawForeground = function(ctx) {
  const w = this.size[0], h = this.size[1];
  const col = this.properties.color || PERT_RISK_DEFAULT_COLOR;

  // Periode calculee, ecrite a droite quand la bande est assez large. Elle n'est PAS
  // le premier element de lecture (la geometrie le dit deja) : elle sert a chiffrer
  // ce que l'œil vient d'estimer, et cede la place au libelle si l'espace manque.
  let dateW = 0;
  const periode = (typeof pertRiskPeriodLabel === "function") ? pertRiskPeriodLabel(this) : "";
  if (periode) {
    ctx.font = "10px sans-serif";
    const pw = ctx.measureText(periode).width;
    if (w > pw + 90) {
      ctx.fillStyle = pertRiskTint(col, 0.85);
      ctx.textAlign = "right";
      ctx.fillText(periode, w - 10, h / 2 + 3.5);
      ctx.textAlign = "left";
      dateW = pw + 14;
    }
  }

  // Libelle + nombre de taches couvertes.
  const nb = (this.properties.covers || []).length;
  const suffixe = nb ? "  (" + nb + " tâche" + (nb > 1 ? "s" : "") + ")" : "";
  ctx.font = "bold 12px sans-serif";
  ctx.fillStyle = col;
  ctx.fillText(ellipsize(ctx, (this.properties.label || "(sans nom)") + suffixe,
                         w - 30 - dateW), 26, h / 2 + 4);

  pertDrawDimVeil(ctx, this);
};

// Identifiant unique d'un Risque. Prefixe distinct de celui des Activites (« a- ») :
// les deux familles d'uid se croisent dans `covers` et dans le filtre, et un prefixe
// qui les separe rend toute confusion visible a l'œil dans un .pert.
function pertGenRiskUid() {
  return "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

// Identifiants des Jalons (« j- ») et des Labels (« l- ») — v0.26.1. Meme format que
// ceux des Activites et des Risques ; le prefixe dit a l'œil, dans un .pert, a quelle
// famille appartient un identifiant.
function pertGenMilestoneUid() {
  return "j-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
function pertGenLabelUid() {
  return "l-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

// ─── Slots d'entrée dynamiques ────────────────────────────────────────────────
//
// Règle : le dernier slot est toujours vide (disponible pour une nouvelle
// connexion). Quand il est connecté on en ajoute un nouveau. Quand une
// connexion est retirée on supprime les slots vides en trop (on en garde
// toujours au moins un).

function manageDynamicInputs(node, slotType) {
  const inputs = node.inputs;

  // Ajouter un slot vide si le dernier est occupé
  if (inputs[inputs.length - 1].link !== null) {
    node.addInput("", slotType);
  }

  // Supprimer les slots vides en excès (garder au moins 1)
  while (inputs.length > 1
      && inputs[inputs.length - 1].link === null
      && inputs[inputs.length - 2].link === null) {
    node.removeInput(inputs.length - 1);
  }

  node.setDirtyCanvas(true, true);
}

// ─── Enregistrement ───────────────────────────────────────────────────────────

LiteGraph.registerNodeType("pert/activity", ActivityNode);
LiteGraph.registerNodeType("pert/milestone", MilestoneNode);
LiteGraph.registerNodeType("pert/label", LabelNode);
LiteGraph.registerNodeType("pert/risk", RiskNode);

// ─── Identifiant unique d'Activité (#34) ────────────────────────────────────────
//
// Genere automatiquement a la creation d'une Activite, invisible et non editable.
// Format court de type uuid (timestamp base36 + aleatoire) : la collision est
// negligeable pour un usage mono-poste. Sert de cle stable aux futurs exports.
// Depuis la v0.26.1, les QUATRE types de nœuds portent un uid (a-/j-/l-/r-) : c'est
// la cle qui permet de reconnaitre un nœud d'un fichier a l'autre.

function pertGenUid() {
  return "a-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

// Garantit l'unicite des uid d'Activite dans le graphe courant. A appeler apres les
// operations qui peuvent dupliquer un uid (clone "Dupliquer", copier/coller, et par
// securite apres un chargement .pert) : clone()/configure() recopient les properties
// donc l'uid d'origine → on regenere l'uid des doublons (le 1er vu est conserve).
function pertEnsureUids() {
  const graph = window.pertGraph;
  if (!graph || !graph._nodes) return;
  const seen = new Set();
  graph._nodes.forEach(n => {
    if (n.type !== "pert/activity" || !n.properties) return;
    let id = n.properties.uid;
    if (!id || seen.has(id)) {
      id = pertGenUid();
      n.properties.uid = id;
      // v0.30 : la copie d'un nœud de lot est un nœud ordinaire de ce planning.
      if (typeof pertStripCollab === "function") pertStripCollab(n);
    }
    seen.add(id);
  });
  // Meme garantie pour les Risques (03/09/2026), et pour la meme raison : l'uid d'un
  // risque est la valeur de son filtre. Deux bandeaux dupliques qui partagent un uid
  // se mettraient en evidence ENSEMBLE, sans qu'on puisse jamais les distinguer.
  // NB : `covers` reference des uid d'Activite, pas de Risque — regenerer l'uid d'un
  // risque duplique ne casse donc aucun rattachement, le clone couvre les memes
  // taches que l'original, ce qui est le comportement attendu d'une duplication.
  const vus = new Set();
  graph._nodes.forEach(n => {
    if (n.type !== "pert/risk" || !n.properties) return;
    let id = n.properties.uid;
    if (!id || vus.has(id)) {
      id = pertGenRiskUid();
      n.properties.uid = id;
      if (typeof pertStripCollab === "function") pertStripCollab(n);
    }
    vus.add(id);
  });
  // Jalons et Labels (v0.26.1) : meme garantie, pour que l'uid designe un seul nœud
  // quand on compare deux fichiers. Un fichier anterieur n'en porte pas : LiteGraph
  // FUSIONNE les proprietes serialisees sur celles du nœud neuf, qui garde donc l'uid
  // tire par son constructeur — nouveau a chaque ouverture tant que le fichier n'a pas
  // ete reenregistre, stable ensuite.
  [["pert/milestone", pertGenMilestoneUid], ["pert/label", pertGenLabelUid]].forEach(([type, gen]) => {
    const deja = new Set();
    graph._nodes.forEach(n => {
      if (n.type !== type || !n.properties) return;
      let id = n.properties.uid;
      if (!id || deja.has(id)) {
        id = gen();
        n.properties.uid = id;
        // v0.30 : le double d'un jalon partage n'est PAS partage (un evenement = un
        // jalon = un uid) ; le double d'un nœud de lot appartient au pilote.
        if (typeof pertStripCollab === "function") pertStripCollab(n);
      }
      deja.add(id);
    });
  });
}

// ─── Utilitaire ───────────────────────────────────────────────────────────────

function pertFormatDate(val) {
  if (val === null || val === undefined) return "—";
  if (val instanceof Date) {
    return val.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" });
  }
  return String(val);
}

// Marge signée, arrondie à 2 décimales et sans zéros inutiles (+2, -1.5, 0)
function pertFormatSlack(slack) {
  if (slack === null || slack === undefined) return "—";
  const rounded = Math.round(slack * 100) / 100;
  const sign = rounded > 0 ? "+" : "";
  return sign + rounded;
}

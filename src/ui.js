// ─── État global ──────────────────────────────────────────────────────────────

// groups : registre des couleurs memorisees par groupe (WP/metier/service), #14.
// { "<nom du groupe>": "<couleur>" } — serialise dans le .pert, capte par l'undo.
// prop_width (#18) : largeur des Activites proportionnelle a la duree (defaut true).
// Optionnel — desactivable via le dialogue Parametres ; serialise dans le .pert.
// hours_per_month / hours_per_day / hourly_rate (S8.5) : parametres d'estimation de
// cout (cf. pertActivityCost) ; valeurs par defaut modifiables dans Parametres.
// new_task_mode / new_task_group : couleur (et groupe) des taches NOUVELLEMENT creees.
//   "libre"  (defaut) → premiere couleur de la palette qu'AUCUN groupe n'utilise, et
//                       aucun groupe : la tache neuve se voit comme non rattachee.
//   "groupe"          → rattachee d'emblee au groupe new_task_group, dont elle herite
//                       la couleur (cf. pertApplyNewTaskDefaults).
// Le bleu fixe d'origine devenait trompeur des qu'un groupe se l'appropriait.
window.pertMeta = {
  title: "Nouveau projet", t0: "", unit: "mois", layout_gap: 30, prop_width: true,
  hours_per_month: 135, hours_per_day: 8, hourly_rate: 136,
  groups: {}, autosave: true,
  new_task_mode: "libre", new_task_group: "",
  // Trame temporelle de fond : desactivee par defaut (aucun changement visuel pour
  // les plannings existants ; c'est une aide de lecture qu'on demande, cf. time_grid.js).
  time_grid: false,
  // Intensite de la trame (facteur, 1 = reference) — reglage de gout, cf. time_grid.js
  time_grid_intensity: 1,
  // Identite de revision (v0.26.1, cf. src/revisions.js) : un projet neuf n'en a pas
  // encore — elle est tiree a sa premiere sauvegarde.
  lot_id: "", revision: 0, history: [],
  // Auteur des sauvegardes (16/11/2026) : enregistre dans le fichier, cf. revisions.js.
  author: "",
  // v0.29 seuils de l'analyse des livrables (cf. src/livrables.js) : marge faible PAR
  // UNITE, et nombre de livrables par semaine a partir duquel on alerte.
  deliv_margin: { j: 5, sem: 1, mois: 1 }, deliv_concurrency: 5,
  // v0.30 planning MAITRE (cf. src/assembly.js) : null tant qu'aucun lot n'a ete
  // synchronise — un planning ordinaire n'a pas cette notion.
  assembly: null,
  // v0.31 retouches de la vue strategique (cf. src/strategy.js) : null tant qu'aucune
  // n'a ete faite — renommer, masquer, ordonner ne touche jamais au planning lui-meme.
  strategy: null,
  // v0.32 revue des engagements (cf. src/review.js) : relevé en cours, journal des revues
  // closes, revues déjà appliquées ici — null tant qu'aucune revue n'a eu lieu.
  review: null
};
window.pertGraph = null;
window.pertCanvas = null;

// ─── Initialisation ───────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
  LiteGraph.debug = false;
  LiteGraph.NODE_TITLE_HEIGHT = 24;
  LiteGraph.NODE_TEXT_SIZE = 12;

  const graph = new LGraph();
  const canvasEl = document.getElementById("pertCanvas");
  const lgCanvas = new LGraphCanvas("#pertCanvas", graph);

  window.pertGraph = graph;
  window.pertCanvas = lgCanvas;

  lgCanvas.background_image = null;
  lgCanvas.show_info = false;   // masque l'overlay debug LiteGraph (T/I/N/V/FPS)
  lgCanvas.render_shadows = false;
  lgCanvas.render_connections_border = true;
  lgCanvas.connections_width = 2;
  // S10 : rendu des liens (courbe / droit / coudé orthogonal avec évitement #19/#46).
  // Surcharge de renderLink sur l'instance (sans patcher la lib) + application du mode.
  if (window.pertInstallLinkRouting) pertInstallLinkRouting(lgCanvas);
  if (window.pertApplyLinkMode) pertApplyLinkMode();
  // Cadre par défaut LiteGraph dessiné en coords graphe (ancré à l'origine 0,0) :
  // il se décale visuellement après recadrage « Tout afficher ». Inutile ici.
  lgCanvas.render_canvas_border = false;

  // ── Menu contextuel (clic droit) — recentré sur le PERT (Session 4) ──────────
  // On neutralise la barre de recherche LiteGraph (#28), inutile pour un usage
  // PERT et qui s'ouvrait de façon parasite au double-clic sur le fond.
  lgCanvas.allow_searchbox = false;

  // ── Déplacement d'une sélection multiple au simple clic-glisser (ergonomie) ──
  // LiteGraph, au mousedown sur un nœud DÉJÀ sélectionné sans modificateur,
  // réinitialise la sélection à ce seul nœud (processNodeSelected → selectNode sans
  // « add ») → il fallait maintenir SHIFT pour déplacer tout le groupe, ce qui n'est
  // pas le standard. On conserve la sélection courante quand on clique un nœud qui en
  // fait déjà partie (sans Ctrl/Shift/Cmd) → le clic-glisser déplace alors toute la
  // sélection (LiteGraph déplace tous les selected_nodes). Cliquer un nœud NON
  // sélectionné garde le comportement natif (sélection unique) ; Ctrl/Shift conservent
  // l'ajout/bascule. Surcharge d'instance, sans patcher la lib.
  const origProcessNodeSelected = lgCanvas.processNodeSelected;
  lgCanvas.processNodeSelected = function (node, e) {
    if (node && node.is_selected && !(e && (e.shiftKey || e.ctrlKey || e.metaKey))) {
      return; // garder la sélection multiple intacte → permet de la déplacer d'un bloc
    }
    return origProcessNodeSelected.call(this, node, e);
  };

  // Position graphe du dernier clic droit, pour ajouter le nœud sous le curseur.
  // processContextMenu reçoit l'événement souris ; on le convertit en coords graphe
  // AVANT de laisser LiteGraph construire le menu (qui appelle getMenuOptions).
  let lastCtxGraphPos = null;
  const origProcessContextMenu = lgCanvas.processContextMenu;
  lgCanvas.processContextMenu = function (node, event) {
    try { lastCtxGraphPos = this.convertEventToCanvasOffset(event); }
    catch (e) { lastCtxGraphPos = null; }
    const ret = origProcessContextMenu.call(this, node, event);
    // #25 LiteGraph met node.type ("pert/activity"…) comme TITRE du menu de nœud
    // (cf. options.title = node.type dans processContextMenu). On le remplace, apres
    // creation du menu, par le libelle FR du type (ActivityNode.title = "Activité"…).
    if (node) {
      const titles = document.querySelectorAll(".litemenu-title");
      const el = titles[titles.length - 1]; // le menu qu'on vient d'ouvrir
      if (el) el.textContent = (node.constructor && node.constructor.title) || node.type;
    }
    return ret;
  };

  // Ajoute un nœud du type donné à la position graphe fournie (ou au centre).
  function addNodeAt(typeName, pos) {
    const n = LiteGraph.createNode(typeName);
    // Couleur/groupe par defaut des taches CREEES a la main (toolbar, clic droit)
    // uniquement : l'import et le chargement d'un .pert apportent leurs propres
    // couleurs, il ne faut surtout pas les ecraser.
    pertApplyNewTaskDefaults(n);
    if (n.updateSize) n.updateSize();
    if (pos) {
      // Position explicite (clic droit) : coin haut-gauche sous le curseur
      n.pos = [pos[0], pos[1]];
    } else {
      // Bouton toolbar : nœud CENTRE sur le milieu de l'espace de travail visible
      // (retrait de la demi-taille — pos est le coin haut-gauche du nœud)
      const c = getCanvasCenter();
      const w = (n.size && n.size[0]) || 0;
      const h = (n.size && n.size[1]) || 0;
      n.pos = [c[0] - w / 2, c[1] - h / 2];
    }
    graph.add(n);
    pertSelectCreated(n);   // v0.29.1 : on cree un nœud pour le remplir aussitot
    return n;
  }
  // addNodeAt vit dans la portee de l'initialisation (elle capture `graph`). Le menu
  // « Insérer ▾ » etant construit hors de cette portee, on l'expose ici — un seul
  // chemin de creation, donc un seul endroit ou vivent les defauts et le centrage.
  window.pertAddNodeAt = addNodeAt;

  // Menu du fond de canvas : uniquement des actions PERT, en français
  // (remplace intégralement le menu natif anglais « Add Node / Add Group… »).
  lgCanvas.getMenuOptions = function () {
    const pos = lastCtxGraphPos;
    return [
      { content: "▭ Ajouter une Activité", callback: () => addNodeAt("pert/activity", pos) },
      { content: "◈ Ajouter un Jalon",     callback: () => addNodeAt("pert/milestone", pos) },
      { content: "❏ Ajouter un Label",     callback: () => addNodeAt("pert/label", pos) },
      // Le Risque n'est PAS propose ici : sa position sous le curseur serait aussitot
      // reprise, son abscisse etant sa date de debut (cf. src/risks.js). Une entree
      // qui ne tient pas sa promesse (« poser ici ») vaut moins que pas d'entree —
      // le bouton « Insérer ▾ » de la toolbar, lui, ne promet rien sur l'abscisse.
      null,
      // v0.31.2 : la réorganisation complète est désactivée (décision utilisateur du
      // 19/11/2026, cf. pertRunReorg) — l'entrée lance directement l'axe du temps seul.
      { content: "⇥ Réorganiser sur l'axe du temps", callback: () => pertRunReorg("time") },
      { content: "🔍 Tout afficher", callback: () => pertZoomToFit() }
    ];
  };

  // Menu d'un nœud : francisé et limité aux actions utiles (remplace le menu natif
  // anglais Inputs/Outputs/Properties/Title/Mode/Resize/Collapse/Pin/Colors/Shapes).
  lgCanvas.getNodeMenuOptions = function (node) {
    const opts = [
      { content: "⧉ Dupliquer", callback: () => {
          const clone = node.clone();
          if (!clone) return;
          clone.pos = [node.pos[0] + 24, node.pos[1] + 24];
          if (clone.updateSize) clone.updateSize();
          graph.add(clone);          // déclenche onNodeAdded → recalc + historique
          pertEnsureUids();          // #34 le clone recopie l'uid → on le regenere
          pertRecalc();
          pertSelectCreated(clone);  // v0.29.1 : la copie est celle qu'on va modifier
        } }
    ];
    // « Relier a… » : cree un lien en DESIGNANT l'autre extremite par une recherche,
    // au lieu de la chercher a l'ecran (cf. src/link_search.js). Absent sur un Label,
    // qui n'a ni entree ni sortie — proposer une action impossible vaut moins que de
    // ne rien proposer.
    if (node.type === "pert/activity" || node.type === "pert/milestone") {
      opts.push({ content: "🔗 Relier à…", callback: () => pertOpenLinkSearch(node) });
    }
    // Risques : deux entrees symetriques, chacune ancree sur le nœud qu'on a sous le
    // curseur — depuis le bandeau on designe les taches, depuis une tache on coche les
    // risques qui pesent sur elle. Sans cette seconde entree, il aurait fallu ouvrir
    // chaque risque a tour de role pour repondre a « celle-ci, elle est couverte ? ».
    if (node.type === "pert/risk") {
      opts.push({ content: "⚠ Couvrir des tâches…", callback: () => pertOpenRiskLink(node) });
    }
    if (node.type === "pert/activity" && window.pertRiskNodes && pertRiskNodes().length) {
      opts.push({ content: "⚠ Risques couvrant cette tâche", has_submenu: true,
        submenu: { options: pertRiskCoverMenuOptions(node) } });
    }
    // Boite a outils d'alignement : proposee des qu'au moins 2 nœuds sont
    // selectionnes (sous-menu ▸). Geometrie pure, pas de recalc PERT.
    const selCount = Object.keys(lgCanvas.selected_nodes || {}).length;
    if (selCount >= 2) {
      opts.push({ content: "⊞ Aligner", has_submenu: true,
        submenu: { options: pertAlignMenuOptions(selCount) } });
    }
    // v0.30 travail a plusieurs : publier un jalon, s'en desabonner (src/shared.js).
    if (window.pertCollabNodeMenu) pertCollabNodeMenu(node, opts);
    // Un nœud venu d'un lot ne se supprime pas dans le maitre (il se supprime dans le
    // fichier du lot) : proposer une action que la garde annulerait vaut moins que
    // de ne pas la proposer.
    if (!(window.pertIsLotNode && pertIsLotNode(node))) {
      opts.push(null);
      opts.push({ content: "🗑 Supprimer", callback: () => { graph.remove(node); } });
    }
    return opts;
  };

  // #25 Cohérence linguistique : neutraliser les derniers panneaux/menus natifs
  // LiteGraph en anglais encore atteignables (les menus contextuels de fond et de
  // nœud sont déjà francisés ci-dessus).
  // - Double-clic sur un nœud ouvrait le panneau natif anglais (Title/Properties…),
  //   redondant ici puisque notre panneau de propriétés est toujours affiché à droite.
  lgCanvas.onShowNodePanel = function () { /* supprime le panneau natif anglais */ };
  // - Clic droit sur un lien ouvrait un menu natif anglais (« Add Node / Delete »).
  //   On le remplace par un menu français minimal (suppression du lien).
  lgCanvas.showLinkMenu = function (link, e) {
    new LiteGraph.ContextMenu(["Supprimer le lien"], {
      event: e,
      callback: (v) => {
        if (v === "Supprimer le lien" && link) {
          graph.removeLink(link.id);   // déclenche onConnectionChange → recalc + historique
          pertRecalc();
        }
      }
    });
    return false;
  };

  // ── Snap-to-grid (option utilisateur, Session 4) ─────────────────────────────
  // Toggle toolbar : quand actif, le déplacement des nœuds s'aligne sur la grille
  // (align_to_grid natif LiteGraph) ET la grille devient visible. Décision figée :
  // pas de grille affichée tant que l'option est désactivée.
  window.pertSnapEnabled = false;
  const GRID_STEP = LiteGraph.CANVAS_GRID_SIZE; // 10 px (pas d'alignement natif)

  // Dessin de la grille en espace graphe (ctx déjà transformé par LiteGraph).
  // Évité quand le pas projeté à l'écran devient trop dense (zoom arrière).
  lgCanvas.onDrawBackground = function (ctx, area) {
    // #26 Neutralise le surlignage blanc des liens du nœud selectionne : LiteGraph
    // force la couleur #FFF pour les liens de highlighted_links (renderLink), ce qui
    // masquait le rouge du chemin critique sur le ou les liens touchant le nœud
    // selectionne (typiquement le dernier lien vers un jalon de fin selectionne).
    // onDrawBackground est appele dans drawBackCanvas JUSTE avant drawConnections,
    // dans le meme cycle de rendu → vider la table ici fait primer nos couleurs.
    this.highlighted_links = {};

    if (!window.pertSnapEnabled) return;
    if (GRID_STEP * this.ds.scale < 6) return; // grille illisible → on s'abstient
    const x0 = Math.floor(area[0] / GRID_STEP) * GRID_STEP;
    const y0 = Math.floor(area[1] / GRID_STEP) * GRID_STEP;
    const x1 = area[0] + area[2], y1 = area[1] + area[3];
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(126,184,247,0.10)";
    ctx.beginPath();
    for (let x = x0; x <= x1; x += GRID_STEP) { ctx.moveTo(x, area[1]); ctx.lineTo(x, y1); }
    for (let y = y0; y <= y1; y += GRID_STEP) { ctx.moveTo(area[0], y); ctx.lineTo(x1, y); }
    ctx.stroke();
    ctx.restore();
  };

  // Repère T0 (trait vertical) + bande « travaux anticipés » — cf. src/t0_marker.js.
  // ⚠️ Installé APRÈS le handler de grille ci-dessus : pertInstallT0Marker CHAÎNE le
  // onDrawBackground existant, alors que la grille l'AFFECTE. Installé avant, il était
  // purement et simplement écrasé (la bande ne se dessinait jamais).
  if (window.pertInstallT0Marker) pertInstallT0Marker(lgCanvas);

  // Trame temporelle de fond (case « Trame temporelle » des Paramètres) — cf.
  // src/time_grid.js. ⚠️ Même précaution que ci-dessus, et installée EN DERNIER :
  // elle chaîne le handler déjà en place (grille + bande d'anticipation). Inversion
  // de l'ordre = module précédent purement écrasé, sans la moindre erreur.
  if (window.pertInstallTimeGrid) pertInstallTimeGrid(lgCanvas);

  // Traits de rattachement risque → tache (cf. src/risks.js). ⚠️ Même chaînage, et
  // installé APRÈS la trame : l'ordre en vigueur est grille (affecte) → repère T0 →
  // trame → traits de risque, chacun chaînant le précédent.
  if (window.pertInstallRiskTies) pertInstallRiskTies(lgCanvas);

  // Cadres de lots d'un planning maître (cf. src/assembly_ui.js). ⚠️ Même chaînage,
  // installé en dernier : grille → repère T0 → trame → traits de risque → cadres.
  if (window.pertInstallLotFrames) pertInstallLotFrames(lgCanvas);

  // Resize dynamique
  // v0.31.2 : la règle de temps (src/time_grid.js), quand la trame est activée, occupe
  // le haut de la zone ; le canvas du graphe est raccourci d'autant — elle ne recouvre
  // donc aucun nœud. Rappelée par la règle elle-même quand la trame change d'état.
  function resizeCanvas() {
    const container = document.getElementById("canvas-container");
    const ruler = document.getElementById("time-ruler");
    const rh = (ruler && window.pertTimeGridEnabled && pertTimeGridEnabled()) ? (window.PERT_RULER_H || 40) : 0;
    if (ruler) {
      ruler.hidden = !rh;
      ruler.width = container.clientWidth;
      ruler.height = rh;
    }
    canvasEl.style.marginTop = rh + "px";
    canvasEl.width = container.clientWidth;
    canvasEl.height = container.clientHeight - rh;
    lgCanvas.resize(canvasEl.width, canvasEl.height);
    lgCanvas.setDirty(true, true);
  }
  window.pertLayoutCanvas = resizeCanvas;
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  graph.start();

  // ── Sélection → panneau propriétés ──────────────────────────────────────────

  // Onglets du panneau (Propriétés / Synthèse). Câblés AVANT le premier affichage :
  // showProperties() applique l'onglet mémorisé à chaque rendu.
  // Le titre en tête du panneau suit la saisie du nom, caractère par caractère : les
  // champs mettent le nœud à jour sur « input », l'événement remonte jusqu'ici ensuite.
  const propsContent = document.getElementById("properties-content");
  if (propsContent) propsContent.addEventListener("input", () => pertPanelTitleRefresh());
  document.querySelectorAll("#properties-tabs .prop-tab").forEach(tab => {
    tab.addEventListener("click", () => pertSelectPanelTab(tab.dataset.tab));
  });

  // Panneau toujours visible, placeholder quand rien n'est sélectionné
  showProperties(null);

  lgCanvas.onNodeSelected = function(node) {
    showProperties(node);
  };

  lgCanvas.onNodeDeselected = function() {
    // Vérifier s'il reste exactement 1 nœud sélectionné
    setTimeout(() => {
      const sel = Object.values(lgCanvas.selected_nodes || {});
      if (sel.length === 1) showProperties(sel[0]);
      else showProperties(null);
    }, 30);
  };

  // Clic sur le canvas vide → désélection
  canvasEl.addEventListener("mousedown", (e) => {
    if (e.target !== canvasEl) return;
    setTimeout(() => {
      const sel = Object.values(lgCanvas.selected_nodes || {});
      if (sel.length === 0) showProperties(null);
      else if (sel.length === 1) showProperties(sel[0]);
      else showProperties(null); // multi-sélection
    }, 60);
  });

  // Nœud supprimé (touche Delete native LiteGraph)
  graph.onNodeRemoved = function() {
    pertRecalc();
    pertHistoryMark();
    setTimeout(() => {
      const sel = Object.values(lgCanvas.selected_nodes || {});
      if (sel.length === 1) showProperties(sel[0]);
      else showProperties(null);
    }, 30);
  };

  // ── Recalcul PERT automatique (ajout / connexion) ───────────────────────────
  graph.onNodeAdded = function() { pertRecalc(); pertHistoryMark(); };
  graph.onConnectionChange = function() {
    pertRecalc();
    pertHistoryMark();
    // Rafraîchir le panneau si un nœud unique est sélectionné (valeurs calculées)
    const sel = Object.values(lgCanvas.selected_nodes || {});
    if (sel.length === 1) showProperties(sel[0]);
  };

  // Deplacement de noeud(s) termine (drag relache) → aimantation des Labels puis
  // cran d'historique. L'aimantation intervient ICI et non pendant le glisser : c'est
  // le meme moment que le snap-to-grid natif de LiteGraph (alignToGrid() est appele
  // juste avant onNodeMoved), donc notre ajustement prime sur la grille au lieu de
  // lutter contre elle. Reserve aux Labels — cf. pertSnapLabelToNeighbors.
  lgCanvas.onNodeMoved = function(node) {
    if (node && typeof pertSnapLabelToNeighbors === "function") {
      if (pertSnapLabelToNeighbors(node)) lgCanvas.setDirty(true, true);
    }
    // Un bandeau de risque ne se deplace QUE verticalement : son abscisse est sa date
    // de debut (cf. src/risks.js). On le remet a l'aplomb de sa periode au lacher
    // plutot que d'empecher le glisser — l'utilisateur voit alors que l'axe horizontal
    // ne lui appartient pas, au lieu de se demander pourquoi le nœud ne suit pas.
    if (node && node.type === "pert/risk" && window.pertRiskSyncGeometry) {
      pertRiskSyncGeometry(node);
      lgCanvas.setDirty(true, true);
    }
    pertHistoryMark();
  };

  // Premier calcul (graphe éventuellement déjà peuplé)
  pertRecalc();

  // Baseline de l'historique : etat initial (apres recalc) comme reference d'undo.
  pertHistoryReset();

  // ── Toolbar ─────────────────────────────────────────────────────────────────

  // ── « Insérer ▾ » : les quatre créations derriere un seul bouton ─────────────
  //
  // Quatre boutons cote a cote, c'est un quart de la toolbar consomme par une famille
  // d'actions qu'on ne declenche qu'en construisant le planning ; le reste (zoom,
  // filtre, exports, synthese) sert en permanence et se faisait rogner — la toolbar
  // passe deja a la ligne (flex-wrap). Un sous-menu rend la place au travail courant
  // sans rien retirer : meme mecanique que « Réorganiser ▾ » et « Synthèse ▾ »
  // (LiteGraph.ContextMenu).
  //
  // Le menu contextuel du FOND de canvas garde ses entrees d'ajout, inchangees : il
  // reste le chemin le plus direct quand on sait deja OU poser le nœud (il le pose
  // sous le curseur), la ou le bouton le centre dans la vue.
  document.getElementById("btn-insert").addEventListener("click", (e) => {
    new LiteGraph.ContextMenu(pertInsertMenuOptions(), { event: e });
  });

  // Réorganisation : depuis le 19/11/2026 (v0.31.2), le seul mode offert est l'axe du
  // temps seul (pertAutoLayoutTimeOnly : X∝ES, ordonnées conservées). La réorganisation
  // complète (X∝ES + couloirs) n'était pas utilisée, et jugée peu satisfaisante quand
  // elle l'a été : elle est DÉSACTIVÉE de l'interface, pas supprimée (cf. pertRunReorg).
  // Le bouton agit donc directement, sans menu.
  document.getElementById("btn-layout").addEventListener("click", () => {
    guardUI("Réorganisation impossible", () => pertRunReorg("time"));
  });

  document.getElementById("btn-fit").addEventListener("click", () => {
    pertZoomToFit();
  });

  // Zoom au clavier/souris sans molette : boutons −/+ autour de « Tout afficher ».
  // changeScale (natif LiteGraph) clampe [min_scale, max_scale] et recentre sur le
  // milieu du canvas visible (zooming_center par defaut = centre de l'element).
  function pertZoomBy(factor) {
    lgCanvas.ds.changeScale(lgCanvas.ds.scale * factor);
    lgCanvas.setDirty(true, true);
  }
  document.getElementById("btn-zoom-out").addEventListener("click", () => pertZoomBy(1 / 1.2));
  document.getElementById("btn-zoom-in").addEventListener("click", () => pertZoomBy(1.2));

  // Toggle grille aimantée (snap-to-grid) : bascule l'état + visibilité de grille.
  document.getElementById("btn-snap").addEventListener("click", () => {
    window.pertSnapEnabled = !window.pertSnapEnabled;
    lgCanvas.align_to_grid = window.pertSnapEnabled; // alignement natif au déplacement
    document.getElementById("btn-snap").classList.toggle("active", window.pertSnapEnabled);
    lgCanvas.setDirty(true, true); // redessine (affiche / masque la grille)
    showToast(window.pertSnapEnabled
      ? "Grille aimantée activée — les nœuds s'alignent au déplacement"
      : "Grille aimantée désactivée");
  });

  // S7 (C) — Filtre / mise en evidence par groupe ou couleur. Menu deroulant CUSTOM
  // (les <option> natives n'affichent pas de couleur de fond sous Firefox) : pastilles
  // de couleur garanties dans tous les navigateurs. La liste est reconstruite a chaque
  // ouverture pour refleter l'etat courant (groupes/couleurs presents).
  const filterTrigger = document.getElementById("filter-trigger");
  if (filterTrigger) {
    updateFilterTrigger();
    filterTrigger.addEventListener("click", (e) => { e.stopPropagation(); toggleFilterMenu(); });
    // Clic hors du controle → ferme le menu.
    document.addEventListener("click", (e) => {
      const ctrl = document.getElementById("filter-control");
      if (ctrl && !ctrl.contains(e.target)) closeFilterMenu();
    });
    // Echap → ferme le menu.
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeFilterMenu(); });
  }

  // Recherche par nom / notes : filtre appliqué à la frappe (pas de bouton à presser).
  const filterSearch = document.getElementById("filter-search");
  if (filterSearch) {
    filterSearch.addEventListener("input", pertApplySearchFilter);
    // Entrée referme le menu en gardant la recherche active : on veut voir le
    // planning, pas le menu qui le recouvre.
    filterSearch.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); closeFilterMenu(); }
    });
    // Le clic dans le champ ne doit pas etre pris pour un choix de ligne du menu.
    filterSearch.addEventListener("click", (e) => e.stopPropagation());
  }

  // Undo / Redo (Session 4)
  document.getElementById("btn-undo").addEventListener("click", () => pertUndo());
  document.getElementById("btn-redo").addEventListener("click", () => pertRedo());

  // Import (lot 2) : un seul bouton → fenetre de choix du format (src/import.js).
  // Chaque format y declenche son propre <input type="file"> masque.
  document.getElementById("btn-import").addEventListener("click", () => pertOpenImportDialog());
  document.getElementById("import-cancel").addEventListener("click", () => pertCloseImportDialog());
  document.getElementById("pert-input").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handlePertImportFile(file);
  });

  // Bouton « À propos » : auteur, licence, date de génération du bundle et tag main.
  document.getElementById("btn-info").addEventListener("click", openAbout);
  document.getElementById("about-close").addEventListener("click", () => {
    document.getElementById("about-dialog").style.display = "none";
  });

  document.getElementById("btn-settings").addEventListener("click", openSettings);
  document.getElementById("settings-ok").addEventListener("click", saveSettings);
  // v0.29 le seuil de marge des livrables est memorise PAR UNITE : changer d'unite dans
  // le dialogue range la saisie en cours sous l'ancienne et affiche celle de la nouvelle.
  document.getElementById("settings-unit").addEventListener("change", e => {
    pertDelivStashMargin();
    pertFillDelivSettings(e.target.value);
  });
  document.getElementById("settings-cancel").addEventListener("click", () => {
    document.getElementById("settings-dialog").style.display = "none";
  });

  // ── Onglets du dialogue Paramètres ──────────────────────────────────────────
  // Les panneaux inactifs sont MASQUÉS, jamais retirés du DOM : saveSettings() lit
  // tous les champs par leur id, y compris ceux d'un onglet jamais ouvert.
  document.querySelectorAll("#settings-tabs .settings-tab").forEach(tab => {
    tab.addEventListener("click", () => pertSelectSettingsTab(tab.dataset.tab));
  });

  // ── Couleur / groupe des nouvelles tâches ───────────────────────────────────
  // La ligne « Groupe par défaut » n'a de sens qu'en mode « groupe » : on la masque
  // sinon (elle reste dans le DOM, comme les panneaux d'onglets, pour que
  // saveSettings() puisse la lire par son id).
  const ntMode = document.getElementById("settings-newtask-mode");
  const ntGroup = document.getElementById("settings-newtask-group");
  if (ntMode) ntMode.addEventListener("change", pertRefreshNewTaskRow);
  if (ntGroup) ntGroup.addEventListener("change", pertRefreshNewTaskRow);

  // ── Curseur d'intensité de la trame ─────────────────────────────────────────
  // Le retour d'usage a été « pas assez visible », sans qu'aucune valeur ne fasse
  // consensus : c'est un réglage de goût, il revient donc à l'utilisateur.
  const intensity = document.getElementById("settings-timegrid-intensity");
  const timegrid = document.getElementById("settings-timegrid");
  if (intensity) intensity.addEventListener("input", pertRefreshTimeGridPreview);
  if (timegrid) timegrid.addEventListener("change", pertRefreshTimeGridPreview);

  // ── Persistance JSON (.pert) — Session 3 ────────────────────────────────────
  // v0.26.1 : le bouton ouvre la fenetre de sauvegarde (auteur + commentaire inscrits
  // dans l'historique du fichier) ; pertSaveProject() reste la sauvegarde directe.
  document.getElementById("btn-save").addEventListener("click", () => {
    guardUI("Sauvegarde impossible", () => pertOpenSaveDialog());
  });
  pertInstallSaveDialog();
  document.getElementById("btn-open").addEventListener("click", () => {
    document.getElementById("file-input").value = ""; // re-selection du meme fichier OK
    document.getElementById("file-input").click();
  });
  document.getElementById("file-input").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) guardUI("Ouverture impossible", () => pertLoadProject(file));
  });

  // ── Export — Session 9 : un seul bouton ouvrant la fenetre de choix du format ─
  // (PNG/PDF de la S3 y sont ramenes ; CSV, Gantt Excel, micro-jalonnement et MS
  // Project s'ajoutent a la liste PERT_EXPORT_FORMATS dans src/export.js.)
  document.getElementById("btn-export").addEventListener("click", () => {
    guardUI("Ouverture de l'export impossible", () => pertOpenExportDialog());
  });
  document.getElementById("export-cancel").addEventListener("click", pertCloseExportDialog);

  // ── Synthèse : deux fenetres derriere un seul bouton ─────────────────────────
  // « Planification » = la synthese historique (le PERT tel qu'il est prevu) ;
  // « Avancement » = le suivi (le PERT confronte a la date du jour et a l'etat des
  // taches). Sous-menu plutot que deux boutons : la toolbar est deja dense, et les
  // deux fenetres repondent a la meme intention — « fais-moi le point ». Meme
  // mecanique que « Réorganiser ▾ » (LiteGraph.ContextMenu).
  document.getElementById("btn-synthesis").addEventListener("click", (e) => {
    new LiteGraph.ContextMenu([
      { content: "📊 Planification", callback: () =>
          guardUI("Ouverture de la synthèse impossible", () => pertOpenSynthesisDialog()) },
      { content: "📈 Avancement", callback: () =>
          guardUI("Ouverture du suivi impossible", () => pertOpenSuiviDialog()) },
      // « Risques » = la troisieme lecture du meme planning : ce qui est prevu, ou on
      // en est, et ce qui peut le faire derailler. Meme intention (« fais-moi le
      // point »), donc meme bouton.
      { content: "⚠ Risques", callback: () =>
          guardUI("Ouverture des risques impossible", () => pertOpenRisksDialog()) },
      // v0.31 « Vue stratégique » : le planning résumé pour une restitution (lots,
      // groupes, jalons partagés) — une quatrième lecture, pour l'expliquer.
      { content: "🗺 Vue stratégique", callback: () =>
          guardUI("Ouverture de la vue stratégique impossible", () => pertOpenStrategyDialog()) },
      // v0.34 « Vérifier le planning » : non pas une lecture du planning mais un
      // contrôle de son état (boucles, liens abîmés…). Rangé ici parce que c'est la
      // même intention — « fais-moi le point » — et que la toolbar est pleine ; la
      // barre d'état et le panneau y mènent aussi quand le calcul est en échec.
      null,
      { content: "🩺 Vérifier le planning", callback: () =>
          guardUI("Vérification impossible", () => pertOpenVerifyDialog()) },
    ], { event: e });
  });
  document.getElementById("synthesis-close").addEventListener("click", pertCloseSynthesisDialog);
  document.getElementById("synthesis-print").addEventListener("click", () => {
    guardUI("Impression impossible", () => pertPrintSynthesis());
  });

  // Fenetre « Relier a… » : ecouteurs fixes (recherche, facettes, fermeture). Elle
  // s'ouvre depuis le menu contextuel d'un nœud et depuis le panneau, pas d'un bouton
  // de toolbar — relier part TOUJOURS d'un nœud designe.
  if (window.pertInstallLinkSearch) pertInstallLinkSearch();
  // Fenetre « Vérifier le planning » (v0.34) et barre d'etat cliquable en erreur.
  if (window.pertInstallVerify) pertInstallVerify();
  // Fenetre « Couvrir des taches… » : memes ecouteurs fixes, meme parti pris — elle
  // s'ouvre depuis un bandeau de risque, pas d'un bouton de toolbar.
  if (window.pertInstallRiskLink) pertInstallRiskLink();
  // v0.30 travail a plusieurs : menu « Partage ▾ », fenetre des jalons partages, barre
  // de revue (src/assembly_ui.js).
  if (window.pertInstallCollab) pertInstallCollab();
  if (window.pertInstallStrategy) pertInstallStrategy();
  const risksClose = document.getElementById("risks-close");
  if (risksClose) risksClose.addEventListener("click", pertCloseRisksDialog);
  const risksPrint = document.getElementById("risks-print");
  if (risksPrint) risksPrint.addEventListener("click", () => {
    guardUI("Impression impossible", () => pertPrintRisks());
  });
  document.getElementById("suivi-close").addEventListener("click", pertCloseSuiviDialog);
  document.getElementById("suivi-print").addEventListener("click", () => {
    guardUI("Impression impossible", () => pertPrintSuivi());
  });

  // ── Raccourcis clavier ──────────────────────────────────────────────────────

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

    if (e.ctrlKey && e.key === "a") {
      e.preventDefault();
      lgCanvas.selectNodes();   // sans argument → selectionne tous les noeuds
      return;
    }

    // Ctrl+S → sauvegarder le projet (on bloque le dialogue natif du navigateur).
    // Meme chemin que le bouton : la fenetre de sauvegarde, validee par Entree.
    if (e.ctrlKey && (e.key === "s" || e.key === "S")) {
      e.preventDefault();
      pertOpenSaveDialog();
      return;
    }

    // Undo : Ctrl+Z  /  Redo : Ctrl+Y ou Ctrl+Shift+Z (conventions navigateur)
    if (e.ctrlKey && !e.shiftKey && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      pertUndo();
      return;
    }
    if (e.ctrlKey && ((e.key === "y" || e.key === "Y") ||
        (e.shiftKey && (e.key === "z" || e.key === "Z")))) {
      e.preventDefault();
      pertRedo();
      return;
    }

    // Copier / coller : on reutilise le presse-papier interne de LiteGraph
    // (copyToClipboard/pasteFromClipboard, via localStorage). Le collage place
    // les noeuds a la derniere position connue de la souris sur le canvas, et
    // recree les liens internes a la selection copiee.
    if (e.ctrlKey && (e.key === "c" || e.key === "C")) {
      lgCanvas.copyToClipboard();
      return;
    }
    if (e.ctrlKey && (e.key === "v" || e.key === "V")) {
      // LiteGraph colle DEJA lui-meme quand la frappe vient du canvas (son ecouteur
      // keydown, cf. processKey) : recoller ici posait deux copies exactement
      // superposees, donc invisibles (defaut releve le 11/09/2026). On ne colle que
      // si le canvas n'avait pas le focus.
      if (e.target !== lgCanvas.canvas) lgCanvas.pasteFromClipboard();
      pertEnsureUids();   // #34 les noeuds colles recopient l'uid → on les regenere
      pertRecalc();
      // LiteGraph selectionne deja les nœuds colles, mais selectNodes ne remplit pas le
      // panneau : un nœud colle seul doit s'y ouvrir comme un nœud cree (v0.29.1).
      const pasted = Object.values(lgCanvas.selected_nodes || {});
      if (pasted.length === 1) pertSelectCreated(pasted[0]);
      return;
    }
  });

  // ── Filet de sécurité global : surface les erreurs inattendues ───────────────
  // En file:// (pas de console accessible pour l'utilisateur métier), une exception
  // non rattrapée passerait inaperçue. On la signale par un toast rouge discret.
  window.addEventListener("error", (e) => {
    showError("Erreur inattendue : " + (e && e.message ? e.message : "voir la console"));
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e && e.reason;
    showError("Erreur inattendue : " + (r && r.message ? r.message : "voir la console"));
  });

  // ── Barre de statut ─────────────────────────────────────────────────────────

  setInterval(updateStatus, 600);
  updateStatus();

  // ── Sauvegarde automatique / recuperation apres plantage ─────────────────────
  // Demarre le timer d'ecriture puis propose de restaurer un eventuel snapshot
  // (issu d'une session precedente qui s'est mal terminee). Appele en dernier :
  // pertApplyProject (utilise par la restauration) doit etre pleinement operationnel.
  if (window.pertAutosaveStart) pertAutosaveStart();
  if (window.pertAutosaveCheckRecovery) pertAutosaveCheckRecovery();
});

// ─── Utilitaires canvas ───────────────────────────────────────────────────────

function getCanvasCenter() {
  const lgCanvas = window.pertCanvas;
  const canvasEl = document.getElementById("pertCanvas");
  // Convertir le centre de l'écran (canvas visible) en coordonnées graphe.
  // Convention LiteGraph : ecran = (graphe + offset) * scale
  //   → graphe = ecran / scale - offset  (cf. DragAndScale.convertCanvasToOffset)
  const cx = canvasEl.width / 2;
  const cy = canvasEl.height / 2;
  return [
    cx / lgCanvas.ds.scale - lgCanvas.ds.offset[0],
    cy / lgCanvas.ds.scale - lgCanvas.ds.offset[1]
  ];
}

// Ajuste zoom + cadrage pour que l'intégralité du planning tienne à l'écran.
// Calcule la boîte englobante de tous les nœuds (coords graphe), puis règle
// l'échelle et l'offset du DragAndScale LiteGraph pour la centrer.
// Convention LiteGraph : ecran = (graphe + offset) * scale.
function pertZoomToFit() {
  const lgCanvas = window.pertCanvas;
  const graph = window.pertGraph;
  const canvasEl = document.getElementById("pertCanvas");
  const nodes = graph && graph._nodes ? graph._nodes : [];
  if (!nodes.length) return;

  // Boîte englobante de tous les nœuds (getBounding renvoie [x, y, w, h])
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const b = new Float32Array(4);
  for (const n of nodes) {
    n.getBounding(b);
    minX = Math.min(minX, b[0]);
    minY = Math.min(minY, b[1]);
    maxX = Math.max(maxX, b[0] + b[2]);
    maxY = Math.max(maxY, b[1] + b[3]);
  }
  const bw = maxX - minX, bh = maxY - minY;
  if (bw <= 0 || bh <= 0) return;

  const margin = 40; // marge en pixels autour du planning
  const availW = Math.max(1, canvasEl.width - 2 * margin);
  const availH = Math.max(1, canvasEl.height - 2 * margin);

  // Échelle : on remplit au mieux sans dépasser 100 % (pas de sur-zoom)
  let scale = Math.min(availW / bw, availH / bh);
  scale = Math.max(0.1, Math.min(1, scale));

  // Centrer la boîte englobante sur le centre du canvas
  const gcx = minX + bw / 2, gcy = minY + bh / 2;
  lgCanvas.ds.scale = scale;
  lgCanvas.ds.offset[0] = (canvasEl.width / 2) / scale - gcx;
  lgCanvas.ds.offset[1] = (canvasEl.height / 2) / scale - gcy;

  lgCanvas.setDirty(true, true);
}

// ─── Panneau propriétés ───────────────────────────────────────────────────────

// Titre de l'élément sélectionné, en tête du panneau (v0.31.2). Toujours visible, quel
// que soit l'onglet : sur un planning dézoomé le titre du nœud ne se lit plus sur le
// canvas, et l'onglet Synthèse ne le rappelait nulle part. textContent uniquement.
let pertPanelNode = null;
function pertPanelTitleRefresh() {
  const box = document.getElementById("properties-title");
  if (!box) return;
  const node = pertPanelNode;
  if (!node || !node.properties) { box.hidden = true; return; }
  const kinds = { "pert/activity": "Tâche", "pert/milestone": "Jalon", "pert/label": "Label", "pert/risk": "Risque" };
  let kind = kinds[node.type] || "Nœud";
  const lot = window.pertNodeLotId ? pertNodeLotId(node) : "";
  if (lot && window.pertLotTitle) kind += " · lot « " + (pertLotTitle(lot) || "?") + " »";
  else if (window.pertSharedIsCopy && pertSharedIsCopy(node)) kind += " · partagé par " + pertSharedOwnerTitle(node);
  let name = node.type === "pert/label" ? String(node.properties.text || "").split("\n")[0] : (node.properties.label || "");
  name = name.trim() || "(sans nom)";
  box.querySelector(".prop-title-kind").textContent = kind;
  box.querySelector(".prop-title-name").textContent = name;
  box.title = name;
  box.hidden = false;
}

function showProperties(node) {
  pertPanelNode = node || null;
  pertPanelTitleRefresh();
  const panel = document.getElementById("properties-panel");
  const content = document.getElementById("properties-content");
  const synth = document.getElementById("properties-synthesis");
  const footer = document.getElementById("properties-footer");
  // Le panneau est toujours affiché
  panel.style.display = "flex";
  content.innerHTML = "";
  synth.innerHTML = "";
  footer.innerHTML = "";
  pertChargeRefresh = null;   // le bloc charge du nœud précédent n'existe plus
  // L'onglet consulté est conservé d'une sélection a l'autre (cf. pertPanelTab).
  pertSelectPanelTab(pertPanelTab);

  // #7 Tracé du chemin critique depuis le nœud sélectionné (sinon, par défaut,
  // depuis le nœud le plus éloigné de T0 quand rien n'est sélectionné).
  const isPert = node && (node.type === "pert/activity" || node.type === "pert/milestone");
  window.pertHighlightTargetId = isPert ? node.id : null;
  if (window.pertHighlightCriticalPath) pertHighlightCriticalPath(window.pertHighlightTargetId);

  if (!node) {
    content.innerHTML = '<p class="prop-empty">Sélectionnez un nœud<br>pour éditer ses propriétés.</p>';
    synth.innerHTML = '<p class="prop-empty">Sélectionnez un nœud<br>pour voir sa synthèse.</p>';
    return;
  }

  // v0.30 : un nœud qui appartient a un AUTRE planning (nœud de lot dans un maitre,
  // copie d'un jalon partage) s'affiche en lecture seule, avec la raison — il se
  // modifie chez son proprietaire (src/shared.js). Aucun champ n'est alors construit.
  if (window.pertCollabBuildLockedPanel && pertCollabBuildLockedPanel(content, node)) {
    // rien d'autre : le contenu est celui du proprietaire
  } else if (node.type === "pert/activity") {
    buildField(content, "Libellé", "text", node.properties.label, v => {
      node.properties.label = v;
      node.updateSize();           // recalcul largeur + retour à la ligne (#4)
      node.setDirtyCanvas(true, true);
    });
    buildField(content, "Durée", "number", node.properties.duration, v => {
      node.properties.duration = parseFloat(v) || 0;
      node.updateSize();
      node.setDirtyCanvas(true);
      pertRecalc();
      fillSynthesis(node);
      // L'élongation est le pivot de la conversion ETP ↔ heures : la valeur déduite
      // du bloc charge devient fausse dès qu'on touche à la durée.
      pertRefreshChargeFields(node);
    }, { min: 0, step: 0.5 });
    // Anticipation (24/07/2026) : la tache est engagee AVANT T0 pour degager de la
    // marge en aval. Cochee, elle est planifiee au plus tard (juste-a-temps) et recule
    // d'elle-meme dans les offsets negatifs sans decaler son successeur d'un jour.
    // pertRecalc obligatoire : le drapeau change l'ordonnancement de toute la chaine.
    buildCheckbox(content, "Tâche anticipée (avant T0)", node.properties.anticipated,
      v => {
        node.properties.anticipated = v;
        pertRecalc();
        fillSynthesis(node);
        node.setDirtyCanvas(true, true);
      },
      "Planifie la tâche au plus tard : elle finit pile quand l'aval en a besoin, "
      + "quitte à démarrer avant T0. Sans successeur, la case reste sans effet.");

    // #2 Couleur — on garde la reference de l'input pour resynchroniser sa valeur
    // quand le groupe vient d'imposer sa teinte. #14 : changer la couleur d'une
    // activite groupee met a jour la couleur du groupe et recolore tous ses membres.
    const colorInput = buildField(content, "Couleur", "color", node.properties.color, v => {
      node.properties.color = v;
      node.color = v;
      const g = (node.properties.group || "").trim();
      if (g) { pertGroups()[g] = v; pertRecolorGroup(g, v); }
      node.setDirtyCanvas(true);
    });

    // #2/#14 Groupe : combobox enrichissable. La teinte du groupe est appliquee a la
    // VALIDATION du champ (change/selection), pas a chaque frappe, pour ne pas
    // perturber la saisie ni reconstruire le panneau pendant qu'on tape.
    buildCombobox(content, "Groupe", node.properties.group, collectGroupNames(),
      v => { node.properties.group = v; },   // onInput : memorise le texte au fil de la frappe
      v => {                                  // onCommit : applique la teinte du groupe
        node.properties.group = (v || "").trim();
        pertApplyGroup(node);
        if (colorInput) colorInput.value = node.properties.color; // resync sans rebuild
        node.updateSize();
        node.setDirtyCanvas(true, true);
      },
      // Menu "▾" : liste live des groupes + pastille de la couleur memorisee de chacun.
      { optionsProvider: collectGroupNames, swatchFor: g => pertGroups()[g] || null });

    // Action explicite : rattacher au groupe courant toutes les taches de meme couleur
    // (pratique pour tagger un lot importe entier). Lit le groupe au moment du clic.
    const sameColorBtn = document.createElement("button");
    sameColorBtn.className = "panel-action";
    sameColorBtn.textContent = "Appliquer ce groupe aux tâches de même couleur";
    sameColorBtn.title = "Affecte le groupe courant à toutes les autres activités de même couleur";
    sameColorBtn.addEventListener("click", () => pertApplyGroupToSameColor(node));
    content.appendChild(sameColorBtn);

    // Responsable : combobox enrichissable (#13 amorce) — texte libre + reproposition
    // des responsables deja saisis (datalist) pour une orthographe coherente.
    buildCombobox(content, "Responsable", node.properties.responsible, collectResponsibles(), v => {
      node.properties.responsible = v;
      node.updateSize();           // #8 l'en-tete doit grandir pour loger la ligne 👤
      node.setDirtyCanvas(true, true);
    }, null, { optionsProvider: collectResponsibles });

    // Macro-tache (v0.33) : meme saisie que le responsable — texte libre + reproposition
    // des macro-taches deja saisies, pour une orthographe coherente (deux graphies = deux
    // barres dans la vue strategique). Pas de updateSize : jamais rendue sur le nœud.
    buildCombobox(content, "Macro-tâche", node.properties.macro_task, collectMacroTasks(), v => {
      node.properties.macro_task = v;
    }, null, { optionsProvider: collectMacroTasks });

    // #12 Note libre (hypotheses de duree, contenu reel de la tache). Panneau
    // uniquement — jamais rendue sur le nœud (cf. nodes.js). Pas de updateSize ni de
    // setDirtyCanvas : la note n'affecte pas l'apparence du nœud.
    buildTextarea(content, "Notes (hypothèses, contenu réel)", node.properties.notes, v => {
      node.properties.notes = v;
    });

    // ── Fonctions SECONDAIRES (31/07/2026, decision utilisateur) ────────────────
    //
    // ORDRE DELIBERE, a ne pas defaire : un PERT sert d'abord a PLANIFIER et a batir
    // une strategie. Tout ce qui precede sert a cela (libelle, duree, anticipation,
    // couleur, groupe, responsable, macro-tache, notes) ; le suivi d'avancement et l'estimation de
    // charge/cout sont des fonctions d'appoint, greffees sur un planning deja construit.
    // Elles descendent donc en pied de panneau, derriere un intertitre qui dit qu'on
    // change de registre — sur une tache, la liste des champs a fini par etre longue.
    // Toute nouveauté hors planification se range ICI, pas au milieu du haut de panneau.
    const secTitle = document.createElement("div");
    secTitle.className = "prop-subtitle";
    secTitle.textContent = "Suivi et coût";
    secTitle.title = "Fonctions secondaires : n'entrent ni dans les dates, ni dans les "
      + "marges, ni dans le chemin critique.";
    content.appendChild(secTitle);

    // Avancement (29/07/2026) : suivi leger, une fois le PERT realise et acte.
    // PAS de pertRecalc — et c'est volontaire : l'avancement n'entre dans aucun
    // calcul (dates, marges, chemin critique, cout). Seul updateSize est necessaire,
    // car le marqueur reserve de la place au libelle dans l'en-tete du nœud.
    buildSelect(content, "Avancement", pertActivityProgress(node),
      PERT_PROGRESS_STATES.map(s => ({ value: s.value, label: s.label })),
      v => {
        node.properties.progress = v;
        node.updateSize();
        node.setDirtyCanvas(true, true);
      },
      { title: "Suivi d'avancement (pilotage léger). Sans aucun effet sur le calcul "
        + "PERT : dates, marges et chemin critique restent inchangés." });

    // Estimation de cout (S8.5, etendue le 31/07/2026) : charge saisie en ETP ou en
    // heures, les deux valeurs affichees cote a cote. Le cout en decoule (affiche en
    // lecture seule dans la section calculs via fillCalcSection). Pas de pertRecalc :
    // la charge n'affecte pas l'ordonnancement, seulement le cout.
    buildChargeField(content, node);

  } else if (node.type === "pert/milestone") {
    buildField(content, "Libellé", "text", node.properties.label, v => {
      node.properties.label = v;
      node.updateSize();           // recalcul largeur + retour à la ligne (#4/#5)
      node.setDirtyCanvas(true, true);
    });
    buildMilestoneDueField(content, node);
    // #17 Type de jalon (importance contractuelle) : aucun / DOTD / COTD / Ingenierie.
    // Options derivees de PERT_MILESTONE_TAGS (nodes.js) → source unique. La pastille
    // peut changer la taille du nœud → updateSize.
    const tagOptions = [{ value: "", label: "Aucun" }].concat(
      PERT_MILESTONE_TAGS.map(t => ({ value: t.value, label: t.label })));
    buildSelect(content, "Type", node.properties.tag, tagOptions, v => {
      node.properties.tag = v;
      node.updateSize();
      node.setDirtyCanvas(true, true);
    });
    // v0.36 Jalon affiché dans la vue stratégique au même titre qu'un jalon partagé
    // (properties.strategic, lu par pertStratKept). Lecture seule : aucun calcul, aucun
    // dessin sur le nœud. Un jalon partagé y figure toujours : la case est alors cochée
    // et grisée ; publier la coche, ne plus partager la laisse cochée.
    const sharedNow = !!(window.pertIsShared && pertIsShared(node));
    const stratCb = buildCheckbox(content, "Afficher dans la vue stratégique",
      sharedNow || node.properties.strategic === true,
      v => { node.properties.strategic = v; },
      sharedNow ? "Un jalon partagé figure toujours dans la vue stratégique."
                : "Fait figurer ce jalon dans la vue stratégique, comme un jalon partagé. "
                  + "Sans effet sur le calcul ; les retouches de la vue permettent encore de le masquer.");
    stratCb.id = "milestone-strategic";
    stratCb.disabled = sharedNow;

    // Note libre (comme l'Activite, #12). Panneau uniquement — jamais rendue sur le
    // nœud. Pas de updateSize ni de setDirtyCanvas : la note n'affecte pas l'apparence.
    buildTextarea(content, "Notes (hypothèses, contexte)", node.properties.notes, v => {
      node.properties.notes = v;
    });

    // v0.30 Partage entre plannings : publier ce jalon pour que d'autres s'y abonnent.
    // AVANT les livrables (retour d'essai du 16/11/2026) : publier engage la date-cible
    // saisie juste au-dessus, et la liste des livrables, qui peut etre longue, repoussait
    // le bouton hors de vue.
    if (window.pertSharedBuildPublishField) pertSharedBuildPublishField(content, node);

    // v0.29 Livrables remis a cette echeance (src/livrables.js). Planification, pas
    // suivi : ils disent CE QUE le jalon engage. Aucun pertRecalc (aucun calcul).
    if (window.buildDeliverablesField) buildDeliverablesField(content, node);

  } else if (node.type === "pert/risk") {
    buildRiskFields(content, node);

  } else if (node.type === "pert/label") {
    buildTextarea(content, "Texte", node.properties.text, v => {
      node.properties.text = v;
      node.updateSize();           // la boite s'ajuste au texte (largeur + lignes)
      node.setDirtyCanvas(true, true);
    });
    // Nice-to-have visuel : taille de police du Label via boutons − / +.
    buildLabelFontStepper(content, node);

    // Justification du texte (gauche / centre / droite).
    buildSelect(content, "Alignement du texte", node.properties.text_align, [
      { value: "left",   label: "Gauche" },
      { value: "center", label: "Centré" },
      { value: "right",  label: "Droite" }
    ], v => {
      node.properties.text_align = v;
      node.setDirtyCanvas(true, true);   // n'affecte pas la taille
    });

    // Gras sur tout le texte (optionnel). Modifie la largeur du texte → updateSize
    // (ignore si taille manuelle, garde interne a updateSize).
    buildLabelBoldToggle(content, node);

    // Couleur du texte et couleur de fond de la boite (sans notion de filtre).
    buildField(content, "Couleur du texte", "color", node.properties.text_color, v => {
      node.properties.text_color = v;
      node.setDirtyCanvas(true, true);
    });
    buildField(content, "Couleur du fond", "color", node.properties.bg_color, v => {
      node.properties.bg_color = v;
      node.setDirtyCanvas(true, true);
    });
  }

  // Onglet SYNTHESE : tout ce qui n'est pas saisi mais deduit — valeurs calculees
  // (dates, marges, cout) et voisinage dans le graphe.
  buildSynthesisTab(synth, node);

  // Bouton supprimer — dans le PIED du panneau, hors des onglets : il doit rester
  // accessible depuis « Propriétés » comme depuis « Synthèse ».
  // Pas de suppression d'un nœud de lot depuis le maitre (cf. menu contextuel).
  if (window.pertIsLotNode && pertIsLotNode(node)) return;
  const delBtn = document.createElement("button");
  delBtn.id = "btn-delete-node";
  // v0.30 Sur la copie d'un jalon partage, supprimer c'est RETIRER L'ABONNEMENT : le
  // bouton le dit, et demande confirmation si la copie est deja reliee (cf. shared.js).
  const isCopy = window.pertSharedIsCopy && pertSharedIsCopy(node);
  delBtn.textContent = isCopy ? "Supprimer (retirer l'abonnement)" : "Supprimer";
  delBtn.addEventListener("click", () => {
    if (isCopy) { pertSharedRemoveCopy(node); return; }
    window.pertGraph.remove(node);
    hideProperties();
  });
  footer.appendChild(delBtn);
}

// ─── Onglets du panneau (Propriétés / Synthèse) ─────────────────────────────────

// Onglet courant du panneau lateral. MEMORISE d'une selection a l'autre : sur un
// planning dense on enchaine les clics de nœud en nœud pour lire les enchainements,
// et revenir a « Propriétés » a chaque clic rendrait l'onglet Synthèse inutilisable.
// Etat de VUE, comme le filtre : non serialise dans le .pert (il ne decrit pas le
// planning mais la facon dont on le regarde a cet instant).
let pertPanelTab = "proprietes";

// Affiche un onglet et son panneau ; l'autre est masque, jamais retire du DOM —
// fillCalcSection() et fillLinksSection() doivent pouvoir retrouver leurs conteneurs
// par leur id meme quand l'onglet n'est pas a l'ecran.
function pertSelectPanelTab(name) {
  const tabs = document.querySelectorAll("#properties-tabs .prop-tab");
  const panels = document.querySelectorAll("#properties-body .prop-panel");
  if (!tabs.length) return;
  let known = false;
  tabs.forEach(t => { if (t.dataset.tab === name) known = true; });
  if (!known) name = tabs[0].dataset.tab;
  pertPanelTab = name;
  tabs.forEach(t => {
    const on = t.dataset.tab === name;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  panels.forEach(p => p.classList.toggle("active", p.dataset.panel === name));
}

function hideProperties() {
  showProperties(null);
}

function buildField(parent, labelText, type, value, onChange, attrs) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = type;
  input.value = value !== null && value !== undefined ? value : "";
  if (attrs) Object.assign(input, attrs);
  const handler = e => { onChange(e.target.value); pertHistoryMark(); };
  input.addEventListener(type === "color" ? "input" : "change", handler);
  if (type !== "color") input.addEventListener("input", handler);
  label.appendChild(input);
  parent.appendChild(label);
  return input;
}

// Combobox enrichissable = <input> texte (saisie libre) + bouton "▾" ouvrant un MENU
// CUSTOM listant TOUS les choix existants (Responsable, Groupe). L'utilisateur tape un
// nouveau nom OU clique un existant dans le menu. onInput est appele a chaque frappe
// (memorisation au fil de l'eau) ; onCommit (optionnel) a la validation (change/clic dans
// le menu) — sert au Groupe pour n'appliquer la teinte qu'une fois la saisie terminee.
// Si onCommit est omis, onInput fait office des deux.
//
// Pourquoi un menu custom et pas un <datalist> natif : le <datalist> est inutilisable
// pour "choisir parmi les valeurs existantes". (1) Firefox : autocomplete="off" le
// masque — mais meme sans, (2) Chrome/Edge FILTRENT les suggestions par la valeur
// COURANTE du champ → rouvrir une activite deja groupee "WP1" ne propose plus que "WP1",
// jamais les autres groupes. Le menu custom (meme pattern que le filtre S7) affiche
// toujours TOUS les choix, identiquement sur Firefox/Edge/Chrome. On conserve neanmoins
// un <datalist> discret pour l'autocompletion a la frappe (complement, pas le selecteur).
//
// config (optionnel) : { optionsProvider: fn()->[noms], swatchFor: fn(nom)->couleur|null }
//   - optionsProvider : recalcule la liste a l'ouverture du menu (sinon `options` fige au build)
//   - swatchFor       : pastille de couleur devant chaque ligne (Groupe → couleur du groupe)
function buildCombobox(parent, labelText, value, options, onInput, onCommit, config) {
  config = config || {};
  const label = document.createElement("label");
  label.textContent = labelText;

  const wrap = document.createElement("div");
  wrap.className = "combo-wrap";

  const input = document.createElement("input");
  input.type = "text";
  input.value = value !== null && value !== undefined ? value : "";
  // Pas d'autocomplete="off" (cf. en-tete : Firefox masquerait le <datalist> de frappe).
  const listId = "dl-" + labelText.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  input.setAttribute("list", listId);
  const dl = document.createElement("datalist");
  dl.id = listId;
  (options || []).forEach(o => {
    const opt = document.createElement("option");
    opt.value = o;
    dl.appendChild(opt);
  });
  input.addEventListener("input", e => { onInput(e.target.value); pertHistoryMark(); });
  input.addEventListener("change", e => { (onCommit || onInput)(e.target.value); pertHistoryMark(); });

  // Bouton "▾" + menu custom (robuste multi-navigateurs).
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "combo-toggle";
  toggle.textContent = "▾"; // ▾
  toggle.tabIndex = -1;
  toggle.title = "Choisir parmi les valeurs existantes";

  const menu = document.createElement("div");
  menu.className = "combo-menu";
  menu.hidden = true;

  function commit(v) {
    input.value = v;
    onInput(v);
    (onCommit || onInput)(v);
    pertHistoryMark();
  }
  function buildRows() {
    menu.textContent = "";
    const opts = typeof config.optionsProvider === "function" ? config.optionsProvider() : (options || []);
    if (!opts.length) {
      const empty = document.createElement("div");
      empty.className = "combo-menu-empty";
      empty.textContent = "Aucune valeur existante";
      menu.appendChild(empty);
      return;
    }
    opts.forEach(o => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "combo-menu-row" + (o === input.value ? " active" : "");
      if (config.swatchFor) {
        const c = config.swatchFor(o);
        const sw = document.createElement("span");
        sw.className = "filter-swatch" + (c ? "" : " none");
        if (c) sw.style.background = c;
        row.appendChild(sw);
      }
      const txt = document.createElement("span");
      txt.className = "combo-row-label";
      txt.textContent = o;
      row.appendChild(txt);
      row.addEventListener("click", e => { e.stopPropagation(); commit(o); closeMenu(); });
      menu.appendChild(row);
    });
  }
  // Ecouteurs "clic exterieur"/Echap attaches SEULEMENT tant que le menu est ouvert
  // (retires a la fermeture → pas d'accumulation quand le panneau est reconstruit).
  let outside = null;
  function escClose(e) { if (e.key === "Escape") closeMenu(); }
  function openMenu() {
    buildRows();
    menu.hidden = false;
    outside = e => { if (!wrap.contains(e.target)) closeMenu(); };
    setTimeout(() => document.addEventListener("click", outside), 0); // apres le clic courant
    document.addEventListener("keydown", escClose);
  }
  function closeMenu() {
    menu.hidden = true;
    if (outside) { document.removeEventListener("click", outside); outside = null; }
    document.removeEventListener("keydown", escClose);
  }
  toggle.addEventListener("click", e => {
    e.stopPropagation();
    if (menu.hidden) openMenu(); else closeMenu();
  });

  wrap.appendChild(input);
  wrap.appendChild(toggle);
  wrap.appendChild(menu);
  wrap.appendChild(dl);
  label.appendChild(wrap);
  parent.appendChild(label);
  return input;
}

// ─── Groupes (WP / métier / service) — registre couleur #14 ──────────────────────

// Registre des couleurs memorisees par groupe (cree paresseusement).
function pertGroups() {
  if (!window.pertMeta.groups) window.pertMeta.groups = {};
  return window.pertMeta.groups;
}

// Noms de groupes connus (registre + groupes effectivement portes par des Activites),
// tries — alimente la datalist du combobox Groupe.
function collectGroupNames() {
  const set = new Set();
  Object.keys(pertGroups()).forEach(k => { if (k) set.add(k); });
  const g = window.pertGraph;
  if (g && g._nodes) g._nodes.forEach(n => {
    if (n.type === "pert/activity" && n.properties && n.properties.group) set.add(n.properties.group);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}

// Responsables deja saisis (datalist du combobox Responsable, #13 amorce).
function collectResponsibles() {
  const set = new Set();
  const g = window.pertGraph;
  if (g && g._nodes) g._nodes.forEach(n => {
    if (n.type === "pert/activity" && n.properties && n.properties.responsible) set.add(n.properties.responsible);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}

// Macro-taches deja saisies (combobox du panneau, filtre). Meme contrat que
// collectResponsibles : valeurs non vides des Activites, triees a la francaise.
function collectMacroTasks() {
  const set = new Set();
  const g = window.pertGraph;
  if (g && g._nodes) g._nodes.forEach(n => {
    const v = n.type === "pert/activity" && n.properties && String(n.properties.macro_task || "").trim();
    if (v) set.add(v);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
}

// "Premier venu fixe la teinte" (#14) : a l'affectation d'un groupe, l'Activite herite
// de la couleur memorisee du groupe si elle existe (#4 harmonisation), sinon sa couleur
// courante DEVIENT celle du groupe (premiere activite a porter ce nom). Groupe vide →
// rien (l'Activite garde sa couleur individuelle, compatible import).
function pertApplyGroup(node) {
  const g = (node.properties.group || "").trim();
  node.properties.group = g;
  if (!g) return;
  const reg = pertGroups();
  if (reg[g]) { node.properties.color = reg[g]; node.color = reg[g]; }
  else { reg[g] = node.properties.color; }
}

// ─── Couleur / groupe des nouvelles tâches (meta.new_task_*) ────────────────────

// Premiere couleur de la palette qu'AUCUN groupe ne s'est appropriee. On ne regarde
// que le registre des groupes (et non les couleurs portees par les taches) : deux
// taches sans groupe creees a la suite doivent garder la MEME teinte — c'est la
// couleur « sans groupe » du projet, pas un code couleur par tache. Fallback : la
// premiere couleur de la palette (tous les tons sont pris par des groupes).
function pertPickFreeColor() {
  const used = new Set();
  const reg = pertGroups();
  Object.keys(reg).forEach(k => {
    if (reg[k]) used.add(String(reg[k]).toLowerCase());
  });
  const free = PERT_COLOR_PALETTE.find(c => !used.has(c.toLowerCase()));
  return free || PERT_COLOR_PALETTE[0];
}

// Applique a une Activite neuve la couleur (et le groupe) choisis dans les Parametres.
// Appelee par addNodeAt AVANT l'ajout au graphe — donc jamais sur les nœuds issus d'un
// import, d'un chargement ou d'un collage, qui portent deja leurs propres couleurs.
// Mode "groupe" dont le groupe a disparu (renomme, plus aucune tache) → repli sur la
// couleur libre, plutot qu'un rattachement fantome.
function pertApplyNewTaskDefaults(node) {
  if (!node || node.type !== "pert/activity" || !node.properties) return;
  const meta = window.pertMeta || {};
  const color = pertPickFreeColor();
  node.properties.color = color;
  node.color = color;

  if (meta.new_task_mode !== "groupe") return;
  const g = (meta.new_task_group || "").trim();
  if (!g) return;
  node.properties.group = g;
  // pertApplyGroup tranche : couleur HERITEE si le groupe est au registre, sinon la
  // couleur libre qu'on vient de poser DEVIENT celle du groupe ("premier venu", #14).
  pertApplyGroup(node);
  node.color = node.properties.color;
}

// Action explicite (bouton du panneau) : affecte le groupe courant a toutes les autres
// Activites de MEME couleur. Pensee pour les lots importes (une couleur = un lot) : on
// tague une tache et on rattache tout le lot d'un clic. Choix "bouton explicite" (pas
// d'automatisme) pour eviter les surprises avec le bleu par defaut des nouvelles taches.
// Les taches deja dans ce groupe sont ignorees ; les autres voient leur groupe ecrase
// (action deliberee, annulable par Ctrl+Z).
function pertApplyGroupToSameColor(node) {
  const g = (node.properties.group || "").trim();
  if (!g) { showToast("Renseignez d'abord un groupe pour cette activité"); return; }
  const color = (node.properties.color || "").toLowerCase();
  const graph = window.pertGraph;
  if (!graph || !graph._nodes) return;
  // S'assure que le groupe est enregistre (premier-venu) avant de propager.
  pertApplyGroup(node);
  let n = 0;
  graph._nodes.forEach(other => {
    if (other === node || other.type !== "pert/activity" || !other.properties) return;
    if ((other.properties.color || "").toLowerCase() !== color) return;
    if ((other.properties.group || "").trim() === g) return; // deja ce groupe
    other.properties.group = g;
    other.setDirtyCanvas(true);
    n++;
  });
  if (n > 0) pertHistoryMark();
  showToast(n > 0
    ? n + " tâche(s) de même couleur rattachée(s) au groupe « " + g + " »"
    : "Aucune autre tâche de cette couleur à rattacher");
}

// Propage une couleur a toutes les Activites d'un groupe (changement de couleur d'un
// membre → tout le groupe se recolore, #4).
function pertRecolorGroup(groupName, color) {
  const g = window.pertGraph;
  if (!g || !g._nodes) return;
  g._nodes.forEach(n => {
    if (n.type === "pert/activity" && n.properties && (n.properties.group || "").trim() === groupName) {
      n.properties.color = color;
      n.color = color;
      n.setDirtyCanvas(true);
    }
  });
}

// ─── #16 Filtre / mise en évidence (par groupe ou couleur) — S7 (C) ──────────────
//
// Le filtre est un etat de VUE (window.pertFilter), non serialise dans le .pert :
//   null                              → aucun filtre (tout en pleine intensite)
//   { type:"group", value:"WP1" }      → seules les Activites du groupe restent vives
//   { type:"color", value:"#.." }      → seules les Activites de cette couleur restent vives
//   { type:"responsible", value:"..." }→ seules les Activites de ce responsable restent vives
//   { type:"macro", value:"..." }      → seules les Activites de cette macro-tache restent
//                                        vives (v0.33) : verifier ce qu'on a mis dans une
//                                        barre de la vue strategique.
//   { type:"progress", value:"EN_COURS" } → seules les Activites dans cet etat d'avancement
//                                        restent vives (29/07/2026). Le filtre est l'outil
//                                        naturel du suivi : « montre-moi ce qui est en cours ».
//   { type:"risk", value:"r-..." }     → le bandeau de ce Risque et les Activites qu'il
//                                        COUVRE restent vifs (03/09/2026). Seul filtre dont
//                                        la valeur designe un NŒUD et non une propriete : un
//                                        risque n'est pas une categorie de taches, c'est un
//                                        objet qui en cite nommement quelques-unes.
//   { type:"text", value:"..." }       → seuls les nœuds dont le NOM ou les NOTES contiennent
//                                        la chaine restent vifs (recherche, v0.20). Seul filtre
//                                        a concerner les trois types de nœuds : on cherche « ou
//                                        est passe X », pas « quelles taches appartiennent a X ».
// Les nœuds non concernes sont ESTOMPES (voile translucide dessine dans nodes.js,
// pertDrawDimVeil). On ne cache rien (les liens et la structure restent lisibles),
// on attire l'œil sur l'ensemble selectionne. Couvre import (couleur d'un lot) et
// regroupement metier (groupe). Decision du 28/06/2026 : filtre apres socle A+B.

// Couleurs distinctes effectivement portees par des Activites du graphe.
function collectActivityColors() {
  const seen = new Set();
  const colors = [];
  const g = window.pertGraph;
  if (g && g._nodes) g._nodes.forEach(n => {
    if (n.type === "pert/activity" && n.properties && n.properties.color) {
      const c = n.properties.color.toLowerCase();
      if (!seen.has(c)) { seen.add(c); colors.push(n.properties.color); }
    }
  });
  return colors;
}

// Risques du planning, dans l'ordre chronologique d'exposition — c'est ainsi qu'on
// les parcourt en revue. Rendu { uid, label, color } : le menu de filtre n'a pas
// besoin des nœuds, et travailler sur une copie evite qu'il retienne des references
// vers des nœuds supprimes entre deux ouvertures.
function collectRisks() {
  if (!window.pertRiskNodes) return [];
  return pertRiskNodes()
    .slice()
    .sort((a, b) => {
      const da = pertRiskStart(a), db = pertRiskStart(b);
      if (da !== db) return da - db;
      return String(a.properties.label || "").localeCompare(String(b.properties.label || ""), "fr");
    })
    .map(n => ({
      uid: n.properties.uid || "",
      label: n.properties.label || "(sans nom)",
      color: n.properties.color || null
    }))
    .filter(r => r.uid);
}

// Libelle parlant d'une couleur dans le filtre : le(s) groupe(s) du registre qui
// portent cette teinte, ou "Sans groupe" (typiquement un lot importe non rattache).
function pertColorGroupLabel(color) {
  const reg = pertGroups();
  const lc = String(color || "").toLowerCase();
  const names = Object.keys(reg).filter(k => String(reg[k] || "").toLowerCase() === lc);
  return names.length ? names.join(", ") : "Sans groupe";
}

// Egalite de deux descripteurs de filtre (null compris ; couleur insensible casse).
function filterEquals(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.type === b.type
    && String(a.value).toLowerCase() === String(b.value).toLowerCase();
}

// Le filtre courant correspond-il encore a un groupe/couleur existant ? (un groupe
// supprime ou une couleur disparue doit invalider le filtre, sinon tout reste estompe).
function pertFilterStillValid() {
  const f = window.pertFilter;
  if (!f) return true;
  // Recherche : toujours valide, elle ne depend d'aucune valeur du graphe. Une
  // recherche sans resultat n'est pas invalide — c'est une reponse, et le compteur
  // du menu la rend lisible plutot que de laisser un planning tout estompe muet.
  if (f.type === "text") return true;
  if (f.type === "group") return collectGroupNames().indexOf(f.value) !== -1;
  if (f.type === "color") {
    const lc = String(f.value).toLowerCase();
    return collectActivityColors().some(c => c.toLowerCase() === lc);
  }
  if (f.type === "responsible") return collectResponsibles().indexOf(f.value) !== -1;
  if (f.type === "macro") return collectMacroTasks().indexOf(f.value) !== -1;
  // Avancement : le vocabulaire est FIXE (trois etats + les regroupements), il ne
  // depend pas du contenu du graphe — un code connu reste donc toujours valide. En
  // particulier, on n'invalide PAS le filtre quand plus aucune tache n'est dans l'etat
  // demande : en suivi, « plus rien en cours » est une reponse, pas une anomalie, et
  // voir son filtre sauter tout seul en cochant la derniere tache serait deroutant.
  // Meme raisonnement que la recherche ci-dessus.
  if (f.type === "progress") return pertProgressFilterKnown(f.value);
  // Risque : contrairement a l'avancement, la valeur designe un OBJET du planning.
  // Supprimer le risque (ou l'annuler par un undo) doit donc lever le filtre, sinon
  // tout resterait estompe au profit d'un bandeau qui n'existe plus — meme regle que
  // pour un groupe disparu.
  if (f.type === "risk") return !!(window.pertRiskByUidExiste && pertRiskByUidExiste(f.value));
  // Lot / jalons partages (v0.30) : la valeur designe un objet du planning (un lot
  // retire, un jalon supprime) → meme regle que le risque.
  if (f.type === "lot" || f.type === "shared") {
    return !!(window.pertCollabFilterValid && pertCollabFilterValid(f));
  }
  return false;
}

// Un risque de cet uid existe-t-il encore ? (isole ici pour que pertFilterStillValid
// reste lisible, et pour ne pas dependre de l'ordre de chargement des scripts.)
function pertRiskByUidExiste(uid) {
  if (!window.pertRiskNodes) return false;
  return pertRiskNodes().some(n => (n.properties.uid || "") === uid);
}
window.pertRiskByUidExiste = pertRiskByUidExiste;

// ── Menu déroulant custom (pastilles de couleur, compatible Firefox) ────────────

function openFilterMenu() {
  refreshFilterOptions();
  const m = document.getElementById("filter-menu");
  const t = document.getElementById("filter-trigger");
  if (m) m.hidden = false;
  if (t) t.setAttribute("aria-expanded", "true");
  // Le compteur peut avoir vieilli (nœuds ajoutes/renommes depuis la derniere
  // ouverture) : on le recalcule a l'ouverture, seul moment ou il est visible.
  pertUpdateSearchCount();
  // Ouvrir le menu, c'est vouloir filtrer : le curseur va dans la recherche, prete a
  // l'usage, sans empecher de cliquer une ligne.
  const s = document.getElementById("filter-search");
  if (s) s.focus();
}
function closeFilterMenu() {
  const m = document.getElementById("filter-menu");
  const t = document.getElementById("filter-trigger");
  if (m) m.hidden = true;
  if (t) t.setAttribute("aria-expanded", "false");
}
function toggleFilterMenu() {
  const m = document.getElementById("filter-menu");
  if (!m) return;
  if (m.hidden) openFilterMenu(); else closeFilterMenu();
}

// Crée une pastille de couleur (carré). color null → motif hachuré "aucun".
// icon (optionnel) : glyphe affiché à la place de la pastille (ex. 👤 pour un
// responsable, dimension sans couleur associée).
function buildFilterSwatch(color, icon) {
  const sw = document.createElement("span");
  if (icon) {
    sw.className = "filter-swatch icon";
    sw.textContent = icon;
    return sw;
  }
  sw.className = "filter-swatch" + (color ? "" : " none");
  if (color) sw.style.background = color;
  return sw;
}

// En-tête de section dans le menu (Groupes / Couleurs).
function buildFilterHeader(text) {
  const h = document.createElement("div");
  h.className = "filter-menu-header";
  h.textContent = text;
  return h;
}

// Une ligne cliquable du menu : pastille + libellé. filter = descripteur (ou null
// pour "aucun"). color = teinte de la pastille (ou null → motif "aucun").
// icon (optionnel) : glyphe de pastille pour une dimension sans couleur (responsable).
function buildFilterRow(filter, label, color, icon) {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "filter-menu-row" + (filterEquals(window.pertFilter, filter) ? " active" : "");
  row.appendChild(buildFilterSwatch(color, icon));
  const txt = document.createElement("span");
  txt.className = "filter-row-label";
  txt.textContent = label;
  row.appendChild(txt);
  row.addEventListener("click", (e) => {
    e.stopPropagation();
    // Choisir un filtre d'une autre nature (ou « Aucun ») VIDE la recherche : les
    // deux filtres s'excluent, et laisser une chaine dans la zone de saisie alors
    // qu'elle ne filtre plus rien serait le meilleur moyen de croire a un bug.
    pertClearFilterSearch();
    applyFilter(filter);
    updateFilterTrigger();
    closeFilterMenu();
  });
  return row;
}

// ── Recherche par nom / notes ───────────────────────────────────────────────────

// Vide la zone de recherche et son compteur, SANS toucher au filtre courant :
// l'appelant vient d'en poser un autre, ou s'apprete a le faire.
function pertClearFilterSearch() {
  const input = document.getElementById("filter-search");
  if (input) input.value = "";
  pertUpdateSearchCount();
}

// Nombre de nœuds actuellement mis en évidence — affiché sous la zone de recherche.
// Sans lui, une recherche infructueuse estompe tout le planning sans rien dire.
function pertUpdateSearchCount() {
  const out = document.getElementById("filter-search-count");
  if (!out) return;
  const f = window.pertFilter;
  const input = document.getElementById("filter-search");
  if (!f || f.type !== "text" || !(input && input.value.trim())) {
    out.textContent = "";
    out.classList.remove("empty");
    return;
  }
  const g = window.pertGraph;
  let n = 0;
  if (g && g._nodes) g._nodes.forEach(node => { if (!pertNodeDimmed(node)) n++; });
  out.textContent = n ? n + " nœud" + (n > 1 ? "s" : "") : "aucun résultat";
  out.classList.toggle("empty", n === 0);
}

// Remet a jour le marqueur « ligne active » du menu SANS le reconstruire : taper dans
// la recherche change le filtre courant, mais reconstruire les options ferait perdre
// le focus et la saisie en cours. Sans cela, « Aucun filtre » restait surligne pendant
// qu'une recherche etait active.
function pertRefreshFilterActiveRows() {
  const menu = document.getElementById("filter-options");
  if (!menu) return;
  const actif = !!(window.pertFilter && window.pertFilter.type === "text");
  menu.querySelectorAll(".filter-menu-row").forEach(row => {
    // Une recherche n'est representee par AUCUNE ligne du menu : toutes se
    // desactivent, y compris « Aucun filtre » (un filtre est bien actif).
    if (actif) row.classList.remove("active");
  });
  // Meme raison pour la liste d'avancement : la recherche a REMPLACE le filtre, la
  // liste doit revenir a « Tous ». Sans cela elle continuerait d'afficher « En cours »
  // alors que ce n'est plus ce qui filtre — exactement le piege deja corrige sur la
  // ligne « Aucun filtre ».
  const prog = document.getElementById("filter-progress");
  if (actif && prog) prog.value = "";
  if (!actif) refreshFilterOptions();
}

// Applique (ou retire) le filtre de recherche depuis la zone de saisie. Silencieux :
// un toast a chaque frappe serait insupportable — le compteur et le declencheur du
// menu suffisent a rendre compte de l'etat.
function pertApplySearchFilter() {
  const input = document.getElementById("filter-search");
  if (!input) return;
  const q = input.value.trim();
  applyFilter(q ? { type: "text", value: q } : null, true);
  updateFilterTrigger();
  pertUpdateSearchCount();
  pertRefreshFilterActiveRows();
}

// (Re)construit le contenu du menu de filtre (aucun + groupes + couleurs).
function refreshFilterOptions() {
  // Invalide d'abord un filtre devenu obsolete (groupe/couleur disparu).
  if (!pertFilterStillValid()) { applyFilter(null); updateFilterTrigger(); }

  // On ne reconstruit QUE la liste des options : la zone de recherche, elle, est
  // fixe dans le HTML, sinon la saisie serait perdue a chaque ouverture du menu.
  const menu = document.getElementById("filter-options");
  if (!menu) return;
  menu.innerHTML = "";

  menu.appendChild(buildFilterRow(null, "Aucun filtre", null));

  // Travail a plusieurs (v0.30) : jalons partages et lots, en tete — sections courtes
  // et bornees, et ce sont celles d'une revue de synchronisation.
  if (window.pertCollabFilterRows) pertCollabFilterRows(menu);

  // Avancement (29/07/2026) : place EN TETE, juste apres « Aucun filtre ». Le menu
  // est plafonne a 340 px et defile ; les sections Groupes / Responsables / Couleurs
  // grandissent avec le projet, si bien qu'une section posee en fin de liste tombe
  // sous la ligne de flottaison des qu'un planning est un peu fourni — invisible en
  // pratique. Cette section-ci, elle, est BORNEE : c'est celle qui coute le moins
  // cher a laisser en haut, d'autant qu'elle ne pese qu'une seule ligne.
  if (pertCountActivities()) {
    menu.appendChild(buildFilterHeader("Avancement"));
    menu.appendChild(buildProgressFilterSelect());
  }

  // Risques (03/09/2026) : places juste apres l'avancement, pour la meme raison —
  // c'est une section COURTE (un planning porte une poignee de risques, pas cent
  // groupes), donc celle qui coute le moins cher a laisser au-dessus de la ligne de
  // flottaison du menu, qui defile. Filtrer sur un risque repond a « qu'est-ce qui
  // est exposé ? », question de revue au moins aussi frequente que « quel lot ? ».
  //
  // Vocabulaires OUVERTS (v0.33) : risques, groupes, macro-taches, responsables,
  // couleurs. Chacune de ces sections grandit avec le projet ; mises bout a bout dans
  // un menu plafonne a 340 px, il fallait faire defiler toute la liste pour atteindre
  // la derniere. Elles sont donc REPLIABLES, en accordeon : une seule ouverte a la
  // fois, son en-tete porte le nombre de valeurs. Ouverte par defaut : celle du filtre
  // actif (rouvrir le menu montre ce qui filtre), a defaut la derniere ouverte, a
  // defaut les groupes. Etat de VUE, jamais serialise (comme le filtre lui-meme).
  const reg = pertGroups();
  const sections = [
    { key: "risk", title: "Risques", rows: collectRisks().map(r =>
        buildFilterRow({ type: "risk", value: r.uid }, r.label, r.color)) },
    { key: "group", title: "Groupes", rows: collectGroupNames().map(g =>
        buildFilterRow({ type: "group", value: g }, g, reg[g] || null)) },
    { key: "macro", title: "Macro-tâches", rows: collectMacroTasks().map(m =>
        buildFilterRow({ type: "macro", value: m }, m, null, "🗂")) },
    { key: "responsible", title: "Responsables", rows: collectResponsibles().map(r =>
        buildFilterRow({ type: "responsible", value: r }, r, null, "👤")) },
    { key: "color", title: "Couleurs", rows: collectActivityColors().map(c =>
        buildFilterRow({ type: "color", value: c }, pertColorGroupLabel(c), c)) },
  ].filter(sec => sec.rows.length);
  const f = window.pertFilter;
  const present = (k) => sections.some(sec => sec.key === k);
  // undefined = jamais choisi (defaut : groupes) ; null = tout replie par l'utilisateur.
  let open = (f && present(f.type)) ? f.type : window.pertFilterSection;
  if (open === undefined || (open !== null && !present(open))) open = present("group") ? "group" : (sections[0] && sections[0].key) || null;
  sections.forEach(sec => menu.appendChild(buildFilterFold(sec, sec.key === open)));
}

// Section repliable du menu de filtre (v0.33) : en-tete cliquable « ▸ Titre (n) »,
// lignes dans un conteneur masque quand la section est repliee. Ouvrir une section
// referme les autres (accordeon) et memorise le choix pour la prochaine ouverture.
function buildFilterFold(sec, opened) {
  const wrap = document.createElement("div");
  wrap.className = "filter-fold" + (opened ? " open" : "");
  wrap.dataset.section = sec.key;
  const head = document.createElement("button");
  head.type = "button";
  head.className = "filter-menu-header filter-fold-head";
  head.setAttribute("aria-expanded", opened ? "true" : "false");
  const chev = document.createElement("span");
  chev.className = "filter-fold-chev";
  head.appendChild(chev);
  head.appendChild(document.createTextNode(sec.title));
  const count = document.createElement("span");
  count.className = "filter-fold-count";
  count.textContent = String(sec.rows.length);
  head.appendChild(count);
  const body = document.createElement("div");
  body.className = "filter-fold-body";
  body.hidden = !opened;
  sec.rows.forEach(r => body.appendChild(r));
  head.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = body.hidden;
    const menu = wrap.parentNode;
    if (menu) menu.querySelectorAll(".filter-fold").forEach(o => {
      o.classList.remove("open");
      o.querySelector(".filter-fold-body").hidden = true;
      o.querySelector(".filter-fold-head").setAttribute("aria-expanded", "false");
    });
    if (willOpen) {
      wrap.classList.add("open");
      body.hidden = false;
      head.setAttribute("aria-expanded", "true");
    }
    window.pertFilterSection = willOpen ? sec.key : null;
  });
  wrap.appendChild(head);
  wrap.appendChild(body);
  return wrap;
}

// Le filtre d'avancement se pilote par une LISTE DEROULANTE, et non par des lignes a
// pastille comme les groupes / responsables / couleurs (decision utilisateur du
// 29/07/2026). Ces trois dimensions-la sont des vocabulaires OUVERTS : leurs valeurs
// naissent du projet, on ne sait pas d'avance ce qu'on va y trouver, et la pastille
// sert justement a reconnaitre un groupe ou un lot importe d'un coup d'œil.
// L'avancement, lui, est un vocabulaire FERME de trois etats connus d'avance, sans
// code couleur a memoriser : la liste deroulante le dit mieux, et elle tient sur UNE
// ligne au lieu de quatre dans un menu qui defile deja.
// L'entree « Tous » n'est pas un etat : c'est l'absence de filtre d'avancement.
function buildProgressFilterSelect() {
  const row = document.createElement("div");
  row.className = "filter-select-row";
  const sel = document.createElement("select");
  sel.id = "filter-progress";
  // « Tous » (= pas de filtre), puis les trois etats, puis les REGROUPEMENTS en
  // queue de liste. L'ordre n'est pas anodin : les etats sont le vocabulaire de
  // reference, un regroupement n'est qu'un raccourci de lecture — le placer avant
  // laisserait croire a un quatrieme etat.
  [{ value: "", label: "Tous" }]
    .concat(PERT_PROGRESS_STATES.map(s => ({ value: s.value, label: s.label })))
    .concat(PERT_PROGRESS_FILTER_GROUPS.map(gp => ({
      value: gp.value, label: gp.label, hint: gp.hint })))
    .forEach(o => {
      const opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.label;
      if (o.hint) opt.title = o.hint;
      sel.appendChild(opt);
    });
  // Reflete le filtre courant : rouvrir le menu doit montrer ce qui est actif.
  sel.value = (window.pertFilter && window.pertFilter.type === "progress")
    ? window.pertFilter.value : "";
  sel.addEventListener("change", (e) => {
    const v = e.target.value;
    // Meme regle que les lignes du menu : poser un filtre d'une autre nature VIDE la
    // recherche, sinon une chaine reste affichee alors qu'elle ne filtre plus rien.
    pertClearFilterSearch();
    applyFilter(v ? { type: "progress", value: v } : null);
    updateFilterTrigger();
    closeFilterMenu();
  });
  row.appendChild(sel);
  return row;
}

// Nombre d'Activites dans le graphe (le filtre par avancement n'a de sens que s'il y
// en a au moins une).
function pertCountActivities() {
  const g = window.pertGraph;
  if (!g || !g._nodes) return 0;
  return g._nodes.filter(n => n.type === "pert/activity").length;
}

// Met à jour l'affichage du déclencheur (pastille + libellé du filtre courant).
function updateFilterTrigger() {
  const cur = document.getElementById("filter-current");
  if (!cur) return;
  cur.innerHTML = "";
  const f = window.pertFilter;
  if (!f) { cur.textContent = "🔎 Filtre : aucun"; return; }
  let color = null, label, icon = null;
  if (f.type === "group") { color = pertGroups()[f.value] || null; label = f.value; }
  else if (f.type === "responsible") { label = f.value; icon = "👤"; }
  else if (f.type === "macro") { label = f.value; icon = "🗂"; }
  else if (f.type === "text") { label = "« " + f.value + " »"; icon = "🔎"; }
  else if (f.type === "risk") {
    const rn = (window.pertRiskNodes ? pertRiskNodes() : [])
      .find(n => (n.properties.uid || "") === f.value);
    label = rn ? (rn.properties.label || "(sans nom)") : "risque supprimé";
    color = rn ? (rn.properties.color || null) : null;
  }
  else if (f.type === "lot" || f.type === "shared") {
    const info = pertCollabFilterInfo(f);
    label = info.label; color = info.color;
  }
  else if (f.type === "progress") {
    label = pertProgressFilterLabel(f.value);
    // Un REGROUPEMENT n'a pas de couleur propre : sa pastille porte les teintes des
    // etats couverts, en bandes (cf. pertProgressGroupSwatch).
    const gp = pertProgressFilterGroup(f.value);
    color = gp ? pertProgressGroupSwatch(gp) : pertProgressDef(f.value).color;
  }
  else { color = f.value; label = pertColorGroupLabel(f.value); }
  cur.appendChild(buildFilterSwatch(color, icon));
  const txt = document.createElement("span");
  txt.className = "filter-row-label";
  txt.textContent = label;
  cur.appendChild(txt);
}

// Active un filtre (ou null), redessine et informe l'utilisateur.
// silent : n'affiche pas de toast — utilise par la recherche, qui s'applique a chaque
// frappe (un toast par caractere serait insupportable).
function applyFilter(filter, silent) {
  window.pertFilter = filter;
  if (window.pertGraph) window.pertGraph.setDirtyCanvas(true, true);
  // Filtrer sur un risque, c'est demander « sur quoi pese-t-il ? ». La mise en
  // evidence repond dans le planning, le PANNEAU repond en chiffres : on selectionne
  // le bandeau et on ouvre son onglet Synthese, ou sont listees les taches couvertes
  // avec leurs dates, leur marge et leur cout. Le geste et sa reponse arrivent
  // ensemble, sans avoir a retrouver le bandeau a l'ecran.
  //   ⚠️ On passe par selectNode + showProperties, JAMAIS par pertFocusNode : celui-ci
  //   leve deliberement le filtre (cf. son commentaire), ce qui defairait a l'instant
  //   meme ce qu'on vient de poser.
  if (filter && filter.type === "risk" && window.pertRiskNodes) {
    const rn = pertRiskNodes().find(n => (n.properties.uid || "") === filter.value);
    if (rn && window.pertCanvas) {
      pertCanvas.selectNode(rn);
      showProperties(rn);
      pertSelectPanelTab("synthese");
    }
  }
  if (silent) return;
  if (!filter) { showToast("Filtre désactivé"); return; }
  let label;
  if (filter.type === "group") label = "groupe « " + filter.value + " »";
  else if (filter.type === "responsible") label = "responsable « " + filter.value + " »";
  else if (filter.type === "macro") label = "macro-tâche « " + filter.value + " »";
  else if (filter.type === "text") label = "recherche « " + filter.value + " »";
  else if (filter.type === "progress") label = "avancement « " + pertProgressFilterLabel(filter.value) + " »";
  else if (filter.type === "risk") {
    const rn = (window.pertRiskNodes ? pertRiskNodes() : [])
      .find(n => (n.properties.uid || "") === filter.value);
    label = "risque « " + (rn ? (rn.properties.label || "(sans nom)") : "?") + " » et ses tâches";
  }
  else if (filter.type === "lot" || filter.type === "shared") label = pertCollabFilterInfo(filter).label;
  else label = "couleur de « " + pertColorGroupLabel(filter.value) + " »";
  showToast("Filtre actif : " + label + " mis en évidence");
}
window.refreshFilterOptions = refreshFilterOptions;
window.updateFilterTrigger = updateFilterTrigger;

function buildTextarea(parent, labelText, value, onChange) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const ta = document.createElement("textarea");
  ta.rows = 5;
  ta.value = value || "";
  // pertHistoryMark coalesce la saisie (un seul cran d'undo par edition de zone)
  ta.addEventListener("input", e => { onChange(e.target.value); pertHistoryMark(); });
  label.appendChild(ta);
  parent.appendChild(label);
  return ta;
}

// Boutons − / + pour la taille de police du Label (nice-to-have visuel). Bornes
// LABEL_MIN_FONT..LABEL_MAX_FONT (nodes.js). Rafraichit taille + rendu et marque
// l'historique. updateSize refit la boite si elle est en taille auto, et ne fait
// rien si l'utilisateur l'a redimensionnee manuellement (manual_size).
// Options du menu de reorganisation (partagees par le bouton toolbar et le
// sous-menu du menu contextuel de fond). Deux modes, cf. pertRunReorg.
// Entrees du menu « Insérer ▾ ». Meme ordre que les types du modele de donnees :
// Activite, Jalon, Label, Risque.
function pertInsertMenuOptions() {
  return [
    { content: "▭ Activité", callback: () => pertInsertNode("pert/activity") },
    { content: "◈ Jalon",    callback: () => pertInsertNode("pert/milestone") },
    { content: "❏ Label",    callback: () => pertInsertNode("pert/label") },
    { content: "⚠ Risque",   callback: () => pertInsertNode("pert/risk") }
  ];
}
window.pertInsertMenuOptions = pertInsertMenuOptions;

// Insere un nœud au CENTRE de l'espace de travail visible (via addNodeAt, qui porte
// aussi les defauts de couleur/groupe des nouvelles taches).
//
// Un RISQUE nait couvrant TOUT le projet : debut a T0, fin sur le LF le plus tardif du
// planning (T0 si le planning est vide). C'est l'hypothese la plus large — donc la
// moins fausse — tant qu'on n'a pas dit sur quelles taches il pese ; les couvrir
// ensuite ne fait que RESSERRER la periode, jamais l'inverse. On le selectionne dans
// la foulee : il ne sert a rien tant qu'on ne lui a pas designe ses taches, et c'est
// le panneau qui porte le bouton permettant de le faire.
function pertInsertNode(type) {
  const n = window.pertAddNodeAt ? pertAddNodeAt(type) : null;
  if (!n) return null;
  // La selection est faite par addNodeAt (tout nœud cree l'est, v0.29.1) ; le risque
  // doit seulement recaler sa geometrie, puis le panneau est rafraichi en consequence.
  if (type === "pert/risk") {
    if (window.pertRiskSyncGeometry) pertRiskSyncGeometry(n);
    showProperties(n);
  }
  return n;
}

// v0.29.1 — Un nœud CREE par l'utilisateur (Inserer, clic droit, Dupliquer, collage d'un
// nœud seul) est selectionne et ouvert sur l'onglet Proprietes : on le cree pour le
// remplir, devoir recliquer dessus etait un geste perdu a chaque creation. Seulement la
// selection, pas le focus clavier dans un champ : Suppr doit continuer d'agir sur le nœud.
// selectNode() ne declenche pas onNodeSelected (reserve au clic) → showProperties a la main.
function pertSelectCreated(n) {
  if (!n || !window.pertCanvas) return;
  pertCanvas.selectNode(n);
  if (typeof pertSelectPanelTab === "function") pertSelectPanelTab("proprietes");
  showProperties(n);
}
window.pertSelectCreated = pertSelectCreated;
window.pertInsertNode = pertInsertNode;

// Execute une reorganisation puis marque l'historique et recadre la vue.
// mode "full" = pertAutoLayout (X∝ES + packing par couloirs) ; mode "time" =
// pertAutoLayoutTimeOnly (X∝ES pur, aucune modification des ordonnees).
// ⚠️ v0.31.2 (décision utilisateur du 19/11/2026) : le mode "full" n'est plus proposé
// nulle part dans l'interface — seul "time" est appelé. Le code de pertAutoLayout et ses
// tests (smoke-reorg, smoke-s5, smoke-s7…) sont CONSERVÉS : l'utilisateur reprendra
// peut-être le sujet, et un moteur non testé pourrirait en silence d'ici là. Pour le
// réactiver : rendre au bouton #btn-layout et au menu du fond une entrée « full ».
function pertRunReorg(mode) {
  if (mode === "time") {
    pertAutoLayoutTimeOnly();
    showToast("Nœuds replacés sur l'axe du temps (ordonnées conservées)");
  } else {
    pertAutoLayout();
    showToast("Nœuds réorganisés chronologiquement");
  }
  pertHistoryMark();   // les positions changent → cran d'historique
  pertZoomToFit();
}

function buildLabelFontStepper(parent, node) {
  const label = document.createElement("label");
  label.textContent = "Taille du texte";
  const row = document.createElement("div");
  row.className = "font-stepper";

  const value = document.createElement("span");
  value.className = "font-stepper-value";
  const render = () => { value.textContent = (node.properties.font_size || LABEL_DEFAULT_FONT) + " px"; };

  const step = delta => {
    const cur = node.properties.font_size || LABEL_DEFAULT_FONT;
    const next = Math.min(LABEL_MAX_FONT, Math.max(LABEL_MIN_FONT, cur + delta));
    if (next === cur) return;                 // deja a la borne
    node.properties.font_size = next;
    node.updateSize();
    node.setDirtyCanvas(true, true);
    render();
    pertHistoryMark();
  };

  const minus = document.createElement("button");
  minus.className = "font-stepper-btn"; minus.textContent = "−"; minus.title = "Diminuer la police";
  minus.addEventListener("click", () => step(-2));
  const plus = document.createElement("button");
  plus.className = "font-stepper-btn"; plus.textContent = "+"; plus.title = "Augmenter la police";
  plus.addEventListener("click", () => step(+2));

  render();
  row.appendChild(minus); row.appendChild(value); row.appendChild(plus);
  label.appendChild(row);
  parent.appendChild(label);
}

// Liste deroulante simple (label + <select>). options = [{value, label}]. Sert au
// type de Jalon (#17). Marque l'historique a chaque changement.
// Case a cocher « Texte en gras » pour le Label. Le gras change la largeur du texte
// → on rejoue updateSize (garde interne : sans effet si taille manuelle).
function buildLabelBoldToggle(parent, node) {
  const label = document.createElement("label");
  label.className = "panel-check";   // case + libelle EN LIGNE (cf. css/style.css)
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.checked = !!node.properties.bold;
  cb.addEventListener("change", () => {
    node.properties.bold = cb.checked;
    node.updateSize();
    node.setDirtyCanvas(true, true);
    pertHistoryMark();
  });
  label.appendChild(cb);
  label.appendChild(document.createTextNode(" Texte en gras"));
  parent.appendChild(label);
}

// Case a cocher generique (meme mise en forme en ligne que buildLabelBoldToggle).
// title = infobulle explicative, utile quand la case porte une regle de calcul.
function buildCheckbox(parent, labelText, checked, onChange, title) {
  const label = document.createElement("label");
  label.className = "panel-check";
  if (title) label.title = title;
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.checked = !!checked;
  cb.addEventListener("change", () => { onChange(cb.checked); pertHistoryMark(); });
  label.appendChild(cb);
  label.appendChild(document.createTextNode(" " + labelText));
  parent.appendChild(label);
  return cb;
}

// opts.title (optionnel) : infobulle posee sur le libelle du champ, pour expliquer
// ce que le reglage fait — et, le cas echeant, ce qu'il ne fait PAS.
function buildSelect(parent, labelText, value, options, onChange, opts) {
  const label = document.createElement("label");
  label.textContent = labelText;
  if (opts && opts.title) label.title = opts.title;
  const sel = document.createElement("select");
  options.forEach(o => {
    const opt = document.createElement("option");
    opt.value = o.value;
    opt.textContent = o.label;
    if (o.value === (value || "")) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener("change", e => { onChange(e.target.value); pertHistoryMark(); });
  label.appendChild(sel);
  parent.appendChild(label);
  return sel;
}

// ─── Charge d'une Activité : ETP ou heures (31/07/2026) ───────────────────────
//
// Une seule grandeur — la charge de travail — deux façons de l'exprimer (cf. le bloc
// « Mode de charge » de pert_engine.js) : en ETP (pilotage : « combien de monde ») ou
// en heures (phase Offre : le chiffrage se négocie en heures). Le sélecteur dit
// laquelle des deux est SAISIE ; les deux valeurs restent affichées CÔTE À CÔTE, la
// déduite en lecture seule, pour qu'on lise toujours les deux sans changer de mode.
//
// Trois propriétés à respecter si ce bloc évolue :
//  1. basculer de mode ne change PAS le coût — la valeur déduite est figée dans la
//     propriété cible au moment de la bascule (sinon on retrouverait un vieil ETP
//     resté dans `properties` et le coût sauterait sans qu'on ait rien saisi) ;
//  2. le champ déduit est rafraîchi par tout ce qui déplace la conversion : durée,
//     unité, heures/jour, heures/mois — d'où pertRefreshChargeFields, appelé aussi
//     depuis le champ Durée et depuis saveSettings ;
//  3. duree = 0 en mode heures : l'ETP n'existe pas (division par zéro), on affiche
//     « — » plutôt que 0 ; la charge, elle, reste connue et coûte.
let pertChargeRefresh = null;   // fonction de re-rendu du bloc actuellement affiché

// Arrondi d'affichage du champ déduit : la valeur exacte sert au calcul, mais
// « 133,333333 h » dans une case de saisie est illisible. Décimale à la FRANÇAISE —
// le champ est en lecture seule, sa valeur n'est jamais reparsée, et l'app écrit
// partout ailleurs « 32,6 k€ » ou « 1,5 » (dates, coûts, CSV).
function pertChargeRound(v, dec) {
  if (v === null || v === undefined || isNaN(v)) return "";
  return Math.round(v * Math.pow(10, dec)) / Math.pow(10, dec);
}

function pertChargeFmt(v, dec) {
  const r = pertChargeRound(v, dec);
  return r === "" ? "" : String(r).replace(".", ",");
}

function buildChargeField(parent, node) {
  const box = document.createElement("div");
  box.id = "charge-section";
  parent.appendChild(box);

  const render = () => {
    box.innerHTML = "";
    const mode = pertChargeMode(node);

    // L'ETP/la charge n'affectent PAS l'ordonnancement (pas de pertRecalc) : seul le
    // coût bouge, et la valeur déduite affichée à côté de la saisie.
    const applied = () => {
      node.setDirtyCanvas(true);
      fillSynthesis(node);
      render();
    };

    buildSelect(box, "Charge exprimée en", mode, PERT_CHARGE_MODES, v => {
      // Bascule à coût constant : on fige d'abord la valeur qui devient la saisie.
      if (v === "heures") {
        node.properties.charge_hours = pertActivityHours(node);
      } else {
        const etp = pertActivityEtp(node);
        if (etp !== null) node.properties.etp = etp;
      }
      node.properties.charge_mode = v === "heures" ? "heures" : "etp";
      applied();
    }, { title: "Choisit laquelle des deux valeurs est saisie ; l'autre en est déduite "
      + "via l'élongation et les paramètres de coût. La bascule ne change pas le coût." });

    const pair = document.createElement("div");
    pair.className = "charge-pair";
    box.appendChild(pair);

    const durH = pertActivityDurationHours(node);
    const derivedTitle = "Valeur déduite de la saisie voisine (élongation "
      + pertChargeFmt(durH, 1) + " h pour 1 ETP, cf. Paramètres → Coûts).";

    // Libellés courts (~14 caractères tiennent dans une colonne de panneau) : la nature
    // exacte des deux grandeurs est déjà dite par le sélecteur juste au-dessus.
    if (mode === "heures") {
      // Champ de SAISIE : valeur brute (point décimal). Un <input type="number">
      // rejette silencieusement une valeur à virgule — le champ s'afficherait vide.
      buildField(pair, "Heures", "number",
        pertChargeRound(pertActivityHours(node), 2), v => {
          node.properties.charge_hours = parseFloat(v) || 0;
          node.setDirtyCanvas(true);
          fillSynthesis(node);
          pertChargeUpdateDerived(node);   // sans re-rendu : ne pas casser la frappe
        }, { min: 0, step: 1 });
      const ro = buildField(pair, "ETP (déduit)", "text",
        durH > 0 ? pertChargeFmt(pertActivityEtp(node), 2) : "—", () => {});
      ro.readOnly = true;
      ro.className = "field-derived";
      ro.title = durH > 0 ? derivedTitle
        : "Durée nulle : aucun ETP ne correspond à cette charge (la charge, elle, compte).";
    } else {
      buildField(pair, "ETP", "number", node.properties.etp, v => {
        node.properties.etp = parseFloat(v) || 0;
        node.setDirtyCanvas(true);
        fillSynthesis(node);
        pertChargeUpdateDerived(node);
      }, { min: 0, step: 0.1 });
      const ro = buildField(pair, "Heures (déduit)", "text",
        pertChargeFmt(pertActivityHours(node), 1), () => {});
      ro.readOnly = true;
      ro.className = "field-derived";
      ro.title = derivedTitle;
    }
  };

  pertChargeRefresh = render;
  render();
}

// Met à jour la SEULE valeur déduite, sans reconstruire le bloc : appelé à la frappe
// dans le champ de saisie, où un re-rendu ferait perdre le focus au caractère suivant.
function pertChargeUpdateDerived(node) {
  const box = document.getElementById("charge-section");
  if (!box) return;
  const ro = box.querySelector("input.field-derived");
  if (!ro) return;
  if (pertChargeMode(node) === "heures") {
    const durH = pertActivityDurationHours(node);
    ro.value = durH > 0 ? pertChargeFmt(pertActivityEtp(node), 2) : "—";
  } else {
    ro.value = pertChargeFmt(pertActivityHours(node), 1);
  }
}

// Reconstruit le bloc charge du nœud affiché — après un changement de durée, d'unité
// ou de paramètres de coût : la conversion ETP ↔ heures n'est plus la même.
function pertRefreshChargeFields(node) {
  if (!node || node.type !== "pert/activity") return;
  if (!document.getElementById("charge-section")) return;
  if (pertChargeRefresh) pertChargeRefresh();
}

// Champ « Date-cible » d'un Jalon : sélecteur de MODE + saisie correspondante.
// Deux modes (cf. le bloc « Date-cible » de pert_engine.js) : date calendaire, ou
// T0 + X unités — X négatif accepté (cible antérieure à T0, cas de l'anticipation).
// En stratégie globale on cale d'abord les jalons en T0+X, les dates calendaires
// n'arrivent que dans un second temps : les deux saisies COHABITENT dans properties,
// basculer de mode ne détruit pas l'autre valeur.
// Le bloc se reconstruit lui-même au changement de mode (le champ change de nature),
// sans reconstruire tout le panneau — la saisie en cours n'est pas interrompue.
function buildMilestoneDueField(parent, node) {
  const box = document.createElement("div");
  parent.appendChild(box);

  const render = () => {
    box.innerHTML = "";
    const mode = pertMilestoneDueMode(node);   // v0.29.1 : T0+X par defaut

    // Répercussion d'une saisie : la ligne « Cible » du nœud change de texte (donc de
    // largeur) et la cible participe au calcul (LF des jalons, ES d'un jalon entrant).
    const applied = () => {
      node.updateSize();
      node.setDirtyCanvas(true, true);
      pertRecalc();
      fillSynthesis(node);
    };

    buildSelect(box, "Date-cible (à tenir)", mode, [
      { value: "date", label: "Date calendaire" },
      { value: "offset", label: "T0 + X (stratégie globale)" },
    ], v => {
      node.properties.due_mode = v;
      render();     // le champ de saisie change de nature
      applied();
    });

    if (mode === "offset") {
      const unit = (window.pertMeta && window.pertMeta.unit) || "j";
      const cur = node.properties.due_offset;
      // Ligne de rappel : la date calendaire à laquelle l'offset saisi correspond avec
      // le T0 courant. Mise à jour à la frappe, sans reconstruire le champ.
      const row = document.createElement("div");
      row.className = "readonly-row";
      const kEl = document.createElement("span");
      kEl.className = "ro-label";
      kEl.textContent = "Soit le";
      const vEl = document.createElement("span");
      vEl.className = "ro-value";
      const refreshResolved = () => {
        const d = pertOffsetToDate(pertMilestoneDueOffset(node));
        vEl.textContent = d ? pertFormatDate(d) : "— (T0 non défini)";
      };

      buildField(box, "Décalage T0 + X (" + unit + ", négatif = avant T0)", "number",
        (cur === null || cur === undefined) ? "" : cur, v => {
          const n = parseFloat(v);
          node.properties.due_offset = (v === "" || isNaN(n)) ? null : n;
          // Mode rendu explicite des la premiere saisie : sans cela, un jalon neuf
          // (due_mode "") qui recevrait plus tard une date changerait de mode en silence.
          node.properties.due_mode = "offset";
          applied();
          refreshResolved();
        }, { step: 0.5 });

      row.appendChild(kEl); row.appendChild(vEl);
      box.appendChild(row);
      refreshResolved();
    } else {
      buildField(box, "Date", "date", node.properties.due_date, v => {
        node.properties.due_date = v;
        applied();
      });
    }
  };

  render();
}

function buildReadonly(parent, labelText, value, cls) {
  const row = document.createElement("div");
  row.className = "readonly-row" + (cls ? " " + cls : "");
  row.innerHTML = `<span class="ro-label">${labelText}</span><span class="ro-value">${value !== null && value !== undefined ? value : "—"}</span>`;
  parent.appendChild(row);
}

// Conteneur dédié aux valeurs calculées (rafraîchi sans reconstruire les champs)
function buildCalcSection(parent, node) {
  const sec = document.createElement("div");
  sec.id = "calc-section";
  parent.appendChild(sec);
  fillCalcSection(node);
}

// Offset PERT → date calendaire lisible ; a defaut de T0, l'offset lui-meme (« +3 sem »).
// Partage par la section calculs et par les listes de predecesseurs/successeurs, pour
// que la meme grandeur ne s'ecrive pas de deux facons dans le meme onglet.
function pertOffsetLabel(off) {
  const unit = (window.pertMeta && window.pertMeta.unit) || "j";
  const d = pertOffsetToDate(off);
  return d ? pertFormatDate(d)
           : (off !== null && off !== undefined ? "+" + off + " " + unit : "—");
}

// (Re)remplit la section calculs pour le nœud donné — sans toucher aux champs éditables
// Nœud sans valeurs calculées (v0.34). Le message d'avant (« cycle ou T0 absent ? »)
// orientait mal : un T0 absent n'empêche PAS le calcul (les offsets se calculent, seules
// les dates manquent). Les deux causes réelles sont une boucle et une erreur de calcul ;
// on dit laquelle, et on mène à la fenêtre qui la désigne.
function pertUncomputedNotice(sec) {
  const p = document.createElement("p");
  p.className = "prop-empty prop-uncomputed";
  const status = document.getElementById("status-pert");
  const why = window.pertRecalcError ? "erreur pendant le calcul"
    : (status && status.classList.contains("pert-error") ? "le planning contient une boucle"
    : "calcul impossible");
  p.textContent = "Non calculé : " + why + ".";
  const b = document.createElement("button");
  b.type = "button";
  b.className = "verify-open";
  b.textContent = "🩺 Vérifier le planning";
  b.addEventListener("click", () => { if (window.pertOpenVerifyDialog) pertOpenVerifyDialog(); });
  p.appendChild(b);
  sec.appendChild(p);
}

function fillCalcSection(node) {
  const sec = document.getElementById("calc-section");
  if (!sec || !node) return;
  sec.innerHTML = "";

  const unit = (window.pertMeta && window.pertMeta.unit) || "j";
  const asDate = pertOffsetLabel;

  if (node.type === "pert/activity") {
    if (node.es === null) {
      pertUncomputedNotice(sec);
      return;
    }
    const title = document.createElement("div");
    title.className = "calc-title";
    title.textContent = node.is_critical ? "⛔ Chemin critique" : "Valeurs calculées";
    sec.appendChild(title);
    buildReadonly(sec, "Début t.tôt (ES)", asDate(node.es));
    buildReadonly(sec, "Fin t.tôt (EF)", asDate(node.ef));
    buildReadonly(sec, "Début t.tard (LS)", asDate(node.ls));
    buildReadonly(sec, "Fin t.tard (LF)", asDate(node.lf));
    buildReadonly(sec, "Marge", pertFormatSlack(node.slack) + " " + unit,
      node.is_critical ? "ro-critical" : "");
    // Estimation de cout (S8.5) — non modifiable, derive de duree × ETP × taux.
    buildReadonly(sec, "Coût estimé", pertFormatCost(pertActivityCost(node)));
    // Anticipation : part de la tache situee AVANT T0 (au prorata de sa duree) et
    // cout correspondant — la depense que l'entreprise engage avant le lancement
    // contractuel. Ligne affichee seulement quand il y a effectivement anticipation.
    const share = pertAnticipatedShare(node);
    if (share > 0) {
      // Portion de duree a gauche de T0 : de l'ES (negatif) jusqu'a T0, bornee par la
      // fin de la tache quand celle-ci s'acheve elle aussi avant T0.
      const before = Math.round((Math.min(node.ef, 0) - node.es) * 100) / 100;
      buildReadonly(sec, "Avant T0", before + " " + unit
        + " (" + Math.round(share * 100) + " % de la tâche)");
      buildReadonly(sec, "Coût anticipé", pertFormatCost(pertAnticipatedCost(node)));
    }

  } else if (node.type === "pert/milestone") {
    if (node.ef === null) {
      pertUncomputedNotice(sec);
      return;
    }
    const title = document.createElement("div");
    title.className = "calc-title";
    title.textContent = node.is_critical ? "⛔ Chemin critique" : "Valeurs calculées";
    sec.appendChild(title);
    buildReadonly(sec, "Atteint t.tôt (EF)", asDate(node.ef));
    buildReadonly(sec, "Au plus tard (LF)", asDate(node.lf));
    buildReadonly(sec, "Marge", pertFormatSlack(node.slack) + " " + unit,
      node.is_critical ? "ro-critical" : "");
    if (node.target_missed) {
      buildReadonly(sec, "Cible", "⛔ non tenue", "ro-critical");
    } else if (pertMilestoneHasDue(node)) {
      // Le libelle rappelle la cible telle qu'elle a ete SAISIE (date ou T0+X).
      buildReadonly(sec, "Cible", "✓ tenue (" + pertMilestoneDueLabel(node) + ")");
    }
  }
}

// ─── Prédécesseurs / successeurs (onglet Synthèse) ──────────────────────────────
//
// Sur un planning dense, retrouver « qui vient avant / après » a l'œil oblige a suivre
// des liens qui se croisent. Le panneau repond a la question par ecrit, et chaque
// voisin est CLIQUABLE : le clic le selectionne et centre la vue dessus, ce qui permet
// de remonter ou de descendre une chaine de dependances de proche en proche.

// ─── Panneau d'un Risque ────────────────────────────────────────────────────────
//
// Trois attributs seulement (decision utilisateur du 03/09/2026) : libelle, debut,
// fin. Mais la FIN ne se saisit pas — elle est deduite des taches couvertes (cf.
// src/risks.js) ; on l'affiche donc en lecture seule, avec ce qui la produit. Offrir
// un champ de saisie pour une valeur calculee est le plus sur moyen de la voir
// diverger du planning au premier replanning.
function buildRiskFields(content, node) {
  buildField(content, "Libellé", "text", node.properties.label, v => {
    node.properties.label = v;
    node.setDirtyCanvas(true, true);
    // Le libelle du risque sert d'entree dans le menu de filtre : le renommer doit
    // s'y voir sans rouvrir l'application.
    refreshFilterOptions();
    updateFilterTrigger();
  });

  const b = pertRiskBounds(node);
  const t0 = (window.pertMeta || {}).t0;
  if (t0) {
    // Saisie en DATE calendaire, bornee par les attributs min/max du champ natif :
    // le selecteur de date grise lui-meme ce qui est hors plage, ce qui explique la
    // contrainte mieux qu'un message d'erreur apres coup. La valeur reste stockee en
    // OFFSET (cf. src/risks.js) — rejouer le planning avec un autre T0 ne doit pas
    // decaler les risques de travers.
    const dMin = pertOffsetToDate(b.lo), dMax = pertOffsetToDate(b.hi);
    // ⚠️ pertIsoLocal et NON toISOString : celui-ci convertit en UTC et afficherait
    // la veille pour tout fuseau a l'est de Greenwich (bug constate a la relecture
    // des captures : T0 au 05/01 s'affichait « 04/01 »).
    const toIso = pertIsoLocal;
    const input = buildField(content, "Début (exposition)", "date",
      toIso(pertOffsetToDate(pertRiskStart(node))), v => {
        const off = pertDateToOffset(v);
        if (off === null) return;
        const bb = pertRiskBounds(node);
        const clamped = Math.max(bb.lo, Math.min(bb.hi, off));
        node.properties.start_offset = clamped;
        pertRiskSyncGeometry(node);
        node.setDirtyCanvas(true, true);
        fillSynthesis(node);
      }, { min: toIso(dMin), max: toIso(dMax) });
    // Le bornage s'applique a la VALEUR STOCKEE ; le champ, lui, continue d'afficher
    // ce qui est en train d'etre tape (le reecrire a chaque frappe rendrait la saisie
    // impraticable — un champ date emet un evenement par segment). On le remet donc
    // en accord avec la verite a la VALIDATION seulement.
    input.addEventListener("change", () => {
      const d = pertOffsetToDate(pertRiskStart(node));
      const iso = toIso(d);
      if (iso && input.value !== iso) {
        input.value = iso;
        showToast("Début ramené au plus tard possible : « " + (node.properties.label || "ce risque")
          + " » doit couvrir la première tâche qu'il porte");
      }
    });
  } else {
    // Sans T0, aucune date calendaire n'existe : on saisit l'offset brut plutot que
    // d'afficher un champ date inerte. Meme parti pris que le suivi, qui dit
    // franchement qu'il lui manque l'origine des temps.
    const u = (window.pertMeta && window.pertMeta.unit) || "j";
    buildField(content, "Début (T0 + n " + u + ")", "number", pertRiskStart(node), v => {
      const off = parseFloat(v);
      if (isNaN(off)) return;
      const bb = pertRiskBounds(node);
      node.properties.start_offset = Math.max(bb.lo, Math.min(bb.hi, off));
      pertRiskSyncGeometry(node);
      node.setDirtyCanvas(true, true);
      fillSynthesis(node);
    }, { step: 1 });
    const note = document.createElement("p");
    note.className = "prop-hint";
    note.textContent = "Définissez T0 (Paramètres) pour saisir une date calendaire.";
    content.appendChild(note);
  }

  // Fin : LECTURE SEULE, et on dit d'ou elle vient. C'est le point de la
  // fonctionnalite le plus facile a mal comprendre.
  const fin = document.createElement("p");
  fin.className = "prop-hint";
  const nb = (node.properties.covers || []).length;
  fin.textContent = "Fin (déduite) : " + pertOffsetLabel(pertRiskEnd(node))
    + (nb ? " — fin au plus tard de la dernière des " + nb + " tâche(s) couverte(s)."
          : " — fin du projet, tant qu'aucune tâche n'est couverte.");
  content.appendChild(fin);

  buildField(content, "Couleur", "color", node.properties.color, v => {
    node.properties.color = v;
    node.setDirtyCanvas(true, true);
    refreshFilterOptions();
    updateFilterTrigger();
  });

  const btn = document.createElement("button");
  btn.className = "panel-action";
  btn.textContent = nb ? "⚠ Couvrir des tâches… (" + nb + " couverte" + (nb > 1 ? "s" : "") + ")"
                       : "⚠ Couvrir des tâches…";
  btn.title = "Désigner par une recherche les tâches sur lesquelles ce risque pèse "
            + "— la vue ne bouge pas et aucun nœud n'est déplacé";
  btn.addEventListener("click", () => pertOpenRiskLink(node));
  content.appendChild(btn);
}

// Sous-menu contextuel d'une Activite : les risques du planning, coches ou non selon
// qu'ils couvrent la tache. Repond a « celle-ci, elle est couverte ? » sans ouvrir
// chaque risque a tour de role. Marques « ■ / □ » plutot qu'un glyphe de coche : ce
// sont des formes geometriques de base, disponibles partout, et le menu est du DOM.
function pertRiskCoverMenuOptions(node) {
  return pertRiskNodes().map(r => {
    const couvre = (r.properties.covers || []).indexOf(node.properties.uid) !== -1;
    return {
      content: (couvre ? "■ " : "□ ") + (r.properties.label || "(sans nom)"),
      callback: () => {
        pertRiskToggleCover(r, node);
        showProperties(node);
      }
    };
  });
}

// Construit l'onglet Synthèse : valeurs calculees, puis voisinage dans le graphe.
function buildSynthesisTab(parent, node) {
  if (node.type === "pert/risk") {
    // Le risque a sa propre synthese : sa periode, et surtout les taches sur
    // lesquelles il pese (cf. src/risks.js). Ni voisinage ni ES/EF — il n'entre dans
    // aucun calcul, en afficher les colonnes laisserait croire le contraire.
    if (window.pertRiskFillSynthesis) pertRiskFillSynthesis(parent, node);
    return;
  }
  if (node.type === "pert/label") {
    // Un Label ne porte ni dependances ni dates : le dire explicitement vaut mieux
    // qu'un onglet vide, qui laisserait croire a un bug.
    parent.innerHTML = '<p class="prop-empty">Un Label est une note libre :<br>'
      + 'ni dépendances, ni dates calculées.</p>';
    return;
  }
  buildCalcSection(parent, node);
  // v0.30 Jalon partage : proprietaire, engagement, prevision, ecart et CHAINE
  // DETERMINANTE (ce qui fixe sa date) — avant le voisinage, c'est ce qu'une revue lit.
  if (window.pertSharedFillSynthesis) pertSharedFillSynthesis(parent, node);
  const links = document.createElement("div");
  links.id = "links-section";
  parent.appendChild(links);
  fillLinksSection(node);
}

// (Re)remplit les deux listes de voisins du nœud donné.
function fillLinksSection(node) {
  const sec = document.getElementById("links-section");
  if (!sec || !node) return;
  sec.innerHTML = "";
  const graph = window.pertGraph;
  if (!graph) return;

  // On reutilise l'adjacence du moteur : meme source de verite que le calcul PERT
  // (doublons de liens ecartes, Labels exclus), donc aucun risque de divergence entre
  // ce que le panneau annonce et ce que le calcul a effectivement pris en compte.
  const { preds, succs } = pertBuildAdjacency(graph);
  const byId = {};
  graph._nodes.forEach(n => { byId[n.id] = n; });

  // Predecesseur : ce qui compte est QUAND il libere la suite → sa fin au plus tot.
  // Successeur : quand il peut demarrer → son debut au plus tot (un Jalon n'a pas de
  // debut propre, on montre alors la date a laquelle il est atteint).
  const dateOf = (n, role) => role === "pred"
    ? n.ef
    : (n.type === "pert/activity" ? n.es : n.ef);

  const buildList = (titleText, ids, role, emptyText) => {
    const title = document.createElement("div");
    title.className = "calc-title";
    title.textContent = titleText;
    sec.appendChild(title);

    const list = (ids || []).map(id => byId[id]).filter(Boolean);
    if (!list.length) {
      const p = document.createElement("p");
      p.className = "link-none";
      p.textContent = emptyText;
      sec.appendChild(p);
      return;
    }
    // Tri chronologique : c'est l'ordre dans lequel l'utilisateur lit son planning.
    list.sort((a, b) => {
      const da = dateOf(a, role), db = dateOf(b, role);
      if (da !== db) return (da === null ? Infinity : da) - (db === null ? Infinity : db);
      return String(a.properties.label || "").localeCompare(String(b.properties.label || ""), "fr");
    });

    list.forEach(n => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "link-row" + (n.is_critical ? " lk-critical" : "");
      row.title = "Aller à ce nœud";

      const glyph = document.createElement("span");
      glyph.className = "lk-glyph";
      glyph.textContent = n.type === "pert/milestone" ? "◈" : "▭";
      const name = document.createElement("span");
      name.className = "lk-name";
      name.textContent = n.properties.label || "(sans nom)";
      const date = document.createElement("span");
      date.className = "lk-date";
      date.textContent = pertOffsetLabel(dateOf(n, role));

      row.appendChild(glyph);
      row.appendChild(name);
      row.appendChild(date);
      row.addEventListener("click", () => pertFocusNode(n));
      sec.appendChild(row);
    });
  };

  // Point d'entree n°2 vers la fenetre « Relier a… » (le n°1 est le menu contextuel) :
  // c'est ici qu'on LIT le voisinage d'un nœud, donc ici qu'on constate ce qui lui
  // manque. Reserve aux nœuds reliables — un Label n'a pas de voisins.
  if (node.type === "pert/activity" || node.type === "pert/milestone") {
    const add = document.createElement("button");
    add.type = "button";
    add.className = "ls-panel-btn";
    add.textContent = "🔗 Relier à un autre nœud…";
    add.title = "Chercher un nœud par nom, groupe ou responsable et créer le lien";
    add.addEventListener("click", () => pertOpenLinkSearch(node));
    sec.appendChild(add);
  }

  buildList("↢ Prédécesseurs", preds[node.id], "pred",
    "Aucun — ce nœud démarre une chaîne.");
  buildList("↣ Successeurs", succs[node.id], "succ",
    "Aucun — ce nœud termine une chaîne.");
}

// Selectionne un nœud et centre la vue dessus, sans changer le zoom : on saute d'un
// voisin a l'autre en gardant l'echelle de lecture choisie par l'utilisateur.
function pertFocusNode(node) {
  const canvas = window.pertCanvas;
  if (!canvas || !node) return;
  // Correctif (bug v0.20) : ALLER a un nœud RETIRE le filtre en cours. Sans cela, on
  // demandait a l'outil de montrer un nœud precis et il le centrait... sous le voile
  // d'estompage, ou carrement invisible parmi des nœuds tous estompes. Le cas le plus
  // deroutant venait de la synthese : filtrer, ouvrir la fenetre, cliquer un lien —
  // et se retrouver devant un planning eteint. Poser un filtre et demander un nœud
  // sont deux intentions contraires ; la derniere exprimee gagne.
  //   ⚠️ Ne PAS toucher aux chemins qui posent DELIBEREMENT un filtre (bouton 🔎 de
  //   l'analyse, « Voir dans le planning » du suivi) : eux ne mènent pas a un nœud.
  if (window.pertFilter) {
    const nom = (node.properties && (node.properties.label || node.properties.text)) || "ce nœud";
    if (typeof pertClearFilterSearch === "function") pertClearFilterSearch();
    applyFilter(null, true);        // silencieux : le toast ci-dessous dit la CAUSE
    updateFilterTrigger();
    if (typeof showToast === "function") {
      showToast("Filtre désactivé pour vous mener à « " + nom + " »");
    }
  }
  canvas.selectNode(node);          // selection unique (remplace la precedente)
  const el = canvas.canvas;
  const ds = canvas.ds;
  if (el && ds) {
    const cx = node.pos[0] + (node.size ? node.size[0] / 2 : 0);
    const cy = node.pos[1] + (node.size ? node.size[1] / 2 : 0);
    ds.offset[0] = (el.width / 2) / ds.scale - cx;
    ds.offset[1] = (el.height / 2) / ds.scale - cy;
    canvas.setDirty(true, true);
  }
  // selectNode() ne declenche pas onNodeSelected (reserve au clic) : on rafraichit
  // le panneau nous-memes, sinon il resterait sur le nœud precedent.
  showProperties(node);
}

// Rafraichit l'ONGLET Synthèse dans son ensemble. A appeler apres tout changement qui
// deplace les dates : modifier une duree ne change pas que les valeurs du nœud courant,
// cela decale aussi celles de ses successeurs, affichees dans la liste.
function fillSynthesis(node) {
  fillCalcSection(node);
  fillLinksSection(node);
}

// ─── À propos (auteur, licence, version) ────────────────────────────────────────
//
// La date de génération du bundle et le tag de la branche main sont injectés par
// scripts/build-bundle.js dans `window.PERTFLOW_BUILD` au moment du build. En mode
// développement (sources non bundlées), cet objet est absent → on l'indique.
function openAbout() {
  const c = document.getElementById("about-content");
  if (!c) return;
  c.innerHTML = "";
  const b = window.PERTFLOW_BUILD || {};
  buildReadonly(c, "Auteur", "© Stéphane Guichard");
  buildReadonly(c, "Licence", "MIT");
  buildReadonly(c, "Version (tag main)", b.tag || "développement (non bundlée)");
  // Date seule : les bundles generes avant la v0.18.1 portent « JJ/MM/AAAA HH:MM », on
  // coupe donc l'heure a l'affichage plutot que de laisser deux formats coexister selon
  // l'anciennete du bundle qu'on a sous la main.
  buildReadonly(c, "Bundle généré le", b.date ? String(b.date).split(" ")[0] : "—");
  document.getElementById("about-dialog").style.display = "flex";
}

// ─── Paramètres ───────────────────────────────────────────────────────────────

// Onglet des Parametres actuellement affiche. Memorise d'une ouverture a l'autre :
// regler l'intensite de la trame se fait par essais successifs (ouvrir → regler →
// valider → regarder), et repartir de « Projet » a chaque fois serait une corvee.
let pertSettingsTab = "projet";

// Affiche un onglet et son panneau ; les autres sont masques, pas retires du DOM.
function pertSelectSettingsTab(name) {
  const tabs = document.querySelectorAll("#settings-tabs .settings-tab");
  const panels = document.querySelectorAll("#settings-box .settings-panel");
  if (!tabs.length) return;
  // Onglet inconnu (montage HTML modifie) → on retombe sur le premier plutot que
  // d'afficher un dialogue vide.
  let known = false;
  tabs.forEach(t => { if (t.dataset.tab === name) known = true; });
  if (!known) name = tabs[0].dataset.tab;
  pertSettingsTab = name;
  tabs.forEach(t => {
    const on = t.dataset.tab === name;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  panels.forEach(p => p.classList.toggle("active", p.dataset.panel === name));
}

// Vignette d'apercu de la trame, redessinee a chaque mouvement du curseur.
//
// Pourquoi une vignette plutot qu'un apercu en direct sur le planning : le dialogue
// des Parametres couvre le canvas d'un voile noir a 65 %, sous lequel la trame serait
// vue bien plus sombre qu'elle ne l'est reellement — l'utilisateur reglerait donc
// systematiquement trop fort. La vignette utilise le MEME fond que le canvas (#1e1e3a)
// et les MEMES constantes d'alpha que le rendu (pertTgAlpha), a la seule difference
// des largeurs, fixes ici.
function pertRefreshTimeGridPreview() {
  const cv = document.getElementById("settings-timegrid-preview");
  const slider = document.getElementById("settings-timegrid-intensity");
  const out = document.getElementById("settings-timegrid-val");
  if (!cv || !slider) return;

  const pct = parseFloat(slider.value);
  if (out) out.textContent = (isNaN(pct) ? 100 : pct) + " %";

  const ctx = cv.getContext("2d");
  const w = cv.width, h = cv.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#1e1e3a";
  ctx.fillRect(0, 0, w, h);

  // Case decochee : on montre le fond nu, pour que la vignette ne promette pas une
  // trame qui ne sera pas dessinee.
  const active = document.getElementById("settings-timegrid");
  if (active && !active.checked) {
    ctx.fillStyle = "rgba(200, 215, 240, 0.30)";
    ctx.font = "italic 11px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("trame désactivée", w / 2, h / 2);
    return;
  }

  // On force l'intensite le temps du dessin : pertTgAlpha lit meta, et l'utilisateur
  // n'a pas encore valide. Restauration systematique dans le finally.
  const memo = window.pertMeta ? window.pertMeta.time_grid_intensity : undefined;
  try {
    if (window.pertMeta) window.pertMeta.time_grid_intensity = (isNaN(pct) ? 100 : pct) / 100;
    const alphaBand = window.pertTgAlpha ? pertTgAlpha(PERT_TG_BAND_ALPHA, 0.20) : PERT_TG_BAND_ALPHA;
    const alphaLine = window.pertTgAlpha ? pertTgAlpha(PERT_TG_LINE_ALPHA, 0.35) : PERT_TG_LINE_ALPHA;
    const alphaText = window.pertTgAlpha ? pertTgAlpha(PERT_TG_TEXT_ALPHA, 0.95) : PERT_TG_TEXT_ALPHA;

    // Deux bandes alternees (une pleine, une vide) + trois subdivisions par bande.
    const bandW = w / 2;
    ctx.fillStyle = "rgba(126, 184, 247, " + alphaBand + ")";
    ctx.fillRect(bandW, 0, bandW, h);

    ctx.strokeStyle = "rgba(126, 184, 247, " + alphaLine + ")";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 8; i++) {
      const x = Math.round(i * (w / 8)) + 0.5;
      ctx.moveTo(x, 0); ctx.lineTo(x, h);
    }
    ctx.stroke();

    ctx.fillStyle = "rgba(170, 210, 250, " + alphaText + ")";
    ctx.font = "11px Arial";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("2026", 5, 4);
    ctx.fillText("2027", bandW + 5, 4);
  } finally {
    if (window.pertMeta) window.pertMeta.time_grid_intensity = memo;
  }
}

// Remplit le selecteur « Groupe par defaut » avec les groupes CONNUS a l'instant de
// l'ouverture (registre + groupes portes par des taches), et selectionne celui de
// meta. Aucun groupe defini → une seule option desactivee, et le mode « libre » est
// impose : proposer un rattachement sans cible n'aurait aucun sens.
function pertFillNewTaskGroupSelect() {
  const sel = document.getElementById("settings-newtask-group");
  const modeSel = document.getElementById("settings-newtask-mode");
  if (!sel || !modeSel) return;
  const names = collectGroupNames();
  sel.innerHTML = "";
  if (!names.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "(aucun groupe défini)";
    sel.appendChild(opt);
    sel.disabled = true;
    modeSel.value = "libre";
    // On desactive aussi l'option « groupe » : un choix impossible ne doit pas etre
    // offert (il retomberait silencieusement sur « libre » a la validation).
    Array.from(modeSel.options).forEach(o => { if (o.value === "groupe") o.disabled = true; });
    return;
  }
  sel.disabled = false;
  Array.from(modeSel.options).forEach(o => { o.disabled = false; });
  names.forEach(n => {
    const opt = document.createElement("option");
    opt.value = n;
    opt.textContent = n;
    sel.appendChild(opt);
  });
  const wanted = (window.pertMeta.new_task_group || "").trim();
  sel.value = names.indexOf(wanted) !== -1 ? wanted : names[0];
}

// Affiche/masque la ligne « Groupe par defaut » selon le mode, et met la pastille a
// la couleur du groupe selectionne (pastille vide si le groupe n'est pas encore au
// registre : sa teinte ne sera fixee qu'a la premiere tache creee).
function pertRefreshNewTaskRow() {
  const modeSel = document.getElementById("settings-newtask-mode");
  const row = document.getElementById("settings-newtask-group-row");
  const sel = document.getElementById("settings-newtask-group");
  const swatch = document.getElementById("settings-newtask-swatch");
  if (!modeSel || !row || !sel) return;
  const isGroup = modeSel.value === "groupe";
  row.style.display = isGroup ? "" : "none";
  if (swatch) {
    const c = isGroup ? (pertGroups()[sel.value] || "") : "";
    swatch.style.background = c || "transparent";
    swatch.title = c ? "Couleur du groupe " + sel.value : "Couleur non encore fixée";
  }
}

function openSettings() {
  // Le curseur d'intensite est un reglage qu'on ajuste par essais successifs : on
  // revient donc sur l'onglet ouvert la fois precedente plutot que de repartir de
  // « Projet » a chaque ouverture.
  pertSelectSettingsTab(pertSettingsTab);
  document.getElementById("settings-title").value = window.pertMeta.title || "";
  document.getElementById("settings-t0").value = window.pertMeta.t0 || "";
  document.getElementById("settings-unit").value = window.pertMeta.unit || "j";
  document.getElementById("settings-hgap").value =
    window.pertMeta.layout_gap != null ? window.pertMeta.layout_gap : 30;
  // S10 style des liens (defaut "courbe" : comportement historique)
  document.getElementById("settings-linkmode").value = window.pertMeta.link_mode || "courbe";
  // #18 case cochee par defaut (proportionnalite active sauf desactivation explicite)
  document.getElementById("settings-propwidth").checked =
    window.pertMeta.prop_width !== false;
  // Sauvegarde automatique (activee par defaut : cochee sauf desactivation explicite)
  document.getElementById("settings-autosave").checked =
    window.pertMeta.autosave !== false;
  // Couleur/groupe des nouvelles taches. La liste des groupes est reconstruite a
  // CHAQUE ouverture : elle bouge au fil du projet (imports, saisies dans le panneau).
  document.getElementById("settings-newtask-mode").value =
    window.pertMeta.new_task_mode === "groupe" ? "groupe" : "libre";
  pertFillNewTaskGroupSelect();
  pertRefreshNewTaskRow();
  // Trame temporelle : decochee par defaut (aide de lecture optionnelle)
  document.getElementById("settings-timegrid").checked = !!window.pertMeta.time_grid;
  // Intensite : stockee en facteur (1 = reference), presentee en pourcentage.
  const intens = window.pertMeta.time_grid_intensity;
  document.getElementById("settings-timegrid-intensity").value =
    Math.round(((typeof intens === "number" && isFinite(intens)) ? intens : 1) * 100);
  pertRefreshTimeGridPreview();
  // S8.5 parametres d'estimation de cout
  document.getElementById("settings-hpm").value =
    window.pertMeta.hours_per_month != null ? window.pertMeta.hours_per_month : 135;
  document.getElementById("settings-hpd").value =
    window.pertMeta.hours_per_day != null ? window.pertMeta.hours_per_day : 8;
  document.getElementById("settings-rate").value =
    window.pertMeta.hourly_rate != null ? window.pertMeta.hourly_rate : 136;
  // v0.29 seuils de l'analyse des livrables (marge : valeur de l'unite affichee)
  pertFillDelivSettings(window.pertMeta.unit || "j", true);
  document.getElementById("settings-deliv-concurrency").value =
    pertDelivSanitizeConcurrency(window.pertMeta.deliv_concurrency);
  // v0.26.1 onglet Historique : identite du planning, nom de l'auteur, sauvegardes
  if (window.pertFillHistoryPanel) pertFillHistoryPanel();
  document.getElementById("settings-dialog").style.display = "flex";
}

// v0.29 Champ « marge faible » des livrables : il montre le seuil de l'unite donnee et
// la retient (data-unit), pour que saveSettings l'enregistre au bon endroit.
// Seuils en cours d'edition dans le dialogue (null hors edition). Le dialogue peut
// etre annule : rien n'est ecrit dans pertMeta avant « Valider ».
let pertDelivPendingMargin = null;

function pertDelivStashMargin() {
  const input = document.getElementById("settings-deliv-margin");
  if (!input || !pertDelivPendingMargin) return;
  const v = parseFloat(input.value);
  if (isFinite(v) && v >= 0 && input.dataset.unit) pertDelivPendingMargin[input.dataset.unit] = v;
}

function pertFillDelivSettings(unit, reset) {
  const input = document.getElementById("settings-deliv-margin");
  const label = document.getElementById("settings-deliv-margin-label");
  if (!input) return;
  if (reset || !pertDelivPendingMargin) {
    pertDelivPendingMargin = pertDelivSanitizeMargin(window.pertMeta.deliv_margin);
  }
  const dm = pertDelivPendingMargin;
  input.dataset.unit = unit;
  input.value = dm[unit] != null ? dm[unit] : "";
  const ul = unit === "sem" ? "semaines" : (unit === "mois" ? "mois" : "jours ouvrés");
  if (label) label.textContent = "Marge faible : seuil (en " + ul + ")";
}

function saveSettings() {
  window.pertMeta.title = document.getElementById("settings-title").value;
  window.pertMeta.t0 = document.getElementById("settings-t0").value;
  window.pertMeta.unit = document.getElementById("settings-unit").value;
  const hgap = parseFloat(document.getElementById("settings-hgap").value);
  window.pertMeta.layout_gap = isNaN(hgap) ? 30 : Math.max(0, hgap);
  // S10 style des liens : applique immediatement (redessin)
  window.pertMeta.link_mode = document.getElementById("settings-linkmode").value || "courbe";
  if (window.pertApplyLinkMode) pertApplyLinkMode();
  // #18 largeur ∝ duree (re-applique par updateSize sur tous les nœuds ci-dessous)
  window.pertMeta.prop_width = document.getElementById("settings-propwidth").checked;
  // Sauvegarde automatique : bascule prise en compte immediatement par le module
  window.pertMeta.autosave = document.getElementById("settings-autosave").checked;
  if (window.pertAutosaveOnToggle) window.pertAutosaveOnToggle();
  // Couleur/groupe des nouvelles taches. Le mode « groupe » n'est retenu que s'il
  // designe reellement un groupe : sinon on retombe sur « libre » (le selecteur peut
  // etre vide, ou le groupe avoir disparu depuis le dernier chargement).
  const ntMode = document.getElementById("settings-newtask-mode").value;
  const ntGroup = (document.getElementById("settings-newtask-group").value || "").trim();
  window.pertMeta.new_task_mode = (ntMode === "groupe" && ntGroup) ? "groupe" : "libre";
  window.pertMeta.new_task_group = ntGroup;
  // Trame temporelle : simple bascule d'affichage, prise en compte au prochain redessin
  // (declenche plus bas a la validation des parametres, comme les autres options).
  window.pertMeta.time_grid = document.getElementById("settings-timegrid").checked;
  const intensPct = parseFloat(document.getElementById("settings-timegrid-intensity").value);
  window.pertMeta.time_grid_intensity = isNaN(intensPct) ? 1 : intensPct / 100;
  // S8.5 parametres de cout (planches a 0 ; defaut si champ vide/invalide)
  const hpm = parseFloat(document.getElementById("settings-hpm").value);
  const hpd = parseFloat(document.getElementById("settings-hpd").value);
  const rate = parseFloat(document.getElementById("settings-rate").value);
  window.pertMeta.hours_per_month = isNaN(hpm) ? 135 : Math.max(0, hpm);
  window.pertMeta.hours_per_day   = isNaN(hpd) ? 8   : Math.max(0, hpd);
  window.pertMeta.hourly_rate     = isNaN(rate) ? 136 : Math.max(0, rate);
  // v0.29 seuils des livrables. La marge saisie vaut pour l'unite AFFICHEE dans le
  // champ (celle choisie dans ce dialogue) ; les autres unites gardent leur seuil.
  pertDelivStashMargin();
  window.pertMeta.deliv_margin = pertDelivSanitizeMargin(pertDelivPendingMargin);
  pertDelivPendingMargin = null;
  window.pertMeta.deliv_concurrency = pertDelivSanitizeConcurrency(
    document.getElementById("settings-deliv-concurrency").value);
  // v0.26.1 nom de l'auteur des sauvegardes : preference du POSTE, pas du fichier
  if (window.pertSaveHistoryPanel) pertSaveHistoryPanel();
  document.getElementById("settings-dialog").style.display = "none";
  document.getElementById("project-title").textContent = window.pertMeta.title || "PertFlow";
  // Recalculer les tailles (l'unité affectée dans les nœuds Activité)
  if (window.pertGraph) {
    window.pertGraph._nodes.forEach(n => { if (n.updateSize) n.updateSize(); });
    window.pertGraph.setDirtyCanvas(true, true);
  }
  // T0 / unité affectent les dates calculées et les offsets des dates-cibles
  pertRecalc();
  // v0.30 planning maitre : chaque lot demarre a SON T0 ; si celui du maitre vient de
  // changer, les jalons d'ancrage se recalculent (src/assembly.js).
  if (window.pertAsmAfterSettings) pertAsmAfterSettings();
  const sel = Object.values(window.pertCanvas.selected_nodes || {});
  if (sel.length === 1) {
    fillSynthesis(sel[0]);
    // Unité et paramètres de coût entrent dans la conversion ETP ↔ heures : la valeur
    // déduite affichée dans le panneau doit suivre (cf. buildChargeField).
    pertRefreshChargeFields(sel[0]);
  }
  updateStatus();
}

// ─── Barre de statut ──────────────────────────────────────────────────────────

function updateStatus() {
  const g = window.pertGraph;
  const unit = window.pertMeta.unit === "sem" ? "semaines"
    : (window.pertMeta.unit === "mois" ? "mois" : "jours");
  // Nombre de TÂCHES (Activités) — les jalons ne sont pas comptés (ce sont des
  // contraintes/sorties de chemin, pas des actions ; décision utilisateur S8.5).
  let nbTasks = 0;
  if (g && g._nodes) g._nodes.forEach(n => { if (n.type === "pert/activity") nbTasks++; });
  document.getElementById("status-nodes").textContent = nbTasks + " tâche(s)";
  document.getElementById("status-unit").textContent = "Unité : " + unit;
  document.getElementById("status-t0").textContent =
    window.pertMeta.t0 ? "T0 : " + window.pertMeta.t0 : "T0 non défini";

  // S8.5 Coût agrégé + chemin critique. Total = somme des Activités VISIBLES (hors-filtre
  // estompé exclu si un filtre est actif). Chemin critique = Activités du chemin
  // ACTUELLEMENT mis en évidence (window.pertCriticalPathIds) → SUIT la sélection (le même
  // chemin que le tracé rouge) ; sans sélection, c'est le chemin de marge minimale. On ne
  // compte que les tâches (jalons exclus). Appelé périodiquement (setInterval 600 ms) ET
  // par pertHighlightCriticalPath → reflète en continu sélection, ETP, paramètres, filtre.
  const costEl = document.getElementById("status-cost");
  if (costEl) {
    const critIds = window.pertCriticalPathIds || new Set();
    let total = 0, crit = 0, critTasks = 0, antic = 0;
    if (g && g._nodes) g._nodes.forEach(n => {
      if (n.type !== "pert/activity") return;
      const c = pertActivityCost(n);
      if (!window.pertFilter || !pertNodeDimmed(n)) {
        total += c;                            // visible
        antic += pertAnticipatedCost(n);       // part engagée avant T0 (prorata)
      }
      if (critIds.has(n.id)) { crit += c; critTasks++; }
    });
    const totalLabel = window.pertFilter ? "Coût visible" : "Coût total";
    // Le coût anticipé n'apparaît que s'il existe : aucun bruit sur un planning
    // classique. C'est la dépense engagée AVANT le lancement contractuel du projet.
    const anticTxt = antic > 0 ? " (dont anticipé : " + pertFormatCost(antic) + ")" : "";
    costEl.textContent = totalLabel + " : " + pertFormatCost(total) + anticTxt
      + " · Chemin critique : " + critTasks + " tâche(s), " + pertFormatCost(crit);
  }
}

// ─── Toast notification ───────────────────────────────────────────────────────

function showToast(msg, isError) {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.toggle("error", !!isError);
  toast.classList.add("show");
  clearTimeout(toast._t);
  // Les erreurs restent affichées un peu plus longtemps (lecture du message).
  toast._t = setTimeout(() => toast.classList.remove("show"), isError ? 4500 : 2500);
}

// Toast rouge dédié aux échecs (raccourci lisible aux points d'appel).
function showError(msg) { showToast(msg, true); }
window.showToast = showToast;
window.showError = showError;

// Exécute une action en attrapant toute exception inattendue et en la signalant
// à l'utilisateur (toast rouge) plutôt que de la laisser casser l'UI silencieusement.
// Contexte = libellé de l'action, intégré au message d'erreur.
function guardUI(context, fn) {
  try {
    fn();
  } catch (err) {
    showError(context + " : " + (err && err.message ? err.message : "erreur inattendue"));
    if (window.qtLog) window.qtLog("[PertFlow] " + context + " — " + err);
  }
}
window.guardUI = guardUI;

// Palette de couleurs distinctes du projet. Deux usages :
//   - import : un lot importe = une couleur (cf. pickDefaultImportColor) ;
//   - creation d'une tache : couleur « libre », non prise par un groupe
//     (cf. pertPickFreeColor).
const PERT_COLOR_PALETTE = [
  "#4A90D9", // bleu (defaut historique)
  "#7ED321", // vert
  "#F5A623", // orange
  "#BD10E0", // violet
  "#50E3C2", // turquoise
  "#E94B6A", // rose
  "#9013FE", // indigo
  "#B8E986"  // vert clair
];

// Premiere couleur de la palette pas encore utilisee par une Activite du workspace
// (fallback : 1re couleur de la palette si toutes sont deja prises).
function pickDefaultImportColor() {
  const graph = window.pertGraph;
  const used = new Set();
  if (graph && graph._nodes) {
    graph._nodes.forEach(n => {
      if (n.type === "pert/activity" && n.properties && n.properties.color) {
        used.add(n.properties.color.toLowerCase());
      }
    });
  }
  const free = PERT_COLOR_PALETTE.find(c => !used.has(c.toLowerCase()));
  return free || PERT_COLOR_PALETTE[0];
}

// S7 (A) — Dialogue d'import CENTRE GROUPE. Un seul groupe par lot d'import, avec
// 3 chemins (decision utilisateur du 28/06/2026) :
//   1. Groupe EXISTANT (deja dans pertMeta.groups) → couleur HERITEE et verrouillee
//      (lue dans le registre, selecteur de couleur desactive) — coherent avec #4/#14.
//   2. NOUVEAU groupe (nom non connu) → on choisit la couleur, qui DEVIENT celle du
//      groupe ("premier venu", coherent avec S6).
//   3. AUCUN groupe (champ laisse vide) → on choisit juste une couleur, taches
//      importees SANS groupe (comportement historique preserve).
// Le rattachement effectif au groupe est fait par applyPertImport (src/import_pert.js)
// via pertApplyGroup.
//
// Lot 2 (08/07/2026) — le dialogue sert a l'import .pert, dont les taches portent DEJA
// groupes et couleurs. D'ou `opts` :
//   opts.allowKeep : ajoute un 4e chemin, coche par defaut, « Conserver les groupes et
//     couleurs du fichier » → onChoose(color, group, keep=true) et champs desactives.
//   opts.conflicts : [{name, current, file}] groupes de meme nom mais de couleur
//     differente → avertissement (le projet courant gagne, cf. pertApplyGroup).
//   opts.title     : titre du dialogue.
// Sans `opts`, seuls les 3 chemins de la S7 sont offerts (onChoose(color, group)).
function promptImportGroup(defaultColor, onChoose, opts) {
  opts = opts || {};
  let dlg = document.getElementById("color-dialog");
  if (dlg) dlg.remove();
  dlg = document.createElement("div");
  dlg.id = "color-dialog";
  dlg.className = "dialog-overlay";
  dlg.style.display = "flex";

  const box = document.createElement("div");
  box.className = "dialog";
  const h = document.createElement("h3");
  h.textContent = opts.title || "Groupe et couleur des tâches importées";
  box.appendChild(h);

  let current = defaultColor; // couleur courante (modifiable sauf groupe existant)

  // ── Chemin « conserver » (import .pert uniquement) ───────────────────────────
  let keepRadio = null;
  if (opts.allowKeep) {
    if (opts.conflicts && opts.conflicts.length) {
      const warn = document.createElement("p");
      warn.className = "dialog-note dialog-warn";
      warn.textContent = "⚠ " + opts.conflicts.length + " groupe(s) du fichier ("
        + opts.conflicts.map(c => c.name).join(", ")
        + ") existent déjà avec une autre couleur : la couleur du projet courant est conservée.";
      box.appendChild(warn);
    }
    const grp = document.createElement("div");
    grp.className = "dialog-radios";
    const mkRadio = (labelText, value, checked) => {
      const lab = document.createElement("label");
      lab.className = "dialog-radio";
      const r = document.createElement("input");
      r.type = "radio";
      r.name = "import-group-mode";
      r.value = value;
      r.checked = !!checked;
      lab.appendChild(r);
      lab.appendChild(document.createTextNode(" " + labelText));
      grp.appendChild(lab);
      return r;
    };
    keepRadio = mkRadio("Conserver les groupes et couleurs du fichier", "keep", true);
    mkRadio("Tout rattacher à un groupe unique", "retag", false);
    box.appendChild(grp);
  }

  // ── Champ Groupe (combobox enrichissable : datalist des groupes connus) ──────
  const groupLabel = document.createElement("label");
  groupLabel.className = "dialog-field";
  groupLabel.textContent = "Groupe (WP / métier / service) — laisser vide pour aucun";
  const groupInput = document.createElement("input");
  groupInput.type = "text";
  // Pas d'autocomplete="off" (cf. buildCombobox) : sous Firefox il masquerait le
  // menu deroulant du <datalist> des groupes existants.
  groupInput.setAttribute("list", "dl-import-group");
  groupInput.placeholder = "Aucun groupe";
  const dl = document.createElement("datalist");
  dl.id = "dl-import-group";
  collectGroupNames().forEach(g => {
    const opt = document.createElement("option");
    opt.value = g;
    dl.appendChild(opt);
  });
  groupLabel.appendChild(groupInput);
  groupLabel.appendChild(dl);
  box.appendChild(groupLabel);

  // Note dynamique : indique le chemin actif (heritee / nouvelle / aucune).
  const note = document.createElement("p");
  note.className = "dialog-note";
  box.appendChild(note);

  // ── Choix de couleur (pastilles + selecteur libre) ───────────────────────────
  const swatches = document.createElement("div");
  swatches.className = "color-swatches";
  const picker = document.createElement("input");
  picker.type = "color";
  picker.value = current;

  const syncSelected = () => {
    swatches.querySelectorAll(".color-swatch").forEach(e =>
      e.classList.toggle("selected", e.title.toLowerCase() === current.toLowerCase()));
  };

  PERT_COLOR_PALETTE.forEach(c => {
    const sw = document.createElement("button");
    sw.className = "color-swatch";
    sw.style.background = c;
    sw.title = c;
    sw.onclick = () => { if (picker.disabled) return; current = c; picker.value = c; syncSelected(); };
    swatches.appendChild(sw);
  });
  picker.addEventListener("input", () => { current = picker.value; syncSelected(); });

  box.appendChild(swatches);
  box.appendChild(picker);

  // Reagit a la saisie du groupe : verrouille la couleur si le groupe existe deja.
  const refreshColorState = () => {
    const g = groupInput.value.trim();
    const reg = pertGroups();
    if (keepRadio && keepRadio.checked) {
      // Chemin 4 (.pert) : on ne touche a rien, les champs sont sans objet.
      groupInput.disabled = true;
      picker.disabled = true;
      swatches.classList.add("locked");
      note.textContent = "Chaque tâche conserve le groupe et la couleur du fichier importé.";
      return;
    }
    groupInput.disabled = false;
    if (g && reg[g]) {
      // Chemin 1 : groupe existant → couleur heritee, verrouillee.
      current = reg[g];
      picker.value = current;
      picker.disabled = true;
      swatches.classList.add("locked");
      note.textContent = "Couleur héritée du groupe « " + g + " » (verrouillée).";
    } else if (g) {
      // Chemin 2 : nouveau groupe → on fixe sa couleur.
      picker.disabled = false;
      swatches.classList.remove("locked");
      note.textContent = "Nouveau groupe « " + g + " » : la couleur choisie deviendra sa couleur.";
    } else {
      // Chemin 3 : aucun groupe → couleur libre, taches non groupees.
      picker.disabled = false;
      swatches.classList.remove("locked");
      note.textContent = "Aucun groupe : les tâches importées prendront simplement cette couleur.";
    }
    syncSelected();
  };
  groupInput.addEventListener("input", refreshColorState);
  if (keepRadio) {
    // NB : `box` n'est rattache a `dlg` qu'en fin de fonction → on interroge `box`.
    box.querySelectorAll("input[name=import-group-mode]")
      .forEach(r => r.addEventListener("change", refreshColorState));
  }
  refreshColorState();

  const btns = document.createElement("div");
  btns.className = "dialog-buttons";
  const cancel = document.createElement("button");
  cancel.textContent = "Annuler";
  cancel.onclick = () => dlg.remove();
  const ok = document.createElement("button");
  ok.textContent = "Importer";
  ok.className = "primary";
  ok.onclick = () => {
    const keep = !!(keepRadio && keepRadio.checked);
    const g = keep ? "" : groupInput.value.trim();
    dlg.remove();
    onChoose(current, g, keep);
  };
  btns.appendChild(cancel);
  btns.appendChild(ok);
  box.appendChild(btns);

  dlg.appendChild(box);
  document.body.appendChild(dlg);
  groupInput.focus();
}

// Premier slot d'entree libre d'un noeud (les Activites/Jalons ont des entrees
// dynamiques : un slot vide en fin de liste est toujours disponible).
function freeInputSlot(node) {
  if (node.inputs) {
    for (let i = 0; i < node.inputs.length; i++) {
      if (node.inputs[i].link == null) return i;
    }
  }
  return node.inputs ? node.inputs.length - 1 : 0;
}

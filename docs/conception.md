# Document de conception — PertFlow

Ce document décrit l'**architecture** de PertFlow, ses **choix techniques** et leurs
**justifications**. Il s'adresse à un développeur qui doit comprendre ou faire évoluer l'outil.
Le compagnon [maintenance.md](maintenance.md) détaille la reprise pratique et les pièges.

---

## 1. Objectif et contraintes structurantes

PertFlow est un outil de planification **PERT** en **application web locale** (un fichier HTML).
Deux contraintes dictent toute l'architecture :

1. **Ouverture en `file://` par double-clic — PRIMORDIAL.** L'outil tourne sur des postes
   d'entreprise verrouillés par la DSI : **aucun serveur**, **aucun build**, **aucune
   architecture client-serveur**. Deux conséquences absolues :
   - **Pas de modules ES6** (`<script type="module">` + `import`/`export`) : ils forceraient un
     serveur (CORS en `file://`). Tout le code est chargé par des `<script src>` **classiques**,
     et vit dans le **scope global** (les fonctions `function pertX()` sont globales).
   - **Pas de `fetch()`/XHR de fichiers locaux** : les fichiers utilisateur sont lus via
     `<input type="file">` + `FileReader`, jamais par `fetch`.
2. **Licence MIT uniquement** : toutes les bibliothèques sont locales (`lib/`) et sous licence
   permissive compatible MIT. Aucune dépendance réseau au runtime.

---

## 2. Vue d'ensemble et pile technique

| Besoin | Choix | Licence | Fichier |
|---|---|---|---|
| Canvas / graphe | **LiteGraph.js** (build « core ») | MIT | `lib/litegraph.core.js` + `.css` |
| Export PDF | **jsPDF** | MIT | `lib/jspdf.umd.min.js` |
| Zip/dézip (import & export Excel) | **fflate** | MIT | `lib/fflate.min.js` |
| Export PNG | API Canvas2D native | — | — |
| UI | Vanilla JS + CSS custom | — | — |

Aucun framework (React/Vue…), aucun bundler au sens classique : la simplicité prime, et la
contrainte `file://` l'impose.

> **LiteGraph : le build « core », jamais le build complet.** L'éditeur publie deux fichiers.
> `build/litegraph.js` embarque, en plus du canevas, une bibliothèque de ~156 types de nœuds
> (audio, MIDI, webcam, `network/websocket`, `network/httprequest`…) dont PertFlow n'utilise
> rien — il définit ses propres nœuds. Or **ouvrir un `.pert` instancie tout type déclaré dans
> le fichier** : un planning forgé y posait un nœud WebSocket et ouvrait une connexion sortante
> à l'ouverture (audit du 01/09/2026, constat C-01 — reproduit et corrigé). `litegraph.core.js`
> ne contient aucun de ces nœuds : un type inconnu devient un nœud vide, sans comportement, et
> le planning s'ouvre normalement. **Ne pas revenir au build complet** ; `tools/smoke-securite.js`
> refuse la suite si cela arrive.

### Structure des fichiers

```
pertflow/
├── index.html            # Point d'entrée : DOM + <script src> de tout le code
├── lib/                  # Bibliothèques locales (LiteGraph « core », jsPDF, fflate)
│   └── LICENCES-TIERCES.txt  # Licences MIT des 3 libs — part dans l'archive de livraison
├── css/style.css         # Styles globaux (thème sombre)
├── src/
│   ├── nodes.js          # Types de nœuds PERT + rendu custom (LiteGraph)
│   ├── pert_engine.js    # Calcul PERT, conversions dates↔unités, layout, chemin critique,
│   │                     #   estimation charge/coût
│   ├── ui.js             # Toolbar, panneau, dialogues, menus, filtre, barre de statut, câblage
│   ├── storage.js        # Sérialisation/chargement .pert
│   ├── revisions.js      # Identité de révision : numéro, historique, empreinte, identifiant
│   │                     #   du planning, fenêtre de sauvegarde, onglet « Historique »
│   ├── history.js        # Undo/Redo par snapshots
│   ├── autosave.js       # Filet anti-crash (snapshot localStorage)
│   ├── align.js          # Boîte d'alignement / distribution des nœuds sélectionnés
│   ├── t0_marker.js      # Repère T0 + bande « travaux anticipés » (2 couches de rendu)
│   ├── time_grid.js      # Trame calendaire de fond (optionnelle, intensité réglable) et règle de
│   │                     #   temps fixe au-dessus du canvas (années toujours lisibles au zoom)
│   ├── synthesis.js      # Fenêtre de synthèse (planification) + helpers de rendu partagés
│   ├── suivi.js          # Fenêtre de suivi d'avancement — réutilise ces helpers
│   ├── import.js         # Bouton Importer + registre des formats, règles T0 / unité communes
│   ├── import_pert.js    # Import/concaténation d'un .pert dans le planning courant
│   ├── export.js         # Fenêtre d'export + PNG/PDF + helpers de téléchargement
│   ├── export_csv.js     # Export CSV
│   ├── export_xlsx.js    # Mini-writer XLSX générique (sur fflate)
│   ├── export_gantt.js   # Gantt chargé (Excel) + MS Project (MSPDI XML)
│   ├── export_microjalons.js  # Micro-jalonnement (Excel)
│   ├── export_planning_directeur.js  # Planning directeur (Excel) : canevas calendaire + formes
│   ├── link_routing.js   # Rendu des liens : styles + routage orthogonal (évitement)
│   ├── link_search.js    # Fenêtre « Relier à… » : créer un lien en désignant l'autre
│   │                     #   extrémité par une recherche, sans naviguer dans le canvas
│   ├── risks.js          # Risques : bandeau temporel, rattachement aux tâches, filtre,
│   │                     #   fenêtre de rapport — observateur du PERT, jamais acteur
│   ├── verify.js         # Vérifier le planning : refus d'une boucle au tracé, contrôle
│   │                     #   de structure et de données, réparations sûres (v0.34)
│   ├── anonymize.js      # Copie anonymisée du planning : textes remplacés, structure
│   │                     #   intacte, pour transmettre un défaut sans les données (v0.34)
│   ├── livrables.js      # Livrables des jalons : saisie, analyse, onglet de synthèse,
│   │                     #   export Excel — lecteur du PERT, comme les risques
│   ├── shared.js         # Jalons partagés entre plannings : publier, s'abonner, mettre à jour
│   ├── assembly.js       # Planning maître : fusion des lots par uid, ancrage T0, garde
│   ├── assembly_ui.js    # Travail à plusieurs, partie visible : menu Partage, fenêtre de
│   │                     #   synchronisation, revue, filtres, cadres de lots
│   ├── review.js         # Revue des engagements : décisions, clôture, compte rendu
│   │                     #   PowerPoint, application d'une revue par les lots
│   ├── strategy.js       # Vue stratégique : le calcul du résumé (lecture seule du PERT)
│   ├── strategy_ui.js    # Vue stratégique : la « scène » de formes, le SVG, la fenêtre
│   ├── export_pptx.js    # Écrivain .pptx minimal (fflate) + déroulé de la restitution
│   └── strategy_xlsx.js  # Vue stratégique en Excel : canevas du Planning directeur + tableaux
├── docs/                 # Manuel, conception, maintenance, notes de version (MD + HTML + PDF)
├── tools/                # Suite de tests + captures d'écran (cf. tools/README.md)
├── test_cases/           # Jeux d'essai — versionnés en LISTE BLANCHE (cf. tools/README.md)
├── scripts/
│   ├── build-bundle.js   # Génère le livrable autonome dist/pertflow.html
│   └── make-release.js   # Fabrique l'archive de livraison (bundle + manuel + notes + licences)
└── dist/
    ├── pertflow.html     # Livrable autonome (versionné)
    ├── release/          # Archives de livraison — GITIGNORÉ (hébergées par GitHub Releases)
    └── audit/            # Rapports d'audit de sécurité — GITIGNORÉ (cf. §9)
```

L'**ordre de chargement** des `<script>` dans `index.html` matérialise les dépendances (chaque
module s'appuie sur les globales définies avant lui ; `ui.js` est chargé en dernier et fait le
câblage).

---

## 3. Modèle de données

### Le fichier `.pert`

```json
{
  "version": "1.0",
  "meta": { "lot_id", "revision", "history",
            "title", "t0", "unit", "layout_gap", "link_mode", "prop_width",
            "hours_per_month", "hours_per_day", "hourly_rate", "groups", "autosave" },
  "graph": { /* sérialisation LiteGraph native (graph.serialize()) */ }
}
```

- `meta.unit` ∈ `"j" | "sem" | "mois"`.
- `meta.groups` = registre `{ nom_de_groupe: couleur }` (mémoire des couleurs de groupe).
- Les **valeurs calculées** (ES/EF/LS/LF/slack/is_critical, coût) **ne sont PAS sérialisées** :
  elles sont **recalculées** au chargement (`pertRecalc`) → cohérence garantie même sur un vieux
  fichier. Les propriétés **saisies** vivent dans `node.properties` (sérialisées nativement par
  LiteGraph).

### Identité de révision (v0.26.1, `revisions.js`)

Un planning partagé passe de main en main, et chaque sauvegarde est un **téléchargement** recopié
ensuite à la main : il fallait savoir qui a enregistré quoi, et reconnaître deux fichiers comme
deux états du même planning. C'est le socle de la comparaison de deux `.pert` et du travail à
plusieurs.

- `meta.lot_id` — **identité du planning** (`p-…`), tirée à la première sauvegarde suivie, jamais
  modifiée ensuite (ni au renommage du fichier, ni au changement de titre, ni par l'import d'un
  autre `.pert`, qui ne touche pas à `meta`).
- `meta.revision` — numéro de la dernière sauvegarde ; `0` = jamais sauvegardé avec suivi.
- `meta.history` — les 50 dernières sauvegardes : `{ rev, saved_at, saved_by, comment,
  fingerprint }`. `saved_at` est une heure **locale** (`AAAA-MM-JJTHH:MM`, jamais
  `toISOString()` qui passe en UTC). `fingerprint` = empreinte **cyrb53** du graphe sérialisé,
  calculée en JS pur : elle dit « même contenu / contenu différent », sans prétention
  cryptographique, et sans dépendre d'une API propre à un navigateur.
- **La révision n'avance qu'au geste de sauvegarde** (`pertSaveProject`). L'autosave sérialise sans
  y passer, et l'undo ne restaure que des champs nommés de `meta` — ni l'un ni l'autre ne peut
  donc la faire bouger. Un téléchargement annulé fait sauter un numéro : la numérotation garantit
  l'ordre, pas la continuité.
- Le **nom de l'auteur** est **enregistré dans le fichier** (`meta.author`, depuis la v0.30, à la
  demande des utilisateurs : un fichier = un propriétaire). Le poste en garde une copie
  (`localStorage`, clé `pertflow.auteur`), qui ne sert qu'à préremplir un planning sans auteur.
- Ces champs viennent d'un fichier, donc potentiellement d'un tiers : ils sont **filtrés** au
  chargement (`pertSanitize*`) et **jamais injectés en HTML** (`textContent` seulement).

### Les nœuds

Les **quatre** types portent un **`uid`** stable, préfixé par famille (`a-` Activité, `j-` Jalon,
`l-` Label, `r-` Risque — Jalons et Labels depuis la v0.26.1). Tiré par le constructeur, garanti
unique par `pertEnsureUids` (après chargement, collage, duplication), il reconnaît un nœud d'un
fichier à l'autre — ce que l'id LiteGraph, renuméroté à chaque import, ne permet pas. Un fichier
antérieur reçoit les uid de ses Jalons et Labels à l'ouverture ; ils deviennent définitifs à sa
sauvegarde suivante.

- **Activité** (`pert/activity`) : `uid, label, duration, etp, charge_mode, charge_hours,
  responsible, notes, group, color`.
  - `charge_mode` (`"etp"` par défaut | `"heures"`) désigne **laquelle des deux expressions de la
    charge est saisie** ; l'autre est déduite via l'élongation et les paramètres de coût. Ce
    drapeau n'est pas cosmétique : il dit ce qui reste **invariant** quand la durée change (en
    `"etp"` la charge horaire suit la durée, en `"heures"` c'est l'ETP déduit qui se dilue).
    Stocker les deux valeurs sans lui les ferait diverger dès la première modification de durée.
  - Ne **jamais** lire `etp` / `charge_hours` en direct : passer par `pertActivityEtp` /
    `pertActivityHours` (`pert_engine.js`), seuls à connaître le mode. `pertActivityEtp` rend
    `null` quand l'ETP n'existe pas (charge en heures sur une durée nulle).
  - Un `.pert` antérieur ne porte ni `charge_mode` ni `charge_hours` : les défauts du constructeur
    subsistent (LiteGraph **fusionne** les propriétés sérialisées sur celles du nœud neuf) →
    **aucune migration**.
- **Jalon** (`pert/milestone`) : `uid, label, due_date, tag` (`"" | DOTD | COTD | ING`),
  `strategic` (v0.36, booléen : figure dans la vue stratégique ; absent = non).
- **Label** (`pert/label`) : `uid, text` (aucun lien, hors calcul).

---

## 4. Le moteur PERT (`pert_engine.js`)

### Principe

- **Calcul interne en unités** (offsets depuis T0), **conversion en dates** à l'affichage. On
  convertit toujours l'**offset cumulé** (jamais pas-à-pas) → conversions inversibles, sans dérive.
- **Mois = mois calendaires réels** (`pertAddUnits` via `Date.setMonth`), pas un facteur fixe de
  30 jours (qui dérivait sur les projets longs). Jours (×1) et semaines (×7) sont exacts.
- **Forward pass** : `ES = max(EF des prédécesseurs)`, `EF = ES + durée`.
- **Backward pass** : `LF = min(LS des successeurs)`, `LS = LF − durée`. Ancre = `max(EF)` (fin
  de projet).
- **Marge** `slack = LF − EF`. **Chemin critique** = marge **minimale** (`slack <= minSlack+ε`),
  ce qui reste correct même quand une échéance imposée rend des marges **négatives**.
- **Détection de cycle** par DFS tricolore avant tout calcul.

### Subtilité des jalons

Le rôle d'un jalon dépend de sa **topologie** (calculé dans le forward pass) :

- **Jalon entrant** (aucun entrant + au moins un sortant + `due_date`) : `ES = EF = offset(due_date)`
  (planché à T0). Modélise une **contrainte externe** qui retarde la chaîne aval.
- **Jalon terminal / point de contrôle** : la `due_date` **borne le LF**, ne force pas l'ES.
- Le drapeau `target_missed` (EF calculé > cible) pilote l'alerte visuelle.
- **Mode de la cible** (`date` / `offset`) : toujours lu par `pertMilestoneDueMode`. Un jalon neuf
  naît **sans** mode (`due_mode: ""`) et se saisit en T0+X ; sans mode, une date saisie fait foi —
  c'est ce qui garde en date les jalons des fichiers antérieurs à la v0.16, qui n'ont pas de
  `due_mode` et héritent du défaut du nœud neuf (LiteGraph fusionne les propriétés lues sur
  celles du constructeur).

### Rendu du chemin critique

`pertHighlightCriticalPath` colore les **liens** contraignants (via `link.color`, mécanisme natif
LiteGraph) et mémorise l'ensemble des nœuds réellement mis en évidence dans
`window.pertCriticalPathIds` — dont dérive la barre de statut (coût + nombre), pour rester
cohérent avec le tracé rouge, qu'il y ait ou non une sélection.

### Layout automatique

Deux moteurs, **déclenchés manuellement** uniquement pour ne jamais casser un placement à la main :
- `pertAutoLayoutTimeOnly` — abscisse ∝ ES, **ordonnées conservées**. C'est le **seul** offert par
  l'interface depuis la v0.31.2 (bouton « ⇥ Réorganiser (axe du temps) », menu du fond).
- `pertAutoLayout` — packing par couloirs, abscisse ∝ ES (allure Gantt), tâches d'un même groupe
  sur des couloirs voisins, jalons terminaux en bande haute. **Retiré de l'interface** le
  19/11/2026 (peu utilisé, jugé peu satisfaisant) mais **conservé avec ses tests** : l'utilisateur
  reprendra peut-être le sujet, et un moteur non testé d'ici là pourrirait en silence. Pour le
  réactiver, rendre une entrée « full » à `pertRunReorg` (ui.js).

---

## 5. Rendu LiteGraph custom (`nodes.js`, `link_routing.js`)

LiteGraph fournit le canvas, le pan/zoom, la sélection, la sérialisation et les liens. Tout le
**rendu des nœuds** est **custom** pour coller au PERT.

- **Nœuds dessinés à la main** via `onDrawForeground` / `onDrawBackground` (en-tête coloré
  multi-lignes, sections calculées, pastilles de tag, coin drapeau des jalons, voile d'estompage
  du filtre).
- **Masquage de la barre de titre** : `Constructor.title_mode = LiteGraph.NO_TITLE` (⚠️ le flag
  d'instance `flags.no_title` **n'a aucun effet** — piège classique).
- **Positions de slots explicites** (`input.pos` / `output.pos`) puisque le titre est masqué.
- **Filtre** : voile translucide **sombre** dessiné en `onDrawForeground` (donc par-dessus le
  contenu et les slots). L'état de filtre `window.pertFilter` est un **état de vue non sérialisé**.
  Quatre natures : groupe, couleur, responsable — qui ne concernent que les Activités — et
  **recherche** (`type:"text"`, v0.20), la seule qui porte sur les **trois types de nœuds**, sur
  leur nom comme sur leurs notes, insensible à la casse et aux accents.
- **Rendu des liens** : `renderLink` est **surchargé sur l'instance** `LGraphCanvas` (sans patcher
  la lib). Trois styles (`meta.link_mode`) : courbe (spline natif), droit (straight natif), et
  **coudé** = routage **orthogonal custom** qui **contourne** les nœuds (best-effort : canal
  vertical, sinon bande horizontale, sinon tracé direct). Garde-fous perf : élagage spatial +
  dégradation au-delà de 300 nœuds. Le lien élastique de création reste une courbe native.

---

## 6. UI, historique et récupération (`ui.js`, `history.js`, `autosave.js`)

- **Menus contextuels** : `getMenuOptions` / `getNodeMenuOptions` **surchargés** sur l'instance
  pour remplacer les menus natifs anglais par des menus français recentrés PERT ; searchbox
  native neutralisée.
- **Règle de temps** (v0.31.2, `time_grid.js`) : canvas à part (`#time-ruler`) au-dessus du
  canvas du graphe, raccourci d'autant (aucun recouvrement) ; visible avec la trame, état constaté
  au dessin (Paramètres, ouverture, annulation : un seul point). Libellé du niveau haut centré sur
  la partie VISIBLE de sa période — c'est ce qui garde l'année lisible en zoom avant.
- **Panneau Propriétés** : titre de l'élément sélectionné en tête, au-dessus des onglets
  (v0.31.2) ; reconstruit à la sélection ; helpers `buildField`, `buildCombobox`
  (menu déroulant custom à pastilles, fiable multi-navigateurs — le `<datalist>` natif est
  inadapté), `buildSelect`, `buildTextarea`, `buildReadonly`. Depuis v0.19, il est scindé en
  **deux onglets** — *Propriétés* (saisie) et *Synthèse* (valeurs calculées + prédécesseurs /
  successeurs) — sur la ligne de partage « saisi / déduit ». Le panneau inactif est **masqué,
  jamais retiré du DOM** (les fonctions de rafraîchissement retrouvent leurs conteneurs par id),
  le bouton **Supprimer** vit dans un pied fixe hors de la zone qui défile, et l'onglet consulté
  est mémorisé entre deux sélections. Le voisinage est lu via `pertBuildAdjacency` (moteur) :
  une seule source de vérité avec le calcul PERT.
- **Undo/Redo** : historique par **snapshots** (`meta` + `graph.serialize()`), restaurés par
  `configure()` — même mécanisme que la persistance, donc exhaustif. Coalescence des frappes.
- **Sauvegarde automatique** : en `file://`, impossible d'écrire un fichier silencieusement → un
  **snapshot de récupération dans `localStorage`**, écrit périodiquement tant qu'il reste du
  travail non sauvegardé, proposé à la restauration au démarrage. Activée par défaut.
- **Sauvegarde** (v0.26.1) : le bouton et `Ctrl+S` ouvrent une fenêtre (nom, commentaire) avant le
  téléchargement — chaque sauvegarde étant déjà un acte délibéré, on en profite pour la décrire.
  `pertSaveProject()` reste la sauvegarde directe (tests, intégrations). Entrée / `Ctrl+S` / Échap
  sont traités sur les champs de la fenêtre : les raccourcis globaux ignorent la frappe en saisie.
- **Collage** : LiteGraph traite lui-même `Ctrl+V` quand le canvas a le focus (`processKey`) ;
  `ui.js` ne recolle donc que si la frappe vient d'ailleurs — sinon deux copies superposées
  (défaut corrigé en v0.26.1).
- **Gestion d'erreurs** : `showToast` / `showError` / `guardUI` + filet global — indispensable en
  `file://` où l'utilisateur n'a pas la console.

### Filtre et recherche (`window.pertFilter`)

Cinq natures de filtre — `group`, `color`, `responsible`, `progress` (qui ne « matchent » que des
Activités) et `text` (nom **et** notes, sur les trois types de nœuds, insensible à la casse et aux
accents). Un filtre **n'enlève rien** : il **estompe** les nœuds hors sélection sous un voile, pour
que le planning reste lisible dans son ensemble.

C'est un **état de vue** : jamais sérialisé dans le `.pert`, au même titre que l'onglet courant du
panneau ou de la synthèse. Une recherche **remplace** le filtre courant (ils partagent une seule
variable), d'où l'obligation de resynchroniser les marqueurs d'état de la liste — sans quoi l'IHM
annonce un filtre qui n'est plus actif.

### Relier deux nœuds éloignés (`link_search.js`)

Tirer un lien à la souris suppose de **voir les deux extrémités en même temps** — hypothèse qui
tombe dès que le planning dépasse l'écran. Créer un lien devenait alors une manœuvre
**géométrique** (dézoomer, filtrer, rapprocher un nœud, tirer, le remettre) pour exprimer une
relation purement **logique**, avec le risque d'abîmer l'agencement au passage.

La fenêtre **« Relier à… »** renverse le geste : on part du nœud sélectionné et on **désigne**
l'autre extrémité par une recherche (nom ou notes, plus deux facettes groupe et responsable). La
vue ne bouge pas, aucun nœud n'est déplacé. Deux points d'entrée, tous deux ancrés sur un nœud —
relier part toujours d'une extrémité connue : le **menu contextuel** du nœud et un bouton en tête
du **voisinage** dans l'onglet Synthèse du panneau, là où l'on constate justement ce qui manque.

Trois partis pris portent le reste :

- **Les deux sens sont offerts** (successeur / prédécesseur), et le sens est **mémorisé** d'une
  ouverture à l'autre. N'offrir qu'un sens obligerait à se placer sur l'amont, donc à naviguer —
  exactement ce qu'on supprime.
- **Ce qui est impossible reste affiché, mais désactivé et motivé** : un candidat déjà lié, ou qui
  refermerait une boucle, garde sa ligne, grisée, avec la raison en bout. Le faire disparaître
  laisserait croire à une faute de frappe. Le contrôle de cycle est fait **avant** la création :
  le moteur sait détecter un cycle, mais il ne peut alors plus **rien** calculer — un seul clic
  rendrait tout le planning muet.
- **La fenêtre ne se ferme pas après un lien** : on relie par rafales (un jalon reçoit cinq
  prédécesseurs), et la ligne cliquée bascule en « déjà lié », ce qui tient lieu d'accusé de
  réception.

Les listes de candidats réutilisent le vocabulaire visuel des listes de voisins du panneau, et
l'adjacence vient de `pertBuildAdjacency` — même source de vérité que le calcul, donc le statut
« déjà lié » ne peut pas diverger de ce que voit le moteur.

### Vérifier le planning (`verify.js`)

Né d'un incident : toutes les tâches d'un utilisateur affichaient « Non calculé », et son
planning, chargé de données personnelles, ne pouvait pas être transmis. Ce symptôme a deux causes,
qu'aucun écran ne distinguait : une **boucle** (le moteur s'arrête), ou une **exception** pendant
le calcul (les valeurs étaient déjà remises à zéro). S'y ajoute un défaut que permet la structure
de LiteGraph : le **moteur lit `graph.links`**, l'**écran dessine les liens référencés par les
ports d'entrée**. Un lien présent dans la table sans port qui le référence compte dans le calcul
sans être dessiné — et peut fermer une boucle invisible.

- **Refus au tracé** : `onConnectInput` des Activités et des Jalons appelle `pertLinkGuard`, qui
  rend `false` si la cible mène déjà à l'origine. Il ne joue que pour un **geste à la souris**
  (`pertCanvas.connecting_node` renseigné pendant tout le glisser) : un import ou une
  synchronisation qui apporte une boucle la garde, visible et désignée, plutôt que de perdre un
  lien en silence.
- **Filet du moteur** : `pertRecalc` enveloppe `pertRecalcCore` ; une exception est rattrapée,
  signalée en barre d'état et mémorisée dans `window.pertRecalcError` (message + endroit du code,
  sans valeur du planning).
- **Contrôle pur** (`pertVerifyPlanning`) : boucles par composantes fortement connexes (Tarjan
  itératif), puis le plus court cycle de chacune ; un contrôle = `{ id, level, title, hint,
  columns, rows, fixes }`, sur le patron de l'onglet Analyse (seuls les contrôles en défaut sont
  affichés, les autres énumérés en une ligne).
- **Réparer sans décider à la place de l'utilisateur** : une boucle n'est jamais coupée d'office
  (ciseau par lien) ; seules les incohérences sans intention sont réparées automatiquement.
  `pertVerifyDropLink` retire un lien **à la main**, pas par `graph.removeLink` : celui-ci
  déconnecte le port `target_slot` de la cible quel que soit le lien qui l'occupe vraiment, et
  couperait un lien sain à la place d'un lien non dessiné. Historique figé **avant** et **après**
  (sinon la réparation se fond dans la modification précédente) ; `pertAsmRebase` en fin de série,
  et les liens verrouillés d'un lot ne sont jamais touchés.
- **Copie anonymisée** (`anonymize.js`, bouton de la fenêtre) : fonction pure sur l'objet
  sérialisé. **Liste blanche** : une chaîne n'est conservée que si sa clé figure dans
  `PERT_ANON_KEEP` (codes, dates, couleurs, identifiants tirés au hasard) ; toute autre est
  remplacée, y compris celle d'une propriété ajoutée plus tard sans que personne ait pensé au
  module — une liste noire ferait l'inverse. Remplacement cohérent par famille (même valeur →
  même repère ; les clés de `meta.groups` suivent), valeur vide laissée vide. La table des liens
  et les ports sont recopiés **tels quels** : ce sont eux qui portent le défaut à reproduire.
  Historique, retouches stratégiques et revue retirés (aucun n'entre dans le calcul) ; signature
  d'un maître vidée (elle porte sur des libellés changés). `meta.anonymized` joint le diagnostic
  (version, contrôles en défaut et leur nombre de lignes, message d'erreur du calcul) ; PertFlow
  l'ignore à l'ouverture. **Ajouter une propriété texte non personnelle** (un code, une date) :
  la déclarer dans `PERT_ANON_KEEP`, sans quoi elle sort remplacée — défaut visible, jamais une fuite.

### Les livrables des jalons (`livrables.js`)

Un jalon porte `properties.deliverables = [{ ref, name, scope }]`, portée dans un vocabulaire
fermé (`PERT_DELIVERABLE_SCOPES`, `nodes.js` : CLIENT / PARTENAIRE / INTERNE). Ce qui ne se
déduit pas du code :

- **Aucune date n'est stockée sur un livrable** : il hérite de son jalon (EF, cible, `slack`,
  `target_missed`, `is_critical`). Le modèle d'analyse (`pertBuildDeliverablesModel`) est
  recalculé à chaque lecture, donc toujours juste après une replanification.
- **Il n'entre dans aucun calcul** — même règle que l'avancement et les risques. La saisie du
  panneau ne fait que `updateSize` (le nœud affiche le nombre de livrables) ; `smoke-livrables.js`
  vérifie qu'elle ne déclenche jamais `pertRecalc` et que l'empreinte du calcul ne bouge pas.
- **Le rôle du jalon commande la lecture.** Les livrables d'un jalon *entrant* sont des
  **attendus** : leur cible est une donnée d'entrée (le moteur ne borne pas son LF), donc ni
  « en retard » ni « à marge faible ».
- **« Couvert par une activité » = une Activité parmi les prédécesseurs DIRECTS.** L'amont
  transitif déclarerait couvert tout jalon placé derrière n'importe quelle tâche ; un jalon
  alimenté par un autre jalon ne fait que recopier sa date, aucune tâche ne produit ses livrables.
- **Marge faible = marge PERT du jalon ≤ seuil, hors chemin critique** (il a sa liste) et hors
  retard. Le seuil est mémorisé **par unité** (`meta.deliv_margin = { j, sem, mois }`) ; la
  concomitance compte les livrables produits par **semaine calendaire** de leur date prévue
  (`meta.deliv_concurrency`, défaut 5).
- **Un `.pert` est une donnée** : la liste est filtrée dans `MilestoneNode.onConfigure`
  (`pertSanitizeDeliverables`) ; `onPropertyChanged`, appelé *pendant* `configure()`, lit donc
  encore la liste brute — d'où l'accesseur défensif `pertMilestoneDeliverablesFilled`.

### Les risques (`risks.js`)

Un planning ne dit que ce qui est **prévu**. Ce qui le met en défaut vivait dans un tableau à
part, sans lien avec les dates — alors qu'un risque n'a d'intérêt que rapporté à une **période**
et à des **tâches**. Le `pert/risk` est donc un quatrième type de nœud, et le module est un
**observateur** du moteur.

**La règle qui commande tout : un risque n'entre dans aucun calcul.** Même rang que celle de
l'avancement — ni `es`/`ef`/`ls`/`lf`, ni marge, ni chemin critique, ni coût, ni layout. La
dépendance est à **sens unique**. Techniquement, le type est hors de `PERT_TYPES`, donc invisible
de `pertBuildAdjacency` : le moteur ne peut pas le voir, même par accident. Le seul point de
contact est **une ligne d'appel en fin de `pertRecalc`** (`pertSyncRisks`), couture volontaire :
le moteur dit *« c'est recalculé »* et ne sait rien du contenu des risques.

> **Piège vérifié par mutation.** Un bandeau n'ayant ni entrée ni sortie, l'inscrire par erreur
> dans `PERT_TYPES` ne **déplace aucune tâche** — il devient juste un nœud isolé auquel le moteur
> attribue des dates et qui peut se déclarer critique. Une non-régression limitée aux tâches et
> aux jalons ne le voit pas : `smoke-risques.js` prend donc l'empreinte de **tous** les nœuds,
> plus la liste des types que le moteur accepte de calculer.

Trois décisions de cadrage portent le reste :

- **La fin n'est jamais stockée**, elle est *déduite* : `max(LF)` des tâches couvertes, à défaut
  la fin du projet. C'est ce qui la rend automatiquement juste après un rattachement, un
  détachement ou une replanification — il n'y a aucun code de synchronisation à écrire, donc
  aucun à oublier. Le **début**, lui, est saisi et **borné à la lecture** (`[T0, min(ES)]`) sans
  que la propriété soit écrasée : détacher rend au risque le début qu'on avait tapé. La borne
  basse descend sous T0 quand une tâche couverte est **anticipée**, sans quoi le risque ne
  pourrait pas couvrir la tâche qui inquiète.
- **Le rattachement est une liste d'uid dans `properties.covers`, pas des liens LiteGraph.** Un
  lien de risque dans `graph.links` aurait imposé d'ajouter un slot « risque » sur **chaque**
  Activité, donc de changer la géométrie de tous les plannings existants, y compris ceux qui ne
  portent aucun risque. Le trait de rattachement est **dessiné** (pointillé, fond de canvas) sans
  exister dans le graphe. `covers` référence l'**uid** d'Activité et non l'id LiteGraph : l'uid
  survit à la sauvegarde, au copier-coller et à l'undo.
- **Le bandeau est un objet temporel** : son abscisse et sa largeur *sont* sa période, calculées
  (`pertRiskSyncGeometry`) et non placées à la main ; seule l'ordonnée appartient à l'utilisateur.
  Un glisser horizontal est repris au lâcher. Écrire les deux dates dans une boîte libre aurait
  laissé la géométrie mentir sur la période, alors qu'un risque se juge d'abord à son empan.
  La **réorganisation** ne lui attribue donc qu'une ordonnée : bande en tête du layout, packée en
  couloirs par `pertPackLanes` comme les tâches. En tête, parce qu'un risque se lit comme un
  en-tête au-dessus de la période couverte et que ses traits de rattachement **descendent** vers
  les tâches — le poser en bas les ferait tous remonter en traversant le planning.

Le reste réutilise l'existant sans rien dupliquer : la fenêtre de rattachement reprend le patron
et le vocabulaire visuel de « Relier à… » (désigner par une recherche, fenêtre qui reste ouverte),
la fenêtre de rapport reprend la coquille mutualisée ci-dessous, et le filtre s'ajoute comme une
nature de plus dans `window.pertFilter` — la seule dont la valeur désigne un **nœud** et non une
propriété, d'où l'invalidation quand le risque est supprimé.

### Travailler à plusieurs (`shared.js`, `assembly.js`, `assembly_ui.js`)

PertFlow enregistre par téléchargement : ni verrou fiable, ni détection d'écriture concurrente
(et aucune API propre à un navigateur, cf. « Identité de révision »). La réponse est donc
d'organisation — **un fichier = un propriétaire** — et le code la rend praticable.

- **Jalon partagé** : `properties.shared = { owner, owner_title, … }` sur un Jalon. Le rôle n'est
  jamais déclaré : *à moi* si `owner` est le `lot_id` de ce planning, *copie* sinon. La copie garde
  le **même `uid`** que l'original — c'est toute la mécanique d'appariement. Deux règles :
  publier exige une date-cible (sans elle la copie ne serait pas un jalon entrant) ; la copie porte
  l'engagement **en date**, jamais en T0 + X (les plannings n'ont pas le même T0).
- **Planning maître** : `meta.assembly = { lots: [...] }`, présent **seulement** dans un maître ;
  les nœuds venus d'un lot portent `properties.lot`. Un `.pert` ordinaire s'écrit comme avant.
- **Tout passe par un modèle abstrait** `{ nodes: { uid → … }, links: { "a>b" } }` : fusionner,
  calculer hors écran (`pertCollabCompute` — état global restauré en sortie), comparer. Les id LiteGraph, renumérotés d'un fichier à l'autre, n'y figurent pas.
- **Un seul chemin d'écriture**, `pertAsmReconcile(modèle)` : la synchronisation, le retrait d'un
  lot, le recalage des ancrages et la garde passent par lui. Il met à jour **en place** un nœud
  déjà connu (sa position est celle du pilote) et ne touche jamais un nœud du pilote.
- **La garde, plutôt qu'un verrou par voie d'édition.** `pertHistoryMark` est le seul point commun
  à toutes les modifications : il est enveloppé, et après chaque modification la signature du
  contenu des lots (propriétés + liens verrouillés, **pas la position**) est comparée à la dernière
  légitime ; si elle a bougé, le contenu est rétabli. Annuler, rétablir et charger restaurent un
  état légitime : on se **recale** dessus (`pertAsmRebase`) au lieu de le corriger — oublier ce
  recalage ferait défaire une annulation par la garde.
- **Lien verrouillé** = il touche l'intérieur d'un lot, ou relie deux nœuds de lots. Un lien entre
  un jalon partagé et un nœud du pilote reste au pilote : le jalon partagé *est* l'interface.
- **T0 par lot** : un lot dont le T0 diffère reçoit un jalon d'ancrage `j-t0-<lot_id>` branché sur
  ses racines (règle du jalon entrant, comme l'import par concaténation), rejoué si le T0 du
  maître change. Les cibles en T0 + X d'un lot sont converties en dates à la fusion.
- **Aucune règle de calcul nouvelle** : un jalon partagé est une échéance chez son producteur, un
  jalon entrant chez l'abonné, un point de passage dans le maître — trois lectures existantes.
- Deux filtres de plus, `lot` et `shared`, dont la valeur désigne un objet (comme `risk`).
- **Une seule source pour la revue** : `pertSharedRows()` alimente la fenêtre « Jalons partagés et
  lots », la barre de revue, le panneau **et** l'export Excel de la fenêtre — aucun ne peut dire
  autre chose que les autres. Cet export est fait pour être **collé** dans un autre outil (ERP) :
  une ligne par jalon, pas de fusion, vraies dates au format court du poste (`date-short`, format
  intégré n° 14 d'Excel), écarts en nombres, `uid` en colonne comme clé de rapprochement.
- **Quitter un abonnement** se fait de deux façons, à ne pas confondre : *retirer* la copie (elle
  disparaît avec ses liens) ou la *détacher* (elle reste, comme jalon ordinaire, sous un autre uid).

### Revue des engagements (`review.js`)

Un engagement entre lots ne se renégocie qu'**en revue**, avec son porteur, et les abonnements
sont croisés entre lots : les répercuter au fil de l'eau rendait incertaine la capture de toutes
les modifications. Le circuit est donc : décider en revue → clore → chaque lot applique la revue en
**une** passe → le maître vérifie à la synchronisation suivante.

- **Le relevé** vit dans `meta.review = { draft, journal, applied }` (clé déclarée aux quatre
  endroits) : la revue en cours, les revues closes (figées, avec l'engagement d'avant, le libellé,
  le porteur et la synthèse calculée à la clôture), les revues déjà appliquées ici. Une décision
  n'est enregistrée que si elle dit quelque chose (« maintenu » sans texte = rien).
- **Un seul chemin d'écriture** d'une décision, `pertReviewEdit`, qui porte les deux règles de
  cohérence (date saisie ⇒ « modifié » ; « maintenu » ou « à instruire » ⇒ date effacée).
- **Engagement en « T0 + X »** : la date (`due`) reste la valeur de référence (abonnés,
  simulation) ; `offset` l'accompagne quand le jalon est réglé en T0 + X chez son porteur
  (`pertReviewOffsetRef`). Dans un maître, le jalon d'un lot est converti en date à la fusion :
  `lot_due_offset` garde le décalage, et le T0 du lot vient de `meta.assembly`. Le porteur
  applique le décalage sans changer le réglage de son jalon.
- **Rien n'est appliqué avant la clôture.** La synthèse du compte rendu simule les décisions sur
  une copie (`pertCollabCompute`, état global restauré) : aucune règle de calcul nouvelle.
- **À la clôture**, le planning du pilote applique lui-même la revue à ce qui n'appartient pas à un
  lot (ses jalons publiés, ses abonnements) ; les jalons d'un lot restent à son fichier — la garde
  du maître les rétablirait de toute façon.
- **Côté lot**, `pertReviewApplyFrom` lit le journal du fichier désigné et applique, dans l'ordre
  de clôture, les revues absentes de `applied` : jalons publiés **et** abonnements. Idempotent.
  Dans la même passe (v0.33.3), il refait la mise à jour des abonnements depuis ce fichier
  (`pertSharedApplyRefresh(copies, [catalogue], décisions)`) : un seul cran d'annulation.
- **Corollaire** : `pertSharedApplyRefresh` (mise à jour des abonnements) garde l'engagement
  retenu et signale seulement un engagement publié différent. Les décisions de revue qu'on lui
  passe l'empêchent de prendre pour un écart l'ancien engagement que le fichier du pilote porte
  encore pour un lot qui n'a pas appliqué ; une prévision que le fichier relu ne connaît plus est
  conservée, pas effacée.
- **Retrait d'un lot** : les jalons qu'un autre lot attend restent, mais plus rien ne calcule leur
  date (`unbound` de `pertSharedRows`) — ils ne peuvent plus paraître non tenus, donc le périmètre
  « non tenus + marge faible » les inclut. `pertReviewRemovalImpact` (calculé sur la fusion sans le
  lot) alimente la confirmation du retrait ; `pertReviewLostItems` les décisions abandonnées à la
  clôture.
- **Contrôles du maître** : `pertReviewDecided` donne la dernière décision de chaque jalon ;
  l'engagement attendu d'une copie est cette décision s'il y en a une ; un porteur qui ne l'a pas
  appliquée est signalé (`pertReviewAnomalies`) ; un engagement qui bouge à la synchronisation est
  annoncé « décision de la revue » ou « modifié hors revue ».
- **Compte rendu** : l'écrivain `.pptx` de la vue stratégique, dont les tableaux acceptent
  désormais une hauteur par ligne (`rowHs`) et un texte sur plusieurs lignes (un paragraphe par
  ligne). Nom `[Réf_]AAAA_MM_JJ_CR_<titre>.pptx`, accents de la référence retirés par une
  expression construite par code (piège des échappements).

### Vue stratégique (`strategy.js`, `strategy_ui.js`, `export_pptx.js`)

Restituer le planning du pilote sans son détail : couloirs par lot, barres qui regroupent des
tâches, jalons partagés au premier plan. **Une lecture**, au même rang que l'avancement et les
risques : rien n'est écrit, ni dans le graphe ni dans `meta`.

- **Jalons conservés** : partagés, cochés « Afficher dans la vue stratégique »
  (`properties.strategic`, v0.36), du pilote (maître), typés en option. Le reste est *traversé*.
  La case est une propriété du NŒUD, pas une retouche de `meta.strategy` : elle voyage avec le
  jalon (un jalon de lot coché dans son planning l'est dans le maître) et se sauvegarde avec lui.
  Publier, s'abonner et détacher la mettent à `true` ; ne plus partager ne la remet jamais à
  `false` (décision utilisateur). Les retouches gardent le dernier mot pour masquer.
- **Regroupement DÉCLARÉ (v0.33)** : une barre = les tâches de même clé lot | groupe |
  macro-tâche (`properties.macro_task`) ; une tâche sans macro-tâche est sa propre barre. Le
  regroupement *calculé* des v0.31-v0.32 (fusion des parallèles et des enchaînements, chaque fusion
  contrôlée) a été **abandonné à l'usage** : juste au sens du graphe, il ne correspondait à aucune
  intention et l'utilisateur ne pouvait pas y « raconter » sa stratégie. Conséquence assumée : les
  garanties « ni boucle, ni dépendance inventée » ne tiennent plus par construction ; elles
  deviennent des **avertissements** (`pertStratWarnings` : barre prise dans une boucle de la vue —
  composantes fortement connexes —, ou jalons conservés reliés par la barre sans chemin dans le
  planning). « Aucune dépendance perdue » reste garanti et testé.
- **Réduction transitive séquentielle** : depuis que la vue peut boucler, les arêtes redondantes
  se retirent une à une sur le graphe déjà réduit — filtrer d'un coup en retirait deux qui se
  justifiaient mutuellement et perdait une dépendance (vu par le volet aléatoire du test).
- **Jalons posés sur une barre (v0.33.2)** : `m.host` (modèle) = barre de l'UNIQUE tâche voisine
  du jalon dans son lot (prédécesseur ou successeur), ou du prédécesseur d'un point de passage ;
  voisins DIRECTS ; plusieurs ACTIVITÉS de même groupe ET même macro-tâche non vide comptent pour
  une (extension validée le 26/11/2026), deux tâches sans macro-tâche pour deux. Deux jalons du même côté d'une même barre à moins de 5 % de la durée : aucun ne
  s'y pose. La mise en page met le jalon sur la rangée de sa barre ; la géométrie resserre l'axe
  pour qu'un libellé de fin de barre tienne à droite ; l'Excel compte le libellé dans l'emprise de
  la barre (le tassement des rangées ne met pas deux libellés l'un sur l'autre) et allonge la grille.
- **Points d'accroche** : chaque lien garde la fin des tâches qui l'émettent et le début de celles
  qui le reçoivent ; une flèche arrive donc au milieu d'une barre fusionnée quand c'est le cas.
- **Une seule scène pour deux dessins** : `pertStratScene` traduit la vue en rectangles, losanges,
  lignes et textes ; le SVG de la fenêtre et les formes PowerPoint en sont deux traductions. Un
  réglage de dessin se fait dans la scène, jamais dans l'un des deux traducteurs.
- **Le PowerPoint est un écrivain maison** (comme le XLSX) : un zip de XML, ordre des éléments
  imposé par le schéma. Formes natives, pas d'image : le pilote les retouche avant la réunion.
- **Découpage du travail (WBS, v0.33)** : `pertStratWbs` rend la hiérarchie lot › groupe ›
  macro-tâche › tâche, numérotée, en **dernière diapositive**. Calculé sur les activités elles-mêmes,
  pas sur le modèle de la vue : un WBS est **exhaustif**, une barre masquée par les retouches y reste.
  Seuls l'alias de groupe et l'ordre des couloirs sont repris, pour parler la langue de la vue.
  Même calcul pour l'onglet « WBS » de l'Excel, mais lignes complètes (un tableur se filtre :
  une cellule laissée vide y perdrait son rattachement).
- **L'Excel réutilise le Planning directeur** : sa feuille est construite à part
  (`pertPlanningDirecteurSheet`) et accepte, facultativement, les libellés des colonnes B/C, les
  couleurs des barres et une légende toute faite — l'export du PERT brut n'en est pas changé.
  v0.33.1 : couleur du **groupe** sur les barres, **une bande par sous-couloir** (rangées d'un
  groupe au pas de 16 pt au lieu d'une ligne de 22 pt chacune, rangées RECALCULÉES sur les
  emprises dessinées : deux barres contiguës partagent la rangée, alors que `pertStratLayout`
  garde un écart utile à l'écran), jalons **toujours sur leur
  engagement** (`it.fill` imposé : rouge non tenu, orange `low`, pilote seulement). La marge
  faible (`low` du modèle) se mesure **engagement − date prévue**, pas par la marge PERT : celle
  d'un jalon terminal vaut 0 quel que soit son engagement (LF = fin de projet).
- **Diapositive d'une vue haute** : la scène est redessinée sur une largeur proportionnée à sa
  hauteur (rapport de la zone utile 1200 × 578) avant la mise à l'échelle — sinon la réduction
  uniforme laissait une bande blanche à droite.
- **Jalon non alimenté** : posé sur son engagement dans les deux modes (`at`), sinon un jalon
  isolé s'afficherait à T0, la date que le moteur donne à un nœud sans lien.
- **Retouches du pilote** dans `meta.strategy` (clé déclarée aux quatre endroits habituels) :
  noms de groupes (un même nom réunit deux groupes), noms de barres, éléments masqués, ordre des
  couloirs. Clés = lot | groupe | `m:<macro-tâche>` ou `t:<uid de la tâche>` (barres, v0.33 :
  la clé « rang dans le temps » se décalait), uid (jalons), pour survivre aux synchronisations. Un seul chemin d'écriture, `pertStratEdit` (filtre + cran
  d'annulation).

### Fenêtres de rapport (`synthesis.js`, `suivi.js`, `risks.js`)

Le bouton **Synthèse** ouvre un menu de fenêtres au même patron (la vue stratégique et
« Vérifier le planning » sont décrites à part) :

- **Synthèse de planification** — le planning **tel qu'il est prévu** : vue d'ensemble, jalons
  entrants / sortants, agrégats par groupe (charge, coût, fin au plus tard), et un onglet
  **Analyse**. Ses quatre onglets deviennent **quatre chapitres** à l'impression.
- **Suivi d'avancement** — le même planning **confronté à la date du jour**. Il ne recalcule rien.
  La date du point est surchargeable (`window.pertSuiviToday`) : sans cette couture, ni test ni
  capture ne seraient reproductibles.
- **Risques** — le même planning vu par **ce qui peut le faire dérailler** : deux onglets,
  *par risque* (ce que chacun met en jeu) et *par tâche* (à combien de risques chacune est
  exposée). La seconde lecture est celle qui fait ressortir la tâche qui en concentre plusieurs.

Deux principes structurants. **L'onglet Analyse est fait pour s'enrichir** : un contrôle est un
objet `{ id, title, hint, columns, rows }` poussé dans une liste, le rendu est générique ; un
contrôle **sans anomalie n'est pas affiché** (une liste de choses à regarder, pas des cases vertes à
faire défiler) et chaque ligne doit **mener au(x) nœud(s)** concerné(s). **La coquille de fenêtre est
mutualisée** par des **classes** (`.synth-content`, `.synth-tabs`, `.synth-printing`) et non par les
ids de la synthèse — deux fenêtres coexistant, une règle `@media print` qui ciblerait un id
force-afficherait la fenêtre fermée sur le papier.

---

## 7. Import d'un autre planning (`import.js`, `import_pert.js`)

**Importer** n'est pas **Ouvrir** : on **concatène** un `.pert` au planning courant au lieu de le
remplacer. On ne peut donc pas passer par `graph.configure()`, qui repartirait d'un graphe vide :
chaque nœud est recréé (`LiteGraph.createNode` + recopie des `properties`), puis chaque lien
refait vers le **premier port d'entrée libre** de la cible — les entrées sont dynamiques, le rang
sérialisé n'a pas de sens dans le graphe d'accueil.

`import.js` garde un **registre des formats** (`pertRegisterImportFormat`, même patron que
l'export) et les deux règles communes à tout import, décidées le 08/07/2026 :

- **T0 = le plus ancien des deux + ancrage.** Le bloc qui commençait le plus tard reçoit un jalon
  d'entrée daté de son T0 d'origine, branché sur ses racines (`pertAnchorRoots`) : la règle
  « jalon entrant » du moteur fait le reste, **aucune date absolue ne bouge**. Une racine déjà
  ancrée n'est pas rebranchée (elle perdrait son statut de jalon entrant).
- **L'unité du projet n'est jamais écrasée en silence** : si elle diffère et que le planning n'est
  pas vide, l'utilisateur choisit — convertir les durées (pivot en jours ouvrés : semaine = 5 j,
  mois = 261/12 j), les garder telles quelles, ou annuler.

Groupes et couleurs : conservés (un groupe déjà connu garde la couleur **du projet courant**, avec
un avertissement) ou rattachés à un groupe unique ; `pertApplyGroup` tranche dans les deux cas.
Les uid du fichier peuvent entrer en collision avec ceux du projet (même fichier importé deux
fois) : `pertEnsureUids` les dédoublonne. Tant qu'un seul format est inscrit, le bouton ouvre
directement le sélecteur de fichier ; la fenêtre de choix revient d'elle-même au second format.

---

## 8. Exports (`export*.js`)

Un **seul bouton** ouvre une fenêtre listant les formats (liste data-driven
`PERT_EXPORT_FORMATS` + `pertRegisterExportFormat`, triée par `order`).

- **PNG / PDF** : **rendu hors-écran** indépendant du zoom (un `LGraphCanvas` temporaire calé sur
  la boîte englobante, fond blanc, un seul `draw`), puis `toDataURL` / jsPDF (A4, `compress:true`).
- **CSV** : dump brut, séparateur `;`, décimales `,`, BOM UTF-8.
- **XLSX** : un `.xlsx` est un **ZIP de XML** → **mini-writer maison sur fflate**
  (`export_xlsx.js`, `pertXlsxBuild`) : cellules texte/nombre/date/formule, styles (formats date,
  `0.00`, fills, polices, bordures, alignements) dédupliqués, `sharedStrings`, hauteurs de ligne,
  cellules fusionnées, panneaux figés, mise en page — et **formes flottantes DrawingML**
  (`shapes`, ancrage `twoCellAnchor`). **Pas de SheetJS** (Apache-2.0, exclu par « MIT
  uniquement »). Tout ce qui a été ajouté en v0.23 est **optionnel** : un appelant qui ne passe
  que `{ name, cols, rows }` produit le classeur d'avant, octet pour octet.
  > L'ordre des éléments d'une `<worksheet>` est **imposé par le schéma OOXML** (`sheetPr`,
  > `sheetViews`, `sheetFormatPr`, `cols`, `sheetData`, `mergeCells`, `printOptions`,
  > `pageMargins`, `pageSetup`, `drawing`). Excel refuse d'ouvrir un classeur qui s'en écarte
  > **sans dire lequel** est en cause : la séquence est écrite une fois pour toutes dans
  > `pertXlsxBuild`, ne pas y insérer un élément « au plus commode ».
- **Gantt chargé** et **MS Project (MSPDI XML)** partagent `pertScheduleModel()` (tri groupes par
  ES précoce, classement jalons entrée/sortie, colonnes de périodes, liens). Aucune bibliothèque
  `.mpp` native n'existant côté navigateur (MIT/offline), MS Project est produit en **MSPDI XML**
  écrit à la main.
  > **MS Project REPLANIFIE à l'import** — il ne relit pas les dates fournies. Une tâche
  > auto-planifiée est « dès que possible » : le `<Start>` d'une tâche **sans prédécesseur** est
  > écrasé par le début du projet (c'est ainsi que les jalons d'entrée s'empilaient sur T0), et
  > celui d'une tâche **avec** prédécesseurs est de toute façon recalculé. D'où les deux règles de
  > v0.23.2 : une date ne « tient » qu'accompagnée d'une **contrainte** (SNET) — posée sur les
  > tâches sans prédécesseur et sur les tâches anticipées, les seules dont l'amont ne dicte pas la
  > date — et la cible d'un jalon de **sortie** part dans `<Deadline>`, pas dans `<Start>` (celle
  > d'un jalon d'**entrée** reste une donnée d'entrée : aucune deadline, cf. son LF non borné).
  > Corollaire : **MSPDI ne transporte aucune mise en forme** (la couleur des barres vit dans le
  > `.mpp`) → groupe et couleur partent en **champs personnalisés** `ExtendedAttribute`
  > (Texte1/Texte2), déclarés **avant** `<Tasks>` — l'ordre des éléments y est imposé comme en
  > OOXML.
- **Planning directeur** (`export_planning_directeur.js`, v0.23) : transposition du PERT sur un
  canevas calendaire (une colonne = un mois, en-tête années/trimestres/mois, zébrage, panneaux
  figés, paysage). Trois règles de cadrage le gouvernent, décidées avec l'utilisateur et à ne pas
  défaire sans nouvel arbitrage :
  1. **Abscisse = les dates** (ES → EF, cible pour un jalon) ; **ordonnée = le canvas**
     (`pos[1]` du nœud, à l'échelle près). Aucun regroupement, aucun tri, aucun ré-empilement.
     Le `x` du canvas ne sert qu'aux **Labels**, qui n'ont pas de date : leur abscisse passe par
     une régression `x → position en mois` ajustée sur les nœuds datés (`pertPdLabelXFit`).
  2. Les **colonnes B et C restent vides**, mises en forme, à remplir par l'utilisateur : le
     canevas a deux niveaux de nomenclature là où PertFlow n'a que le groupe.
  3. **Aucun lien** tracé ; **légende** des couleurs en haut à gauche.

  Les **bandes** (`bands`) sont une *lecture* de l'agencement, pas une réorganisation : les nœuds
  dont les boîtes se chevauchent verticalement partagent une ligne de classeur, le vide entre deux
  bandes est partagé par moitié. Le plafond `PERT_PD_MAX_GAP_PT` ne borne que **cette marge** —
  plafonner la hauteur totale comprimerait le contenu et ferait se recouvrir deux nœuds distincts
  d'une même bande.

  > **Pourquoi les barres ne sont pas des cellules colorées** (contrairement au Gantt chargé) : une
  > tâche démarre au milieu d'un mois. La coloration de cellule oblige à arrondir à la colonne ;
  > l'ancrage `twoCellAnchor` place la forme à `(colonne, décalage dans la colonne)` et rend la
  > date exacte. Corollaire précieux : une mauvaise estimation de la largeur rendue d'une colonne
  > ne fausse que la fraction interne, elle **ne se cumule pas** le long de la grille.
- Téléchargements via `pertDownloadBlob` (objet URL, fonctionne en `file://`).

---

## 9. Packaging (`scripts/build-bundle.js`)

Le développement se fait sur la structure `index.html` + `src/` + `lib/`. Un **script Node natif
sans dépendance** produit le **livrable autonome** `dist/pertflow.html` en **inlinant** les
`<link>`/`<script>` (avec garde-fou : échec s'il reste une référence `lib/`/`src/`/`css/`). Il
injecte `window.PERTFLOW_BUILD = { date, tag }` (lu par la popup « À propos »). Le bundle est
**versionné** et régénéré en fin de session.

### Ce que le bundle porte en plus des sources

Deux choses n'existent **que** dans le bundle, injectées au build — c'est délibéré, car c'est le
bundle qui circule :

| Injection | Pourquoi pas dans `index.html` |
|---|---|
| **`Content-Security-Policy`** (`default-src 'none'`, `connect-src 'none'`…) | En développement les scripts sont des fichiers séparés chargés en `file://`, que `script-src 'unsafe-inline'` bloquerait : l'application ne démarrerait plus. Dans le bundle tout est en ligne. |
| **Crédits et licences** des trois bibliothèques | La licence MIT impose de faire voyager la mention de copyright avec les copies ; c'est le fichier distribué qui est une copie. |

La CSP est la **seconde barrière** du constat C-01 (cf. §2) : le build « core » supprime le code
fautif, `connect-src 'none'` en interdit l'effet — y compris pour du code à venir. Les deux sont
indépendantes à dessein. Une CSP échoue en **silence** côté utilisateur (fonction morte, aucune
erreur visible) : le contrôle qui l'attrape est `tools/smoke-securite.js`, qui produit un export
réel et exige zéro violation.

Les deux injections sont ancrées sur le `<meta charset>` d'`index.html`. Un remaniement du `<head>`
les rendrait sans effet **sans rien casser** — d'où un garde-fou qui **refuse d'écrire le bundle**
si l'ancre a disparu (comme les deux refus de `make-release.js`).

### Audit de sécurité rejouable (`tools/audit-securite.js`)

`node tools/audit-securite.js` refait, sur le fichier du jour, les contrôles du dossier remis à une
DSI : empreintes, **provenance comparée aux paquets npm officiels** (la version de chaque
bibliothèque est *déduite de son empreinte*, jamais lue dans un numéro déclaré), vulnérabilités
connues (base OSV), inventaire des API à effet de bord, reproductibilité du bundle depuis ses
sources, et **comportement observé** dans un vrai navigateur (planning forgé + parcours complet).
Sortie : `dist/audit/audit-securite-<tag>.html` et `.pdf`, **gitignorés** et absents de l'archive —
document de travail daté, remis sur demande, pas une certification qui accompagnerait le produit.

Deux règles y sont structurantes : **les contrôles réseau ne font jamais échouer l'audit** (un
poste verrouillé n'a pas accès à npm — ils rendent « non vérifié », et le rapport le dit), et
**aucun attendu n'est codé en dur** (un attendu recopié d'une version antérieure ferait passer
pour vérifié ce qui ne l'est plus).

---

## 10. Récapitulatif des choix et de leurs raisons

| Choix | Raison |
|---|---|
| Pas de modules ES6, tout en global via `<script src>` | Ouverture `file://` sans serveur (CORS) |
| `FileReader` au lieu de `fetch` | Lecture de fichiers locaux en `file://` |
| fflate pour lire **et** écrire les Excel | MIT, déjà nécessaire à l'import ; évite SheetJS (Apache-2.0) |
| MS Project en MSPDI XML | Aucune lib `.mpp` native MIT/offline en navigateur |
| Valeurs PERT recalculées, non sérialisées | Cohérence garantie au chargement |
| Rendu de nœuds/liens custom sur l'instance | Coller au PERT sans patcher LiteGraph |
| Snapshots pour l'undo **et** l'autosave | Un seul mécanisme robuste et exhaustif |
| Autosave en `localStorage` | Seul stockage persistant possible en `file://` |
| Layout manuel (jamais auto) | Ne jamais casser un placement à la main |
| Filtre et onglets = **état de vue**, hors `.pert` | Un fichier décrit un planning, pas une session de travail |
| Avancement **hors de tout calcul** | Le PERT reste l'objectif : le renseigner ne doit rien déplacer |
| Charge : un **mode** de saisie, pas deux valeurs libres | Le mode dit l'invariant quand la durée bouge ; deux valeurs stockées sans lui divergeraient |
| Filtre qui **estompe** au lieu de masquer | Garder le planning lisible dans son ensemble |
| Relier par **recherche**, pas seulement à la souris | Au-delà d'un écran, tirer un lien devient une manœuvre géométrique pour une relation logique |
| Cycle refusé **avant** la création du lien | Un cycle empêche tout calcul : le planning entier deviendrait muet sur un clic |
| LiteGraph en build **« core »** | Un `.pert` ne doit pouvoir instancier que les 3 types de PertFlow |
| CSP injectée **au build**, pas dans les sources | Le bundle est ce qui circule ; en `file://` la même règle casserait le mode développement |
| Révision et historique **dans le fichier**, avancés au seul geste de sauvegarde | Le fichier circule seul ; l'autosave et l'undo ne sont pas des versions |
| Un `uid` sur **tous** les nœuds | Reconnaître un nœud d'un fichier à l'autre ; l'id LiteGraph est renuméroté à l'import |
| Empreinte en **JS pur** (cyrb53), aucune API propre à un navigateur | Parc hétérogène : une fonctionnalité ne doit pas dépendre d'un navigateur particulier |

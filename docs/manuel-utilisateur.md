# Manuel utilisateur — PertFlow

**PertFlow** est un outil de planification **PERT** qui fonctionne entièrement dans votre
navigateur, **sans installation ni serveur**. Vous construisez visuellement un réseau de tâches
et de jalons reliés par des dépendances ; PertFlow calcule automatiquement les dates, les marges
et le chemin critique, puis vous permet d'exporter le résultat (image, PDF, Excel, MS Project…).

- **100 % hors ligne** : il suffit d'ouvrir le fichier `pertflow.html` par un double-clic.
  Aucune connexion réseau n'est requise.
- **Aucune donnée n'est envoyée** : tout reste sur votre poste.

> **Vocabulaire.** Un planning PertFlow est constitué de **nœuds** — les boîtes posées sur la zone
> de dessin (le *canvas*) — reliés par des **liens** (les dépendances). Il existe **quatre types
> de nœuds** : **Activité** (une *tâche*, qui a une durée), **Jalon** (une échéance instantanée),
> **Label** (une note libre) et **Risque** (une période d'exposition, §14). Dans ce manuel,
> « **tâche** » désigne toujours un nœud **Activité**, et le bouton **➕ Insérer ▾** de la barre
> d'outils crée ces quatre types de nœuds.

> 💡 Ce manuel illustre l'application avec un projet d'exemple « Nouveau produit ».

---

## Table des matières

1. [Prise en main rapide (quick start)](#1-prise-en-main-rapide-quick-start)
2. [L'interface](#2-linterface)
3. [Les types de nœuds](#3-les-types-de-nœuds)
4. [Le moteur de calcul PERT](#4-le-moteur-de-calcul-pert)
5. [Le panneau Propriétés](#5-le-panneau-propriétés)
6. [Organisation et lisibilité du planning](#6-organisation-et-lisibilité-du-planning)
7. [Regroupement métier (groupes et couleurs)](#7-regroupement-métier-groupes-et-couleurs)
8. [Estimation des coûts](#8-estimation-des-coûts)
9. [Importer un autre planning PertFlow](#9-importer-un-autre-planning-pertflow)
10. [Sauvegarde, ouverture et récupération](#10-sauvegarde-ouverture-et-récupération)
11. [Exporter le planning](#11-exporter-le-planning)
12. [La synthèse du planning](#12-la-synthèse-du-planning)
13. [Le suivi d'avancement](#13-le-suivi-davancement)
14. [La gestion des risques](#14-la-gestion-des-risques)
15. [Travailler à plusieurs](#15-travailler-à-plusieurs)
16. [Les paramètres du projet](#16-les-paramètres-du-projet)
17. [Raccourcis clavier](#17-raccourcis-clavier)
18. [Questions fréquentes](#18-questions-fréquentes)

---

## 1. Prise en main rapide (quick start)

Objectif : créer un premier PERT en quelques minutes. Suivez les étapes ci-dessous, chacune
illustrée par une capture d'écran.

**Étape 1 — Ouvrez PertFlow.** Double-cliquez sur `pertflow.html` : l'application s'ouvre dans
votre navigateur, sans rien installer.

**Étape 2 — Réglez la date de début et l'unité.** Cliquez sur **⚙ Paramètres**, saisissez la
**Date de début (T0)** de votre projet et l'**unité de durée** (jours, semaines ou mois), puis
**Valider**.

![Étape 2 — le dialogue Paramètres (T0 et unité)](images/manuel/qs-2-parametres.png)

**Étape 3 — Ajoutez une tâche.** Cliquez sur **➕ Insérer ▾** dans la barre d'outils, puis
sur **▭ Activité**. Un nœud
apparaît au centre. Il est sélectionné : le **panneau Propriétés** (à droite) affiche ses champs.

![Étape 3 — une première tâche ajoutée, sélectionnée](images/manuel/qs-3-activite.png)

**Étape 4 — Renseignez la tâche.** Dans le panneau, saisissez le **Libellé** (nom de la tâche) et
la **Durée**. Ajoutez au besoin un **Responsable**, un **Groupe** et une **couleur**.

![Étape 4 — le libellé, la durée et le responsable saisis](images/manuel/qs-4-proprietes.png)

**Étape 5 — Ajoutez d'autres tâches et reliez-les.** Tirez un trait depuis le **point de sortie**
(à droite d'un nœud) vers le **point d'entrée** (à gauche) d'un autre nœud pour créer une
**dépendance** (« celui-ci doit finir avant que celui-là commence »).

![Étape 5 — une deuxième tâche reliée à la première](images/manuel/qs-5-lien.png)

> Quand les deux nœuds ne tiennent plus ensemble à l'écran, ne cherchez pas à les rapprocher :
> faites un **clic droit** sur l'un d'eux et choisissez **🔗 Relier à…** pour désigner l'autre
> par son nom (voir §5).

**Étape 6 — Ajoutez un jalon de fin.** Faites **➕ Insérer ▾ → ◈ Jalon**, reliez-y la dernière tâche, et
donnez-lui éventuellement une **date-cible** à tenir.

![Étape 6 — un jalon de livraison relié, avec sa date-cible](images/manuel/qs-6-jalon.png)

**Étape 7 — Lisez les résultats.** Chaque tâche affiche sa **date de fin au plus tôt** et sa
**marge**. Le **chemin critique** est tracé en **rouge**. La **barre de statut** (en bas) indique
la fin de projet, le nombre de tâches et les coûts.

![Étape 7 — les dates calculées, le chemin critique en rouge et le panneau des valeurs](images/manuel/qs-7-resultats.png)

**Étape 8 — Rangez le planning.** Cliquez sur **⇥ Réorganiser (axe du temps)** (voir §6) pour
replacer chaque nœud sous sa date, puis **🔍 Tout afficher** pour cadrer l'ensemble à l'écran.

![Étape 8 — le planning réorganisé et cadré à l'écran](images/manuel/qs-8-reorganiser.png)

**Étape 9 — Sauvegardez.** Cliquez sur **💾 Sauvegarder** (ou `Ctrl+S`) : une petite fenêtre
demande votre nom — une seule fois, il est ensuite retenu — et un **commentaire facultatif** sur ce
qui a changé. **Entrée** valide : le projet est téléchargé au format `.pert` (rechargeable plus
tard via **📂 Ouvrir**), et la sauvegarde est inscrite dans son historique (§10).

![Étape 9 — la fenêtre de sauvegarde, nom et commentaire remplis](images/manuel/qs-9-sauvegarde.png)

Vous savez désormais construire un PERT. Les sections suivantes détaillent chaque fonctionnalité.

---

## 2. L'interface

![Aperçu général de PertFlow](images/manuel/apercu-general.png)

L'écran se compose de quatre zones :

- **La barre d'outils** (en haut) — tous les boutons d'action (voir ci-dessous).
- **Le canvas** (au centre) — la zone de dessin où vivent les nœuds et leurs liens.
- **Le panneau Propriétés** (à droite) — les champs du nœud sélectionné (voir §5).
- **La barre de statut** (en bas) — T0, unité, nombre de tâches, fin de projet, coûts, et un
  rappel des principales actions.

### Les boutons de la barre d'outils

| Bouton | Rôle |
|---|---|
| **➕ Insérer ▾** | Ouvre un menu des quatre objets du planning : **▭ Activité** (une tâche, §3), **◈ Jalon** (une échéance ou un point de contrôle), **❏ Label** (une zone de texte libre) et **⚠ Risque** (§14). L'objet est créé **au centre de la vue**, déjà **sélectionné** : ses champs s'ouvrent dans le panneau Propriétés, prêts à remplir. Il en va de même d'un objet ajouté par clic droit sur le fond, **dupliqué** (clic droit › Dupliquer) ou collé seul (`Ctrl+V`). |
| **⇥ Réorganiser (axe du temps)** | Replace chaque nœud sous sa date, en conservant sa hauteur (voir §6). |
| **➖ / ➕** | Dézoome / zoome (utile sans molette de souris). |
| **🔍 Tout afficher** | Ajuste le zoom pour voir tout le planning. |
| **▦ Grille** | Active/désactive la grille aimantée (alignement des nœuds au déplacement). |
| **🔎 Filtre** | Met en évidence un groupe, une couleur, un responsable ou un état d'**avancement** (voir §6). |
| **⚙ Paramètres** | Ouvre les réglages du projet (T0, unité, styles, coûts…). |
| **📥 Importer** | Ajoute au planning courant le contenu d'un autre fichier `.pert` (voir §9). |
| **📂 Ouvrir** | Charge un fichier `.pert`. |
| **💾 Sauvegarder** | Télécharge le projet au format `.pert`, après une fenêtre qui demande votre nom et un commentaire facultatif (§10). |
| **⬇ Exporter** | Ouvre la fenêtre d'export (image, PDF, Excel, MS Project…). |
| **↶ Annuler / ↷ Rétablir** | Annule / rétablit la dernière action (Ctrl+Z / Ctrl+Y). |
| **📊 Synthèse ▾** | Ouvre la **synthèse de planification** (§12), le **suivi d'avancement** (§13), les **risques** (§14), la **vue stratégique** (§15) ou **🩺 Vérifier le planning** (§4, « Les boucles et la vérification du planning »). |
| **ℹ À propos** | Auteur, licence et version. |

### Se déplacer dans le canvas

- **Déplacer la vue** : cliquez-glissez sur le fond vide.
- **Zoomer** : molette de la souris (ou boutons ➖/➕).
- **Déplacer un nœud** : cliquez-glissez sur le nœud.
- **Sélection multiple** : cliquez-glissez sur le fond pour tracer un rectangle de sélection,
  ou `Ctrl+A` pour tout sélectionner. Pour **déplacer tout un groupe** sélectionné, cliquez-glissez
  simplement l'un de ses éléments (les autres suivent).
- **Clic droit** : menu contextuel (ajouter un nœud sous le curseur, réorganiser, **aligner une
  sélection**… voir §6).

---

## 3. Les types de nœuds

### Nœud Activité (tâche)

![Anatomie d'un nœud Activité](images/manuel/noeud-activite.png)

Une **Activité** représente une tâche qui **prend du temps** (une durée). Elle se lit ainsi :

- **En-tête coloré** : le nom de la tâche + le **responsable** (précédé de 👤). La couleur
  reflète le **groupe** métier (voir §7). Une **pastille** peut y apparaître en haut à droite :
  c'est le marqueur d'**avancement** (voir §13).
- **Durée** : exprimée dans l'unité du projet (jours, semaines ou mois).
- **Fin t.tôt** : la **date de fin au plus tôt** calculée (voir §4).
- **Marge** : le nombre d'unités de « jeu » avant que la tâche ne retarde le projet.
  - Fond **vert** = il reste de la marge.
  - Fond **rouge** + **bordure rouge** = marge nulle → la tâche est **sur le chemin critique**
    (tout retard décale la fin du projet).

### Nœud Jalon

![Un jalon de sortie avec un tag](images/manuel/noeud-jalon.png)

Un **Jalon** est un **point instantané** (durée nulle) : une échéance, une livraison, une revue.
Il se reconnaît à sa forme arrondie avec un **coin « drapeau »** et un losange ◆ devant son nom.
Il peut porter :

- une **cible** à tenir, exprimée au choix par une **date calendaire** ou en **« T0 + X »**
  (voir §4) — le nœud affiche l'une ou l'autre : `Cible : 01/10/26` ou `Cible : T0+6 mois` ;
- un **tag** de type (aucun / **DOTD** / **COTD** / **Ingénierie**), affiché sous forme de
  **pastille colorée** — utile pour marquer les jalons contractuels majeurs ;
- la case **Afficher dans la vue stratégique** : le jalon y figure alors au même titre qu'un
  jalon partagé (§ « Restituer la stratégie »), même s'il n'est partagé avec personne. Publier
  un jalon coche la case, et elle reste cochée si vous cessez de le partager ;
- une liste de **livrables** — ce qui est remis à cette échéance. Le nœud n'en affiche que le
  **nombre** (`3 livrables`) ; leur détail vit dans le panneau (§5) et dans la synthèse (§12).

Le coin du jalon change de couleur selon la **tenue de la cible** :
**vert** (tenue confortablement), **orange** (juste tenue) ou **rouge** (ratée).

> Les rôles des jalons (entrant, sortant, point de contrôle) et la notion de cible sont
> détaillés au §4.

### Nœud Label

Un **Label** est une simple **zone de texte** (rectangle en pointillés) pour documenter le
planning (titre de phase, hypothèse, légende…). Il n'a **pas de lien** et **n'entre pas** dans
le calcul PERT.

![Trois Labels avec des mises en forme différentes](images/manuel/label-mise-en-forme.png)

Un Label se **met en forme** librement (les réglages sont dans le panneau Propriétés, voir §5) —
c'est une aide **visuelle**, sans aucun effet sur le calcul :

- **Taille du texte** — boutons **− / +**.
- **Alignement du texte** — **gauche**, **centré** ou **droite**.
- **Texte en gras** — case à cocher, applique le gras à tout le texte.
- **Couleur du texte** et **couleur du fond** de l'encadré, indépendamment l'une de l'autre.

> À la différence de la couleur d'une **tâche** (qui sert à regrouper et à filtrer, voir §7), la
> couleur d'un Label est **purement décorative** : elle n'entre dans **aucun filtre**.

Vous pouvez aussi **redimensionner** un Label à la main (poignée en bas à droite) : sa taille est
alors **figée** et n'est plus recalculée automatiquement quand vous éditez le texte.

### L'aimantation des bords

Quand vous **relâchez** un Label à quelques pixels du bord d'une tâche, d'un jalon ou d'un autre
Label, il **s'y aligne exactement**. Bords gauche, droit, haut, bas et centres sont pris en compte,
et les deux axes fonctionnent indépendamment : un Label peut se caler horizontalement sur une tâche
et verticalement sur une autre. Éloignez-le de plus d'une dizaine de pixels et il reste où vous
l'avez posé.

> L'aimantation ne concerne **que les Labels**. C'est délibéré : sur une tâche ou un jalon, la
> position horizontale **porte le temps** — les aimanter les déplacerait dans le calendrier.

---

## 4. Le moteur de calcul PERT

C'est le cœur de PertFlow : à partir des durées et des dépendances, il calcule automatiquement
**quand** chaque tâche peut/doit se dérouler, et **où sont les marges de manœuvre**. Le calcul
est **recalculé en continu** à chaque modification.

### T0 et unités

- **T0** est la **date de référence du projet** (réglée dans Paramètres) : l'origine à partir
  de laquelle tout se compte (« livraison à T0 + 6 mois »). C'est la **référence contractuelle**,
  celle sur laquelle toute l'équipe s'accorde.
- T0 est le point de départ **par défaut** des tâches qui n'ont aucun prédécesseur, mais ce
  **n'est pas une barrière** : des travaux peuvent être **engagés avant T0** (voir
  « Anticiper des travaux avant T0 » plus bas).
- L'**unité** de durée est **jours**, **semaines** ou **mois** :
  - jours et semaines sont des durées exactes (1 semaine = 7 jours) ;
  - les **mois** sont des **mois calendaires réels** (les longueurs de mois et les années
    bissextiles sont gérées) — important pour les projets longs.

En interne, PertFlow raisonne en **unités depuis T0**, puis convertit en **dates calendaires**
pour l'affichage.

### Dates au plus tôt / au plus tard, marges

Pour chaque tâche, PertFlow calcule quatre repères :

- **Début au plus tôt (ES)** = la date la plus précoce à laquelle la tâche peut commencer =
  la **plus tardive des fins** de ses prédécesseurs.
- **Fin au plus tôt (EF)** = ES + durée.
- **Fin au plus tard (LF)** = la date à ne pas dépasser sans retarder le projet.
- **Début au plus tard (LS)** = LF − durée.

La **Marge** (slack) = **LF − EF** (aussi égale à **LS − ES**) : le « jeu » disponible, c'est-à-dire
de combien la tâche peut **glisser** sans repousser la fin du projet.

Le schéma ci-dessous résume cette **anatomie des dates** d'une tâche. La barre verte est la tâche
**au plus tôt** (de ES à EF) ; la même durée, poussée le plus tard possible, va de LS à LF ; l'écart
entre les deux est la **marge**.

![Anatomie des dates d'une tâche : ES, EF, LS, LF et la marge](images/manuel/pert-anatomie-dates.png)

> **À retenir.** Une **marge nulle** (la tâche ne peut pas glisser du tout) signifie que la tâche est
> **critique** : tout retard sur elle retarde la fin du projet.

**Comment ces dates se propagent-elles ?** Le calcul se fait en deux passes :

- **Passe avant (les dates « au plus tôt »)** — de gauche à droite : le **début au plus tôt** d'une
  tâche est la **fin au plus tôt la plus tardive** de ses prédécesseurs (elle attend que *tous* soient
  finis).

  ![Le début au plus tôt d'une tâche = la plus tardive des fins de ses prédécesseurs](images/manuel/pert-propagation-dates.png)

- **Passe arrière (les dates « au plus tard »)** — de droite à gauche, en repartant de la fin du
  projet : la **fin au plus tard** d'une tâche est le **début au plus tard le plus précoce** de ses
  successeurs (elle ne doit pas les mettre en retard).

Ces quatre repères (ES / EF / LS / LF), la marge et le coût estimé sont affichés dans la section
**Valeurs calculées / Chemin critique** du panneau Propriétés lorsqu'une tâche est sélectionnée :

![L'onglet Synthèse affiche ES, EF, LS, LF, la marge et le coût de la tâche sélectionnée](images/manuel/ch4-panneau-calcul.png)

### Le chemin critique

Le **chemin critique** est la **chaîne de tâches sans marge** : tout retard sur l'une d'elles
retarde la fin du projet. PertFlow le trace **en rouge** :

- **sans sélection**, c'est le chemin de **marge minimale** de l'ensemble du projet ;
- **quand vous sélectionnez une tâche**, PertFlow trace le chemin **contraignant** qui aboutit
  à cette tâche (pratique pour comprendre « qu'est-ce qui pilote cette date ? »).

![Le chemin critique tracé en rouge à travers le planning](images/manuel/ch4-chemin-critique.png)

La barre de statut indique le **nombre de tâches** du chemin critique et son **coût**.

### Les jalons : entrants, sortants, points de contrôle

Un jalon se comporte différemment selon **sa position dans le réseau** — c'est une subtilité
importante :

- **Jalon entrant** (aucun lien entrant, au moins un lien sortant, et une **date-cible**) :
  il modélise une **contrainte externe** qui **amorce** une chaîne — par exemple la livraison
  d'un prototype, un feu vert de la direction, un jalon fournisseur. Sa cible **fixe le
  démarrage** des tâches en aval (elles ne partent pas à T0, mais à cette date). Dans l'exemple,
  « Cahier des charges » et « Feu vert direction » sont des jalons entrants.
  Sa cible peut être **antérieure à T0** — c'est la façon la plus lisible de déclarer des
  travaux anticipés (voir plus bas).
- **Jalon de sortie / terminal** (avec des liens entrants) : il marque une **échéance** en bout
  de chaîne. Sa date-cible **borne la fin au plus tard** (LF) mais **ne force pas** son démarrage.
- **Point de contrôle intermédiaire** (jalon au milieu d'une chaîne) : sa date-cible ne fait que
  **borner le LF** ; son début reste piloté par la fin de ses prédécesseurs.

### La cible d'un jalon : date calendaire **ou** « T0 + X »

Un jalon peut exprimer sa cible de **deux façons**, au choix, dans le panneau Propriétés. Un jalon
**neuf** s'ouvre en **« T0 + X »** (depuis la v0.29.1) ; un jalon déjà saisi en date le reste.

| Mode | Quand l'utiliser | Ce que le nœud affiche |
|---|---|---|
| **Date calendaire** | l'échéance est arrêtée (contrat signé, date fournisseur connue) | `Cible : 01/10/26` |
| **T0 + X** | **stratégie globale** : on raisonne en « à T0 + 6 mois » avant de figer les dates | `Cible : T0+6 mois` |

![Une cible saisie en « T0 + X », avec le rappel de la date correspondante](images/manuel/jalon-cible-t0plusx.png)

En mode « T0 + X », le panneau rappelle en dessous la **date à laquelle cela correspond**
(« Soit le … »), recalculée dès que vous changez T0 dans Paramètres. **X peut être négatif**
(`T0 − 3`) : c'est ainsi qu'on pose un jalon **avant** T0, par exemple un déblocage de budget
d'anticipation.

> **Les deux saisies cohabitent.** Passer en « T0 + X » ne détruit pas la date que vous aviez
> saisie, et inversement : vous pouvez caler tout votre planning en T0+X, puis basculer les
> jalons un à un en dates calendaires à mesure qu'elles se figent.

Pour le **calcul**, les deux modes sont **strictement équivalents** : une cible à « T0 + 6 mois »
et la date calendaire correspondante donnent exactement les mêmes résultats.

### La tenue de la cible

Quand un jalon porte une **cible**, PertFlow compare la date **calculée** à la **cible** :

- si la cible est **tenue avec une marge confortable** → coin/pastille **vert** ;
- si elle est **juste tenue** → **orange** ;
- si elle est **ratée** (le calcul dépasse la cible) → **rouge**, alerte visuelle.

> ⚠️ Une **marge négative** signifie qu'une échéance imposée est **infaisable** en l'état :
> elle s'affiche en rouge pour vous alerter.

> Un **jalon entrant** fait exception : sa cible est une **donnée d'entrée** (« le budget est
> débloqué le 12/01 »), pas un engagement à tenir. Il n'est donc jamais signalé comme « raté »
> et ne consomme pas la marge du projet.

### Anticiper des travaux avant T0

Quand un jalon n'est pas tenu, le premier réflexe est de **travailler le chemin critique** pour
regagner de la marge. Sur les projets d'envergure, un levier classique consiste à **anticiper**
certains travaux : les engager **avant T0**, l'entreprise assumant leur coût parce que le projet
le vaut. **T0 ne bouge pas** — il reste la référence contractuelle commune.

Prenons ce planning : l'approvisionnement dure 3 mois, puis la conception 4 mois, puis
l'intégration 2 mois. La livraison client est engagée à **T0 + 6 mois**… mais le calcul tombe à
T0 + 9. **Tout est rouge, marge −3 mois** :

![Avant : la cible est ratée de 3 mois](images/manuel/anticipation-avant.png)

L'approvisionnement ne dépend de rien : il peut être lancé **avant** le début officiel du projet.
Il suffit de cocher **« Tâche anticipée (avant T0) »** dans son panneau :

![Après : la tâche est passée avant T0, la cible est tenue](images/manuel/anticipation-apres.png)

La tâche a **reculé toute seule** à T0 − 3, la chaîne en aval a gagné 3 mois et **la cible est
tenue**. Deux repères apparaissent sur le canvas :

- le **trait vertical T0**, légendé avec sa date ;
- la **bande hachurée** à sa gauche : la zone des **travaux anticipés**.

**Comment PertFlow place une tâche anticipée.** Elle est planifiée **au plus tard** — « juste à
temps » : elle se cale pour **finir exactement quand l'aval en a besoin**, sans décaler celui-ci
d'un seul jour. Vous n'avez aucune date à calculer. Deux conséquences utiles :

- si un **prédécesseur** l'empêche de reculer (par exemple un jalon d'entrée à T0), PertFlow
  **renonce à l'anticiper** et la replace au plus tôt : l'enchaînement reste toujours cohérent ;
- une tâche anticipée **hérite de la marge de son successeur** — elle n'apparaît donc jamais en
  « faux » chemin critique.

**L'autre façon d'anticiper : le jalon d'entrée.** Plutôt que de cocher des tâches une à une, vous
pouvez poser un **jalon** daté **avant T0** (en date, ou en `T0 − X`) et y raccorder les tâches
concernées. L'avantage : la **décision devient visible** dans le planning — « Déblocage du budget
d'anticipation », « Commande longue matière passée » — et plusieurs tâches peuvent s'y rattacher.

> **Et le coût ?** Anticiper n'est pas gratuit : PertFlow chiffre la part engagée avant T0
> (voir §8).

### Les boucles et la vérification du planning

Un réseau PERT doit être **sans boucle** : si A attend B, B ne peut pas, même par un détour,
attendre A. Une seule boucle suffit à rendre **tout le planning incalculable** : chaque tâche
affiche alors « Non calculé ».

**PertFlow refuse une boucle au moment où vous tirez le lien.** Si le lien que vous tracez à la
souris fermerait une boucle, il n'est pas créé et un message rouge dit par quels nœuds la cible
mène déjà à l'origine. La fenêtre « Relier à… » (§5) l'empêche aussi, en affichant le candidat
comme « boucle ».

Une boucle peut pourtant exister : dans un planning **importé**, ou dans un fichier enregistré
par une version antérieure. Elle se signale de trois façons :

- la **barre d'état** affiche « ⛔ Boucle détectée — PERT non calculable (cliquer pour
  vérifier) » ;
- le **panneau** d'un nœud sélectionné dit « Non calculé : le planning contient une boucle »,
  avec un bouton **🩺 Vérifier le planning** ;
- toutes les tâches affichent « Non calculé ».

![Un planning qui boucle : panneau, barre d'état, tâches non calculées](images/manuel/verifier-panneau.png)

**La fenêtre « Vérifier le planning »** (bouton **📊 Synthèse ▾ → 🩺 Vérifier le planning**, ou
un clic sur la barre d'état en erreur) passe le planning au crible et **désigne** chaque défaut.
Un clic sur un nom vous emmène au nœud.

![La fenêtre « Vérifier le planning »](images/manuel/verifier-fenetre.png)

- **Boucles** (bloquant) : le chemin complet est affiché, avec un ciseau **✂** par lien.
  **Choisissez le lien qui n'a pas lieu d'être** et coupez-le : PertFlow ne coupe jamais une
  boucle d'office, car lui seul ne sait pas quelle dépendance est fausse. La fenêtre se met à
  jour ; s'il restait une autre boucle, elle apparaît à son tour.
- **Erreur pendant le calcul** (bloquant) : le calcul s'est interrompu. Le message affiché ne
  contient **aucune donnée de votre planning** : vous pouvez le transmettre tel quel pour obtenir
  de l'aide.
- **Liens non dessinés** : des liens que le calcul prend en compte mais que l'écran ne montre pas
  (fichier abîmé). Une boucle peut s'y cacher ; le ciseau d'une boucle signale alors
  « (non dessiné) ».
- **Liens vers un nœud disparu**, **références de ports incohérentes**, **liens en double**,
  **risques rattachés à une tâche disparue** : des restes sans intention de votre part.
- **Durées illisibles**, **cibles de jalon illisibles**, **paramètres du projet** illisibles : le
  calcul les ignore en silence (une durée illisible compte pour zéro). À corriger à la main, dans
  le panneau ou dans Paramètres.
- **Nœuds de type inconnu**, **nœuds de même identifiant interne** : signalés, jamais modifiés.

Le bouton **🔧 Réparer** applique d'un coup les corrections qui ne demandent **aucune décision** :
liens non dessinés, liens vers un nœud disparu, références incohérentes, doublons, rattachements
orphelins. Une confirmation en donne la liste. **Ctrl+Z annule l'ensemble** en une fois, comme
chaque coup de ciseau. Dans un planning maître (§15), les liens internes à un lot ne sont jamais
touchés : ils se corrigent dans le planning du lot.

> 💡 Sur un planning sain, la fenêtre l'affirme (« Aucune anomalie trouvée ») et énumère les
> contrôles passés : c'est une vérification rapide à faire après un import.

**Transmettre un planning sans ses données : 📤 Copie anonymisée.** Si un défaut résiste et que
votre planning contient des informations que vous ne pouvez pas communiquer, ce bouton de la
fenêtre enregistre une **copie** (`planning_anonymise.pert`, dans Téléchargements) où **tous les
textes saisis sont remplacés** par des repères neutres : « Tâche 12 », « Jalon 3 », « Groupe 2 »,
« Responsable 1 », « LIV-4 »… Une même valeur reçoit toujours le même repère : deux tâches du même
groupe restent dans le même groupe.

- **Remplacés** : titre, libellés, notes, groupes, responsables, macro-tâches, livrables, auteur,
  noms des plannings liés — et tout autre texte libre.
- **Retirés** : l'historique des sauvegardes, les retouches de la vue stratégique, la revue des
  engagements.
- **Conservés tels quels** : les liens (y compris ceux qui posent problème), les durées, les
  dates (T0, cibles), les couleurs et la position des nœuds — c'est ce qui permet de reproduire
  le défaut.

Votre planning n'est pas modifié. **Ouvrez la copie avant de l'envoyer** pour voir ce qu'elle
contient : elle s'ouvre dans PertFlow comme n'importe quel planning.

---

## 5. Le panneau Propriétés

![Le panneau Propriétés d'une activité](images/manuel/panneau-proprietes.png)

Le panneau (à droite) affiche le nœud sélectionné. **En tête**, au-dessus des onglets, son
**type et son nom** (et son lot d'origine dans un planning maître) : sur un planning dézoomé, où le
titre des nœuds ne se lit plus, c'est là qu'on voit quel élément est sélectionné, quel que soit
l'onglet ouvert. Le reste est réparti en **deux onglets** :

| Onglet | Ce qu'on y trouve |
|---|---|
| **Propriétés** | Tout ce que vous **saisissez** : libellé, durée, responsable, couleur, notes… |
| **Synthèse** | Tout ce que PertFlow **calcule ou déduit** : dates, marge, coût, et les **prédécesseurs / successeurs** du nœud. |

Le bouton **Supprimer** est en pied de panneau : il reste accessible depuis les deux onglets.
L'onglet consulté est **conservé quand vous changez de nœud** — vous pouvez donc cliquer de tâche
en tâche en gardant la Synthèse sous les yeux.

### Onglet Propriétés

Pour une **Activité** :

Les champs sont rangés dans l'ordre de ce à quoi sert un PERT : **d'abord la
planification**, ensuite — sous l'intertitre **« Suivi et coût »** — les fonctions
secondaires, qui n'entrent ni dans les dates, ni dans les marges, ni dans le chemin critique.

- **Libellé** — le nom de la tâche.
- **Durée** — dans l'unité du projet.
- **Tâche anticipée (avant T0)** — case à cocher : la tâche est planifiée « juste à temps » et
  peut passer **avant T0** (voir §4). Sans successeur, la case reste sans effet.
- **Couleur** — couleur de fond du nœud.
- **Groupe** — le WP / métier / service (voir §7), avec le bouton
  **« Appliquer ce groupe aux tâches de même couleur »**.
- **Responsable** — liste déroulante enrichissable (les noms déjà saisis sont reproposés).
- **Macro-tâche** — même saisie que le responsable. C'est elle qui **regroupe les tâches en
  barres** dans la vue stratégique (voir §15) : donnez la même macro-tâche aux tâches que vous
  voulez présenter ensemble. Elle n'a **aucun effet sur le calcul** et n'est pas affichée sur le
  nœud.
- **Notes** — texte libre (hypothèses, contenu réel de la tâche). Les notes restent dans le
  panneau et ne sont **jamais** affichées sur le nœud.

Puis, sous **« Suivi et coût »** :

- **Avancement** — *Non commencé* (par défaut), *En cours* ou *Terminé*. Sert au **suivi**
  (voir §13) et **n'a aucun effet sur le calcul PERT** : ni les dates, ni les marges, ni le
  chemin critique, ni le coût n'en dépendent.
- **Charge exprimée en** — *ETP* ou *Heures*, suivi des **deux valeurs côte à côte** : celle que
  vous saisissez et celle qui en est **déduite** (grisée, en pointillés). C'est l'effort estimé,
  utilisé pour le **coût** (voir §8).

Enfin, **Supprimer** — supprime le nœud (en pied de panneau, visible depuis les deux onglets).

![Le panneau d'une tâche anticipée : la case cochée, onglet Propriétés](images/manuel/panneau-tache-anticipee.png)

Pour un **Jalon**, le panneau propose le libellé, la **cible** — avec son **mode de saisie**
(date calendaire ou « T0 + X », voir §4) —, le **type de jalon** (tag), une zone de **Notes**
libres (panneau uniquement) et, sous l'intertitre **Livrables**, la liste de ce que le jalon
engage à remettre (référence, nom, portée — voir §12, *Onglet Livrables*).

Pour un **Label**, le panneau réunit la zone de **texte** et tous ses réglages de mise en forme :

![Le panneau d'un Label : texte, taille, alignement, gras, couleurs](images/manuel/panneau-label.png)

- **Texte** — le contenu (multi-lignes).
- **Taille du texte** — boutons **− / +**.
- **Alignement du texte** — gauche / centré / droite.
- **Texte en gras** — case à cocher.
- **Couleur du texte** / **Couleur du fond** — deux sélecteurs de couleur.

> Chaque modification recalcule immédiatement le planning (les réglages purement visuels d'un
> Label, eux, n'ont aucun effet sur le calcul).

### Onglet Synthèse

![L'onglet Synthèse : valeurs calculées et enchaînements](images/manuel/panneau-synthese.png)

Cet onglet ne se saisit pas : il **répond**. On y lit, pour le nœud sélectionné :

- **Les valeurs calculées** — les repères ES / EF / LS / LF, la **marge** et le **coût estimé**.
  Si la tâche démarre avant T0, deux lignes s'ajoutent : **« Avant T0 »** (la part de sa durée
  située avant la référence) et **« Coût anticipé »**. Pour un Jalon : la date atteinte, la date
  au plus tard, la marge et la **tenue de la cible**. Le titre de la section passe en
  **⛔ Chemin critique** quand le nœud y figure.
- **Les prédécesseurs** — ce qui doit être terminé avant lui, avec pour chacun sa **fin au plus
  tôt** : c'est la date qui le libère.
- **Les successeurs** — ce qu'il déclenche, avec pour chacun son **début au plus tôt**.

Sur un planning dense, suivre les liens à l'œil est fastidieux : cette liste répond par écrit à
« qu'est-ce qui vient avant, qu'est-ce qui vient après ». Chaque voisin est **cliquable** — le clic
le sélectionne et **centre la vue dessus**, sans changer le zoom. On remonte ainsi une chaîne de
dépendances de proche en proche. Les voisins situés sur le **chemin critique** sont bordés de rouge.

> Un nœud sans prédécesseur (respectivement sans successeur) l'affiche explicitement : il démarre
> (ou termine) une chaîne. Un **Label** n'ayant ni dépendances ni dates, son onglet Synthèse le dit.

### Relier deux nœuds éloignés (sans les chercher à l'écran)

Tirer un trait d'un nœud à l'autre suppose de **voir les deux en même temps**. Dès que le planning
dépasse l'écran, ce n'est plus le cas : il fallait dézoomer, filtrer pour retrouver la cible,
zoomer, déplacer le nœud pour l'amener à portée, tirer le lien, puis le remettre en place — une
gymnastique qui finissait par abîmer l'agencement.

La fenêtre **« Relier à… »** fait l'inverse : vous partez du nœud sélectionné et vous **désignez**
l'autre extrémité **par son nom**. La vue ne bouge pas, aucun nœud n'est déplacé.

Elle s'ouvre de deux façons, toutes deux à partir d'un nœud :

- **clic droit sur le nœud** → **🔗 Relier à…** ;
- dans le panneau, **onglet Synthèse** → le bouton **🔗 Relier à un autre nœud…**, juste au-dessus
  des prédécesseurs et des successeurs — c'est là que l'on constate ce qui manque.

![L'entrée « Relier à… » du menu contextuel d'un nœud](images/manuel/relier-menu.png)

![Le second point d'entrée, en tête du voisinage](images/manuel/relier-panneau.png)

![La fenêtre « Relier à… » : sens, recherche, facettes et statuts](images/manuel/relier-fenetre.png)

Dans la fenêtre :

1. **Choisissez le sens.** **↣ Successeurs** : le nœud sélectionné **précède** celui que vous allez
   choisir. **↢ Prédécesseurs** : c'est l'inverse. Le sens reste celui que vous avez choisi la fois
   précédente.
2. **Cherchez.** La zone de saisie cherche dans le **nom** et dans les **notes** des nœuds, sans se
   soucier des majuscules ni des accents. Les deux listes déroulantes restreignent en plus à un
   **groupe** ou à un **responsable** (elles ne portent que sur les tâches : choisir un groupe fait
   donc sortir les jalons de la liste).
3. **Cliquez sur un nœud** de la liste : le lien est créé aussitôt, les dates sont recalculées, et
   un message le confirme en bas de l'écran.

La fenêtre **reste ouverte** après chaque lien : on relie souvent plusieurs nœuds d'affilée (un
jalon qui reçoit cinq tâches). La ligne que vous venez de cliquer passe alors en **« déjà lié »**,
ce qui vous dit où vous en êtes. Fermez avec **Fermer** ou la touche **Échap**.

Chaque ligne porte le **groupe** et le **responsable** du nœud, ainsi que sa **date** — de quoi
trancher entre deux tâches portant le même nom. Les nœuds du **chemin critique** sont bordés de
rouge, comme dans les listes de voisinage.

**Deux mentions signalent un lien impossible.** La ligne reste affichée — elle disparaîtrait, vous
croiriez à une faute de frappe — mais elle est grisée et n'est plus cliquable :

| Mention | Ce qu'elle veut dire |
|---|---|
| **déjà lié** | Le lien existe déjà dans ce sens. Changez de sens pour voir l'autre côté. |
| **boucle** | Ce lien refermerait un **cycle** (A avant B, et B avant A). PertFlow le refuse **avant** de le créer : un cycle empêche tout calcul, et le planning entier deviendrait muet (voir §4, « Les cycles »). |

> Les **Labels** n'apparaissent jamais dans la liste et ne proposent pas la fenêtre : ce sont des
> annotations, sans entrée ni sortie à relier.

> Sur un très grand planning, seuls les **200 premiers** résultats sont affichés ; le compteur
> annonce le total trouvé et vous invite alors à préciser votre recherche.

---

## 6. Organisation et lisibilité du planning

### Réorganiser sur l'axe du temps

Le bouton **⇥ Réorganiser (axe du temps)** — ou **clic droit sur le fond → Réorganiser sur l'axe
du temps** — recale l'**abscisse** de chaque nœud sur sa date (au plus tôt) et **conserve la
hauteur** (l'ordonnée) que vous lui avez donnée, quitte à laisser des chevauchements. Votre
disposition verticale (une ligne par équipe, par zone…) n'est jamais cassée. Le déclenchement est
toujours **manuel**, et **Ctrl+Z** l'annule.

Les **risques** (§14) suivent la même règle : leur hauteur est conservée, et leur position
horizontale reste, comme toujours, leur période.

> La **réorganisation complète** des versions précédentes (rangement vertical automatique en
> couloirs) a été **retirée** en v0.31.2 : peu utilisée, elle n'a pas donné satisfaction quand
> elle l'a été.

L'exemple ci-dessous l'illustre : à gauche, deux rangées disposées
à la main mais dont les abscisses ne correspondent pas aux dates ; à droite, après réorganisation,
les abscisses sont recalées sur le temps **tandis que les deux rangées sont conservées** (la tâche
« Documentation » reste sur sa ligne du bas).

| Avant | Après réorganisation |
|---|---|
| ![Avant : abscisses désordonnées](images/manuel/reorg-temps-avant.png) | ![Après : abscisses recalées, rangées conservées](images/manuel/reorg-temps-apres.png) |

### Aligner et répartir une sélection

Pour soigner la présentation, sélectionnez **plusieurs nœuds** (rectangle de sélection ou `Ctrl`+clic),
puis **clic droit → ⊞ Aligner**. Un menu propose les opérations classiques d'un outil de dessin :

![Le menu Aligner sur une sélection de plusieurs blocs](images/manuel/menu-aligner.png)

- **Aligner à gauche / à droite / en haut / en bas** — cale les nœuds sur un même bord.
- **Centrer (colonne)** — aligne les centres sur une même verticale.
- **Centrer (ligne)** — aligne les centres sur une même horizontale.
- **Répartir horizontalement / verticalement** — égalise l'espacement entre les nœuds
  (à partir de **trois** nœuds sélectionnés).

Exemple : quatre blocs éparpillés, puis **alignés à gauche et répartis verticalement**.

| Avant | Après (aligner à gauche + répartir verticalement) |
|---|---|
| ![Avant : blocs éparpillés](images/manuel/alignement-avant.png) | ![Après : blocs alignés et régulièrement espacés](images/manuel/alignement-apres.png) |

> Ces opérations ne déplacent que la **présentation** : elles n'ont aucun effet sur le calcul PERT
> (les dates et le chemin critique ne dépendent pas de la position des nœuds). Un **Ctrl+Z** annule.

### La grille aimantée

**▦ Grille** active un alignement automatique des nœuds sur une grille lors de leur déplacement
(la grille n'est visible que lorsque l'option est active).

### Le style des liens

![Liens en mode « coudé » contournant les tâches](images/manuel/liens-coude.png)

Dans **Paramètres → Style des liens**, trois rendus au choix :

- **Courbe** (par défaut) — liens en courbes douces.
- **Droit** — liens quasi rectilignes.
- **Coudé** — liens à **angles droits** qui **contournent** les tâches situées sur leur trajet
  (les liens ne passent plus « sous » les nœuds). Idéal pour un PERT dense.

> Déplacer une tâche **ne bouge jamais** les autres nœuds : seuls les liens se re-tracent en
> direct. Et lorsque vous **tirez un lien** pour connecter deux nœuds, le trait suit simplement
> le curseur (visée fluide).

### Le filtre (mettre en évidence)

![Filtre par groupe : le reste est estompé](images/manuel/filtre.png)

Le bouton **🔎 Filtre** met en évidence un sous-ensemble de nœuds ; les autres sont **estompés**
(voile sombre). Vous pouvez filtrer par :

- **Recherche** (nom ou notes) — voir ci-dessous ;
- **Avancement** — voir ci-dessous ;
- **Groupe** (WP / métier / service) ;
- **Couleur** ;
- **Macro-tâche** ;
- **Responsable**.

Le menu affiche une **pastille** de couleur (ou une icône 👤 pour les responsables, 🗂 pour les
macro-tâches) et un libellé parlant. Les sections Risques, Groupes, Macro-tâches, Responsables et
Couleurs sont **repliables** : une seule est dépliée à la fois (cliquez sur son titre, qui indique
le nombre de valeurs), ce qui évite de faire défiler toute la liste sur un planning fourni. À la
réouverture du menu, c'est la section du filtre actif qui est dépliée, à défaut la dernière que
vous avez ouverte. Choisissez « Aucun filtre » pour tout réafficher. Le filtre est un **état de vue** : il
n'est pas enregistré dans le fichier.

> **Aller à un nœud lève le filtre.** Partout où PertFlow vous **mène à un nœud** — un voisin du
> panneau (§5), un nom cliqué dans la synthèse (§12) ou dans le suivi (§13) —, le filtre en cours
> est retiré et un message vous le signale. Sans cela, la vue se centrait sur un nœud… resté sous
> le voile d'estompage. Les boutons qui **posent** délibérément un filtre (🔎 d'une ligne
> d'analyse, « Voir dans le planning » du suivi) ne sont évidemment pas concernés.

#### Le filtre par avancement

![La liste déroulante d'avancement dans le menu Filtre](images/manuel/filtre-avancement.png)

Une **liste déroulante** — et non des lignes à pastille comme les groupes ou les couleurs : les
états d'avancement forment un vocabulaire **fermé**, connu d'avance, sans code couleur à retenir.

| Choix | Ce qui reste en évidence |
|---|---|
| **Tous** | Aucun filtre d'avancement. |
| **Non commencé** / **En cours** / **Terminé** | Les tâches dans cet état. |
| **En cours ou non commencé** | Le **reste à faire**, tout confondu. |

Comme les autres filtres d'attribut, il ne concerne que les **tâches** : les jalons et les labels
n'ont pas d'avancement, ils sont donc estompés. Le filtre **n'est pas levé** quand plus aucune
tâche n'est dans l'état demandé : « plus rien en cours » est une réponse, pas une anomalie.

#### La recherche par nom

![La recherche dans le menu Filtre : deux nœuds trouvés, les autres estompés](images/manuel/filtre-recherche.png)

En haut du menu, une **zone de saisie** met en évidence les nœuds dont le **nom** ou les **notes**
contiennent le texte tapé. La mise en évidence suit la frappe, sans bouton à presser.

- La recherche ignore la **casse** et les **accents** : `etude` trouve « Étude mécanique ».
- Elle porte sur les **trois types de nœuds** — Activité, Jalon et Label — contrairement aux
  autres filtres, qui ne concernent que les tâches. On cherche « où est passé X », pas « quelles
  tâches appartiennent à X ».
- Un **compteur** sous la zone indique le nombre de nœuds trouvés, et affiche **« aucun
  résultat »** le cas échéant : sans lui, une recherche infructueuse estomperait tout le planning
  sans rien dire.
- **Entrée** referme le menu en gardant la recherche active, pour voir le planning dégagé.
- **Vider la zone** retire le filtre. Choisir un **autre filtre** ou **« Aucun filtre »** vide
  aussi la zone : les deux façons de filtrer s'excluent.

---

## 7. Regroupement métier (groupes et couleurs)

Un **groupe** (WP, métier, service…) permet de repérer d'un coup d'œil « qui fait quoi » sur un
grand planning. Le champ **Groupe** du panneau est une **liste enrichissable** : saisissez un
nouveau nom, ou choisissez-en un déjà utilisé.

- **« Le premier venu fixe la teinte »** : la première tâche à porter un nom de groupe
  enregistre **sa** couleur comme couleur du groupe ; les tâches suivantes du même groupe en
  **héritent** automatiquement. Les zones métier deviennent ainsi lisibles « de loin ».
- **Changer la couleur** d'une tâche groupée recolore **tout** le groupe.
- **Bouton « Appliquer ce groupe aux tâches de même couleur »** : rattache d'un clic toutes les
  tâches d'une même couleur au groupe courant — pratique pour taguer un lot importé.
- **La couleur des tâches que vous créez** se règle dans **Paramètres → Projet → Couleur des nouvelles tâches**
  (§16) : soit une couleur **libre**, qu'aucun groupe n'utilise, soit directement **le groupe** de
  votre choix, avec sa couleur.

---

## 8. Estimation des coûts

PertFlow fournit une **estimation de coût** par tâche, sans pour autant devenir un outil de
chiffrage : les montants restent **dans le panneau et la barre de statut**, jamais sur le nœud.

- **Coût d'une Activité** = **charge en heures** × **taux horaire moyen**, affiché en **k€**. Le
  coût est **recalculé** (jamais figé) — il suit toujours les paramètres.
- **Paramètres de coût** (dans Paramètres) : **heures par mois**, **heures par jour**
  (la semaine = 5 jours), **taux horaire moyen**.
- **Barre de statut** : le **coût total du projet** (limité aux tâches **visibles** si un filtre
  est actif) et le **coût du chemin critique** courant.

Les **Jalons** et **Labels** n'ont pas de coût.

### Exprimer la charge en ETP ou en heures

Une tâche porte **une seule** grandeur — sa charge de travail — mais deux façons de l'écrire.
Le sélecteur **« Charge exprimée en »** du panneau dit **laquelle vous saisissez** ; l'autre est
calculée en face, en lecture seule, à partir de la **durée** de la tâche et des paramètres de coût.

| Mode | Vous saisissez | PertFlow déduit | Quand l'employer |
|---|---|---|---|
| **ETP** | le nombre d'équivalents temps plein | la charge en heures | pilotage : « combien de monde sur la tâche » |
| **Heures** | la charge globale en heures | l'ETP correspondant | **phase Offre** : le chiffrage se négocie en heures |

Ce que le mode change vraiment, c'est ce qui **résiste** quand la durée bouge :

- en **ETP**, allonger la tâche **augmente** sa charge en heures — les mêmes personnes restent
  mobilisées plus longtemps ;
- en **Heures**, allonger la tâche **dilue** la même enveloppe d'heures : la charge et le coût ne
  bougent pas, c'est l'ETP déduit qui baisse.

![La charge exprimée en ETP : les heures sont déduites](images/manuel/panneau-charge-etp.png)

![La même tâche chiffrée en heures : c'est l'ETP qui est déduit](images/manuel/panneau-charge-heures.png)

> **Changer de mode ne change jamais le coût** : la valeur affichée en face devient simplement
> votre nouvelle saisie. Vous pouvez donc chiffrer une offre en heures, puis basculer en ETP pour
> voir combien de monde cela suppose — sans rien perdre.

Cas particulier : une tâche de **durée nulle** chiffrée en heures affiche « **—** » à la place de
l'ETP (aucun ETP n'y correspond) ; sa charge et son coût, eux, comptent normalement.

### Le coût anticipé (travaux engagés avant T0)

Dès qu'une partie du planning se situe **avant T0** (voir §4), PertFlow chiffre ce que
l'entreprise engage **avant le lancement contractuel** du projet : c'est le **coût anticipé**.

- Une tâche **à cheval** sur T0 est comptée **au prorata** de sa durée : une tâche de 4 mois qui
  démarre 2 mois avant T0 est anticipée pour **la moitié** de son coût.
- Le prorata ne fait que **ventiler** le coût de part et d'autre de T0, il ne le réduit
  **jamais** : **anticipé + non anticipé = coût global**, toujours.
- Où le lire : dans le **panneau** de la tâche (« Avant T0 » et « Coût anticipé »), dans la
  **barre de statut** (« dont anticipé : … ») et, **par groupe**, dans la **synthèse** (§12).

> Ces indications n'apparaissent **que s'il y a effectivement de l'anticipation** : un planning
> classique reste affiché exactement comme avant.

---

## 9. Importer un autre planning PertFlow

**📂 Ouvrir** remplace le planning courant par un fichier `.pert`. **📥 Importer**, lui, l'y
**ajoute** : les nœuds du fichier choisi viennent se placer à droite du planning courant, avec
leurs liens, et rien de ce qui existait n'est remplacé. C'est le geste pour réunir deux plannings
préparés séparément, ou reprendre un morceau d'un autre projet.

- Une **fenêtre** demande ce que deviennent les groupes et les couleurs des tâches importées :
  - **les conserver** (choix proposé d'office) : chaque tâche garde son groupe et sa couleur. Un
    groupe qui existe déjà dans votre planning sous une autre couleur garde **votre** couleur, et
    la fenêtre vous en avertit ;
  - ou **tout rattacher à un groupe unique**, existant ou nouveau, avec sa couleur — pratique pour
    distinguer d'un coup d'œil le lot importé.
- **Aucune date ne bouge.** Si les deux plannings n'ont pas la même date de début, PertFlow garde
  la plus **ancienne** comme T0, et pose un **jalon d'ancrage** (un jalon d'entrée daté) devant le
  bloc qui commençait plus tard : il démarre ainsi toujours à sa date d'origine.
- **Unités différentes** (un fichier en semaines dans un planning en mois, par exemple) : PertFlow
  ne change jamais l'unité de votre planning en silence. Il vous demande s'il faut **convertir**
  les durées importées, les garder **telles quelles**, ou **annuler** l'import.
- Le placement d'origine est conservé ; utilisez **⇥ Réorganiser (axe du temps)** pour replacer
  les nœuds sous leurs dates.

---

## 10. Sauvegarde, ouverture et récupération

### Fichier `.pert`

- **💾 Sauvegarder** (ou `Ctrl+S`) télécharge votre projet dans un fichier **`.pert`** (format
  JSON), après une courte fenêtre décrite ci-dessous.
- **📂 Ouvrir** recharge un `.pert`. Les dates et le chemin critique sont **recalculés** au
  chargement (cohérence garantie).

- **Le nom du fichier porte la révision** : le projet « Projet Alpha » sauvegardé pour la
  troisième fois donne **`Projet_Alpha_rev3.pert`**. Deux sauvegardes successives ne s'écrasent
  donc pas, et l'on voit sans l'ouvrir quelle version contient un fichier. Rouvrir
  `Projet_Alpha_rev3.pert` puis le sauvegarder donne `Projet_Alpha_rev4.pert`.

> ⚠️ En mode `file://`, c'est le **navigateur** qui gère le dossier de téléchargement : le fichier
> arrive dans votre dossier **Téléchargements**. Il n'est pas possible de choisir le dossier
> depuis l'application.

### Chaque sauvegarde est tracée : révision, auteur, commentaire

Un planning partagé passe de main en main — et comme chaque sauvegarde est un **téléchargement**
que l'on recopie ensuite, rien ne disait jusqu'ici **qui** avait enregistré **quoi**, ni **quand**.
Depuis la v0.26.1, chaque sauvegarde du fichier est **numérotée** et **inscrite dans le fichier
lui-même**.

![La fenêtre « Sauvegarder le planning »](images/manuel/sauvegarde-fenetre.png)

- **La fenêtre de sauvegarde** rappelle le numéro de la révision que vous allez produire et la
  précédente (date, auteur). Elle demande :
  - **votre nom** — demandé la première fois, puis **enregistré dans le fichier** comme les autres
    paramètres (et retenu sur ce poste pour vos nouveaux plannings) : les fois suivantes, le
    curseur va directement au commentaire ;
  - **un commentaire**, facultatif : ce qui a changé (« essais recalés », « ajout du WP3 »…).
    L'historique vaut par ce qu'il dit.

  **Entrée** sauvegarde, **Échap** annule (rien n'est alors numéroté). La sauvegarde reste donc à
  deux touches : `Ctrl+S`, puis `Entrée`.
- **L'historique** se consulte dans **⚙ Paramètres → Historique** : la révision courante,
  l'**identifiant du planning**, et les 50 dernières sauvegardes, la plus récente en tête.

![L'onglet « Historique » des Paramètres](images/manuel/parametres-historique.png)

- **L'identifiant du planning** est tiré à sa première sauvegarde et ne change plus : ni quand
  vous renommez le fichier, ni quand vous changez le titre, ni quand vous y importez un autre
  planning. Il permet de reconnaître deux fichiers comme **deux états du même planning**.
- **Un fichier créé avant la v0.26.1** s'ouvre normalement, en « révision 0 » : son historique
  commence à sa prochaine sauvegarde.
- **Seules les sauvegardes du fichier comptent.** La sauvegarde automatique (ci-dessous) et
  l'annulation (`Ctrl+Z`) ne font jamais avancer la numérotation.

> 💡 Si vous annulez le téléchargement proposé par le navigateur, la révision a tout de même été
> comptée : la numérotation sautera un numéro. Elle garantit l'**ordre** des sauvegardes, pas
> leur continuité.

### Sauvegarde automatique (filet anti-plantage)

PertFlow conserve périodiquement une **copie de récupération** dans le navigateur. Après un
plantage, un **dialogue au démarrage** vous propose de **restaurer** votre travail non sauvegardé.

- Cette sauvegarde est **activée par défaut** (désactivable dans Paramètres).
- Elle **ne remplace pas** le fichier `.pert` : c'est un **filet de sécurité**, pas une
  sauvegarde définitive. Continuez à sauvegarder régulièrement votre `.pert`.

---

## 11. Exporter le planning

![La fenêtre d'export](images/manuel/fenetre-export.png)

Le bouton **⬇ Exporter** ouvre une fenêtre proposant **huit formats** :

| Format | Usage |
|---|---|
| **Image PNG** | Capture du planning complet en image. |
| **Document PDF** | Planning ajusté sur une page A4, avec le titre du projet. |
| **Données CSV** | Tableau brut (séparateur « ; »), un nœud par ligne, pour un tableur. |
| **Gantt chargé (Excel)** | Diagramme de charge : l'ETP par période, coloré par groupe, avec une ligne de total. |
| **Micro-jalonnement (Excel)** | Une ligne par jalon/tâche pour le suivi ; les jalons majeurs sont marqués **GOLDEN** (DOTD/COTD) ou **SILVER** (Ingénierie). |
| **Planning directeur (Excel)** | Vue calendaire pluriannuelle à présenter en revue de projet (voir ci-dessous). |
| **Livrables (Excel)** | La liste des **livrables** des jalons, avec leurs dates, leur marge et leur état (voir §12). |
| **Gantt MS Project (XML)** | Fichier importable dans MS Project (tâches, jalons, charge, **liens de dépendance** et **échéances**). |

Les exports **PNG** et **PDF** produisent le planning seul, sur fond blanc (indépendamment du
zoom courant à l'écran) :

![Exemple de rendu PNG / PDF : le planning seul](images/manuel/planning-seul.png)

> Comme pour la sauvegarde, les fichiers exportés arrivent dans votre dossier **Téléchargements**
> (contrainte du mode `file://`).

### Ce que chaque export suppose

Un export n'est jamais une simple photographie : il transpose votre planning dans le vocabulaire
d'un autre outil, et chaque transposition repose sur des conventions. Les voici, pour ne pas être
surpris à la relecture du fichier produit.

**Vrai pour tous les exports :**

- Le planning est **recalculé juste avant l'export** : ce qui sort est à jour, même si vous venez
  de modifier une durée.
- Les nœuds **Label** ne sont pas des données de planning : ils sont **absents** des exports de
  données (CSV, Gantt chargé, micro-jalonnement, MS Project). Seuls l'image, le PDF et le planning
  directeur les montrent.
- Une **date T0 est obligatoire** pour tous les exports de données : sans elle aucune date ne peut
  être calculée, et l'export refuse de partir (« Définissez d'abord la date T0 »).
- Les durées sortent dans l'**unité du projet**, et un « jour » reste un **jour ouvré** (les jours
  fériés, eux, comptent comme ouvrés — voir le chapitre 4).
- Le **filtre** ne retire rien des exports de données : c'est toujours le planning **complet** qui
  est exporté. En revanche il **se voit** sur l'image et le PDF, où les nœuds estompés le restent —
  levez-le avant d'exporter une image.

**Propre à chaque format :**

| Format | Conventions et hypothèses |
|---|---|
| **Image PNG** | Le planning **entier**, quels que soient le zoom et le cadrage à l'écran, sur fond blanc. |
| **Document PDF** | Même rendu, ajusté sur **une seule page A4** (orientation choisie selon la forme du planning) : un planning très étendu sort donc en petit. |
| **Données CSV** | Une ligne par Activité et par Jalon. Séparateur « ; », décimales à la virgule, encodage marqué pour Excel FR. Le **schéma de colonnes est figé** : les colonnes nouvelles sont toujours ajoutées **en fin de ligne**, jamais intercalées, pour ne pas casser les dépouillements existants. Le coût est en k€ ; l'ETP est rempli même quand la charge est saisie en heures (il est alors déduit). |
| **Gantt chargé (Excel)** | Une colonne **par période** dans l'unité du projet, de la première à la dernière période occupée (les travaux anticipés avant T0 sont inclus). La cellule vaut l'**ETP** de la tâche sur chaque période où elle est active, à la couleur du groupe (sinon celle du nœud). Un jalon vaut 0 dans la colonne de sa date. Au-delà de 400 colonnes le tableau est **tronqué**, avec un avertissement. |
| **Micro-jalonnement (Excel)** | Reprend la structure d'un modèle de suivi : seules les colonnes **déductibles du planning** sont remplies. *Statut*, *Replan*, *Écart*, *Date réalisée* et les *Filtres* restent volontairement **vides**, à vous de les tenir. *Date baseline* = la date-cible si vous en avez saisi une, sinon la date calculée ; *Date prévue* = la date calculée. Un jalon est **GOLDEN** s'il porte le tag DOTD ou COTD, **SILVER** s'il porte Ingénierie. |
| **Livrables (Excel)** | Une ligne par livrable, dans l'ordre chronologique. Toutes ses dates sont **celles de son jalon** : *Date prévue* = la fin calculée du jalon, *Cible* = sa cible (en date Excel quand elle se résout en date), *Marge* = la marge du jalon, dans l'unité du projet. *État* : Tenu, **En retard**, Sans cible, ou **Attendu** pour un jalon entrant. Une seconde feuille, *Par portée*, totalise les livrables par destinataire. Un planning sans livrable n'exporte rien. |
| **Planning directeur (Excel)** | Voir ci-dessous : abscisse calendaire, ordonnée reprise du canvas, deux colonnes de nomenclature livrées vides, aucun lien tracé. |
| **Gantt MS Project (XML)** | Voir plus bas : MS Project **replanifie** à l'import, ce qui commande toute la façon dont le fichier est écrit. |

### Le planning directeur

C'est le document qu'on projette en **revue de projet** : le planning vu de haut, sur un axe
calendaire, sans les chiffres. Il ne remplace pas le Gantt chargé — il ne dit rien de la charge
ni des coûts — il dit **quoi, quand, et dans quel ordre**.

![Le planning directeur exporté](images/manuel/planning-directeur.png)

Ce que vous obtenez :

- **Une colonne par mois**, surmontée des trimestres et des années. La grille couvre **exactement
  la durée réelle de votre projet** — pas une année de plus. Le trait pointillé marque le
  changement d'année.
- **Vos tâches en barres** et **vos jalons en losanges**, à leur couleur de groupe. Ce ne sont pas
  des cellules coloriées mais de véritables **formes dessinées** : dans Excel, vous pouvez les
  déplacer, les retailler, en ajouter, changer un libellé.
- Une **légende** des couleurs en haut à gauche.

Deux principes de placement, à connaître pour ne pas être surpris :

| | D'où vient la position |
|---|---|
| **Horizontalement** | Des **dates calculées** : une barre commence à sa date au plus tôt et finit à sa date de fin. Un jalon se place sur sa **date-cible** si vous en avez saisi une, sinon sur sa date calculée. C'est ce qui garantit que l'en-tête calendaire dit vrai. |
| **Verticalement** | De **votre planning** : la hauteur de chaque nœud sur le canvas est reprise telle quelle. Rien n'est retrié, rien n'est réempilé, rien n'est regroupé. Le document sort **agencé comme vous l'avez composé**. |

> **Les deux colonnes de gauche sont volontairement vides.** Le modèle de planning directeur a
> deux niveaux de nomenclature (un poste, puis une ligne) là où PertFlow n'a qu'un seul
> regroupement, le groupe. Plutôt que de vous imposer une hiérarchie, l'export livre ces deux
> colonnes **déjà mises en forme** (fond, bordures, centrage, retour à la ligne) : vous y saisissez
> votre propre nomenclature après l'export, et vous fusionnez les cellules à votre guise.

Deux autres choix assumés : les **liens de dépendance ne sont pas tracés** (sur un planning un peu
fourni, la toile de flèches rend le document illisible — ils restent lisibles dans PertFlow et dans
l'export MS Project), et les **notes libres** (nœuds Label) sont reportées en fond, à leur place.

Le classeur s'ouvre prêt à être imprimé : colonnes de gauche et en-tête **figés** au défilement,
orientation **paysage**, ajustement en largeur.

> Astuce : si votre PERT est rangé « en vrac », lancez d'abord **⇥ Réorganiser (axe du temps)**
> avant d'exporter. La position verticale que vous voyez à l'écran est celle qui sortira.

### L'export MS Project

Le fichier produit est un **XML au format MSPDI**, celui que MS Project sait ouvrir nativement
(*Fichier → Ouvrir*, en choisissant le type **XML**). Ce n'est pas un `.mpp` : PertFlow ne sait pas
écrire le format binaire de MS Project, et n'a pas à le savoir — MSPDI est fait pour ça.

Y sont transmis : une tâche par Activité et par Jalon (toutes au même niveau, sans hiérarchie de
lots), les **liens de dépendance** (fin → début), la **durée** et la **charge** converties en
heures, les dates, et les **échéances** des jalons.

> **La clé de lecture : MS Project ne recopie pas vos dates, il replanifie.** À l'import, il
> recalcule le planning à partir des liens, exactement comme PertFlow le fait de son côté. Une date
> de début écrite dans le fichier n'est donc respectée que si elle est **accompagnée d'une
> contrainte**. Tout ce qui suit découle de là.

| Point | Ce que fait l'export |
|---|---|
| **Jalon d'entrée** (aucun prédécesseur, une date-cible) | Sa cible devient sa **date de début**, épinglée par une contrainte « Début au plus tôt ». Sans cet épinglage, MS Project ramènerait tous ces jalons au début du projet. |
| **Tâche sans prédécesseur** | Même traitement : sa date est épinglée. |
| **Tâche anticipée** (planifiée au plus tard) | Épinglée elle aussi, sinon MS Project la collerait au plus tôt derrière son prédécesseur et l'anticipation disparaîtrait du planning importé. |
| **Toutes les autres tâches** | **Aucune contrainte** : leur date est déduite de l'amont, et on laisse MS Project la recalculer. C'est le comportement sain — vous pourrez allonger une tâche dans MS Project et voir la suite se décaler. |
| **Date-cible d'un jalon de sortie** | Devient une **échéance** (champ *Échéance* / *Deadline*) : MS Project affiche le repère sur le Gantt et signale le dépassement. C'est l'équivalent exact de la « tenue de cible » de PertFlow. Peu importe que vous l'ayez saisie en date ou en « T0 + X » : elle est convertie en date. |
| **Date-cible d'un jalon d'entrée** | **Pas** d'échéance. Sa date est une donnée d'entrée qu'on subit (une livraison fournisseur), pas un engagement à tenir — le moteur de PertFlow ne la traite pas non plus comme telle. |
| **Durées et charges** | Converties en heures avec vos paramètres *heures par jour* et *heures par mois* (*Paramètres → Coûts*) ; une semaine vaut 5 jours ouvrés. |
| **Ce qui n'est pas transmis** | Les ressources nommées, le calendrier des jours fériés, les notes, l'avancement et la mise en forme du diagramme. |

#### Retrouver vos couleurs de groupe dans MS Project

Le format MSPDI décrit un **projet** — des tâches, des dates, des liens, des charges — jamais
l'**apparence** de ses barres : la couleur d'un Gantt appartient au fichier `.mpp` et ne voyage pas
dans le XML. Aucun outil ne peut donc vous rendre vos couleurs automatiquement à l'import.

L'export fait le maximum : il joint à chaque tâche deux **champs personnalisés**, que vous
retrouverez dans MS Project sous les noms **Groupe** (le lot métier) et **Couleur PertFlow** (le
code de la couleur, par exemple `#8844AA`). De quoi recolorier en quelques clics :

1. Affichez la colonne : clic droit sur un en-tête de colonne → *Insérer une colonne* → **Groupe**.
2. Regroupez ou triez sur cette colonne pour rassembler les tâches d'un même lot.
3. Sélectionnez les tâches du lot, puis *Format* → **Barre…** et choisissez la couleur indiquée
   par le champ *Couleur PertFlow*.

(Les libellés exacts varient un peu d'une version de MS Project à l'autre.)

---

## 12. La synthèse du planning

Le bouton **📊 Synthèse ▾** ouvre un menu à **deux entrées** :

| Entrée | Fenêtre |
|---|---|
| **📊 Planification** | La synthèse décrite dans ce chapitre : le planning **tel qu'il est prévu**. |
| **📈 Avancement** | Le **suivi** : le même planning **confronté à la date du jour** (voir §13). |

La **synthèse de planification** récapitule **tout le planning en une vue**, au-delà du résumé
compact de la barre d'état en bas de l'écran.

![La fenêtre de synthèse](images/manuel/synthese.png)

Sur un gros projet, tout empiler dans une seule colonne devenait illisible : la fenêtre est donc
répartie en **cinq onglets**, qui deviennent les **chapitres du document imprimé** (§ *Imprimer*).

| Onglet | Contenu |
|---|---|
| **Générique** | Les informations globales du projet et les **coûts par groupe**. |
| **Jalons sortants** | Ce que le planning **produit**. |
| **Jalons entrants** | Ce qui l'**alimente**. |
| **Livrables** | Les **livrables** des jalons : par portée, en retard, à marge faible, critiques, non couverts, concomitants. |
| **Analyse** | Les **points d'attention** détectés dans la structure du planning. |

L'onglet consulté est **conservé d'une ouverture à l'autre**. L'onglet **Analyse** porte une
**pastille** indiquant le nombre de points d'attention, l'onglet **Livrables** une pastille indiquant
le nombre de livrables **en retard** — vous savez qu'il y a quelque chose à y voir
sans avoir à l'ouvrir.

### Onglet Générique

- **Vue d'ensemble** — titre du projet, T0, unité, **fin de projet**, nombre de tâches et de jalons,
  **charge totale** (en heures), **coût total** et **chemin critique** (nombre de tâches + coût). Le
  chemin critique repris est le même que le tracé rouge : sans sélection, c'est le chemin de marge
  minimale ; avec une tâche sélectionnée avant d'ouvrir la fenêtre, c'est le chemin qui la contraint.
- **Par groupe (WP / métier)** — pour chaque groupe : nombre de tâches, **charge en heures**,
  **coût global** et **fin au plus tard** (la date de fin la plus tardive parmi ses tâches).
  La colonne **Charge (h)** additionne les tâches du groupe **quel que soit leur mode de saisie**
  (§8) : celles chiffrées en ETP et celles chiffrées en heures s'y retrouvent dans la même unité.

![La synthèse : charge en heures et coût par groupe](images/manuel/synthese-charge-groupes.png)

### Onglets Jalons entrants / Jalons sortants

- **Jalons entrants** — ceux qui **alimentent** le planning, c'est-à-dire qui ont au moins un lien
  **sortant** : contraintes externes, livraisons attendues d'un tiers, déblocages de budget.
- **Jalons sortants** — ceux que le planning **produit**, c'est-à-dire qui ont au moins un lien
  **entrant** : livrables, revues, échéances contractuelles.

Dans ces deux listes, **le nom de chaque jalon mène au jalon** : un clic ferme la synthèse,
sélectionne le nœud et centre la vue dessus. Le **soulignement pointillé** signale qu'on peut
cliquer — la **couleur**, elle, reste réservée à la tenue de la date-cible (voir le tableau
ci-dessous).

Un **jalon intermédiaire**, qui a à la fois un lien entrant et un lien sortant, **figure dans les
deux listes** : c'est un livrable pour ce qui le précède, et une donnée d'entrée pour ce qui le
suit. Chaque liste est classée par **ordre chronologique**.

**Le code couleur est le même que sur les jalons du plan de travail** — vous n'avez qu'une règle à
retenir :

| Couleur | Signification |
|---|---|
| **Rouge gras** | Date-cible **non tenue**. Ne concerne que les jalons **sortants** : un jalon qui n'a pas d'antécédent ne peut pas être « en retard ». |
| **Orange** | Cible tenue **tout juste** — il reste moins d'une unité de marge. |
| **Vert** | Cible tenue avec de la marge. |
| Blanc (normal) | **Aucun verdict** : soit le jalon n'a pas de cible, soit c'est un jalon purement entrant, dont la date est une **donnée d'entrée** et non un engagement du projet. |

> Une liste **Jalons isolés** s'ajoute aux deux onglets si un jalon n'a **aucun lien** — pour qu'un
> lecteur qui parcourt « les jalons » ne puisse pas passer à côté. Son diagnostic, lui, est dans
> l'onglet **Analyse**.

Si le planning comporte des **travaux anticipés** (§4), la vue d'ensemble ajoute une ligne
**« dont anticipé (avant T0) »**, et le tableau par groupe se dédouble en **coût global**,
**dont anticipé** et **dont non anticipé** — c'est en général au niveau du groupe (WP, métier)
que se décide qui porte l'effort d'anticipation, et sur quel budget :

![La ventilation du coût par groupe dans la synthèse](images/manuel/synthese-cout-anticipe.png)

> Les deux colonnes se somment toujours au coût global du groupe.

### Onglet Livrables

Un **livrable** est ce qu'un jalon engage à remettre : un prototype, un rapport, une notice. On
les saisit dans le panneau du jalon, sous l'intertitre **Livrables** : **+ Ajouter un livrable**,
placé **en tête** de la liste, crée une ligne **juste en dessous** (les livrables déjà saisis
descendent d'un cran — inutile de faire défiler un long jalon pour remplir le nouveau), on y tape sa **référence** et son **nom**, et l'on choisit sa **portée** — à qui il
est destiné : **Client**, **Partenaire** ou **Interne**. La croix ✕ le retire.

![Les livrables d'un jalon, dans le panneau](images/manuel/panneau-livrables.png)

**Un livrable n'a aucune date à lui** : il **hérite** de son jalon — sa fin calculée, sa cible, sa
marge, la tenue de la cible, son appartenance au chemin critique. Replanifier une tâche déplace donc
ses livrables sans qu'on ait rien à reprendre. Et comme l'avancement ou les risques, les livrables
**n'entrent dans aucun calcul** : en ajouter ou en retirer ne déplace aucune date.

> **Le rôle du jalon compte.** Les livrables d'un jalon **entrant** (aucun lien entrant) sont des
> **attendus** : remis **au** projet par un tiers. Leur date est une donnée d'entrée, pas un
> engagement du projet : ils ne sont jamais dits « en retard » ni « à marge faible », et ont leur
> propre liste.

![L'onglet Livrables de la synthèse](images/manuel/synthese-livrables.png)

L'onglet réunit, dans cet ordre :

| Section | Ce qu'elle montre |
|---|---|
| **Par portée** | Pour chaque destinataire : nombre de livrables, tenus, **en retard**, sans cible, attendus. |
| **En retard — *portée*** | Les livrables dont le jalon **rate sa cible**, une liste par portée : un retard client ne se traite pas comme un retard interne. |
| **Marge faible** | Les livrables tenus, **hors chemin critique**, dont le jalon a une marge inférieure ou égale au **seuil** (5 jours, 1 semaine ou 1 mois par défaut, réglable). |
| **Sur le chemin critique du projet** | Les livrables dont le jalon est sur le chemin de marge minimale — attendus compris : un intrant en retard sur ce chemin décale la fin du projet. |
| **Jalons non couverts par une activité** | Les livrables d'un jalon qu'**aucune tâche** n'alimente directement (il n'est relié qu'à d'autres jalons, ou à rien) : rien dans le planning ne les produit. |
| **Livrables concomitants** | Les **semaines** où trop de livrables sont dus à la fois (**5** ou plus par défaut, réglable). Les attendus n'y sont pas comptés. |
| **Livrables attendus** | Les livrables des jalons entrants. |
| **Tous les livrables** | La liste complète, dans l'ordre chronologique. |

Contrairement à l'onglet Analyse, **une section vide reste affichée** avec son message
(« Aucun livrable en retard ») : c'est une réponse qu'on vient chercher. Comme ailleurs dans la
synthèse, le **nom du jalon** est un lien qui y mène, et la couleur d'une ligne est celle de son
jalon (rouge : cible ratée ; vert : tenue avec de l'avance).

Les deux seuils se règlent dans **⚙ Paramètres › Livrables**. Celui de la marge est retenu **pour
chaque unité** : passer un projet de jours en semaines ne transforme pas « 5 jours » en « 5 semaines ».

![Les seuils de l'analyse des livrables](images/manuel/parametres-livrables.png)

> **Astuce :** la recherche du filtre trouve aussi les livrables — taper `LIV-012` met en évidence le
> jalon qui le porte.

### Onglet Analyse

![L'onglet Analyse : les points d'attention détectés](images/manuel/synthese-analyse.png)

Cet onglet cherche dans le planning les anomalies de **structure** — celles qui ne sautent aux yeux
que sur un petit graphe, et qui se perdent dès qu'il grandit. Chaque contrôle explique **ce qu'il
signale et pourquoi**, et **n'apparaît que s'il a trouvé quelque chose** : l'onglet se lit comme une
liste de choses à regarder, pas comme une liste de cases vertes à faire défiler.

| Contrôle | Ce qu'il cherche |
|---|---|
| **Jalons orphelins** | Un jalon sans aucun lien : il ne contraint rien et n'est contraint par rien — le plus souvent une connexion oubliée. |
| **Jalons de nom similaire** | Deux jalons portant presque le même nom, typiquement le jalon **sortant** d'un lot et le jalon **entrant** du suivant : c'est le même événement saisi deux fois, et le lien entre eux manque. Le rôle de chacun est indiqué. |
| **Tâches isolées** | Une tâche hors du réseau : elle ne participe à aucun enchaînement et ne peut pas être sur le chemin critique. |
| **Fins de chaîne sans jalon** | Une tâche sans successeur : son aboutissement n'est matérialisé par aucun jalon. |
| **Tâches de durée nulle** | Une tâche sans durée est en réalité un jalon. |
| **Nœuds masqués** | Un nœud dont **la moitié au moins disparaît** sous un autre : son contenu n'est plus lisible, la zone recouverte intercepte les clics, et l'on peut croire le nœud supprimé. |

![Le contrôle « Nœuds masqués » : un jalon disparu sous une tâche](images/manuel/synthese-noeuds-masques.png)

> Les recouvrements **partiels** ne sont **pas** signalés : sur un planning dense il y en a
> partout, ils ne font perdre aucune information, et en dresser la liste noierait le seul cas qui
> compte — typiquement un jalon intégralement disparu sous une activité. La ligne indique **quel
> nœud est masqué, à quel pourcentage, et par lequel** : c'est celui du dessus qu'il faut
> déplacer.

**Chaque ligne mène au planning**, de deux façons complémentaires :

- **Cliquer le nom** d'un jalon ou d'une tâche (souligné) **ferme la synthèse, sélectionne ce
  nœud et centre la vue dessus** — comme les prédécesseurs/successeurs du panneau (§5). C'est le
  geste pour aller voir *un* nœud.
- **Le bouton 🔎 en bout de ligne** ferme la synthèse en posant le **filtre de recherche** (§6)
  sur le nom commun aux nœuds de la ligne : ils sont alors mis en évidence **ensemble** dans le
  planning. C'est le geste quand l'anomalie en met **plusieurs** en jeu — deux jalons de nom
  similaire, par exemple : c'est en les voyant côte à côte qu'on tranche entre doublon et
  homonymie.

> Dans les deux cas la fenêtre se ferme : elle recouvre le planning, la garder ouverte rendrait le
> résultat invisible. Ni les liens ni le bouton n'apparaissent sur le document imprimé.

> La détection des noms similaires **ignore les séries numérotées** (« Revue de lot 1 » / « Revue de
> lot 2 ») : elles ne diffèrent que d'un caractère, mais la numérotation est délibérée. Deux jalons
> déjà reliés l'un à l'autre ne sont pas signalés non plus.

Si rien n'est détecté, l'onglet le dit explicitement. **Cette liste de contrôles a vocation à
s'enrichir.**

### Imprimer / enregistrer en PDF

Le bouton **🖨 Imprimer / PDF** de la fenêtre lance l'impression de **la seule synthèse** (en noir
sur blanc). Dans l'aperçu du navigateur, choisissez **« Enregistrer au format PDF »** comme
imprimante pour obtenir un fichier PDF de la synthèse, prêt à diffuser.

**Les onglets deviennent des chapitres** : le document imprimé contient les quatre, à la suite,
chacun **commençant sur une nouvelle page** avec son titre. L'onglet affiché à l'écran au moment de
l'impression n'a aucune importance — tout est imprimé.

> La synthèse est **recalculée à chaque ouverture** : elle reflète toujours l'état courant du
> planning (durées, ETP, dates-cibles, paramètres de coût).

---

## 13. Le suivi d'avancement

Une fois le PERT **réalisé et acté**, on passe en **suivi** : où en est-on aujourd'hui, et
qu'est-ce qui doit inquiéter ? PertFlow répond à cette question **sans cesser d'être un PERT**.

> **Ce que le suivi n'est pas.** Il ne replanifie rien, ne recalcule aucune date à partir du réel,
> ne fait ni pourcentage d'avancement ni valeur acquise. Il **confronte** les dates du PERT à la
> date du jour et à l'état des tâches, et le dit quand l'écart devient gros. C'est du pilotage
> « ordre de grandeur » — quand une échéance ne tient plus, c'est à vous de retoucher le PERT.

### Renseigner l'avancement d'une tâche

Dans l'onglet **Propriétés** du panneau (§5), le champ **Avancement** propose trois états :
**Non commencé** (par défaut), **En cours**, **Terminé**.

![Le champ Avancement dans le panneau](images/manuel/panneau-avancement.png)

Sur le planning, une **pastille** apparaît en haut à droite de la tâche — **uniquement** pour
« en cours » (disque à moitié rempli, orange) et « terminé » (coche, verte) :

![Les marqueurs d'avancement sur les nœuds](images/manuel/noeud-avancement.png)

> Une tâche **non commencée** ne porte **aucune** marque : tant que personne ne saisit
> d'avancement, votre planning est affiché exactement comme avant. Le suivi n'impose rien à qui
> ne le pratique pas.

**L'avancement n'entre dans aucun calcul** : dates au plus tôt et au plus tard, marges, chemin
critique et coûts sont strictement identiques, que vous le renseigniez ou non. Le PERT reste la
référence.

### La fenêtre de suivi

**📊 Synthèse ▾ → 📈 Avancement.** Deux onglets — **Tâches** et **Jalons** —, tous deux datés par
rapport au **jour du point d'avancement** (la date du jour), rappelé en tête de fenêtre. Une
**pastille** sur chaque onglet compte ses alertes.

#### Onglet Tâches

![L'onglet Tâches du suivi](images/manuel/suivi-taches.png)

| Section | Ce qu'elle liste |
|---|---|
| **Où en est-on ?** | La date du point et le décompte des tâches par état. |
| **En cours** | Les tâches déclarées en cours, **par groupe** puis par ordre chronologique de début au plus tôt. |
| **À engager** | Les tâches non commencées **mûres** : celles dont une tâche amont est en cours, et celles dont le début au plus tôt tombe aujourd'hui. Ce sont les prochaines à lancer. |
| **Auraient dû commencer** | Les tâches non commencées dont le **début au plus tôt est passé**, avec leur **retard** et la colonne **« Amont pas terminé »** — elle dit s'il faut relancer la tâche elle-même ou celle qui la précède. |

Le bouton **🔎 Voir dans le planning** de la section *En cours* pose le filtre d'avancement (§6)
et ferme la fenêtre : les tâches concernées sont mises en évidence, le reste est estompé.

#### Onglet Jalons

![L'onglet Jalons du suivi](images/manuel/suivi-jalons.png)

| Section | Ce qu'elle liste |
|---|---|
| **Prochains jalons** | Les jalons à venir, du plus proche au plus lointain. La colonne **Amont restant** compte les tâches amont non terminées sur le total de l'amont. |
| **Jalons en alerte** | Les jalons dont l'échéance tombe **dans l'horizon** (ou est déjà passée) alors que des tâches amont ne sont pas terminées. |

L'échéance retenue est la **date-cible** du jalon si elle est renseignée, sinon sa **fin au plus
tôt** — le jalon se juge là où on l'attend. L'horizon de vigilance vaut **15 jours**, **4 semaines**
ou **2 mois** selon l'unité du projet.

L'alerte a **deux niveaux**, parce que les deux situations n'appellent pas la même réaction :

- **rouge** — au moins une tâche amont n'est **même pas commencée** si près de l'échéance : elle
  ne tiendra probablement pas sans **replanification** ;
- **orange** — l'amont est **engagé mais pas fini** : à **surveiller**.

La colonne **Amont non terminé** nomme les tâches en cause et reprend la distinction : en rouge
celles qu'il faut **lancer**, en orange celles qu'il faut **surveiller**. Toutes sont cliquables.

> L'amont est pris **en remontant toute la chaîne**, et pas seulement le prédécesseur direct :
> une tâche non commencée trois crans en amont menace tout autant l'échéance. Un jalon dont
> **tout** l'amont est terminé n'est jamais en alerte, même à un jour de sa cible.

### Retrouver un nœud, et imprimer

Comme dans la synthèse (§12), **tous les noms listés mènent au nœud** : le clic ferme la fenêtre,
sélectionne le nœud et centre la vue dessus — en **levant le filtre** s'il y en avait un (§6).

Le bouton **🖨 Imprimer / PDF** imprime le suivi, les deux onglets devenant deux chapitres — de
quoi emporter le point d'avancement en revue de projet.

---

## 14. La gestion des risques

Un planning ne dit que ce qui est **prévu**. Ce qui peut le mettre en défaut — un composant à
fournisseur unique, une qualification qui traîne, un moyen d'essai partagé — vit d'ordinaire dans
un tableau à part, sans lien avec les dates. Or un risque n'a d'intérêt que rapporté à une
**période** et à des **tâches** : *de quand à quand suis-je exposé, et sur quoi ?* C'est
exactement ce qu'un PERT sait dire.

Le **Risque** est donc un quatrième type d'objet du planning, à côté de la tâche, du jalon et du
label.

> **Un risque ne déplace jamais rien.** Il n'entre dans aucun calcul : ni dates au plus tôt ou au
> plus tard, ni marges, ni chemin critique, ni coûts. La dépendance va dans l'autre sens — c'est
> le risque qui **lit** le planning. Vous pouvez en ajouter autant que vous voulez, votre PERT
> est rendu au chiffre près comme avant.

### Créer un risque

**➕ Insérer ▾ → ⚠ Risque.** Il apparaît sous forme de **bandeau** posé au-dessus du
planning, et couvrant d'emblée **tout le projet** : de **T0** à la fin au plus tard du planning
(à T0 si le planning est encore vide). C'est l'hypothèse la plus large, donc la moins fausse tant
que vous n'avez pas dit sur quoi il pèse — le rattacher à des tâches ne fera ensuite que
**resserrer** la période.

![Deux risques au-dessus du planning](images/manuel/risques-canvas.png)

**L'abscisse et la largeur du bandeau *sont* sa période** : il se lit sur le même axe des temps
que les tâches, et l'on voit d'un coup d'œil jusqu'où l'on est exposé. Vous le déplacez donc
**verticalement** seulement — pour l'empiler avec ses voisins ou le poser près du bloc de tâches
qu'il concerne. Un déplacement horizontal est repris au lâcher : l'axe des dates n'est pas
négociable, sinon le bandeau mentirait sur sa période.

Les **traits en pointillé** relient le bandeau aux tâches qu'il couvre.

La **réorganisation** (§6) recale les risques comme le reste du planning : leur hauteur est
conservée, leur position horizontale reste leur période.

### Ses trois attributs

![Le panneau d'un risque](images/manuel/risques-panneau.png)

| Attribut | Comment il se règle |
|---|---|
| **Libellé** | Libre. C'est lui qui nomme le risque dans le filtre et dans les rapports. |
| **Début (exposition)** | **Saisi**, dans une plage bornée (voir ci-dessous). |
| **Fin** | **Jamais saisie** : elle est *déduite* des tâches couvertes. |

La **fin** vaut la **fin au plus tard de la dernière tâche couverte** — le risque court tant
qu'une des tâches exposées n'est pas bouclée. Tant qu'aucune tâche n'est rattachée, elle est
calée sur la fin du projet. Comme elle n'est jamais stockée, elle est **automatiquement juste** :
rattacher, détacher, allonger une durée ou replanifier la met à jour sans que vous ayez quoi que
ce soit à re-saisir.

Le **début** se règle entre **T0** et le **début au plus tôt de la première tâche couverte** :
un risque qui commencerait après la tâche qu'il couvre ne la couvrirait pas. Le sélecteur de date
grise lui-même ce qui sort de la plage, et le panneau rappelle la borne dans l'onglet *Synthèse*.

> **Votre saisie n'est jamais écrasée.** Si vous couvrez une tâche très précoce, le début affiché
> se cale sur elle ; **détachez-la** et le début que vous aviez tapé revient de lui-même.

> **Et si la tâche est anticipée ?** Une tâche engagée avant T0 (§4) a un début au plus tôt
> *négatif*. La borne basse descend alors avec elle — sinon le risque ne pourrait pas couvrir
> précisément la tâche qui inquiète.

La **couleur** est purement cosmétique : elle sert à distinguer deux bandeaux superposés et à
reconnaître un risque dans la liste du filtre.

### Dire sur quoi le risque pèse

Deux chemins, l'un et l'autre ancrés sur un nœud :

- depuis le **bandeau** — bouton **⚠ Couvrir des tâches…** du panneau, ou clic droit sur le
  bandeau — on désigne les tâches ;
- depuis une **tâche** — clic droit → **⚠ Risques couvrant cette tâche** — on coche les risques
  qui pèsent sur elle. C'est le chemin qui répond à *« celle-ci, elle est couverte ? »* sans
  ouvrir chaque risque à tour de rôle.

![La fenêtre « Couvrir des tâches… »](images/manuel/risques-couvrir.png)

La fenêtre reprend le principe de « Relier à… » (§5) : vous **désignez** les tâches par une
**recherche** (nom ou notes), avec deux filtres *groupe* et *responsable* — **la vue ne bouge pas
et aucun nœud n'est déplacé**. Sur un planning plus large que l'écran, c'est la seule façon
praticable.

- Un clic sur une tâche la **couvre** ; un clic sur une tâche déjà couverte l'en **retire**.
  Le même geste dans les deux sens : pas de commande séparée à retrouver.
- La **période exposée**, rappelée en tête, se met à jour à chaque clic — c'est l'accusé de
  réception : on voit la fin du risque se déplacer quand on couvre une tâche plus tardive.
- La fenêtre **reste ouverte** : on couvre par rafales.
- La case **« N'afficher que les tâches déjà couvertes »** sert à relire d'un coup ce qu'on
  vient de rattacher, sans le chercher parmi trois cents lignes.

### Voir ce qui est exposé : le filtre

Le menu **🔎 Filtre** (§6) porte une section **Risques**. La choisir met en évidence le bandeau
**et les tâches qu'il couvre** ; tout le reste s'estompe.

![Le filtre par risque](images/manuel/risques-filtre.png)

Dans le même geste, le panneau bascule sur l'onglet **Synthèse** du risque, qui **chiffre** ce
que la mise en évidence montre : période, durée exposée, **coût des tâches couvertes**, borne du
début, et le tableau des tâches avec leurs dates, leur marge et leur avancement.

### La fenêtre Risques

**📊 Synthèse ▾ → ⚠ Risques.** C'est la troisième lecture du même planning : ce qui est prévu
(*Planification*), où l'on en est (*Avancement*), et ce qui peut le faire dérailler.

Deux onglets :

| Onglet | Ce qu'il répond |
|---|---|
| **Par risque** | Ce que chaque risque met en jeu : sa période, sa durée exposée, le coût couvert, et le détail des tâches. |
| **Par tâche** | L'inverse : quelles tâches sont exposées, et **à combien de risques**. C'est cette lecture qui fait ressortir la tâche qui en concentre trois à elle seule. |

![L'onglet « Par tâche » de la fenêtre Risques](images/manuel/risques-fenetre.png)

Comme les deux autres fenêtres de rapport, les noms de tâches **mènent au nœud**, et le bouton
**🖨 Imprimer / PDF** produit un document où **les deux onglets deviennent deux chapitres**, un
par page.

---

## 15. Travailler à plusieurs

Quand plusieurs personnes rédigent le planning d'un même projet, la tentation est de partager
**un** fichier. PertFlow enregistre par téléchargement : il ne sait pas si le fichier a changé
depuis que vous l'avez ouvert, et la dernière copie posée sur le répertoire commun efface les
autres **sans que personne le voie**.

La réponse est une règle d'organisation, que l'outil rend praticable :

> **Un fichier = un propriétaire.** Chaque rédacteur tient **son** planning — un **lot** — et il
> est le seul à l'écrire. Le pilote tient le **planning maître**, qui assemble les lots **en
> lecture**. Personne n'écrit jamais dans le fichier d'un autre : l'écrasement est impossible, par
> construction.

Les lots dépendent pourtant les uns des autres. Ce qui passe d'un fichier à l'autre, et **rien
d'autre**, c'est le **jalon partagé**.

Tout se trouve derrière le bouton **⇄ Partage ▾** de la barre d'outils.

### Le jalon partagé : un événement, un jalon

« Livraison du prototype » intéresse deux lots : la Mécanique le **produit**, l'Intégration
l'**attend**. Il n'existe pourtant qu'**un** événement. Dans PertFlow, il est créé **une fois**,
par son propriétaire, qui le **publie** ; les autres ne le recréent pas, ils s'y **abonnent** et en
reçoivent une copie que l'outil reconnaît comme *le même jalon*.

- Dans le lot qui le produit, c'est une **échéance** : des tâches y mènent, et sa date-cible est
  l'**engagement** pris vis-à-vis des autres.
- Dans le lot qui l'attend, c'est un **jalon entrant** : rien n'y mène, il est calé sur la date
  d'engagement, et les tâches qui en dépendent démarrent à cette date.
- Dans le planning maître, les deux ne font qu'**un seul nœud**, avec les tâches de l'un en amont
  et celles de l'autre en aval. **Aucun lien n'est à tracer entre lots.**

> **Un jalon partagé n'ajoute aucune règle de calcul.** Échéance, jalon entrant, point de passage :
> ces trois lectures existaient déjà (§4). Publier ou s'abonner ne déplace aucune date.

### Publier un jalon (le lot qui s'engage)

Sélectionnez le jalon, puis **Publier comme jalon partagé** en bas de son panneau — ou clic droit
sur le jalon → **⇄ Publier comme jalon partagé**.

![Un jalon publié : la mention « Partagé (publié) », le liseré, et le bouton du panneau](images/manuel/collab-publier.png)

- **Une date-cible est exigée** : publier, c'est s'engager sur une date. Sans elle, PertFlow
  refuse et le dit.
- Le jalon reste **le vôtre** : vous modifiez librement son libellé et sa date. Sa date-cible est
  désormais lue par d'autres — la changer, c'est **renégocier un engagement**.
- **Sauvegardez** : c'est en lisant votre fichier que les autres s'abonneront.
- **Ne plus partager ce jalon** le rend à nouveau ordinaire ; les plannings abonnés le verront
  « sans propriétaire » à leur prochaine mise à jour.

### S'abonner (le lot qui attend)

**⇄ Partage ▾ → S'abonner à des jalons partagés…**, puis désignez **un fichier** : celui du lot
propriétaire, ou le planning maître, qui les porte tous. La fenêtre liste les jalons partagés
qu'il contient, avec leur propriétaire, la **date d'engagement** et la **date prévue** lue dans ce
fichier.

![La fenêtre d'abonnement : les jalons publiés par le fichier désigné](images/manuel/collab-abonner.png)

Un clic insère la copie dans votre planning ; la fenêtre **reste ouverte** pour en prendre
plusieurs. **Un second clic sur la même ligne (« abonné · retirer ✕ ») retire la copie** : c'est
ainsi qu'on rattrape une erreur de clic. Un jalon que vous publiez vous-même est marqué « à vous ».
**Reliez ensuite la copie à vos tâches** : c'est ce lien qui dit que vous en dépendez.

![Chez l'abonné : la copie est en lecture seule et nomme son propriétaire](images/manuel/collab-abonne.png)

- La copie est **en lecture seule** : son libellé et sa date appartiennent à son propriétaire.
  Vous pouvez la déplacer et la relier.
- **Ne plus dépendre d'un jalon**, deux gestes (panneau, ou clic droit sur la copie) :
  - **Supprimer (retirer l'abonnement)** : la copie quitte votre planning, avec ses liens —
    PertFlow demande confirmation si elle est déjà reliée, et `Ctrl+Z` la rend ;
  - **Détacher : garder un jalon ordinaire** : la copie reste, avec ses liens, mais devient un
    jalon à vous ; sa date ne suivra plus celle du propriétaire.
- Elle porte l'engagement en **date calendaire**, même si son propriétaire l'a saisi en « T0 + X » :
  deux plannings n'ont pas forcément le même T0.
- **Vous planifiez sur l'engagement, pas sur la prévision.** La date *prévue* (calculée chez le
  propriétaire ou dans le maître) est affichée à titre indicatif dans le panneau. C'est l'écart
  entre les deux qui fait l'alerte : si votre copie suivait la prévision, plus personne ne pourrait
  constater qu'un engagement est manqué.

### Mettre à jour ses abonnements

**⇄ Partage ▾ → Mettre à jour mes abonnements…** : désignez le ou les fichiers à relire (les lots
propriétaires, ou le maître). Chaque copie reprend le **libellé**, le **type**, les **livrables** et
la **date prévue** de l'original — **sans perdre ses liens ni sa position** — et un compte rendu dit
ce qui a bougé.

![Le compte rendu de mise à jour : prévision, libellé, jalon introuvable](images/manuel/collab-maj.png)

**L'engagement, lui, n'est jamais repris par cette mise à jour** (depuis la v0.32). Un engagement
ne change qu'**en revue**, en présence du pilote et du porteur de l'engagement ; il se répercute
ensuite par **Appliquer une revue** (voir plus bas). Si le propriétaire publie une date différente
de celle que vous avez retenue, le compte rendu le signale (« engagement publié … ≠ engagement
retenu … ») sans rien modifier : c'est un écart à trancher à la prochaine revue. `Ctrl+Z` annule la
mise à jour.

### Le planning maître : synchroniser les lots

Le pilote ouvre son planning — vide la première fois — et choisit
**⇄ Partage ▾ → Synchroniser des lots… (planning maître)**. Il **désigne les fichiers** des lots
(un ou plusieurs, à chaque fois ceux qui ont changé). Un planning devient un maître à sa première
synchronisation.

**Rien n'est appliqué tant que vous n'avez pas validé.** La fenêtre montre d'abord :

![Première synchronisation : trois lots désignés, l'impact calculé avant validation](images/manuel/collab-synchro.png)

- **une carte par fichier** : le lot, sa révision (« rév. 12 → 14 »), qui l'a sauvegardé, quand,
  avec quel commentaire ; ce qui a changé (nœuds ajoutés, supprimés, modifiés, liens) et, mis en
  avant, les **engagements qui bougent** ;
- **l'impact sur le maître** des lots cochés : fin de projet avant → après, nombre d'engagements
  non tenus avant → après, et pour chaque jalon partagé sa date prévue avant et après ;
- les **points à traiter** avec les propriétaires (abonnement périmé, revue non appliquée, jalon
  sans propriétaire).

![Une nouvelle révision : la durée qui s'allonge, la tâche ajoutée, et l'engagement qui devient non tenu](images/manuel/collab-synchro-rev2.png)

Un lot s'accepte ou se laisse de côté **en bloc** (sa case) : son contenu appartient à son
propriétaire, on ne le retouche pas ligne à ligne. **Intégrer** applique ; `Ctrl+Z` annule toute la
synchronisation.

Certains fichiers sont **refusés**, toujours avec leur raison :

| Refus | Ce qu'il faut faire |
|---|---|
| Révision antérieure à celle déjà intégrée | Ce n'est pas le bon fichier (une copie restée dans Téléchargements). |
| Jamais sauvegardé avec le suivi de révision | Son auteur l'enregistre une fois avec cette version. |
| Mêmes identifiants qu'un autre lot | Le fichier a été recopié pour démarrer un lot : son auteur utilise **⇄ Partage ▾ → Nouveau lot à partir de ce planning**. |
| Unité différente de celle du maître | Les lots d'un même maître partagent la même unité de durée. |
| C'est un planning maître | Un maître n'est pas le lot d'un autre maître. |

Un fichier de **même révision mais de contenu différent** est signalé « à vérifier » et n'est pas
coché d'office : deux personnes ont sans doute modifié le même lot — précisément ce que
l'organisation doit empêcher.

> **Une boucle entre lots est refusée avant d'entrer.** Chaque lot peut être sain pris seul et
> l'ensemble boucler (A attend un jalon de B, qui attend un jalon de A). Un cycle rendrait tout le
> planning incalculable : PertFlow le détecte sur l'assemblage, **montre la boucle** avec le lot de
> chaque maillon, et n'intègre pas.

![Boucle entre lots : l'intégration est impossible, la boucle est montrée](images/manuel/collab-boucle.png)

### Lire le planning maître

![Le planning maître : un cadre par lot, les jalons partagés entre les cadres](images/manuel/collab-maitre.png)

- Chaque lot est entouré d'un **cadre** à son nom et à sa révision. Le cadre *suit* ses nœuds :
  il se redessine quand vous les déplacez.
- Un **jalon partagé** n'apparaît qu'**une fois**, entre les cadres, avec les liens de tous les
  lots concernés. Il porte la mention « Partagé par … » et un liseré pointillé.
- Sa couleur dit la **tenue de l'engagement**, comme pour tout jalon : rouge quand la date prévue
  — calculée depuis ce qui l'alimente — dépasse la date sur laquelle son propriétaire s'est engagé.
- Un lot dont le T0 n'est pas celui du maître reçoit un jalon d'ancrage « **T0 *nom du lot*** » :
  ses tâches gardent leurs dates.
- Le **filtre** (§6) gagne deux rubriques : **Jalons partagés** (tous, ou les engagements non
  tenus) et **Lots** (un lot et les jalons partagés qu'il porte).

**L'agencement vous appartient.** Déplacez, alignez, réorganisez comme vous voulez : à chaque
synchronisation, un nœud déjà connu **garde sa place** — seul son contenu est rafraîchi. Un nœud
nouveau se pose près de son voisin ; un lot nouveau arrive en bloc, sous ce qui existe.
**⇥ Réorganiser (axe du temps)** (§6) aligne d'un geste tous les lots sur le calendrier
en conservant vos ordonnées.

**Le contenu d'un lot, lui, ne se modifie pas dans le maître.** Le panneau d'un nœud de lot est en
lecture seule et dit à quel lot il appartient. Si une action modifie tout de même le contenu d'un
lot (suppression, lien vers l'intérieur d'un lot…), PertFlow **la défait** aussitôt et vous le
signale : une correction se fait dans le fichier du lot, par son propriétaire, et revient à la
synchronisation suivante.

Ce qui est à vous dans le maître : vos **propres** tâches et jalons (une revue, une échéance
client), que vous pouvez relier aux **jalons partagés** ; vos risques, qui peuvent couvrir des
tâches de n'importe quel lot (§14) ; et vos propres jalons **publiés**, auxquels les lots
s'abonnent en lisant le fichier du maître — c'est ainsi que le pilote fixe les dates clés que les
lots doivent tenir.

### Passer les engagements en revue

**⇄ Partage ▾ → Jalons partagés et lots…** s'ouvre de lui-même après chaque synchronisation.

![La fenêtre « Jalons partagés et lots » : les engagements non tenus en tête](images/manuel/collab-fenetre.png)

- **Engagements non tenus** : pour chacun, son **type** (DOTD, COTD, Ingénierie — fixé par le
  propriétaire, la copie le reprend à chaque mise à jour), son propriétaire, qui l'attend, l'engagement, la date
  prévue, l'**écart**, le **glissement depuis la synchronisation précédente**, et **ce qui fixe la
  date** — la chaîne des prédécesseurs déterminants, c'est-à-dire là où il faut agir.
- **Tous les jalons partagés**, avec le lot qui les alimente et ceux qui les attendent.
- L'onglet **Lots** (planning maître) : révision intégrée de chaque lot, date de synchronisation,
  et les points à traiter. Un lot se retire du maître par son bouton ✕. Ses jalons publiés
  qu'un autre lot attend restent dans le maître, mais **plus rien ne calcule leur date** : elle
  est calée sur l'engagement, ils ne peuvent donc plus paraître non tenus. Si une revue est en
  cours, la confirmation du retrait cite les décisions qui seraient perdues et les jalons qui
  resteraient sans calcul.
- L'onglet **Revues** (dès qu'une revue a eu lieu) : la revue en cours et le journal des revues
  closes, chacune avec son compte rendu (voir plus bas).

Tous les noms mènent au nœud ; le bouton 🔎 met le jalon en évidence avec ce qui fixe sa date ;
**🖨 Imprimer / PDF** produit le compte rendu de la revue.

**⬇ Excel** télécharge les mêmes informations en classeur (`<titre>_jalons_partages.xlsx`), fait
pour être **copié-collé** dans un autre outil (ERP, tableau de suivi) : une ligne d'en-tête, une
ligne par jalon partagé avec son type, aucune cellule fusionnée. Les dates (engagement, prévu) sont de **vraies
dates** au format court du poste, l'écart et le glissement des **nombres** (+ = retard, dans
l'unité du planning). La colonne **Identifiant** porte l'`uid` du jalon, qui ne change jamais :
c'est la clé qui permet de rapprocher deux exports successifs. Sur un planning maître, une
seconde feuille **Lots** donne la révision intégrée de chaque lot.

**▶ Passer en revue**, **▶ Revue des non tenus** ou **▶ Non tenus et marge faible** ferme la
fenêtre et affiche une **barre de revue** au-dessus du planning :

![La revue pas à pas : le jalon centré, sa décision notée dans la barre, sa synthèse dans le panneau](images/manuel/collab-revue.png)

- **◀ ▶** mènent d'un jalon partagé au suivant, dans l'ordre des engagements ;
- à chaque pas le jalon est **centré**, tout est estompé sauf lui, **ce qui fixe sa date** et
  **ceux qui l'attendent** ;
- le panneau s'ouvre sur sa **synthèse** : propriétaire, engagement, prévision, écart, lots en
  amont et en aval, et la chaîne « Ce qui fixe sa date », dont chaque maillon est cliquable ;
- la liste en tête de barre choisit le **périmètre** : tous les jalons partagés, les non tenus
  seulement, ou les non tenus **et ceux à marge faible** — même seuil que l'analyse des livrables
  (**⚙ Paramètres → Livrables**, par défaut 5 jours, 1 semaine ou 1 mois). Ce dernier périmètre
  parcourt aussi, dans un planning maître, les jalons dont **plus rien ne calcule la date** (lot
  propriétaire retiré ou jamais synchronisé, jalon qu'il ne publie plus) : la barre l'indique par
  « ⚠ plus rien ne calcule sa date ». Sur un grand planning,
  qui compte souvent plus d'une centaine de jalons partagés, c'est là que se joue la stratégie ;
- **✕** quitte la revue ; les décisions déjà notées restent dans le fichier, on la reprend plus
  tard (**Revues → ▶ Reprendre la revue**).

#### Décider en revue

Un engagement ne se renégocie qu'en revue, avec le porteur de l'engagement, sur la base d'un écart
constaté ensemble. La troisième ligne de la barre note la décision du jalon affiché :

- **Décision** : *Maintenu* (par défaut), *Modifié* ou *À instruire* ;
- **Nouvel engagement** : saisir une date fait passer la décision à *Modifié* ; repasser à
  *Maintenu* (ou à *À instruire*) efface la date saisie ;
- un **texte libre** : constat, compromis, actions. Le responsable est le porteur de
  l'engagement — inutile de le répéter.

**Jalon réglé en « T0 + X ».** Si le porteur a réglé son jalon en « T0 + X » (voir §4), la barre
l'affiche ainsi (« engagement T0+5 sem (09/03/26) ») et le nouvel engagement **se saisit en
T0 + X** : le champ rappelle le **T0 du porteur** — celui de son lot, dans un planning maître — et
la date correspondante s'affiche à côté. Le compte rendu donne les deux (« T0+7 sem (23/03/26) »).
Quand le porteur applique la revue, son jalon **reste réglé en T0 + X**, au nouveau décalage ; les
abonnés reçoivent la date correspondante, comme toute copie.

Un jalon **maintenu sans commentaire n'est pas noté** : seuls les jalons dont la décision,
l'engagement ou le texte a changé comptent (« 3 décisions notées »). Le champ **Réf.** donne une
référence à la revue (« COPIL 12 »), facultative. Noter une décision **ne modifie pas le planning** :
c'est un relevé. `Ctrl+Z` annule chaque saisie.

#### Clore la revue et diffuser le compte rendu

**✔ Clore la revue** fige le relevé dans le **journal des revues** du fichier. Les engagements
que **vous** portez (vos jalons publiés, vos abonnements) prennent aussitôt leur nouvelle date ;
ceux des lots **non** : un fichier n'a qu'un propriétaire, chaque lot appliquera la revue chez lui.
`Ctrl+Z` annule la clôture d'un coup. **Sauvegardez** ensuite le fichier et diffusez-le aux lots.

**⬇ Compte rendu** (dans la barre pendant la revue, ou **⬇ CR** dans l'onglet **Revues**) télécharge
un PowerPoint nommé `[Réf_]AAAA_MM_JJ_CR_<titre>.pptx` — par exemple
`COPIL_12_2026_11_20_CR_Programme_X.pptx` :

1. la page de garde : date, référence, nombre d'engagements modifiés, de points à instruire, de
   lots concernés et d'engagements encore non tenus ;
2. les **lots concernés** : les engagements revus qu'ils portent, et les abonnements qu'ils
   devront mettre à jour ;
3. les **décisions** : jalon, porteur, décision, engagement avant et après, écart constaté,
   commentaire — seulement les jalons notés ;
4. la **synthèse après décisions**, calculée sur le planning avec les nouveaux engagements : les
   jalons qui passent de « non tenu » à « tenu », ceux qui restent non tenus, ceux à marge faible.

Les formes et les tableaux sont modifiables dans PowerPoint.

![Le compte rendu PowerPoint : la page des décisions](images/manuel/revue-cr.png)

![L'onglet « Revues » : la revue close et son compte rendu](images/manuel/revue-journal.png)

#### Appliquer la revue dans chaque lot

Chaque lot reçoit le fichier du pilote et choisit **⇄ Partage ▾ → Appliquer une revue (fichier du
pilote)…**. **Une seule action** met à jour, d'après toutes les revues closes qu'il n'a pas encore
appliquées :

- ses **jalons publiés** dont l'engagement a été modifié — un jalon réglé en « T0 + X » le reste,
  au décalage décidé ;
- **tous ses abonnements** concernés, quel que soit le lot qui les porte.

Dans la foulée, **ses abonnements sont mis à jour** depuis le fichier du pilote, comme le ferait
**Mettre à jour mes abonnements** : libellé, type, livrables et date prévue. L'engagement n'est
jamais repris du fichier ; un engagement que la revue vient de fixer, et que le fichier du pilote
porte encore à l'ancienne date (son porteur ne l'a pas encore appliqué), n'est pas signalé comme
un écart. Une date prévue que le fichier du pilote ne connaît plus est conservée.

Un compte rendu liste les engagements modifiés, rappelle pour mémoire les points *à instruire* et
les commentaires qui le concernent, puis le constat de la mise à jour des abonnements. Appliquer
deux fois la même revue ne modifie plus aucun engagement (la mise à jour des abonnements, elle,
est refaite). Le lot
sauvegarde puis transmet son fichier au pilote, comme d'habitude.

![Un lot applique la revue : son abonnement prend l'engagement décidé](images/manuel/revue-appliquer.png)

#### Ce que le maître vérifie ensuite

À la synchronisation suivante, le pilote voit :

- dans la carte de chaque lot, un engagement qui bouge « (décision de la revue du …) », ou
  « **modifié hors revue** » s'il ne vient d'aucune décision ;
- dans les points à traiter, le lot qui **n'a pas encore appliqué** une revue — porteur (« son
  fichier porte le … ») ou abonné (« revue à appliquer dans ce lot ») — et l'abonné d'un
  engagement modifié hors revue (« écart à trancher en revue »).

Quand tous les lots ont appliqué la revue, ces constats disparaissent : la répercussion est
complète.

### Ce qu'il faut savoir

- **Le maître n'est jamais plus à jour que sa dernière synchronisation.** C'est voulu : le planning
  d'ensemble ne change que quand le pilote l'a décidé, et il peut dire « établi avec la Mécanique
  en révision 14 ».
- **La désignation des fichiers est manuelle**, de même que la recopie de chaque fichier
  sauvegardé vers le répertoire commun : un navigateur ne peut ni lire ni écrire un répertoire de
  lui-même. Le nom du fichier porte sa révision (`Mecanique_rev14.pert`).
- **Une dépendance entre lots passe par un jalon partagé** : il n'y a pas de lien direct d'une
  tâche d'un lot vers une tâche d'un autre.
- **Deux lectures d'un même lot** : dans son fichier, un lot calcule ses dates sur les
  *engagements* des autres ; dans le maître, elles le sont sur leurs *prévisions*. Les deux sont
  justes ; elles ne répondent pas à la même question.
- **Un seul niveau** : des lots et un maître.
- Un maître ouvert et réenregistré avec une version de PertFlow antérieure à la v0.30 est signalé
  à l'ouverture : resynchronisez les lots.

### Restituer la stratégie : la vue stratégique

Le planning du pilote dit tout ; pour expliquer la stratégie aux collaborateurs, il en dit trop.
**📊 Synthèse ▾ → 🗺 Vue stratégique** le résume : un **couloir par lot**, des **barres** qui
regroupent les tâches d'une même **macro-tâche**, et les **jalons partagés** au premier plan, sur l'axe des
mois. La vue est une **lecture** : elle ne modifie, ne recalcule ni ne déplace rien, et elle se
régénère à chaque ouverture — après une synchronisation, elle est à jour.

![La vue stratégique d'un planning maître : couloirs par lot, barres résumées, jalons partagés](images/manuel/strategie-fenetre.png)

**L'axe du temps** a deux étages : les **années**, centrées, et dessous leurs **trimestres** (Q1 à
Q4, centrés) — ou les **mois** pour un planning de moins de 18 mois. En tête de chaque couloir, une
rangée porte ses jalons ; des jalons proches ou de même date y sont **empilés**, chacun sur sa
ligne avec son libellé, pour rester lisibles.

**Un jalon relié à une seule tâche de son lot** (son prédécesseur ou son successeur) n'occupe pas
cette rangée : il se pose **sur la barre de la tâche** — celle de sa macro-tâche le cas échéant.
Plusieurs tâches reliées comptent pour une quand elles ont **le même groupe et la même
macro-tâche** : elles forment une seule barre. Un **point de passage** (un seul prédécesseur et un
seul successeur dans son lot, au sens précédent) se pose sur la barre de son prédécesseur. Le
libellé s'écrit à droite du losange, ou à gauche quand le jalon ouvre la barre (son nom reste
lisible). Un jalon relié à des tâches sans macro-tâche, ou de groupes ou macro-tâches différents,
reste dans la rangée des jalons, de même que deux jalons qui tomberaient au même bout d'une barre à
des dates proches. Quand tous les jalons d'un couloir sont posés sur des barres,
la rangée des jalons disparaît. La règle vaut à l'écran, à l'impression, dans le PowerPoint et
dans l'Excel.

**Ce qui est conservé** : les jalons partagés, les jalons dont la case **Afficher dans la vue
stratégique** est cochée (panneau Propriétés du jalon — dans un planning maître, cochée dans le
planning du lot) et, dans un planning maître, les jalons du pilote (jalons clients). Comme les
autres, un jalon coché se pose sur la barre de sa tâche et peut être masqué dans ✎ Retouches.
Publier un jalon coche sa case ; ne plus le partager la laisse cochée. La case **Jalons typés des lots** conserve aussi les jalons DOTD, COTD et
Ingénierie situés à l'intérieur des lots.

**Ce qui est regroupé — c'est vous qui le décidez** : une barre réunit les tâches qui portent la
même **macro-tâche** (champ du panneau Propriétés), dans un même lot et un même groupe. Une tâche
**sans** macro-tâche reste une barre à elle seule ; un planning sans aucune macro-tâche montre donc
une barre par tâche, et la fenêtre vous invite à regrouper. Une même macro-tâche dans deux groupes
donne deux barres, chacune dans la rangée de son groupe. Une barre va du début de sa première tâche
à la fin de sa dernière ; le nombre de tâches qu'elle remplace s'affiche au survol. **Son nom
est celui de la macro-tâche** (renommable dans ✎ Retouches). Une barre est bordée de rouge si l'une
de ses tâches est sur le chemin critique. Dans un planning maître, les macro-tâches sont celles
que chaque lot a saisies : c'est le propriétaire du lot qui les choisit.

**Ce qui est garanti** :
- un jalon garde exactement ses dates ;
- aucune dépendance du planning n'est perdue dans la vue ;
- chaque flèche part de la fin de la tâche qui l'émet et arrive au début de celle qui la reçoit :
  sur une barre qui regroupe plusieurs tâches, une flèche peut donc arriver en son milieu.

**Ce qui est signalé** — votre regroupement prime, mais la vue vous prévient, dans un encadré
au-dessus du dessin (jamais imprimé), quand il lui fait dire ce que le planning ne dit pas :
- une macro-tâche qui **encadre** un jalon ou une autre barre : certaines de ses tâches le
  précèdent, d'autres le suivent (un développement qui se poursuit après une livraison client, par
  exemple) — c'est souvent voulu ;
- une macro-tâche qui **laisse croire** qu'un jalon en précède un autre alors qu'aucun
  enchaînement ne les relie.

Si l'avertissement ne correspond pas à ce que vous voulez raconter, scindez la macro-tâche (deux
noms) ou changez-en une tâche.

Trois **niveaux** :
1. **Jalons et lots** — une bande par lot : pour une direction, en une image ;
2. **Lots et groupes** (par défaut) — la vue ci-dessus ;
3. **Détail d'un lot** — toutes ses tâches, et dans un couloir « Interfaces » les jalons d'autres
   plannings qu'il attend ou qui l'attendent.

![Niveau 3 : le détail d'un lot et ses interfaces](images/manuel/strategie-lot.png)

Deux **modes** :
- **Pilote — état réel** : les jalons sur leur date prévue ; un engagement non tenu est rouge : un
  taquet marque la date d'engagement et un trait le relie au losange — sa longueur est le
  glissement, également écrit après le nom (« +2 sem ») ;
- **Diffusion — engagements** : les jalons sur la date convenue, sans aucun rouge. Les barres
  gardent leurs dates calculées — la vue n'invente pas de dates : un retard reste donc lisible à
  qui regarde de près (une barre qui dépasse le jalon qu'elle alimente).

Dans les deux modes, un jalon qu'**aucune tâche n'alimente** est posé sur son engagement : il n'a
pas d'autre date. Le nom d'une barre est celui de sa macro-tâche (ou de sa tâche), sans le nombre
de tâches regroupées : ce nombre est dans l'infobulle et dans l'onglet « Barres » de l'Excel.

![Mode diffusion : les jalons sur leurs engagements](images/manuel/strategie-diffusion.png)

**🖨 Imprimer / PDF** imprime la vue affichée, en paysage. **⬇ PowerPoint** télécharge une
restitution complète (`<titre>_vue_strategique.pptx`), dans le mode choisi :

| Diapositive | Contenu |
|---|---|
| Titre | Planning, mode, date, et les chiffres clés : lots, jalons partagés, tâches résumées, engagements non tenus |
| Vue d'ensemble | Niveau 1 |
| La stratégie | Niveau 2 |
| Un lot par diapositive | Niveau 3 (planning maître seulement) |
| Les jalons partagés | Type, propriétaire, qui l'attend, engagement — en mode pilote, aussi la date prévue et l'écart |
| Les engagements non tenus | Mode pilote seulement : avec ce qui fixe leur date |
| Le découpage du travail | Toutes les tâches, rangées lot › groupe › macro-tâche › tâche et numérotées (1.2.1.3), avec durée et responsable : de quoi servir de **WBS** |

Le **découpage du travail** ferme le déroulé. Il reprend **toutes** les activités, même celles
dont la barre est masquée dans la vue (une barre masquée reste du travail à faire), avec les
groupes renommés et l'ordre des lots choisis dans les retouches. Lots, groupes, macro-tâches et
tâches s'y suivent dans l'ordre où le travail se déroule (date de début au plus tôt). Une tâche
sans macro-tâche est numérotée directement sous son groupe (1.2.3). La colonne Lot n'apparaît que
dans un planning maître.

Les vues (ensemble, stratégie, détail d'un lot) occupent **toute la largeur** de la diapositive,
à la marge près : une vue trop haute est étalée en largeur avant d'être réduite à la hauteur de la
page — ses textes sont alors plus petits, mais rien n'est perdu.

Chaque barre, losange, flèche et texte est une **forme PowerPoint** : on peut déplacer une
étiquette, annoter ou supprimer un élément avant la réunion.

**⬇ Excel** télécharge `<titre>_vue_strategique.xlsx`, au niveau et dans le mode affichés :
- **Vue stratégique** — le canevas du *Planning directeur* (années, trimestres, une colonne par
  mois, barres et jalons dessinés), avec cette fois les **colonnes B et C renseignées** : le lot,
  puis le groupe (ou « Jalons ») ; aucune flèche, comme le Planning directeur. Comme lui :
  - les barres ont la **couleur de leur groupe** (celle des Paramètres, à défaut celle de la
    tâche), rappelée dans la légende — au niveau 1, une barre réunit tout un lot et garde la
    couleur du lot ;
  - les barres d'un même groupe sont **resserrées** dans une seule ligne du classeur, chacune
    remontant dans la première rangée où elle tient (deux barres bout à bout partagent la même) :
    on voit d'un coup d'œil ce que pèse chaque groupe, et un gros planning se parcourt sans trop
    défiler ;
  - les jalons sont **toujours posés sur leur engagement**, quel que soit le mode. En mode
    **pilote**, leur couleur dit l'état : **rouge** si l'engagement n'est pas tenu (l'écart est
    écrit après le nom), **orange** s'il est tenu mais que la date prévue en est à moins du seuil
    de « marge faible » des Paramètres (onglet des livrables). En mode **diffusion**, aucun jalon
    n'est coloré ;
- **Barres** — une ligne par barre : lot, groupe, nom, nombre et noms des tâches regroupées, début,
  fin, chemin critique ;
- **Jalons** — une ligne par jalon : type, jalon, lot, propriétaire, engagement (et en mode
  pilote : prévu, écart en nombre, état — « Tenu, marge faible » surligné en orange).
- **WBS** — le découpage du travail, comme dans le PowerPoint : une ligne par tâche avec numéro,
  lot, groupe, macro-tâche, tâche, durée, unité et responsable. Ici **chaque ligne est complète**
  (lot, groupe et macro-tâche répétés) pour pouvoir trier et filtrer ; le numéro est écrit en texte.
  Cette feuille ne dépend ni du niveau ni du mode affichés : elle reprend toujours toutes les tâches.

Les deux tableaux sont faits pour être copiés-collés : une ligne d'en-tête, de vraies dates.

#### Retoucher la vue

Un résumé automatique ne choisit pas toujours les bons mots. **✎ Retouches** ouvre un panneau :

![Le panneau des retouches : une barre renommée](images/manuel/strategie-retouches.png)

- **Ordre des couloirs** — ↑ ↓ ;
- **Groupes** — renommer un groupe ; **deux groupes d'un même lot renommés pareil n'en font plus
  qu'un** (un seul couloir, et leurs tâches peuvent se regrouper dans les mêmes barres) ;
- **Barres** (niveau 2) — renommer une barre (vide = son nom par défaut) ; décocher *afficher* la
  masque ;
- **Jalons** — décocher *afficher* masque un jalon.

Les sections **Barres** et **Jalons** ont chacune leurs boutons **Tout masquer** et **Tout
afficher** : quand la vue porte beaucoup d'éléments et que le message n'en demande que quelques-uns,
on masque tout d'un geste, puis on recoche ceux à montrer. Chaque bouton n'agit que sur sa section.

Un élément masqué disparaît avec ses flèches : c'est un choix de présentation. Les retouches sont
**enregistrées dans le fichier** du planning, s'annulent par **Ctrl+Z**, et s'appliquent à
l'impression, au PowerPoint et à l'Excel. Elles sont rattachées au lot et au groupe, pas aux
tâches : une nouvelle révision d'un lot, synchronisée, les conserve. **Tout rétablir** les retire
toutes. Elles ne changent rien au planning lui-même.

---

## 16. Les paramètres du projet

![Le dialogue Paramètres](images/manuel/parametres.png)

Le bouton **⚙ Paramètres** regroupe les réglages du projet, **enregistrés** dans le `.pert` (seul
votre nom, dans l'onglet Historique, est propre à votre poste). Ils sont répartis en **cinq
onglets** :

| Onglet | Ce qu'on y règle |
|---|---|
| **Projet** | Titre, **date de début (T0)**, **unité de durée** (jours / semaines / mois), **couleur des nouvelles tâches**, sauvegarde automatique. |
| **Affichage** | Espacement horizontal entre tâches (utilisé par « Réorganiser »), style des liens (§6), largeur des tâches proportionnelle à la durée, **trame temporelle** et son intensité. |
| **Coûts** | Heures par mois, heures par jour, taux horaire moyen (§8). |
| **Livrables** | Seuils de l'analyse des livrables : **marge faible** (par unité) et nombre de livrables **concomitants** par semaine (§12). |
| **Historique** | Révision courante, identifiant du planning, liste des sauvegardes ; **votre nom**, enregistré dans le fichier et inscrit comme auteur de vos sauvegardes (§10). |

> Changer d'onglet **ne perd rien** : vous pouvez modifier un réglage dans « Affichage » et un autre
> dans « Coûts », un seul **Valider** enregistre l'ensemble. PertFlow rouvre le dialogue sur le
> dernier onglet consulté, ce qui est commode pour régler la trame par essais successifs.

### La couleur des nouvelles tâches

![Le réglage « Couleur des nouvelles tâches » de l'onglet Projet](images/manuel/parametres-nouvelle-tache.png)

Historiquement, toute tâche créée était **bleue**. Dès qu'un groupe s'appropriait ce bleu (§7), une
tâche neuve paraissait déjà rattachée à ce groupe alors qu'elle ne l'était pas. Le réglage
**Couleur des nouvelles tâches** (onglet **Projet**) lève l'ambiguïté, avec deux façons de travailler :

| Réglage | Ce que devient une tâche créée |
|---|---|
| **Couleur libre (aucun groupe)** | Elle prend la première couleur de la palette **qu'aucun groupe n'utilise**, et n'appartient à aucun groupe. Elle se voit donc comme « pas encore rattachée ». |
| **Rattachée à un groupe existant** | Elle est créée **dans le groupe choisi**, avec la couleur de ce groupe — sans passer par le panneau. |

- En **couleur libre**, toutes les tâches non rattachées partagent la **même** teinte : c'est la
  couleur « sans groupe » du projet, pas un code couleur par tâche. Tant qu'aucun groupe n'a pris
  le bleu, c'est le bleu historique qui est utilisé.
- Le mode **« Rattachée à un groupe »** est fait pour les séances où l'on saisit un lot entier :
  choisissez le groupe une fois, puis enchaînez les créations.
- Tant qu'**aucun groupe n'est défini**, seul le mode « couleur libre » est proposé.
- Le réglage est **enregistré dans le `.pert`** : il suit le projet, pas le poste de travail. Il ne
  change **jamais** la couleur des tâches déjà présentes, ni celle des tâches importées.

### La trame temporelle

Cochez **Trame temporelle en fond** (onglet **Affichage**) pour faire apparaître, derrière le
planning, des **bandes discrètes** qui situent les tâches dans le calendrier sans avoir à lire leurs
dates une par une. Le découpage s'adapte à l'unité du projet :

| Unité du planning | Bandes | Subdivisions |
|---|---|---|
| **Mois** | Années | Trimestres |
| **Semaines** | Mois | Semaines |
| **Jours** | Semaines | Jours |

**Une règle de temps** s'affiche alors **au-dessus du planning**, sur deux étages : les
**années**, puis les **trimestres** (Q1 à Q4) en unité mois, les **mois** en unité semaine, ou
— en unité jour — le **mois et l'année** puis les **semaines** (S47…). Elle suit le défilement et
le zoom, et ne recouvre aucun nœud. Surtout, **l'année reste toujours écrite** : quand vous
zoomez au point qu'une année déborde de l'écran, son libellé se centre sur la partie visible.

![La règle de temps en zoom avant : l'année reste écrite](images/manuel/regle-temps.png)

![L'onglet Affichage : la trame et son curseur d'intensité](images/manuel/parametres-affichage.png)

**Le curseur « Intensité de la trame »** règle son contraste, de 20 % à 400 %. Il n'y a pas de bonne
valeur universelle : cela dépend de votre écran, de la luminosité de la pièce et de votre goût.
La **vignette** sous le curseur montre l'effet immédiatement — elle utilise le même fond et les mêmes
teintes que le planning. Le rendu définitif, lui, se juge sur votre planning : réglez, **Validez**,
regardez, recommencez si besoin.

La trame est **désactivée par défaut**. Même poussée au maximum, elle reste en arrière-plan, derrière
les tâches et les liens, et ne gêne ni la lecture du planning ni le voile du **filtre** (§9). Chaque
niveau **s'efface de lui-même** quand vous dézoomez assez pour qu'il devienne illisible — les
subdivisions disparaissent avant que la trame ne vire au gris uni.

> Les repères sont des **dates calendaires réelles** (1ᵉʳ janvier, 1ᵉʳ du mois, lundi), y compris en
> unité « jours » où l'axe compte les **jours ouvrés** : une semaine y occupe 5 graduations, pas 7.

---

## 17. Raccourcis clavier

| Raccourci | Action |
|---|---|
| `Suppr` / `Retour arrière` | Supprimer le(s) nœud(s) sélectionné(s) |
| `Ctrl+Z` | Annuler |
| `Ctrl+Y` (ou `Ctrl+Maj+Z`) | Rétablir |
| `Ctrl+A` | Tout sélectionner |
| `Ctrl+C` / `Ctrl+V` | Copier / coller la sélection |
| `Ctrl+S` | Sauvegarder (ouvre la fenêtre de sauvegarde ; `Entrée` valide) |
| `Ctrl+molette` | Zoom |

---

## 18. Questions fréquentes

**Puis-je utiliser PertFlow sans internet ?**
Oui, c'est même le mode prévu : double-clic sur `pertflow.html`, tout fonctionne hors ligne.

**Où sont enregistrés mes fichiers ?**
Dans le dossier **Téléchargements** de votre navigateur. En mode `file://`, l'application ne peut
pas choisir le dossier de destination.

**Toutes mes tâches affichent « Non calculé ». Que se passe-t-il ?**
Presque toujours, une **boucle** de dépendances, parfois invisible à l'écran (cachée sous un
nœud, hors du champ, ou héritée d'un fichier abîmé). Cliquez sur la barre d'état en rouge, ou
**📊 Synthèse ▾ → 🩺 Vérifier le planning** : la fenêtre désigne la boucle et permet de couper
le lien fautif (§4, « Les boucles et la vérification du planning »). Si elle signale plutôt une
**erreur pendant le calcul**, son message peut être transmis tel quel : il ne contient aucune
donnée de votre planning. Si le défaut résiste, le bouton **📤 Copie anonymisée** de la même
fenêtre enregistre une copie du planning sans aucun texte saisi, que vous pouvez transmettre pour
diagnostic.

**Une tâche est en rouge, est-ce une erreur ?**
Non : le rouge signale le **chemin critique** (marge nulle) ou une **échéance infaisable** (marge
négative). C'est une **information**, pas un bug.

**Pourquoi mon jalon de début ne part-il pas à T0 ?**
S'il s'agit d'un **jalon entrant** avec une date-cible (sans lien entrant), sa cible fixe
volontairement le démarrage de la chaîne aval (contrainte externe). Voir §4.

**Le chemin critique change quand je sélectionne une tâche, est-ce normal ?**
Oui : sans sélection, PertFlow montre le chemin de marge minimale ; avec une tâche sélectionnée,
il montre le chemin qui **contraint** cette tâche.

**Comment réunir deux plannings en un seul ?**
Ouvrez le premier, puis **📥 Importer** le second (voir §9) : il s'ajoute à droite, sans
qu'aucune date ne bouge.

**J'ai ajouté une tâche en amont pour anticiper, et tous mes jalons ont reculé. Pourquoi ?**
Parce que cette tâche n'est pas déclarée **anticipée** : sans prédécesseur, elle démarre à T0 et
pousse toute la chaîne. Cochez **« Tâche anticipée (avant T0) »** dans son panneau — elle passera
avant T0 sans décaler l'aval (voir §4).

**Dois-je reculer T0 pour anticiper des travaux ?**
Non, surtout pas : T0 est votre **référence contractuelle** et le reculer décalerait **tout** le
projet. L'anticipation se déclare **tâche par tâche** (ou via un **jalon d'entrée** daté avant
T0), et T0 ne bouge pas.

**Une tâche anticipée coûte-t-elle moins cher au projet ?**
Non. Son coût est compté **en entier** dans le coût total ; il est seulement **ventilé** entre
part anticipée et part post-T0 (voir §8).

**J'ai coché « Tâche anticipée » et rien n'a bougé.**
Deux causes possibles : la tâche n'a **aucun successeur** (rien ne peut la tirer), ou l'un de ses
**prédécesseurs** l'empêche de reculer — PertFlow la replace alors au plus tôt, la logique
d'enchaînement primant toujours sur l'anticipation.

---

*PertFlow — © Stéphane Guichard — Licence MIT.*

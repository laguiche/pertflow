# tools/ — validation et captures d'écran (outillage de développement)

PertFlow n'a **ni build ni dépendance** : c'est tout l'intérêt de l'outil, et c'est aussi ce qui
rend une modification difficile à valider autrement qu'à l'œil. Ce répertoire comble ce manque.
Il pilote l'application **dans un vrai Chromium, ouvert en `file://`** — exactement le mode de
déploiement cible — et vérifie ce qu'elle affiche et ce qu'elle exporte.

Rien ici n'est livré à l'utilisateur final : l'archive de release ne contient que le bundle et le
manuel. En revanche **tout ici est versionné**, car c'est le seul moyen pour un repreneur de
prouver qu'il n'a rien cassé.

---

## 1. Prérequis

| Quoi | Pourquoi | Installation |
|---|---|---|
| **Node.js ≥ 18** | exécute les tests (validé sur Node 24) | paquet système |
| **`playwright-core`** | pilotage du navigateur | `cd tools && npm install` |
| **Chromium de Playwright** | le navigateur réellement piloté (~380 Mo dans `~/.cache/ms-playwright`, hors dépôt) | `npx playwright install chromium` |
| **python3 + `markdown`** | **uniquement** pour `build-docs.js` (génération HTML/PDF de la doc) | `pip install markdown` |
| **LibreOffice + poppler-utils** | **uniquement** pour `doc-shots-planning-directeur.js` : cette capture-là montre un **classeur produit**, il faut donc un tableur pour l'ouvrir et le photographier | paquets système |

Le navigateur n'est **pas** le paquet `playwright` complet mais `playwright-core` + le binaire du
cache : la même installation sert à toutes les sessions et n'alourdit pas le dépôt. `lib.js`
retrouve seul la version de Chromium la plus récente présente dans le cache.

Vérification en une commande :

```bash
cd tools && npm install && npx playwright install chromium && npm test
```

---

## 2. Lancer la suite

```bash
cd tools
npm test                        # toute la suite (47 tests, ~190 s)
node run-smokes.js -v           # idem, en affichant la sortie de chaque test
node run-smokes.js import s9    # seulement les tests dont le nom contient "import" ou "s9"
node smoke-suivi.js             # un test isolé (c'est ainsi qu'on débogue)
```

Le lanceur rend `0` si tout passe, `1` sinon, et rejoue en fin de compte rendu la sortie des seuls
tests en échec. Chaque `smoke*.js` reste un **programme autonome** : le contrat entre lui et le
lanceur se limite au code de sortie, il n'y a aucun framework de test à apprendre.

**Attendu sur `main` : 47/47.** Un test rouge sur un dépôt fraîchement cloné est un bug, pas une
fatalité — signalez-le.

---

## 3. Jeux d'essai

`test_cases/` rassemble les plannings d'exemple : des projets `.pert` de complexité croissante, et
les exports de référence (CSV, Gantt chargé, micro-jalonnement) du projet `pert_a_exporter`. La
suite en consomme trois : `planning_essai.pert` (point de départ de `smoke.js` : quatre tâches,
trois jalons dont un jalon d'entrée daté, sept liens, en mois), `pert_a_exporter.pert`, et
`test_6.pert` — enregistré avant la v0.26.1, donc **sans** identité de
révision ni `uid` de jalon, ce qui en fait le témoin de rétro-compatibilité de
`smoke-revisions.js` : **ne pas le réenregistrer**. Les autres servent aux essais manuels. Ils sont
**intégralement synthétiques** (« Activité 1 », « toto ») et versionnés : la suite doit tourner sur
un clone nu, sans rien préparer.

> ⚠️ **`test_cases/` est versionné en liste blanche** : le `.gitignore` ignore tout le répertoire,
> puis réautorise chaque fichier nommément. Un planning déposé ici pour un essai n'est donc **pas**
> suivi tant qu'on ne l'a pas décidé — c'est délibéré, et c'est ce qui rend `git add -A` sans
> danger. Avant d'ajouter un `!` pour un fichier Office, **ouvrir son zip** : un classeur transporte
> invisiblement le nom de son auteur, une éventuelle classification, les auteurs des commentaires,
> un serveur d'impression et le chemin complet des classeurs liés (`docProps/`,
> `xl/externalLinks/`, `xl/comments*`, `printerSettings`).

### Projet de référence ALCYON (`exemples/projet-reference/`)

Un programme fictif complet (pilote + six lots, révisions, abonnements, revue close et revue en
cours, copie défectueuse) qui exerce toutes les fonctions et les subtilités du moteur, pour une
comparaison « dos à dos » avec une autre implémentation. Récit, état et valeurs attendues :
`exemples/projet-reference/LISEZMOI.md`. Il n'entre pas dans `npm test`.

- `node projet-reference.js` le **fabrique par l'application** (données et récit dans
  `projet-reference-donnees.js`). Horloge et hasard figés : deux exécutions donnent des fichiers
  identiques à l'octet — un écart après une évolution du code est donc un vrai changement de
  format ou de calcul.
- `node projet-reference-controle.js` rouvre chaque planning, relève son état et déclenche chaque
  export (code 1 au premier échec).

---

## 4. Vérifier le bundle livré

`dist/pertflow.html` est ce qui est réellement distribué. Un module oublié à l'inlining ou un ordre
de scripts différent ne se verrait pas en testant `index.html` :

```bash
node scripts/build-bundle.js --tag v0.21.1
node tools/check-bundle.js v0.21.1     # le tag attendu est comparé à celui inscrit dans le bundle
```

Hors de `run-smokes.js` à dessein : ce test porte sur un artefact **construit**, il n'a de sens
qu'après un build.

---

## 4 bis. Sécurité : le garde-fou et l'audit

Deux outils, deux rôles distincts — ne pas les confondre.

**`smoke-securite.js`** est dans la suite (c'est un `smoke*.js`) et **fait échouer `npm test`**
quand une protection saute. Il vise le **bundle**, où vivent la politique de sécurité et les
mentions de licence : *régénérer le bundle avant de lancer la suite*, sinon il valide le fichier
de la version précédente. Ce qu'il protège :

- le build **« core »** de LiteGraph (le build complet embarque ~156 types de nœuds, dont
  `network/websocket`, qu'un `.pert` peut instancier) ;
- la **CSP** du bundle, `connect-src 'none'` en tête, et l'absence d'`unsafe-eval` ;
- les **crédits de licence** des trois bibliothèques ;
- et surtout le **scénario complet** : un `.pert` forgé est ouvert par le bouton « Ouvrir », et
  le test échoue si la moindre connexion sort. C'est la seule vérification qui prouve quelque
  chose — les autres décrivent le fichier, celle-ci décrit le logiciel en marche.

Une régression ici serait **invisible à l'usage** : l'application marcherait exactement pareil.

**`audit-securite.js`** ne fait pas échouer la suite : il **décrit**, et produit le document à
remettre à un service informatique.

```bash
node tools/audit-securite.js               # rapport HTML + PDF dans dist/audit/
node tools/audit-securite.js --hors-ligne  # sans accès npm/OSV
node tools/audit-securite.js --sans-pdf    # console + HTML seulement
```

Il recalcule les empreintes, **déduit la version de chaque bibliothèque de son empreinte** en la
comparant aux paquets npm publiés (plus sûr qu'un numéro déclaré), interroge la base OSV, inventorie
les API à effet de bord, vérifie que le bundle est reproductible depuis ses sources, puis observe
le logiciel dans un vrai navigateur. Il sort en **code 1** s'il reste un constat bloquant.

Deux règles à ne pas défaire :

- **les contrôles réseau ne font jamais échouer l'audit** — un poste verrouillé n'a pas accès à
  npm, et c'est justement le poste qui nous intéresse ; ils rendent « non vérifié », et le rapport
  le dit plutôt que de laisser croire à un succès ;
- **aucun attendu codé en dur** (ni empreinte, ni version, ni nombre de types) : un attendu recopié
  d'une version antérieure ferait passer pour vérifié ce qui ne l'est plus.

`dist/audit/` est **gitignoré**, et le rapport n'entre pas dans l'archive de livraison : c'est un
document de travail daté, pas une certification qui accompagnerait le produit.

### Dépendances intégrées et SBOM (depuis le 06/10/2026)

L'audit regarde aussi **ce que les bibliothèques contiennent elles-mêmes**. jsPDF intègre à son
build quatre paquets npm (fflate, fast-png, pako, iobuffer) et une dizaine de fichiers tiers recopiés
dans ses sources. La carte de sources (*source map*) publiée avec le build les nomme. Chaque paquet
intégré est identifié comme une bibliothèque, par comparaison avec les versions publiées, puis
soumis à OSV. Le calcul vit dans **`nomenclature.js`**, un module pur, avec ses deux tables :

- **`CODE_RECOPIE`** — le code tiers recopié sans paquet npm, avec sa licence telle que la cite
  l'en-tête. Un fichier tiers repéré dans une carte **sans ligne ici** est un constat bloquant : du
  code apparu depuis le dernier audit, dont personne n'a lu la licence.
- **`VULNS_INSTRUITES`** — les vulnérabilités publiées dont le code fautif est **absent** du
  fichier livré. Une vulnérabilité connue reste bloquante tant qu'elle n'y figure pas, **et** tant
  que la preuve n'est pas refaite : la carte du build ne doit nommer aucun des identifiants
  fautifs, mais doit nommer un identifiant témoin du paquet (sans lui, une carte étrangère
  « prouverait » n'importe quelle absence).

L'audit écrit ensuite le **SBOM** des deux fichiers livrés, aux deux formats que demandent les
DSI : `dist/audit/sbom-pertflow-<tag>.cdx.json` (CycloneDX 1.6) et `.spdx.json` (SPDX 2.3). Il ne
l'écrit **qu'en ligne et quand toutes les versions sont établies** : un SBOM à trous serait pris
pour complet. Une vulnérabilité y est déclarée « non affectée » seulement si la preuve vient d'être
faite ; sinon elle est « en cours d'analyse ». Le SBOM est **publié avec la release, hors de
l'archive**, et `make-release.js` refuse de livrer s'il manque ou s'il décrit d'autres fichiers
que ceux du jour.

`smoke-sbom.js` (39ᵉ test, hors ligne, sans navigateur) protège la preuve de neutralisation dans
les deux sens, le lien entre cette preuve et le statut écrit, et la cohérence interne des deux
documents. Sept mutations y ont été éprouvées.

`smoke-livrables.js` (40ᵉ test, v0.29) protège la règle « un livrable n'entre dans aucun calcul »
(empreinte complète du calcul, aucun `pertRecalc` pendant la saisie), l'héritage des dates du
jalon, chacun des contrôles de l'onglet « Livrables » dans les deux sens, le filtrage d'une liste
forgée, les seuils et l'export Excel. Quatre mutations y ont été éprouvées.

`smoke-creation-cible-sauvegarde.js` (41ᵉ test, v0.29.1) vérifie qu'un nœud créé — Insérer,
clic droit, Dupliquer, Ctrl+V — est sélectionné et ouvert sur l'onglet Propriétés ; que la cible
d'un jalon neuf se saisit en « T0 + X » **sans** changer le sens d'un ancien fichier
(`test_6.pert`, jalons sans `due_mode` restés en date) ; et que le fichier sauvegardé porte la
révision en suffixe sans l'empiler. Cinq mutations y ont été éprouvées.

Pour valider un SBOM contre les schémas officiels (facultatif, outils Python hors projet) :
`pip install cyclonedx-python-lib[json-validation] spdx-tools`, puis `pyspdxtools -i <fichier>.spdx.json`.

---

## 5. Captures d'écran

| Script | Sortie | Usage |
|---|---|---|
| `doc-shots*.js` | `docs/images/manuel/` (versionné) | illustrations du manuel utilisateur |
| `shots-*.js` | `/tmp/shots-*/` | captures de **relecture**, pour valider une évolution à distance |
| `screenshot.js` | fichier au choix | capture ponctuelle : `node screenshot.js out.png --graph` |
| `build-docs.js` | `docs/*.html` + `docs/*.pdf` | régénère la doc distribuable depuis les `.md` |

`screenshot.js` accepte `--app` (défaut, UI complète) ou `--graph` (planning seul, fond blanc),
`--pert <f>` pour importer d'abord un planning, `--no-fit`, `--scale N`.

`doc-shots-planning-directeur.js` est le seul à sortir du navigateur : il exporte le classeur,
le convertit avec LibreOffice puis recadre le PNG. Si LibreOffice manque, il s'arrête en le
disant — l'image versionnée reste valable, elle n'est à refaire que si le canevas de l'export
change. **Les captures décrochent en silence** : celles de `doc-shots.js` étaient restées à
l'état d'avant la v0.22 (le panneau y figurait sans l'intertitre « Suivi et coût » ni
l'avancement) et rien ne le signalait. Relancer le script concerné dès qu'une évolution touche
un écran qu'il photographie.

---

## 6. Écrire un nouveau test

Le plus simple est de copier le smoke le plus proche. Cinq conventions y sont tenues partout :

1. **Passer par `lib.js`** pour tout geste d'interface (import, menu Synthèse…). Un geste
   centralisé se répare une fois quand l'IHM bouge, au lieu de 30 fois.
2. **Emprunter le vrai chemin utilisateur** : cliquer les boutons plutôt qu'appeler les fonctions
   internes. Un test qui appelle directement `pertRecalc()` ne prouve pas que le bouton marche.
3. **Déduire les attendus de la fixture** plutôt que les coder en dur (cf. `smoke-s9.js`) : sinon
   la moindre recomposition d'un jeu d'essai se traduit par un échec qui ne dit rien de la qualité
   du code.
4. **Faire échouer avec un message**, et sortir en code 1 — c'est tout ce que le lanceur regarde.
5. **Vérifier qu'un test neuf sait échouer** : casser volontairement ce qu'il prétend protéger, et
   confirmer que c'est bien *lui* qui rouspète, avant de rétablir. Un test vert du premier coup n'a
   encore rien prouvé — il peut se contenter de mesurer ce que le code fait, quel qu'il soit.
   (Fait pour `smoke-verification.js` : quatre mutations, chacune attrapée par la bonne
   assertion.)

Sorties temporaires : `tools/.smoke-out/` (gitignoré) et `/tmp`. Rien à nettoyer à la main.

`smoke-jalons-partages.js` et `smoke-maitre.js` (42ᵉ et 43ᵉ tests, v0.30) couvrent le travail à
plusieurs : jalons partagés côté lot, puis planning maître. Leur jeu d'essai n'est **pas
versionné** : `collab-fixtures.js` fabrique trois lots et leurs révisions **par l'application
elle-même** (publier, s'abonner, sauvegarder passent par le code livré), dans un répertoire
temporaire — donc toujours au format courant. `doc-shots-collab.js` rejoue le même scénario pour
les captures du manuel. Dix mutations éprouvées (garde désactivée, position non conservée, fusion
par uid cassée, ancrage T0 retiré, révision antérieure acceptée, annulation sans recalage, publier
sans cible, copie en T0 + X, écart de dates en millisecondes, clone qui garde le partage).
À savoir : le commit différé de l'historique d'annulation ne se déclenche pas de façon fiable dans
un onglet d'arrière-plan — un test qui ouvre deux pages et vérifie `Ctrl+Z` fige l'état d'avant
par `pertHistoryCommit()`.

`smoke-revue-engagements.js` (45ᵉ test, v0.32) couvre la revue des engagements : périmètres,
règles de saisie des décisions, compte rendu PowerPoint (nom, XML bien formé, seuls les jalons
notés, lots concernés, synthèse après décisions, export sans effet), clôture (engagements du pilote
seuls modifiés, un cran d'annulation), application par les lots en une passe, mise à jour des
abonnements qui garde l'engagement, contrôles du maître, filtre des données lues, bundle. Six
mutations éprouvées (mise à jour qui reprend l'engagement, clôture sans effet chez le pilote,
abonnements ignorés à l'application, règle « date ⇒ modifié » retirée, « maintenu » enregistré,
copie comparée sans tenir compte de la revue).

`smoke-verification.js` (47ᵉ test, v0.34) couvre « Vérifier le planning » : un lien tiré à la
souris (vrai glisser) qui fermerait une boucle est refusé, un lien sans boucle passe (témoin du
glisser) ; une boucle créée par code (import) est conservée et désignée ; barre d'état et panneau
mènent à la fenêtre ; le ciseau coupe le lien choisi et lui seul, Ctrl+Z le rend ; un lien non
dessiné qui ferme une boucle est signalé, et sa réparation épargne le lien sain du port qu'il
prétend occuper ; orphelins, références de ports, doublons réparés en un cran ; durées et cibles
illisibles signalées ; exception de calcul rattrapée et affichée ; planning sain sans anomalie.
Quatre mutations éprouvées (garde désactivée, réparation par `graph.removeLink`, historique non
figé avant réparation, filet du moteur retiré). Captures : `doc-shots-verification.js`.

`smoke-anonymisation.js` (48ᵉ test, v0.34) couvre la copie anonymisée, par le vrai bouton : aucun
des textes personnels semés (libellés, notes, groupes, responsables, livrables, titre, auteur,
historique, planning lié, propriété inconnue de PertFlow) ne figure dans le fichier ; la table des
liens est identique (lien non dessiné, vers un nœud disparu, doublon) ainsi que ids, ports,
positions, durées, cibles et uid ; remplacement cohérent (groupes, registre des couleurs), valeur
vide laissée vide ; le planning ouvert n'est pas modifié ; rouverte, la copie présente les mêmes
contrôles en défaut et, sur un planning sain, les mêmes dates. Cinq mutations éprouvées (liste
noire au lieu de blanche, lien perdu, remplacement incohérent, révision avancée, historique gardé).

`smoke-jalon-strategique.js` (v0.36) couvre la case « Afficher dans la vue stratégique » d'un
jalon, cochée par le vrai panneau : un jalon ordinaire reste hors de la vue, coché il y entre (posé
sur la barre de sa tâche), Ctrl+Z le retire, les retouches le masquent encore ; publier coche la
case et la grise, ne plus partager la laisse cochée (jalon publié avant la v0.36 compris) ; une
copie d'abonnement naît cochée et le reste détachée ; la propriété est sauvegardée et relue, un
ancien fichier ne fait rien apparaître ; dans un planning maître, un jalon coché dans son lot figure
dans la vue et son panneau reste en lecture seule. Rejoué sur le bundle. Cinq mutations éprouvées
(case ignorée par la vue, publier sans cocher, ne plus partager sans garder la case, case active
sur un jalon partagé, copie non cochée).

`smoke-macro-taches.js` (46ᵉ test, v0.33) couvre le champ « Macro-tâche » : valeur vide par défaut
et sur un `.pert` antérieur, saisie dans le panneau (liste des valeurs déjà saisies), AUCUN effet
sur le calcul ni sur le rendu du nœud (empreinte + pixels, tailles recalculées), filtre par
macro-tâche (levé quand la valeur disparaît), menu de filtre repliable en accordéon, colonne CSV
en fin de schéma, persistance. Quatre mutations éprouvées (accordéon inerte, filtre jamais levé,
section du filtre actif ignorée, macro-tâche qui agrandit le nœud). Le regroupement de la vue
stratégique par macro-tâche est, lui, dans `smoke-vue-strategique.js` (5 mutations).

`smoke-vue-strategique.js` (44ᵉ test, v0.31) couvre la vue stratégique et son export PowerPoint.
Ses garanties (dates des jalons intactes, atteignabilité entre jalons conservés identique au
planning, absence de boucle, appartenance, nom par défaut) sont vérifiées sur **30 plannings
aléatoires** à graine fixe : c'est ce volet qui a révélé qu'un regroupement « par clé » laissait
passer des boucles entre barres. Le PowerPoint est relu dans la page (fflate + DOMParser) : parties
XML bien formées, diapositives déclarées, contenu. Il couvre aussi l'export Excel (canevas du
Planning directeur, feuilles Barres et Jalons) et les retouches du pilote (fichier, annulation,
synchronisation, fichier hostile). Douze mutations éprouvées (contrôle de boucle, contrôle
d'atteignabilité, égalité de durée du nom, position en diffusion, échappement du texte,
déclaration des diapositives, empilement des jalons, trait d'engagement isolé, retouches non
enregistrées, non annulables, colonnes B/C vides). `doc-shots-strategie.js` produit les
captures du manuel.

# Document de maintenance — PertFlow

Guide pratique pour **reprendre et faire évoluer** PertFlow. À lire avec
[conception.md](conception.md), qui explique l'architecture et *pourquoi* elle est ainsi.
Ces deux documents, avec le [manuel utilisateur](manuel-utilisateur.md), sont la mémoire du
projet : ce qui n'y figure pas n'a pas à être cherché ailleurs.

---

## 1. Reprendre le projet en 2 minutes

- **Aucun build, aucune installation** pour utiliser l'outil : ouvrez `index.html` (ou
  `dist/pertflow.html`) par double-clic → il s'ouvre en `file://` dans le navigateur.
- **Pour développer**, éditez `index.html`, `src/*.js`, `css/style.css` et rechargez la page.
- Un serveur local (`npx serve .` ou `python -m http.server`) n'est qu'un **confort de dev
  ponctuel** : il ne doit **jamais** devenir nécessaire (voir contraintes ci-dessous).
- **Pour valider** une modification, en revanche, il y a une installation (Node + le Chromium de
  Playwright) : voir [`tools/README.md`](../tools/README.md), puis `cd tools && npm test`.

---

## 2. Contraintes ABSOLUES (à ne jamais enfreindre)

Ces règles découlent du déploiement sur postes DSI verrouillés (ouverture `file://`) :

1. **Pas de modules ES6.** Interdits : `<script type="module">`, `import`/`export`. Le code est
   chargé par des `<script src>` classiques et vit dans le **scope global**.
2. **Pas de `fetch()`/XHR de fichiers locaux.** Lire les fichiers utilisateur avec
   `<input type="file">` + `FileReader`. (Vigilance particulière sur l'import/export.)
3. **Licence MIT uniquement.** Toute nouvelle bibliothèque doit être MIT (ou compatible) et
   **locale** (`lib/`), jamais via CDN. Préférer réutiliser fflate/jsPDF/LiteGraph.
4. **Pas de caractères accentués dans les identifiants ou valeurs de code** (les libellés
   d'affichage peuvent l'être).
5. **Commentaires auto-documentés systématiques** ; ne pas supprimer les commentaires existants
   hors lignes réellement modifiées.

Toute PR qui introduirait un module ES6, un `fetch` local ou une dépendance non-MIT casse le
déploiement cible.

---

## 3. Pièges LiteGraph (déjà rencontrés — à connaître absolument)

| Piège | À faire |
|---|---|
| Masquer la barre de titre d'un nœud | `MonNoeud.title_mode = LiteGraph.NO_TITLE` sur le **constructeur**. `flags.no_title` **ne fait rien**. |
| Rafraîchir le canvas | `LGraphCanvas.setDirty(fg, bg)` ; **`setDirtyCanvas` est sur le graphe / le nœud**, pas sur le canvas. |
| Slots d'entrée dynamiques des nœuds | Connecter deux liens au **même** slot 0 **remplace** le premier. En test, viser des slots successifs ou isoler. |
| Liens du nœud sélectionné forcés en blanc | LiteGraph met `#FFF` via `highlighted_links` → on le vide dans notre `onDrawBackground` pour que nos couleurs de lien priment. |
| Surcharger un comportement | Surcharger sur **l'instance** `LGraphCanvas` (`renderLink`, `getMenuOptions`, `getNodeMenuOptions`) plutôt que patcher `lib/litegraph.core.js`. |
| Build de LiteGraph | Toujours `litegraph.core.js`. Le build complet embarque ~156 types de nœuds (réseau, webcam, MIDI) qu'**un `.pert` peut instancier** — un fichier forgé ouvrait une connexion sortante. Ne pas y revenir. |
| Rendu hors-écran (export) | Penser à `graph.detachCanvas(tmp)` après coup (sinon le canvas temporaire reste dans `list_of_graphcanvas`). |
| `<datalist>` natif | Inadapté au « choisir parmi les valeurs existantes » (masqué par `autocomplete=off` sous Firefox ; filtré par la valeur courante sous Edge/Chrome). Utiliser le **menu déroulant custom** (`buildCombobox`). |

---

## 4. Comment ajouter…

### …un réglage de projet

1. Ajouter le champ dans le dialogue **Paramètres** (`index.html`).
2. Lire/écrire dans `openSettings` / `saveSettings` (`ui.js`).
3. **Sérialiser** dans `storage.js` (côté `pertSerializeProject` **et** `pertApplyProject`, avec
   une **valeur par défaut robuste** pour les anciens `.pert`).
4. **Restaurer** dans `history.js` (undo).
5. Si le réglage a un effet visuel immédiat, l'appliquer dans `saveSettings` et au chargement.

*(Exemple récent : `meta.link_mode` en Session 10.)*

### …une propriété de nœud

1. La déclarer dans `this.properties` du constructeur (`nodes.js`), **avec sa valeur par défaut**
   et un commentaire disant à quoi elle sert.
2. **Ne rien faire pour la sérialisation** : `node.properties` est sérialisé nativement par
   LiteGraph, et `configure()` **fusionne** les propriétés du fichier sur celles du nœud neuf —
   un `.pert` antérieur récupère donc les défauts du constructeur. **Aucune migration** n'est
   nécessaire, et il ne faut pas en écrire.
3. L'exposer dans le panneau (`showProperties`, `ui.js`). Se demander si elle appartient à la
   **planification** ou aux fonctions secondaires : voir la règle d'ordre du panneau au §7.
4. Si sa valeur peut être **déduite** d'une autre (cas de la charge : ETP ⇄ heures), écrire un
   **accesseur** dans `pert_engine.js` et faire passer **tous** les consommateurs par lui — jamais
   `node.properties.x` en direct ailleurs. Sans quoi les exports et la synthèse liront une valeur
   périmée sans que rien ne le signale.

### …une colonne à un export

- **En FIN de schéma, jamais intercalée.** Les dépouillements utilisateurs (tableaux croisés,
  formules) repèrent leurs colonnes par **position** : une insertion au milieu les casse tous en
  silence. C'est la seule règle vraiment intangible du CSV.
- Côté test, **repérer la colonne par son en-tête**, jamais par un index figé — sinon le prochain
  ajout fera échouer des tests sans rapport avec ce qu'ils protègent (c'est arrivé deux fois).

### …un format d'export

1. Créer `src/export_<format>.js` qui produit le contenu (réutiliser `pertXlsxBuild` pour un
   Excel, `pertScheduleModel` pour du temps/charge/liens) et télécharge via `pertDownloadBlob`.
2. Appeler `pertRegisterExportFormat({ id, icon, label, desc, order, run })` en fin de fichier.
3. Déclarer le `<script src>` dans `index.html`. Le bundle le reprend seul (`build-bundle.js`
   inline tout `<script src>` qu'il y trouve) — rien à déclarer ailleurs.
4. **Inscrire le format dans `tools/smoke-s9.js`**, à sa place dans la liste. Cette liste est
   volontairement positionnelle : l'ordre d'apparition dans la fenêtre (champ `order`) n'est
   vérifié que là.
5. Si le format produit un **fichier binaire**, le test doit vérifier son contenu, pas seulement
   ses premiers octets : un `.xlsx` à qui il manque une relation interne s'ouvre **sans erreur**,
   sur un document vide. Relire le zip avec `fflate.unzipSync` **dans la page** (fflate y est déjà
   chargé) plutôt que d'ajouter une dépendance à `tools/`.

### …un type de nœud

Définir le type dans `nodes.js` (rendu custom, `title_mode`, slots), l'enregistrer auprès de
LiteGraph, l'intégrer au moteur si pertinent (`pert_engine.js`) et à la sérialisation.

**S'il ne doit PAS entrer dans le calcul** (cas du Risque) : le laisser hors de `PERT_TYPES`, et
ne rien ajouter d'autre — `pertBuildAdjacency` filtre là-dessus, tout le moteur en découle. Le
piège est qu'un type **sans entrée ni sortie** inscrit par erreur dans `PERT_TYPES` ne déplace
**aucune** tâche : il devient un nœud isolé auquel le moteur donne des dates et qui peut se
déclarer critique. Une non-régression qui ne regarderait que les tâches et les jalons ne verrait
rien. Prendre l'empreinte de **tous** les nœuds, et de la liste des types que le moteur retient.

Vérifier aussi les branches `else if (node.type === "pert/label")` : plusieurs écrans (panneau,
onglet Synthèse, export planning directeur) énumèrent les types, et un type neuf y tombe
silencieusement dans la mauvaise branche ou dans aucune.

Enfin, l'ajouter au menu **« Insérer ▾ »** (`pertInsertMenuOptions`, `ui.js`) et à
`pertAutoLayout` s'il doit être rangé par la réorganisation — un type que la réorganisation
ignore reste posé au milieu du planning qu'on vient de déplacer sous lui.

---

## 5. Outillage de validation (`tools/`)

**Le mode d'emploi complet est dans [`tools/README.md`](../tools/README.md)** — prérequis,
lancement, jeux d'essai, conventions d'écriture d'un test. En résumé :

```bash
cd tools && npm install && npx playwright install chromium   # une fois
npm test                                                     # 47 tests, ~190 s
```

- **Suite smoke** : chaque test pilote l'application dans un vrai Chromium ouvert en `file://` —
  le mode de déploiement cible — clique les vrais boutons, et vérifie ce qui est affiché ou
  exporté, erreurs console comprises. `run-smokes.js` les enchaîne et rend un compte rendu unique.
- **Jeux d'essai dans `test_cases/`**, versionnés en **liste blanche** (tout ignoré, chaque fichier
  réautorisé nommément). Aucun planning d'entreprise n'y figure : les jeux d'essai sont
  **fabriqués** (cf. `tools/README.md`), et un classeur Office ne s'y ajoute qu'après inspection
  de ses métadonnées.
- **Captures d'écran** : les `doc-shots*.js` (un par chantier illustré) alimentent
  `docs/images/manuel/` (versionné), les `shots-*.js` produisent des captures de **relecture** dans
  `/tmp`, `screenshot.js` fait l'unitaire. Un script de capture qui recadre le panneau doit viser
  son **dernier bloc** (`lastElementChild`) et non un champ nommé : l'ordre des champs évolue, et
  une capture qui coupe juste avant ce qu'elle illustre ne se voit pas au moment du build.
- **`check-bundle.js`** vérifie le bundle livré, pas les sources — à lancer après un build.
- **Projet de référence ALCYON** (`exemples/projet-reference/`, hors `npm test`) : un programme
  complet en mois, **fabriqué par l'application** (`projet-reference.js`, horloge et hasard figés :
  reproductible à l'octet) et contrôlé par `projet-reference-controle.js`. Son `LISEZMOI.md`
  donne les valeurs attendues ; il sert de jeu de comparaison pour une autre implémentation du
  format `.pert`. **Après une évolution du moteur ou du format, le régénérer et reporter dans le
  `LISEZMOI.md` les valeurs qui ont changé** : rien d'autre ne le signale.

> La suite doit passer **avant** toute clôture de session : c'est le seul filet du projet.

### Documentation : Markdown (base) + HTML autonome + PDF

Les documents (`docs/*.md`) sont la **source**. Pour **chaque** document, on génère aussi une
**version HTML autonome** (images embarquées en data-URI, consultable hors ligne d'un double-clic)
et un **PDF**. Ces sorties `docs/*.html` et `docs/*.pdf` sont **versionnées** (livrables).

- **Régénérer** après toute modification d'un `.md` : `node tools/build-docs.js`.
- Chaîne : `tools/_md2html.py` (python-markdown → HTML autonome + CSS d'impression, images en
  data-URI) puis Chromium headless (Playwright) → PDF A4.
- Prérequis : `pip install markdown` + le Chromium de Playwright.
- Captures du manuel : `node tools/doc-shots.js` (régénère `docs/images/manuel/`).

> Règle : à chaque évolution d'un document, régénérer HTML **et** PDF, et les committer avec le
> `.md`.

---

## 6. Git, versionnage et rituel de fin de session

- **Branche par sujet** — `evo/<sujet>` pour une évolution fonctionnelle, `fix/<sujet>` pour un
  correctif, `chore/<sujet>` pour l'outillage ou la doc —, merge **no-ff** sur `main`, **tag** en
  fin de session. Le sujet du merge s'écrit `merge <branche> → main (<résumé>, N/N)`, le `N/N`
  étant le résultat de la suite de tests.
- ⚠️ **Numérotation des tags décalée** : `vN ≠ SN` (la Session 2.5 et plusieurs lots de correctifs
  ont consommé des tags). Se fier à l'historique des tags, pas au numéro de session. Les
  correctifs successifs sur une session déjà taguée utilisent un **schéma patch `vX.Y.Z`**.
- **Format de commit** : trois paragraphes (résumé bref / description fonctionnelle avec le
  *pourquoi* / liste des fichiers et changements). Préfixe `[Plugin]` si LaBotBox/Simulia (sans
  objet ici).

### Rituel de fin de session (obligatoire)

À chaque clôture, **avant** le commit final :

1. **Régénérer le bundle** avec le tag de la session, **en premier** :
   `node scripts/build-bundle.js --tag vX.Y`, puis le vérifier : `node tools/check-bundle.js vX.Y`.
   L'ordre a changé le 01/09/2026 : deux contrôles portent désormais sur le **bundle** et non sur
   les sources (`smoke-securite.js`, `audit-securite.js`) — les lancer avant de le régénérer
   reviendrait à valider le fichier de la version précédente.
2. **Faire passer la suite** : `cd tools && npm test` (attendu : 47/47).
3. **Mettre à jour la documentation** touchée — les `.md` de `docs/`, les **captures** qu'une
   évolution d'IHM a périmées (`node tools/doc-shots-*.js`), les versions HTML/PDF
   (`node tools/build-docs.js`) et **les notes de version** — **avant** le push.
4. **Passer l'audit de sécurité** et en produire le rapport :

   ```bash
   node tools/audit-securite.js        # → dist/audit/audit-securite-vX.Y.html et .pdf
                                       #   + dist/audit/sbom-pertflow-vX.Y.cdx.json et .spdx.json
   ```

   - Il **sort en erreur (code 1) sur un constat bloquant** : dans ce cas la version ne part pas.
     Les constats mineurs (bibliothèque en retard d'une version, contrôle non vérifié faute de
     réseau) figurent au rapport sans bloquer — c'est leur place.
   - Le rapport n'entre **ni dans le dépôt** (`dist/audit/` est gitignoré) **ni dans l'archive** :
     c'est un document de travail daté, remis à une DSI qui le demande, pas une certification qui
     accompagnerait le produit. Il se régénère à l'identique par la commande ci-dessus.
   - Sans accès réseau : `--hors-ligne` (provenance et vulnérabilités rendues « non vérifiées »,
     et le rapport le dit — il ne fait jamais passer un contrôle sauté pour un contrôle réussi).
   - Il produit aussi le **SBOM** (nomenclature logicielle, demandée pour homologuer l'outil en
     entreprise) : le fichier livré, ses bibliothèques, ce que celles-ci intègrent
     elles-mêmes (jsPDF : quatre paquets npm et du code recopié) et le statut de chaque
     vulnérabilité connue. **En ligne seulement** : sans réseau, les versions ne sont pas établies
     et il n'est pas écrit. Une vulnérabilité ou un fichier tiers nouveaux sont **bloquants** tant
     qu'ils ne sont pas instruits dans `tools/nomenclature.js` (cf. `tools/README.md` §4 bis).
5. **Committer + pousser le bundle** (`dist/pertflow.html`, **versionné**) avec le reste.
6. Le bundle embarque le bouton **« À propos »** (© Stéphane Guichard, licence MIT, date de
   génération et tag) : ces valeurs sont injectées par le build dans `window.PERTFLOW_BUILD` —
   **ne jamais les coder en dur**.
7. **Publier la release GitHub**, une fois le tag poussé — c'est ce qui met l'outil à disposition
   sans avoir à récupérer tout le dépôt :

   ```bash
   node scripts/make-release.js --tag vX.Y     # → dist/release/pertflow_vX_Y.zip
   gh release create vX.Y dist/release/pertflow_vX_Y.zip \
      dist/audit/sbom-pertflow-vX.Y.cdx.json dist/audit/sbom-pertflow-vX.Y.spdx.json \
      --title "PertFlow vX.Y — <titre des notes de version>" \
      --notes-file <extrait de docs/release-notes.md pour cette version>
   ```

   - L'archive contient **l'application, le
     manuel PDF, les notes de version, les licences des bibliothèques tierces et un LISEZ-MOI**
     — rien d'autre : c'est une livraison, pas un miroir du dépôt, et pas davantage un dossier
     d'audit.
   - `make-release.js` **refuse d'écrire** si l'un des deux bundles ne porte pas le tag demandé, ou si
     `docs/release-notes.md` n'a pas de section pour cette version. Les deux erreurs seraient
     indétectables à l'usage : le numéro affiché par « À propos » vient du bundle et non du nom
     de l'archive, et des notes muettes sur la version installée ne se remarquent pas non plus.
   - Le **SBOM** part en **pièce jointe de la release**, à côté de l'archive et non dedans : l'archive
     est une livraison pour l'utilisateur, le SBOM une pièce pour la DSI. `make-release.js`
     **refuse** s'il manque, ou s'il ne décrit pas exactement les fichiers livrés (liste et empreintes) — un
     SBOM périmé se lit exactement comme un bon.
   - `dist/release/` est **gitignoré** : l'archive doublerait le bundle, déjà versionné. Son
     hébergement, c'est GitHub Releases.
   - Le **corps de la release reprend les notes de version** : une seule rédaction, orientée
     utilisateur, à un seul endroit — `docs/release-notes.md`, qui voyage aussi dans l'archive.

   **Corriger une note déjà publiée** (fait le 12/09/2026 pour une phrase de la v0.26) : la même
   phrase vit à **trois** endroits, tous à reprendre — `docs/release-notes.md` (commit sur
   `main`), le **corps de la release** de la version concernée, et le `NOTES-DE-VERSION.txt` de
   **chaque archive publiée depuis** (il contient tout l'historique, pas seulement la version
   livrée). Pour une archive d'une version antérieure, la reconstruire **depuis son tag** — sinon
   elle embarquerait le bundle et le manuel d'aujourd'hui :

   ```bash
   git worktree add --detach /tmp/wt vX.Y        # l'état exact de la version publiée
   # corriger docs/release-notes.md DANS /tmp/wt, puis :
   (cd /tmp/wt && node scripts/make-release.js --tag vX.Y)
   gh release upload vX.Y /tmp/wt/dist/release/pertflow_vX_Y.zip --clobber
   git worktree remove --force /tmp/wt
   ```

   Si le contenu de l'archive a changé depuis la version à reconstruire, c'est le
   `scripts/make-release.js` **du tag** qui fait foi (le worktree le fournit) : celui de `main`
   produirait l'archive d'aujourd'hui.

   Avant de remplacer, **comparer l'ancienne et la nouvelle archive fichier par fichier** : seul
   `NOTES-DE-VERSION.txt` doit différer. Selon la version de `gh`, `gh release edit` peut manquer ;
   le corps d'une release se modifie alors par l'API :
   `gh api -X PATCH repos/<dépôt>/releases/<id> -F body=@notes.md` (l'`id` s'obtient par
   `gh api repos/<dépôt>/releases/tags/vX.Y -q .id`).

Ordre : finaliser code/doc → suite verte → régénérer bundle (`--tag`) → committer (source +
bundle) → pousser → merger sur `main` → taguer → pousser le tag → **archive + release GitHub**.

---

## 7. Points de vigilance divers

- **`test_cases/` est en liste blanche, ne pas la transformer en liste noire** : le `.gitignore`
  ignore tout le répertoire et réautorise chaque fichier nommément, ce qui rend `git add -A` sans
  danger et laisse déposer un planning de travail sans risque de le publier. Avant d'ajouter un
  `!` sur un fichier Office, **inspecter son zip** : `docProps/` (auteur, classification),
  `xl/externalLinks/` (chemin complet des classeurs liés), `xl/comments*` (auteurs),
  `printerSettings` (serveur d'impression). Deux `.xlsx` aux cellules pourtant synthétiques ont
  été écartés pour cette seule raison le 30/07/2026.
- **Export PowerPoint** : aucun PowerPoint sur le poste de développement. Le test vérifie que
  chaque partie XML est bien formée et déclarée ; pour un contrôle plus poussé, ouvrir le fichier
  avec python-pptx ou le convertir avec LibreOffice (`soffice --headless --convert-to pdf`) et
  regarder les diapositives. La validation finale se fait dans PowerPoint, chez l'utilisateur.
- **`console.log` fonctionne** ici (contrairement à l'intégration LaBotBox du dépôt jumeau) ; mais
  en `file://` l'utilisateur final n'a pas la console → passer par `showToast`/`showError`.
- **Compatibilité navigateur** : cible Chrome/Edge/Firefox récents. Les contrôles « natifs »
  (`<datalist>`, `<option>` colorées) se comportent différemment d'un navigateur à l'autre →
  privilégier des composants DOM/CSS maison (pattern déjà en place).
- **Le `.pert` doit rester rétro-compatible** : toute nouvelle clé `meta` a une valeur par défaut
  à la lecture (anciens fichiers). Pour une **propriété de nœud**, c'est acquis sans rien écrire —
  LiteGraph fusionne les propriétés du fichier sur celles du nœud neuf — à condition que le
  **défaut du constructeur soit le comportement historique** (règle appliquée pour `charge_mode`,
  dont le défaut `"etp"` laisse les anciens plannings au coût inchangé).
- **Une conversion `Date` → chaîne passe TOUJOURS par `pertIsoLocal`** (`pert_engine.js`), jamais
  par `toISOString()` : celui-ci convertit en UTC et rend **la veille** pour tout fuseau à l'est
  de Greenwich. Le piège a mordu deux fois — la trame calendaire, puis le champ « début » d'un
  risque, qui affichait le 04/01 pour un T0 au 05/01. Rien ne le signale à l'écran, et un test
  écrit sur une machine réglée en UTC ne le voit pas : `smoke-risques.js` **impose** donc le
  fuseau `Europe/Paris` à son navigateur.
- **Ordre des champs du panneau d'une Activité** (décision utilisateur, 31/07/2026) : un PERT sert
  d'abord à **planifier**. Viennent donc en tête libellé, durée, tâche anticipée, couleur, groupe,
  responsable, notes ; puis l'intertitre **« Suivi et coût »** et, derrière lui, l'avancement et la
  charge. **Toute nouveauté hors planification se range sous l'intertitre**, jamais au milieu du
  haut de panneau. Un test vérifie l'ordre complet : sans lui, la décision se déferait en silence.
- **Un type de nœud neuf porte un `uid`**, préfixé par famille (`a-`/`j-`/`l-`/`r-`), tiré par son
  constructeur **et** ajouté à `pertEnsureUids` (`nodes.js`) : c'est la clé qui reconnaît un nœud
  d'un fichier à l'autre (v0.26.1). Sans l'entrée dans `pertEnsureUids`, un copier-coller
  produirait deux nœuds au même `uid`, sans rien casser à l'écran.
- **La révision d'un planning n'avance qu'au geste de sauvegarde** (`pertSaveProject` →
  `pertRecordRevision`, `src/revisions.js`). Ne jamais l'incrémenter dans `pertSerializeProject`,
  que l'autosave appelle en boucle : `smoke-revisions.js` le vérifie.
- **Raccourcis clavier : LiteGraph en traite certains lui-même** quand le canvas a le focus
  (`processKey` : copier, coller, tout sélectionner, supprimer). Un raccourci ajouté dans `ui.js`
  qui refait la même action la fait **deux fois** — c'est ainsi que `Ctrl+V` a longtemps collé deux
  copies superposées, donc invisibles. Tester le **nombre** de nœuds, pas seulement leur présence.

- **Jamais de séquence d'échappement de caractère de contrôle dans une source JS** (`\u0000`,
  `\x1F`…) : un outil d'édition peut la convertir en **vrai** caractère de contrôle. Chargé comme
  fichier séparé, le script fonctionne encore ; **inliné dans le bundle**, l'analyseur HTML
  remplace ces caractères et le module entier cesse de se charger — les tests des sources restent
  verts. Arrivé le 15/09/2026 sur le filtre des caractères interdits en XML d'un export : il est
  désormais écrit par code (`pertStripControls`), et un test d'export qui touche à ce genre de
  filtre doit ouvrir **aussi le bundle**.

---
- **Un écart entre deux dates se compte en JOURS ENTIERS** (`pertDayNumber`), jamais en
  millisecondes : entre deux minuits locaux de part et d'autre d'un changement d'heure il y a 23 h
  ou 25 h. Jusqu'à la v0.29.1, une cible située après le passage à l'heure d'été valait 17,994
  semaines au lieu de 18, et un jalon atteint pile à sa date était déclaré non tenu.
  `smoke-jalons-partages.js` le vérifie, fuseau imposé.
- **Planning maître — toute opération qui modifie légitimement le contenu des lots se termine par
  `pertAsmRebase()`** (`src/assembly.js`). La garde compare le contenu des lots à son dernier état
  légitime et le rétablit s'il a bougé : une opération qui oublie de se recaler est *défaite* à la
  modification suivante, sans erreur. C'est pourquoi annuler / rétablir / charger sont enveloppés.
  Corollaire : dans un maître, un changement de propriété d'un nœud de lot fait « par le code »
  (migration, recolorisation de groupe…) sera lui aussi défait — c'est le comportement voulu.
- **`meta` : une clé neuve se déclare à quatre endroits** — l'état initial (`ui.js`),
  `pertSerializeProject` et `pertApplyProject` (`storage.js`), et la restauration de l'undo
  (`history.js`), qui ne rend que des champs **nommés**. `meta.assembly` oublié dans `history.js`,
  annuler une synchronisation aurait rendu les nœuds mais pas la liste des lots.

## 8. Où trouver quoi

| Je cherche… | Fichier |
|---|---|
| Le manuel utilisateur | `docs/manuel-utilisateur.md` |
| Ce qui a changé d'une version à l'autre | `docs/release-notes.md` |
| Comment valider une modification | `tools/README.md` |
| L'architecture et les choix techniques | `docs/conception.md` |
| Le calcul PERT | `src/pert_engine.js` |
| L'estimation de charge et de coût (ETP ⇄ heures) | `src/pert_engine.js` (bloc « Estimation de coût ») |
| Le rendu des nœuds / liens | `src/nodes.js`, `src/link_routing.js` |
| Le panneau, les dialogues, le filtre, la barre de statut | `src/ui.js` |
| Les décors de fond (repère T0, trame calendaire) | `src/t0_marker.js`, `src/time_grid.js` |
| L'import d'un autre `.pert` (concaténation, T0, unité) | `src/import.js`, `import_pert.js` |
| Les exports | `src/export*.js` |
| La sérialisation / l'undo / l'autosave | `src/storage.js`, `history.js`, `autosave.js` |
| La révision, l'historique des sauvegardes, la fenêtre de sauvegarde | `src/revisions.js` |
| Les fenêtres de rapport (synthèse, suivi, risques) | `src/synthesis.js`, `src/suivi.js`, `src/risks.js` |
| Les risques (bandeau, rattachement, filtre, rapport) | `src/risks.js` (+ `RiskNode` dans `src/nodes.js`) |
| Les jalons partagés entre plannings (publier, s'abonner, mettre à jour) | `src/shared.js` |
| Le planning maître (fusion des lots, garde, synchronisation, revue) | `src/assembly.js`, `src/assembly_ui.js` |
| La fabrication du bundle et de l'archive de livraison | `scripts/build-bundle.js`, `scripts/make-release.js` |
| La politique de sécurité (CSP) et les crédits de licence | `scripts/build-bundle.js` — injectés au build, **absents des sources** |
| L'audit de sécurité et sa non-régression | `tools/audit-securite.js` (rapport), `tools/smoke-securite.js` (garde-fou) |
| Le SBOM, les dépendances intégrées aux bibliothèques, les vulnérabilités instruites | `tools/nomenclature.js` (tables + calcul), `tools/audit-securite.js` (écriture), `tools/smoke-sbom.js` (test) |

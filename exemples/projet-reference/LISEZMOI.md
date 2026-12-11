# Projet de référence ALCYON

Un programme **fictif**, complet et cohérent, pour exercer **toutes** les fonctions de PertFlow
sur un seul jeu de fichiers et comparer « dos à dos » PertFlow et une autre implémentation : on
ouvre les mêmes fichiers dans les deux outils, on rejoue les mêmes gestes, on compare les dates,
les alertes et les exports.

> Tout est inventé : le programme, l'organisme client, les entreprises, les personnes. Toute
> ressemblance serait fortuite.

- **Date du point : vendredi 11 décembre 2026.** L'avancement des tâches est renseigné à cette
  date.
- **Unité : mois calendaires**, T0 du programme le **lundi 2 mars 2026**.
- **Cibles en T0 + X** chez leur porteur, y compris les décisions de revue. Deux exceptions
  seulement :
  - la livraison annoncée par un fournisseur (« Cellules lithium livrées », 14/09/2026) est une
    date ;
  - les **copies** d'abonnement portent l'engagement en **date**, par construction : les lots
    n'ont pas tous le même T0.
- **Fabriqué par PertFlow v0.36 lui-même.** Le script `tools/projet-reference.js` pilote
  l'application dans un vrai navigateur : créer, publier, s'abonner, synchroniser, mener et
  appliquer une revue, sauvegarder. L'horloge et le hasard sont figés, donc deux exécutions
  donnent des fichiers **identiques à l'octet**. Les révisions, empreintes et signatures sont
  donc authentiques.
- **Contrôlé** par `tools/projet-reference-controle.js`. Il rouvre chaque planning, relève son
  état et déclenche chaque export : 9 exports par planning, 12 pour le planning maître, aucun
  échec.

---

## 1. L'histoire

### 1.1 Le programme

L'**Agence régionale de la mer** (fictive) commande au **Consortium Hydra** (fictif) une
**bouée océanographique autonome**, baptisée **ALCYON**. Une fois ancrée au large, elle mesure en
continu :

- la température, la salinité et la profondeur (sonde CTD) ;
- les courants (courantomètre ADCP) ;
- la météo (station sur mât) ;
- cinq paramètres biogéochimiques : oxygène dissous, turbidité, chlorophylle-a, pH et nitrates.

Elle s'alimente par panneaux solaires, une éolienne d'appoint et un pack de batteries lithium.
Elle transmet ses mesures par satellite et par radio côtière à une plateforme de données ouverte
au public.

Le marché est notifié le **22 février 2026** (T0 − 0,25 mois), juste avant T0. Le contrat fixe
cinq échéances clientes, toutes exprimées en mois depuis T0 :

| Échéance cliente | Type | Engagement |
| --- | --- | --- |
| Revue de conception préliminaire (RCP) | COTD | T0 + 3,75 (25/06/2026) |
| Revue de conception détaillée (RCD) | DOTD | T0 + 7,5 (18/10/2026) |
| Bouée qualifiée en bassin | COTD | T0 + 15 (02/06/2027), puis **T0 + 15,5 (17/06/2027)** au COPIL n°3 |
| Mise à l'eau sur site | DOTD | T0 + 15,75 (25/06/2027) |
| Mise en service opérationnelle | DOTD | T0 + 17,75 (25/08/2027) |

### 1.2 Les intervenants

| Personne | Rôle | Planning tenu |
| --- | --- | --- |
| Hélène Marchand | Cheffe de programme, **pilote** | ALCYON — Programme (planning maître) |
| Bastien Roy | Responsable du bureau de programme (qualité, revues, communication) | — |
| Inès Fabre | Ingénieure système | — (tâches du pilote et des essais) |
| Rémi Collin | Responsable de l'exploitation (formation, manuel, sécurité maritime) | — |
| Erwan Kerdraon | Responsable du lot Structure (coque, flotteur) | ALCYON — Structure |
| Nadia Belkacem | Ingénieure structure (stabilité, contrôles) | ALCYON — Structure (rév. 4) |
| Lucas Morvan | Ingénieur ancrage | — |
| Sofia Almeida | Responsable du lot Énergie | ALCYON — Énergie |
| Tom Garnier | Ingénieur énergie (solaire, câblage) | ALCYON — Énergie (rév. 2) |
| Claire Vasseur | Responsable du lot Instrumentation | ALCYON — Instrumentation |
| Mehdi Haddad | Ingénieur courantométrie | ALCYON — Instrumentation (rév. 3) |
| Julie Perrin | Ingénieure acquisition et météo | — |
| Antoine Dubreuil | Responsable du lot Logiciel | ALCYON — Logiciel |
| Lina Chevalier | Développeuse du logiciel embarqué | — |
| Yanis Lefort | Ingénieur télétransmission | — |
| Margaux Petit | Responsable de la plateforme de données | — |
| Paul Lemaire | Responsable des essais (intégration, bassin) | ALCYON — Essais |
| Maëlle Guérin | Responsable des essais en mer | ALCYON — Essais en mer |

Deux sous-traitants apparaissent comme responsables : le « Chantier naval (sous-traitant) » et
l'« Atelier mécanique ». Le client et l'autorité maritime ne tiennent aucun planning : ils
n'existent qu'à travers les jalons.

### 1.3 L'organisation des plannings

Chaque responsable de lot tient **son** planning : un fichier, un propriétaire. Le pilote
assemble les six lots dans son planning maître.

```
                         ALCYON — Programme  (pilote, planning MAÎTRE, 6 lots)
     publie : Spécification système validée, RCP, RCD, Bouée qualifiée en bassin,
              Mise à l'eau sur site, Mise en service opérationnelle
   ┌──────────────┬───────────────┬──────────────────┬──────────────┬─────────────┬────────────────┐
 Structure       Énergie       Instrumentation     Logiciel        Essais        Essais en mer
 T0 02/03/26     T0 02/03/26   T0 02/03/26         T0 31/03/26     T0 01/09/26   T0 01/09/26 (hérité)
```

Les abonnements, c'est-à-dire ce qui traverse les fichiers :

| Abonné | S'abonne à | Propriétaire |
| --- | --- | --- |
| Structure, Énergie, Instrumentation, Logiciel | Spécification système validée | Pilote |
| Énergie | Plans de structure figés | Structure |
| Logiciel | Interfaces capteurs figées | Instrumentation |
| Logiciel | Fin des essais en bassin | Essais |
| Essais | RCD | Pilote |
| Essais | Structure livrée à l'intégration | Structure |
| Essais | Sous-système énergie livré | Énergie |
| Essais | Charge utile instrumentée livrée | Instrumentation |
| Essais | Logiciel embarqué V1 livré | Logiciel |
| Essais en mer | Fin des essais en bassin | Essais |
| Essais en mer | Logiciel V2 (version de mer) livré | Logiciel |
| Essais en mer | Ancrage disponible sur quai | Structure |

Dans le maître, le pilote a relié les jalons des lots à ses jalons clients (un lien entre un
jalon partagé et un nœud du pilote est libre) :

| Jalon du lot | Relié au jalon client |
| --- | --- |
| Plans de structure figés et Interfaces capteurs figées | Dossiers de revue RCD |
| Fin des essais en bassin | Bouée qualifiée en bassin |
| Mise à l'eau effectuée | Mise à l'eau sur site |
| Essais en mer concluants | Mise en service opérationnelle |

### 1.4 Chronologie

Chaque ligne correspond à une sauvegarde réelle. Elle apparaît dans l'onglet **Historique** des
Paramètres de son fichier, avec sa date, son auteur et son commentaire.

| Date | Planning | Rév. | Événement |
| --- | --- | --- | --- |
| 16/02/2026 | Programme | 1 | Premier planning du pilote. Les cinq jalons clients et la spécification sont **publiés avant toute synchronisation**. |
| 09/03/2026 | Structure | 1 | Abonnement à la spécification ; quatre jalons publiés. |
| 11/03/2026 | Énergie | 1 | Abonnements à la spécification et aux plans de structure. |
| 12/03/2026 | Instrumentation | 1 | Commandes à long délai **anticipées** (accord d'approvisionnement à T0 − 1,5 mois). |
| 08/04/2026 | Logiciel | 1 | T0 propre, **un 31 du mois** (31/03) ; abonnement aux interfaces capteurs. |
| 22/06/2026 | Structure | 2 | « Calculs de stabilité validés » **n'est plus partagé**. Il reste affiché dans la vue stratégique : sa case reste cochée. |
| 20/07/2026 | Instrumentation | 2 | Chaîne d'acquisition : +0,5 mois. « Interfaces capteurs figées » **n'est plus tenu**. |
| 08/09/2026 | Essais | 1 | T0 propre (01/09) ; cinq abonnements ; bassin **et** mer dans un même planning. |
| 15/09/2026 | Essais | 2 | La partie « mer » est retirée : elle devient un lot. |
| 16/09/2026 | Logiciel | 2 | Version de mer publiée. Un abonnement à l'énergie est pris puis **détaché** : il devient le repère interne « Pack batteries disponible ». |
| 17/09/2026 | Essais en mer | 1 | Lot créé par **« Nouveau lot à partir de ce planning »** sur Essais rév. 1, dont il hérite le T0 (01/09/2026) et les cibles en T0 + X. Il s'abonne à la fin du bassin, à la V2 et à l'ancrage. Il saisit aussi, à tort, sa propre « Mise en service opérationelle » (avec une faute de frappe). |
| 21/09/2026 | Programme | 2 | **Première synchronisation** des six lots : le planning devient maître. Liaisons aux jalons clients. La spécification, allongée de trois quarts de mois, est prise en compte. |
| 15/10/2026 | Programme | 3 | **COPIL ALCYON n°3** : revue des engagements close (§2.3). Compte rendu dans `revisions/CR_COPIL_3.pptx`. |
| 20/10/2026 | Structure | 3 | Revue COPIL n°3 **appliquée**. |
| 21/10/2026 | Essais | 3 | Revue COPIL n°3 **appliquée** (abonnements mis à jour dans la même passe). |
| 12/11/2026 | Logiciel | 3 | « Mettre à jour mes abonnements » (depuis Essais rév. 3 et Instrumentation rév. 2), puis avancement au 11/12 (sauvegarde du 08/12). Revue **non appliquée**. |
| 02/12/2026 | Énergie | 2 | Câblage repris (+2,25 mois). Le porteur **déplace seul** son engagement à T0 + 10,5 (18/01/2027), hors revue. |
| 04/12/2026 | Instrumentation | 3 | Avancement au 11/12. Revue COPIL n°3 **toujours pas appliquée**. |
| 07/12/2026 | Structure | 4 | Fabrication de la coque : +1 mois. Avancement au 11/12. |
| 08/12/2026 | Essais | 4 | Avancement au 11/12 : le hall d'intégration est prêt. |
| 10/12/2026 | Programme | 4 | Synchronisation de décembre ; planning maître réorganisé ; avancement ; retouches de la vue stratégique ; **COPIL n°4 en préparation** (relevé non clos). |

---

## 2. L'état au 11 décembre 2026

### 2.1 Vue d'ensemble (planning maître `ALCYON_Programme.pert`)

- **Fin du programme prévue le 25/10/2027** (« Programme clos », T0 + 19,75), après une mise en
  service le **10/10/2027**, pour un engagement au **25/08/2027**. Le programme a **1,5 mois de
  retard** sur le chemin critique.
- Le chemin critique part du jalon d'entrée « Notification du marché » et passe par :
  - la spécification système, allongée ;
  - la structure (études, plans, fabrication de la coque allongée d'un mois, contrôles) ;
  - l'intégration et les essais en bassin ;
  - la mise à l'eau et l'endurance en mer.

  Il compte **27 tâches**, toutes de marge **−1,5 mois**.
- Coût total estimé : **2 216 k€** pour 16 296 heures. Dont **10,6 k€ avant T0** :
  - le lancement du programme, qui démarre avec la notification du 22/02 ;
  - la sonde de démonstration, tâche anticipée.
- Avancement des tâches du pilote : 8 terminées, 1 en cours, 3 non commencées. Les lots ont leur
  propre avancement (§2.4).

| Jalon client | Prévu | Engagement | Marge (mois) | État |
| --- | --- | --- | --- | --- |
| Spécification système validée | 10/06/26 | 02/06/26 (T0 + 3) | −1,5 | **non tenu**, critique |
| Revue de conception préliminaire (RCP) | 25/06/26 | 25/06/26 (T0 + 3,75) | 0 | tenu de justesse, **marge faible** |
| Revue de conception détaillée (RCD) | 02/10/26 | 18/10/26 (T0 + 7,5) | 0,5 | tenu, **marge faible** (seuil : 1 mois) |
| Bouée qualifiée en bassin | 18/07/27 | 17/06/27 (T0 + 15,5) | −1 | **non tenu** |
| Mise à l'eau sur site | 10/08/27 | 25/06/27 (T0 + 15,75) | −1,5 | **non tenu**, critique |
| Mise en service opérationnelle | 10/10/27 | 25/08/27 (T0 + 17,75) | −1,5 | **non tenu**, critique |

Les marges sont arrondies ici. Dans le maître, les jalons venus des lots portent leur
engagement en **date**, une date convertie dans le repère du maître : leurs marges ne tombent
donc pas sur des quarts de mois (−0,48, 1,27…).

### 2.2 Les lots dans le maître

| Jalon du lot | Prévu | Engagement retenu | Marge (mois) | Remarque |
| --- | --- | --- | --- | --- |
| Plans de structure figés | 17/09/26 | 17/09/26 (T0 + 6,5 chez Structure) | −1,5 | tenu, mais critique (marge du chemin) |
| Structure livrée à l'intégration | 02/04/27 | 18/03/27 (T0 + 12,5, COPIL n°3) | −1,5 | **non tenu**, critique |
| Sous-système énergie livré | 18/01/27 | **18/01/27** (T0 + 10,5) | 0,02 | engagement déplacé **hors revue** par son porteur |
| Interfaces capteurs figées | 02/09/26 | 18/08/26 (T0 + 5,5) | −0,48 | **non tenu**. La revue l'a fixé à T0 + 6 (02/09) ; ni Instrumentation ni Logiciel ne l'ont appliquée. |
| Charge utile instrumentée livrée | 18/10/26 | 25/11/26 | 1,27 | tenu |
| Logiciel embarqué V1 livré | 18/12/26 | 09/12/26 | −0,27 | **non tenu** (« à instruire » au COPIL n°3) |
| Fin des essais en bassin | 18/07/27 | 24/06/27 | −1,5 | **non tenu**, critique |
| Logiciel V2 (version de mer) livré | 02/08/27 | 17/07/27 | −1,5 | **non tenu**, critique |
| Mise à l'eau effectuée | 10/08/27 | 17/07/27 (T0 + 10,5 chez Essais en mer) | −1,5 | **non tenu**, critique |
| Essais en mer concluants | 10/10/27 | 16/09/27 | −1,5 | **non tenu**, critique |
| Ancrage disponible sur quai | 18/10/26 | 25/03/27 | 5,24 | large marge |

**Anomalies que le maître signale** (Partage ▾ → Jalons partagés et lots, onglet Lots), mot pour
mot :

- « ALCYON — Logiciel » planifie « Interfaces capteurs figées » au 18/08/26, la revue du
  15/10/26 (COPIL ALCYON n°3) l'a fixé au 02/09/26 : revue à appliquer dans ce lot.
- « ALCYON — Essais » planifie « Sous-système énergie livré » au 18/12/26, son propriétaire
  annonce le 18/01/27 : écart à trancher en revue.
- « ALCYON — Instrumentation » n'a pas appliqué la revue du 15/10/26 (COPIL ALCYON n°3) sur
  « Interfaces capteurs figées » : engagement décidé à T0+6 mois (02/09/26), son fichier porte
  T0+5.5 mois (18/08/26).

### 2.3 Les revues des engagements

**COPIL ALCYON n°3, du 15/10/2026, close.** Elle figure au journal de `meta.review` et dans
l'onglet Revues ; son compte rendu peut être retéléchargé. Elle a pris cinq décisions :

| Jalon | Porteur | Décision |
| --- | --- | --- |
| Interfaces capteurs figées | Instrumentation | **modifié** → **T0 + 6** dans le repère du porteur (02/09/2026) (« Glissement acté : choix du convertisseur… ») |
| Structure livrée à l'intégration | Structure | **modifié** → **T0 + 12,5** dans le repère du porteur (18/03/2027) |
| Sous-système énergie livré | Énergie | **maintenu** |
| Logiciel embarqué V1 livré | Logiciel | **à instruire** |
| Bouée qualifiée en bassin | Pilote | **modifié** → **T0 + 15,5** (17/06/2027), appliqué dans le maître à la clôture |

Qui l'a appliquée :

- **Structure** (rév. 3) et **Essais** (rév. 3) l'ont appliquée.
- **Instrumentation** et **Logiciel** ne l'ont pas appliquée : d'où les anomalies du §2.2.

**COPIL ALCYON n°4, en préparation** : un relevé **non clos** (`meta.review.draft`), avec la
référence et trois décisions notées :

- Sous-système énergie livré : modifié → T0 + 10,75 (25/01/2027) ;
- Logiciel embarqué V1 livré : maintenu ;
- Mise à l'eau sur site : à instruire.

Le pilote peut reprendre la revue (Partage ▾ → Jalons partagés et lots → périmètre « non tenus
et marge faible »), la clore et produire le compte rendu.

### 2.4 Les lots (fichiers des propriétaires)

| Fichier | Rév. | Activités / jalons / labels / risques | Fin prévue | Marge min. | Avancement (T / EC / NC) | Coût |
| --- | --- | --- | --- | --- | --- | --- |
| ALCYON_Structure | 4 | 20 / 5 / 1 / 1 | 25/03/27 | −0,25 | 14 / 3 / 3 | 723 k€ |
| ALCYON_Energie | 2 | 14 / 4 / 0 / 1 | 18/01/27 | 0 | 10 / 2 / 2 | 235 k€ |
| ALCYON_Instrumentation | 3 | 31 / 6 / 1 / 2 | 25/10/26 | −0,25 | 29 / 1 / 1 | 284 k€ (dont 1,4 k€ avant T0) |
| ALCYON_Logiciel | 3 | 21 / 7 / 0 / 1 | 09/07/27 | 0 | 17 / 2 / 2 | 385 k€ |
| ALCYON_Essais | 4 | 12 / 6 / 0 / 1 | 03/07/27 | −0,3 | 3 / 0 / 9 | 214 k€ |
| ALCYON_Essais_en_mer | 1 | 8 / 6 / 0 / 1 | 24/09/27 | −0,27 | 0 / 0 / 8 | 106 k€ |
| ALCYON_Programme (maître) | 4 | 118 / 29 / 4 / 8 (200 liens) | 25/10/27 | −1,5 | 8 / 1 / 3 (pilote) | 2 216 k€ |

Un lot voit ses abonnements **à leur engagement**, pas à la prévision de leur propriétaire.
C'est pourquoi un lot peut être à l'heure alors que le maître, qui calcule sur les prévisions
réelles, est en retard.

Le fichier **`ALCYON_Logiciel_copie_defectueuse.pert`** est une copie de Logiciel rév. 3 « reçue
du sous-traitant ». On y a ajouté à la main deux liens présents dans `graph.links` mais absents
des ports, donc **non dessinés** :

- l'un ferme une **boucle** (Intégration logicielle → Architecture logicielle) ;
- l'autre **double** un lien existant.

À l'ouverture, tout est « Non calculé » et la barre d'état affiche « ⛔ Boucle détectée — PERT
non calculable ».

---

## 3. Ce que le projet exerce

### 3.1 Moteur PERT (à comparer dos à dos)

| Subtilité | Où | Valeur attendue (PertFlow v0.36) |
| --- | --- | --- |
| **Mois calendaires** : partie entière par `setMonth`, fraction × nombre de jours du mois atteint | partout | Lancement : T0 − 0,25 → T0 + 0,25 = 22/02 → 10/03/26 |
| **T0 un 31 du mois** : le mois suivant n'a pas de 31, la date déborde | Logiciel (T0 31/03/26) | T0 + 1 = **01/05/26**, T0 + 2 = 31/05/26, T0 + 8,25 = 09/12/26 |
| Jalon d'**entrée en T0 − X**, avant T0 : la tâche qui suit démarre avant T0 sans être anticipée | Programme : Notification du marché (T0 − 0,25) | Lancement 18 360 €, dont 9 180 € avant T0 (50 %) |
| Jalon d'entrée plus loin avant T0 | Instrumentation : Accord d'approvisionnement (T0 − 1,5) | 19/01/26 |
| Tâche **anticipée faisable**, au plus tard, en partie avant T0 | Instrumentation : Achat d'une sonde CTD de démonstration | 22/02 → 25/03/26, 5 508 € dont 1 377 € avant T0 (25 %) |
| Tâche anticipée faisable **sans** débordement avant T0 | Instrumentation : Commande des capteurs CTD (long délai) | 25/06 → 25/08/26, rien avant T0 |
| Tâche anticipée **infaisable, rétrogradée** au plus tôt | Instrumentation : Commande de la station météo | ES 10/08/26 = fin de la sélection, marge 0 ; Intégration météo 10/09 → 25/09/26 |
| Jalon d'entrée **daté** après T0 (seule cible en date du projet) | Énergie : Cellules lithium livrées (14/09/26) | Assemblage du pack ES 14/09/26 |
| Jalon d'entrée externe tardif | Programme : Autorisation d'occupation du domaine maritime (T0 + 11,5) | 16/02/27, marge 5,25 |
| **Point de passage** dont la cible borne le LF | Instrumentation : Interfaces capteurs figées (T0 + 5,5) | prévu 25/08/26, cible 18/08/26 → marge −0,25, critique |
| Cible **non tenue** → marges négatives, chemin critique à marge minimale | maître | marge minimale −1,5, 27 tâches critiques |
| Décision de revue en **T0 + X** chez son porteur | COPIL n°3 : Interfaces (T0 + 6), Structure livrée (T0 + 12,5) | 02/09/26 ; 18/03/27 |
| **Copie d'abonnement en date** dans un lot de T0 différent | Logiciel : Spécification système validée (02/06/26) | offset 2,06 mois dans le repère du lot ; marges non rondes (Essais −0,3) |
| **T0 propre** à un lot, ancrage dans le maître | Logiciel (31/03/26), Essais (01/09/26), Essais en mer (hérité, 01/09/26) | jalon d'ancrage « T0 ALCYON — Essais » au 01/09/26 dans le maître |
| Durées **fractionnaires** | 0,25 à 3,25 mois | Contrôle dimensionnel (0,25) : 18/03 → 25/03/27 dans le maître |
| Tâche de **durée nulle** | Énergie : Notification de commande des cellules | coût 0, signalée par l'Analyse |
| Nœuds à **entrées multiples** | Essais CEM (8 prédécesseurs), Tests unitaires des pilotes (6), Portail de données ouvert, Intégration logicielle, Mise en service (4) | — |
| Charge en **heures** (coût et ETP déduits) | Fabrication de la coque (2 400 h), Carte d'énergie (600 h), Manuel (320 h)… | Dossier de qualification : 180 h sur 0,5 mois à 135 h/mois → ETP 2,67 |
| Charge en **ETP** fractionnaire | 0,1 à 4 ETP | — |
| Paramètres de coût par défaut | 8 h/j, 135 h/mois, 136 €/h | coût du maître : 2 216 222 € |

Les fichiers sont tous en **mois**. Pour exercer les **jours ouvrés** et les **semaines**, changez
l'unité dans Paramètres sur une copie (par exemple `ALCYON_Structure.pert`) et comparez les deux
outils sur ce même geste. Un maître n'accepte que des lots de même unité.

### 3.2 Fonctions de PertFlow

| Fonction | Où la voir |
| --- | --- |
| Quatre types de nœuds | tous les fichiers ; risques et labels surtout dans Programme et Instrumentation |
| Labels mis en forme : taille, gras, alignement, couleurs | titre et note du Programme, hypothèse de Structure, note d'Instrumentation |
| Groupes et couleurs (registre `meta.groups`) | 3 à 4 groupes par lot |
| Responsables, macro-tâches, notes | toutes les activités ; notes explicatives sur les cas particuliers |
| Trois styles de liens | courbe (Programme, Logiciel, Essais), droit (Énergie), coudé (Structure, Instrumentation) |
| Trame temporelle et règle de temps | Programme (`time_grid`) |
| Types de jalons DOTD / COTD / Ingénierie | jalons clients et jalons de lots |
| Livrables, trois portées | 16 jalons du maître. **Six livrables la même semaine** sur « Dossier capteurs remis » : alerte de concomitance. |
| Avancement en trois états, marqueurs, fenêtre de suivi | lots rév. finales et maître (9 tâches en cours dans le maître) |
| Risques : périodes, rattachement, début saisi puis borné à la lecture | 8 risques. « Délai du fournisseur ADCP » est saisi à T0 − 1 mois, borné à T0 à la lecture ; sa fin est déduite des tâches couvertes. |
| Filtre et recherche | par groupe, couleur, responsable, macro-tâche, avancement, texte, risque |
| Onglet **Analyse** | Programme : jalon orphelin, noms similaires (« Mise en service opérationelle »), tâche isolée (« Veille normative »), fins de chaîne sans jalon, durée nulle. Instrumentation : **nœud masqué** (jalon orphelin oublié sous la note). |
| **Vérifier le planning** et copie anonymisée | `ALCYON_Logiciel_copie_defectueuse.pert` : boucle par un lien non dessiné, lien en double. Les autres fichiers sont sains. |
| Révisions : numéro, historique, auteur dans le fichier, `lot_id` | 1 à 4 révisions par fichier ; versions intermédiaires dans `revisions/` |
| Publier, ne plus partager, s'abonner, détacher | voir chronologie (§1.4) |
| Nouveau lot à partir de ce planning | Essais en mer, né d'Essais rév. 1 |
| Planning maître : synchronisation, garde, lots à T0 différents, liens libres pilote ↔ jalon partagé | `ALCYON_Programme.pert` |
| Revue des engagements | revue close (COPIL n°3), revue en cours (COPIL n°4), application partielle, décision en T0 + X, contrôles du maître |
| Mettre à jour mes abonnements | fait par Logiciel ; à faire par Essais (écart Énergie) |
| Vue stratégique | maître : couloirs par lot, barres par macro-tâche, jalons partagés et jalons **cochés** (« Portail de données ouvert », « Calculs de stabilité validés ») |
| Retouches de la vue stratégique | ordre des couloirs ; Coque et Flotteur réunis en « Coque et flotteur » ; « Distribution » renommé ; une barre renommée ; une barre (Veille normative) et un jalon (Point d'étape ADCP) masqués |
| Découpage du travail (WBS) | dernière diapositive du PowerPoint et onglet de l'Excel de la vue stratégique |

### 3.3 Les exports

Le contrôle les déclenche tous ; tous produisent un fichier.

| Export | Depuis | Ce qu'il montre ici |
| --- | --- | --- |
| Image PNG, Document PDF | tout fichier | planning entier ; le maître fait environ 160 nœuds |
| Données CSV | tout fichier | colonnes Avancement, Charge(h), MacroTâche ; dates du maître |
| Gantt chargé (Excel) | Programme | une colonne par mois, de janvier 2026 à octobre 2027 |
| Micro-jalonnement (Excel) | Programme | GOLDEN (DOTD/COTD) et SILVER (Ingénierie) |
| Planning directeur (Excel) | Programme | vue calendaire pluriannuelle, légende des groupes |
| Livrables (Excel) | Programme, Instrumentation | retards, marge faible, concomitance |
| Gantt MS Project (XML) | Programme, Instrumentation | contraintes SNET (jalons d'entrée, tâches anticipées), deadlines des jalons de sortie |
| Vue stratégique : PowerPoint et Excel | Programme (Synthèse ▾ → Vue stratégique) | 7 couloirs, retouches appliquées, WBS |
| Jalons partagés (Excel, pour l'ERP) | Programme (Partage ▾ → Jalons partagés et lots) | une ligne par jalon partagé |
| Compte rendu de revue (PowerPoint) | Programme (onglet Revues, ou barre de revue du COPIL n°4) | `revisions/CR_COPIL_3.pptx` en est un exemplaire |
| Copie anonymisée | tout fichier (Vérifier le planning) | textes remplacés, structure intacte |
| Synthèse, Suivi, Risques imprimés | fenêtres correspondantes | sorties par l'impression du navigateur, pas des fichiers |

---

## 4. Manipulations à rejouer dans les deux outils

1. **Ouvrir le maître**. Comparer la fin de projet (25/10/27), la marge minimale (−1,5), le
   tableau du §2.1 et les trois anomalies du §2.2.
2. **Appliquer la revue** dans `ALCYON_Instrumentation.pert` (Partage ▾ → Appliquer une revue →
   `ALCYON_Programme.pert`). Attendu : « Interfaces capteurs figées » passe à T0 + 6 (02/09/26)
   et redevient tenu (prévu le 25/08).
3. Même geste dans `ALCYON_Logiciel.pert` : son abonnement passe au 02/09/26.
4. **Mettre à jour les abonnements** d'`ALCYON_Essais.pert` depuis `ALCYON_Energie.pert`.
   Attendu : l'écart est signalé (publié 18/01/27 ≠ retenu 18/12/26), mais l'engagement n'est pas
   repris : il ne change qu'en revue.
5. **Resynchroniser** le maître avec les lots modifiés : les anomalies correspondantes
   disparaissent, l'agencement du pilote est conservé.
6. **Clore le COPIL n°4** dans le maître, produire le compte rendu, puis l'appliquer dans
   Énergie.
7. **Ouvrir la copie défectueuse**, vérifier le planning, couper la boucle au ciseau, réparer
   le reste ; puis en faire une copie anonymisée.
8. **Importer** `ALCYON_Essais_en_mer.pert` dans une copie d'`ALCYON_Essais.pert` :
   - T0 = le plus ancien des deux, avec ancrage ;
   - unité conservée ;
   - `uid` en collision dédoublonnés.
9. **Changer l'unité** d'une copie de Structure en semaines, puis en jours ouvrés (§3.1).
10. Ouvrir les fichiers de `revisions/` dans l'ordre : on voit le programme se construire.

**Attention à la date du jour.** La fenêtre de suivi et la date d'une revue close prennent la
**date du poste**. Pour comparer deux outils, faites-le le même jour, ou fixez la date : dans
PertFlow, `window.pertSuiviToday = "2026-12-11"` dans la console avant d'ouvrir le suivi.

---

## 5. Fichiers

| Fichier | Contenu |
| --- | --- |
| `ALCYON_Programme.pert` | planning maître du pilote, rév. 4 |
| `ALCYON_Structure.pert`, `ALCYON_Energie.pert`, `ALCYON_Instrumentation.pert`, `ALCYON_Logiciel.pert`, `ALCYON_Essais.pert`, `ALCYON_Essais_en_mer.pert` | les six lots, dernière révision |
| `ALCYON_Logiciel_copie_defectueuse.pert` | copie défectueuse, pour « Vérifier le planning » |
| `revisions/` | toutes les révisions intermédiaires (`Nom_revN.pert`) et le compte rendu du COPIL n°3 |

**Régénérer** (après une évolution du format ou du moteur) :

```bash
node tools/projet-reference.js              # réécrit exemples/projet-reference/ (hors LISEZMOI.md)
node tools/projet-reference-controle.js     # rouvre tout, déclenche chaque export, code 1 sur échec
```

Les dates, marges et anomalies citées ici sont celles que relève le contrôle sur PertFlow
v0.36. Une évolution du moteur qui les changerait doit être reportée dans ce document.

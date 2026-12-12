# RADIAL CUT et FLOW DISTORT

12 décembre 2026. Complète `poster-engine-audit.md` ; les manifestes d'empreintes `*-ui-preservation.json` sont historiques, l'interface ayant reçu de nouveaux contrôles.

## Chaîne de traitement

| Étape             | Fichier                                                 | Rôle                                                                                                          |
| ----------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Décodage          | `lib/audio.ts`                                          | Web Audio, fichier entier                                                                                     |
| Mesures           | `lib/audio-analysis.ts` (Worker)                        | 65 536 tranches : crêtes ±, RMS, basses, médiums, aigus ; attaques à 100 Hz ; spectrogramme 24 bandes ; tempo |
| Lecture graphique | `lib/signal.ts`                                         | Réduction sans perte de crête, lissage, contraste, cache. Aucune donnée inventée                              |
| Paramètres        | `lib/engines/params.ts`                                 | Une seule liste pour les valeurs par défaut, la validation et les curseurs                                    |
| Moteurs           | `lib/engines/radial-cut.ts`, `flow-distort.ts`          | Même entrée, vecteurs en sortie                                                                               |
| Typographie       | `lib/typography.ts`                                     | Choix des coupes de ligne, mesure réelle, titre qui tranche la forme                                          |
| Composition       | `lib/engines/poster.ts`                                 | Affiche finale                                                                                                |
| Sorties           | `lib/poster.ts` (canvas), `lib/svg.ts`, `lib/export.ts` | Une seule liste de commandes pour aperçu, PNG et SVG                                                          |

Ajouter un moteur : écrire une fonction `VisualEngine`, l'inscrire dans `ENGINES`, ajouter ses paramètres et son préréglage.

## RADIAL CUT

Tout le morceau forme un seul sillon en spirale, du centre vers le bord. Un tour dure un nombre entier de temps quand un tempo est trouvé : la pulsation s'aligne alors d'un tour à l'autre et dessine des lobes.

| Son                         | Forme                                                 |
| --------------------------- | ----------------------------------------------------- |
| Énergie (RMS, basses)       | Écart entre sillons ; chaque tour pousse les suivants |
| Crêtes + et −               | Bords extérieur et intérieur du trait                 |
| Aigus / basses              | Détail du bord / masse du trait                       |
| Attaques fortes             | Fentes dans les sillons                               |
| Attaques cumulées par angle | Emplacement des coupes en secteurs                    |
| Passage le plus intense     | Tour en couleur d'accent                              |
| Silence                     | Blanc                                                 |

## FLOW DISTORT

Une surface 3D balayée le long du temps. Chaque ligne suit une bande du spectre, du grave à l'aigu. Three.js fournit la caméra et les matrices ; les courbes projetées restent vectorielles, il n'y a donc ni texture WebGL ni limite de taille.

| Son                                   | Forme                                        |
| ------------------------------------- | -------------------------------------------- |
| Énergie                               | Largeur : le calme pince, l'intensité dilate |
| Énergie cumulée, équilibre grave/aigu | Torsion et dérive de l'axe                   |
| Spectre par bande                     | Relief et graisse de chaque ligne            |
| Attaques les plus fortes              | Cisaillements                                |
| Attaques                              | Fils de trame                                |
| Silence                               | Interruption des lignes                      |

## Remix, animation, export

- REMIX change le cadrage ou le point de vue, jamais les données.
- Mode Affiche : fichier entier, indépendant de la lecture. Mode Animé : suit la lecture ; un export y capture l'image affichée.
- PNG : 300, 150 ou 72 DPI, densité inscrite dans le fichier. SVG : dimensions en mm, polices incorporées.

## Limites

- Le tempo reste une estimation ; demi ou double tempo possible.
- Illustrator ignore les polices incorporées d'un SVG : installer Inter Tight, Anton et IBM Plex Mono (`public/fonts`).
- RVB, sans fond perdu ni profil CMJN.
- Tests automatiques sous Chromium uniquement.

## Tests

`npm test`, puis `npm run test:e2e`. Si un serveur de développement tourne déjà : `SOUNDPRINT_URL=http://localhost:3000 npm run test:e2e`.

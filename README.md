# SOUNDPRINT® — Turn sound into art.

## Publier sur Netlify (frontend uniquement)

1. Extraire `soundprint-netlify.zip` si l'archive est fournie.
2. Ouvrir https://app.netlify.com/drop.
3. Deposer le dossier `soundprint-netlify` contenant directement `index.html`,
   `_next/` et `fonts/`.
4. Partager le lien HTTPS genere par Netlify. Aucun logiciel a installer pour
   les visiteurs : l'import audio et l'export PNG fonctionnent dans le navigateur.

Pour reconstruire le site depuis les sources : `npm ci` puis `npm run build`.
Le dossier `out/` peut alors etre depose directement sur Netlify.
Si le depot GitHub est connecte a Netlify, `netlify.toml` configure la construction
et la publication de `out/` en site statique.

## Lancement simple pour evaluation

Sous Windows, extraire le projet, installer Node.js 24 si necessaire, puis
double-cliquer sur **LANCER-SOUNDPRINT.cmd**. Le lanceur installe les dependances,
construit le site si le dossier `out` est absent et ouvre le navigateur.
Garder la fenetre du lanceur ouverte. Voir [LIRE-MOI.txt](LIRE-MOI.txt).

Le projet produit maintenant un **frontend statique** : `npm run build` genere
`out/` et `npm start` sert ces fichiers, sans serveur Next.js.
Le ZIP `soundprint-front.zip`, lorsqu'il est fourni separement, contient deja
le site construit : pas de `npm install` ni de compilation pour le destinataire.
Node.js reste necessaire pour le lanceur local. Publier le contenu de `out/`
a la racine d'un hebergement statique permet un acces par lien sans installation.
L'ouverture directe de `out/index.html` avec `file://` n'est pas prise en charge.

## Moteurs RADIAL CUT et FLOW DISTORT

Voir [docs/moteurs-radial-cut-flow-distort.md](docs/moteurs-radial-cut-flow-distort.md) :
architecture, correspondances son/graphisme, parametres, exports et limites.

A local, 2D poster studio built with Next.js App Router, strict TypeScript, Tailwind CSS, Web Audio and HTML Canvas. Upload a track, choose an art direction, edit the composition and download a high-resolution PNG.

## Run locally

Node.js 20.9+ required (tested with Node 24).

```sh
npm install
npm run dev
```

Open http://localhost:3000 and upload an MP3/WAV, or select **Essayer le son démo**. OGG is also accepted when the browser supports its codec. The demo is a locally synthesized WAV that goes through the same decoder and analysis as uploads.

Production:

```sh
npm run build
npm start
```

## Workflow

1. Drop an audio file into the source panel or choose one from disk.
2. Web Audio decodes the file locally; a Web Worker measures RMS, peak amplitude, waveform, spectrum and low/mid/high energy. A periodicity-based estimator reports an approximate BPM only when sufficient evidence is present.
3. The app immediately generates a poster and five style previews. The filename becomes the editable track title; artist/subtitle defaults are editable placeholders, not extracted tags.
4. Edit track title, artist, optional subtitle, genre and date. Adjust background, foreground and accent colors, intensity, smoothing, density, line thickness, distortion, scale, orientation, grain, layout spacing, font and type size.
5. Export the poster as PNG: 2400 × 3000 portrait, 2400 × 2400 square or 2480 × 3506 A3 ratio. The preview and export share the same drawing function.

## Five styles

| Preset | Rendering |
| --- | --- |
| INK WAVE | Engraved contours and oblique hatching bounded by measured waveform peaks |
| METAL THREAD | Layered filaments with dark edges, metallic bodies and fine highlights |
| LIQUID SIGNAL | Filled organic ribbons following signed amplitude envelopes |
| TYPE SIGNAL | Large typography clipped and displaced along chronological waveform columns |
| PARTICLE SIGNAL | Dense marks inside the waveform, responding to amplitude and spectral brightness |

All five treatments share a measured, chronological time-domain spine. The artwork is reproducible from decoded audio and settings. **Remix** changes only secondary hatch/particle textures and grain; it never changes the source waveform. Silence produces no fabricated audio geometry.

## Additional features

- Play/pause, seeking, volume and a loopable listening range. The selected passage controls listening; poster analysis uses the whole file.
- Undo/redo with Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z, up to 80 settings snapshots.
- Local settings persistence under `soundprint.settings.v2`. Audio is neither uploaded nor persisted; reimport it after reloading. The older studio’s settings are left untouched under their previous key.
- Responsive controls and error feedback for unsupported/corrupt audio.
- Locally hosted Anton and IBM Plex Mono fonts, including their OFL licenses.
- All artwork is rendered with Canvas 2D. No GPU rendering or external image service is required.

## Modules

- `src/lib/audio.ts`: file validation and audio decoding.
- `src/lib/demo.ts`: local demo WAV generation.
- `src/lib/audio-analysis.ts` / `audio.worker.ts`: channel-safe RMS/peak envelopes, FFT band trajectories, centroid, onsets, dynamics and conservative tempo estimation.
- `src/lib/types.ts`: audio/settings contracts and defaults.
- `src/lib/presets.ts`: the five style definitions and palettes.
- `src/lib/poster-styles.ts` / `src/lib/renderers/`: five waveform transformations and their shared editorial poster composition.
- `src/lib/poster.ts`: editorial composition and shared Canvas renderer.
- `src/lib/export.ts`: PNG encoding and download.
- `src/lib/history.ts`: undo/redo and persisted-settings validation.
- `src/components/Poster.tsx`: preview, thumbnails and high-resolution export.
- `src/components/Studio.tsx`, `Controls.tsx`, `Player.tsx`: the application interface.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Unit tests cover known-frequency signals, silence, a known rhythm, deterministic artwork, all five styles’ responses to audio and controls, metadata, undo/redo and settings validation.

Browser tests cover demo analysis, actual WAV upload, every style, edits, PNG dimensions, preview/export pixel comparison, playback, settings persistence, invalid files, mobile overflow and operation with WebGL forbidden. Screenshots and exports are written to `test-results/`.

See the current [waveform styling report](docs/waveform-styling.md) for verification results and the changed-file inventory.

## MVP limits

- Uploads: 80 MB maximum, 0.1 seconds to 15 minutes. The full file is decoded in memory; available memory and codec support depend on the browser.
- Spectral analysis samples up to roughly 1800 FFT windows. Bands: bass 20–250 Hz, mids 250–4000 Hz, highs above 4000 Hz. Channel powers are averaged independently, preserving antiphase stereo energy.
- RMS is an amplitude measurement, not perceptual LUFS. Tempo is an estimate in the 70–180 BPM range; half/double-tempo ambiguity is possible.
- Export is RGB PNG. A3 refers to aspect ratio and pixel dimensions; no CMYK profile, bleed or print-production metadata is added.
- Browser checks use Chromium. Physical mobile devices and Safari/Firefox still need manual verification.

Possible next steps: group drag gestures into one undo action, add optional audio tag reading, and allow a selected passage to drive a new analysis.

## Poster engine audit

The [original engine audit](docs/poster-engine-audit.md) records the previous revision. The [waveform styling report](docs/waveform-styling.md) describes the current engine.

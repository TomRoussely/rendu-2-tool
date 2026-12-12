# SOUNDPRINT — poster engine audit and changes

Date: 30 October 2026.

Historical report: the waveform engines and controls described here were subsequently updated. See [the current waveform styling report](waveform-styling.md). The original preservation manifest documents this earlier revision; current checks use `waveform-ui-preservation.json`.

## Scope and preserved behavior

This work changes audio features and poster rendering only. The framework, UI components, CSS, upload controls, metadata controls, navigation, spacing, fonts, preset definitions/palettes, local storage schema, undo/redo, player and PNG download implementation are preserved. `ui-preservation.json` records SHA-256 digests of those files at the start of the work; a test checks that they remain byte-for-byte identical. Settings remain under `soundprint.settings.v2`.

## Audit findings

- `audio.ts` already decoded real MP3/WAV/OGG input in an `OfflineAudioContext` and dispatched a Worker. Imported audio was not a mock.
- `audio-analysis.ts` measured RMS, peak, a 180-bin waveform, averaged FFT spectrum and band frames. However it mixed channels before analysis, so opposite-phase stereo could disappear. It omitted centroid, explicit onset features, dynamics and a downsampled RMS envelope. Some per-file normalization removed useful differences in level. Tempo confidence gating was permissive.
- `poster-styles.ts` used real aggregate data after import, but generated synthetic sinusoidal waveform/spectrum data before import. Its flow preset also combined frequency-bin position with timeline position and decorative sine functions rather than following actual band trajectories.
- `poster.ts` imposed the same title-at-top, graphic-in-center, metadata-at-bottom composition on almost every preset. That shared hierarchy was the primary cause of visual similarity.
- `Poster.tsx` and `export.ts` already used the same Canvas renderer for preview and PNG. This working contract was retained.

## Audio feature contract

`AudioFeatures` is defined in `types.ts`; the `AudioAnalysis` alias preserves existing component contracts.

- `waveform`: measured absolute peak envelope (256 temporal bins), retaining the existing player contract.
- `rmsEnvelope`: measured per-bin RMS. Every decoded sample is included in a bin.
- `peakEnvelope` / `loudnessEnvelope`: fixed-reference square-root compression of peaks and RMS into [0, 1]. There is no per-track min/max stretching, so quiet signals remain quieter and temporal dynamics remain visible. These are visual amplitude features, not LUFS measurements.
- `rms`, `peak`: whole-file values; channel powers are averaged and peaks use the maximum absolute channel sample.
- `bands`: relative average bass/mid/high spectral powers for the existing UI.
- `frames`: time, RMS, low/mid/high magnitudes, centroid, brightness and onset strength. FFT powers are averaged across channels, not across signed PCM values; antiphase stereo remains audible to the analysis.
- `centroid` / `brightness`: power-weighted frequency centroid in Hz and its ratio to Nyquist.
- `onsetEnvelope`: positive spectral-magnitude changes plus fast RMS attacks; the first frame does not manufacture an onset.
- `variation`: RMS-envelope coefficient of variation, bounded to [0, 1]. `dynamicRange`: relative p95–p10 envelope span. Both are zero for digital silence.
- `hash`: deterministic FNV-style hash of quantized audio features and timing. It is an artistic seed, not a cryptographic file identifier.

FFT: Hann window, 2048 samples, 512-sample minimum hop and approximately 1800 frames maximum. Band limits remain 20–250 Hz, 250–4000 Hz and 4000 Hz–Nyquist. The additional 100 Hz RMS envelope observes attacks between spectral windows on longer recordings.

BPM uses onset autocorrelation with a minimum number of attacks, an amplitude gate and a correlation threshold of 0.62. Silence, steady tones and non-periodic test noise produce `null`. The poster omits BPM when it is absent; the existing UI retains its “not determined” state. Reported BPM remains approximate and may have half/double ambiguity.

## Independent renderers

Each module owns its layout, type hierarchy and audio geometry. Shared helpers contain only vector primitives, interpolation/smoothing, metadata formatting and subtle seeded grain.

| Module | Art direction and audio mapping |
| --- | --- |
| `renderers/raw-wave.ts` | Oversized condensed headline, asymmetric angular filled silhouette, brutalist registration grid. Actual peaks, RMS and onsets define the contour; dynamics affect its lower silhouette. |
| `renderers/radial-sound.ts` | Large circular composition, negative space, restrained centered mono typography. Time-domain RMS changes the inner radius; peaks and attacks change radial extension. Seed rotates the arrangement. |
| `renderers/frequency-flow.ts` | Three bundles of smooth ribbons, vertical editorial label and lower title. Each bundle follows a measured low/mid/high trajectory over time; RMS and onsets control ribbon thickness. No random sine signal is added. |
| `renderers/type-distortion.ts` | Monumental text fills the page. RMS changes and onsets shift clipped text strips; brightness adjusts strip compression. Displacements are bounded to keep text readable. |
| `renderers/sonic-rings.ts` | Off-center, partially cropped concentric geometry and upper-left headline. Bands change arc weight and radius; onsets change gaps; gaps are bounded so segments cannot reverse at high density. |

No-audio renderings use empty feature arrays: only the typographic/layout scaffold remains. They never synthesize a waveform. Silence likewise retains its genuine zero-valued features. Randomness is confined to seeded grain and deterministic composition choices, not fabricated measurements.

All existing intensity, density, scale, grain, spacing, palette, format and metadata controls still feed the renderer. Remix changes phase, arrangement, bundle ordering or displacement direction, depending on the preset. Edited metadata and analysis survive preset changes.

## Changed files

- `src/lib/types.ts`: shared feature types; settings/defaults unchanged.
- `src/lib/audio.ts`, `audio.worker.ts`: pass separate decoded channels to analysis.
- `src/lib/audio-analysis.ts`: envelopes, channel-safe spectral features, normalization, confidence gating and feature hash.
- `src/lib/poster-styles.ts`: dispatch to independent graphic/composition modules.
- `src/lib/poster.ts`: shared Canvas interpretation, including filled/smoothed paths and rotated/clipped text.
- `src/lib/renderers/shared.ts` and five renderer modules: independent poster art directions.
- `tests/features.test.ts`, `tests/signals.ts`, `tests/browser/studio.spec.ts`: feature/geometry regression tests and browser validation.
- Documentation: this audit, UI preservation digest and README updates.

## Validation

Unit tests cover known frequency energy, centroid/brightness, silence, steady bass, periodic percussion, seeded broadband noise, dynamics/loudness retention, deterministic geometry, mono/dual-mono/antiphase stereo, short/invalid buffers, unchanged UI, all controls and equal-hash geometry differences. The equal-hash test prevents “different artwork” from being explained solely by the seed, metadata or palette.

Browser tests exercise uploads and errors, a too-short WAV, stereo WAV, metadata and preset switching, grayscale signal comparisons, all five PNG exports against their actual preview, saved settings, playback and mobile layout. Two existing local MP3 music files are used when available; they are not copied into the repository or uploaded to a server. The optional test locates recordings in `~/Music` or `SOUNDPRINT_MUSIC_DIR` and is explicitly skipped if two files are unavailable elsewhere.

Grayscale comparisons hold title, artist, colors and grain constant. Music comparisons crop away metadata and measure mean grayscale pixel differences in the artwork area. Export comparisons downsample PNG to the preview size and allow a small antialiasing tolerance. Screenshots and exports are in `test-results/`.

### Results on 30 October 2026

- `npm run lint`, `npm run typecheck`, `npm run build`: passed.
- `npm test`: 16 tests passed.
- `npm run test:e2e`: 6 Chromium scenarios passed; the real-music test ran with two local MP3 files (not skipped).
- Every preset passed grayscale signal comparisons and PNG/preview comparison. The five monochrome compositions exceeded the minimum pairwise visual difference threshold, using identical metadata and no grain.
- Both real tracks produced measurable differences in the cropped artwork area of every preset, excluding metadata. Repeat renders were deterministic.
- All protected UI, CSS, storage, palette and download files matched their original digests.

## Remaining limitations

- FFT frames are sampled for long tracks; spectral features are not a continuous full-resolution spectrogram. Attacks are summarized in 256 temporal bins, so very dense/long material can merge transients.
- Brightness uses a power-weighted spectral centroid, not perceived timbre classification. No genre or musical intent is inferred.
- BPM is deliberately conservative; syncopation, changing tempo and half/double ambiguity remain possible.
- Files are decoded entirely in browser memory. Existing 80 MB / 15 minute limits remain.
- The selected player passage controls listening only; posters analyze the full file, as before.
- PNG is RGB, without print bleed or CMYK profiling. Extreme scale intentionally crops geometry within each composition; unusually long titles are fitted within their allocated region.
- Automated browser verification covers Chromium; physical devices and Safari/Firefox require separate checks.

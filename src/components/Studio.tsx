"use client";
import Image from "next/image";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownToLine,
  Upload,
  Undo2,
  Redo2,
  Shuffle,
  Check,
  Music2,
  SlidersHorizontal,
  Disc3,
  X,
  LoaderCircle,
  AudioLines,
  LockKeyhole,
  FileCode2,
  RectangleHorizontal,
} from "lucide-react";
import Poster, { type PosterHandle } from "./Poster";
import Controls from "./Controls";
import Player from "./Player";
import {
  DEFAULTS,
  dimensions,
  exportPixels,
  type AudioAnalysis,
  type Settings,
} from "@/lib/types";
import { PRESETS, applyPreset } from "@/lib/presets";
import { decodeAudio } from "@/lib/audio";
import { demoFile } from "@/lib/demo";
import { historyReducer, validSettings } from "@/lib/history";
import { exportPNG, exportSVG } from "@/lib/export";
const STORAGE_KEY = "soundprint.settings.v2";
export default function Studio() {
  const [history, dispatch] = useReducer(historyReducer, {
    past: [],
    present: DEFAULTS,
    future: [],
  });
  const s = history.present;
  const [analysis, setAnalysis] = useState<AudioAnalysis | null>(null),
    [file, setFile] = useState<File | null>(null),
    [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [drag, setDrag] = useState(false),
    [thumbnails, setThumbnails] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false),
    [current, setCurrent] = useState(0),
    [range, setRange] = useState<[number, number]>([0, 0]),
    [loop, setLoop] = useState(true),
    [exporting, setExporting] = useState(false),
    [saved, setSaved] = useState(false),
    [hydrated, setHydrated] = useState(false),
    [animated, setAnimated] = useState(false);
  const audio = useRef<HTMLAudioElement>(null),
    input = useRef<HTMLInputElement>(null),
    poster = useRef<PosterHandle>(null),
    importing = useRef(false);
  const getTime = useCallback(() => audio.current?.currentTime ?? 0, []);
  const update = (patch: Partial<Settings>) => {
    setSaved(false);
    dispatch({ type: "set", value: { ...s, ...patch } });
  };
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const validated = validSettings(JSON.parse(raw), DEFAULTS);
          if (validated) {
            dispatch({ type: "restore", value: validated });
            setNotice(
              "Réglages restaurés. Réimporte ton audio pour retrouver son empreinte.",
            );
          }
        }
      } catch {
        /* Local storage is optional. */
      }
      setHydrated(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
        setSaved(true);
      } catch {
        setSaved(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [s, hydrated]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("input,textarea,select") || busy || exporting) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? "redo" : "undo" });
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy, exporting]);
  const importFile = async (f: File) => {
    if (importing.current || exporting) return;
    importing.current = true;
    setError("");
    setBusy(true);
    audio.current?.pause();
    try {
      const result = await decodeAudio(f);
      setAnalysis(result);
      setFile(f);
      setUrl(URL.createObjectURL(f));
      setCurrent(0);
      setRange([0, result.duration]);
      const title = f.name
        .replace(/\.[^.]+$/, "")
        .replace(/^DEMO — /, "")
        .replaceAll("_", " ")
        .toUpperCase()
        .slice(0, 60);
      dispatch({
        type: "set",
        value: {
          ...s,
          title,
          artist: f.name.startsWith("DEMO")
            ? "SOUNDPRINT / LOCAL SESSION"
            : s.artist === "UNKNOWN FREQUENCIES"
              ? "INDEPENDENT FREQUENCIES"
              : s.artist,
        },
      });
      setNotice("Audio analysé. Tes sept variations sont prêtes.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analyse impossible.");
    } finally {
      setBusy(false);
      importing.current = false;
    }
  };
  const play = async () => {
    const el = audio.current;
    if (!el || !analysis) return;
    if (!el.paused) {
      el.pause();
      return;
    }
    try {
      if (el.currentTime < range[0] || el.currentTime >= range[1])
        el.currentTime = range[0];
      await el.play();
    } catch {
      setError(
        "Lecture impossible dans ce navigateur. Essaie un autre fichier.",
      );
    }
  };
  const exportPoster = async (type: "png" | "svg") => {
    if (!poster.current || !analysis) return;
    // An animated export captures the frame on screen: hold it still first.
    audio.current?.pause();
    setExporting(true);
    setError("");
    // Let the busy state paint before the full-resolution render blocks.
    await new Promise((r) => setTimeout(r, 30));
    const name = `soundprint-${s.preset}-${s.format}-${s.seed + 1}.${type}`;
    try {
      if (type === "png") await exportPNG(poster.current.png(), name, s.dpi);
      else exportSVG(await poster.current.svg(), name);
      setNotice(
        type === "png"
          ? `PNG exporté à ${s.dpi} DPI.`
          : "SVG exporté, polices incluses.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export impossible.");
    } finally {
      setExporting(false);
    }
  };
  const locked = busy || exporting;
  const [pw, ph] = dimensions(s);
  const [ew, eh] = exportPixels(s);
  const preset = PRESETS.find((p) => p.id === s.preset)!;
  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="wordmark" aria-label="SOUNDPRINT">
          SOUNDPRINT<span>®</span>
          <i />
        </div>
        <div className="project-label">
          <span className="status-dot" />
          {file ? file.name.replace(/\.[^.]+$/, "") : "Untitled soundprint"}
          <span className="project-kind">/ POSTER STUDIO</span>
        </div>
        <div className="top-actions">
          <span className="save-status">
            {saved ? (
              <>
                <Check size={12} /> Enregistré localement
              </>
            ) : (
              "LOCAL STUDIO"
            )}
          </span>
          <button
            className="icon-button"
            aria-label="Annuler"
            title="Annuler ⌘Z"
            disabled={!history.past.length || locked}
            onClick={() => dispatch({ type: "undo" })}
          >
            <Undo2 size={16} />
          </button>
          <button
            className="icon-button"
            aria-label="Rétablir"
            title="Rétablir ⇧⌘Z"
            disabled={!history.future.length || locked}
            onClick={() => dispatch({ type: "redo" })}
          >
            <Redo2 size={16} />
          </button>
          <button
            className="icon-button svg-button"
            aria-label="Exporter SVG"
            title="Exporter en SVG vectoriel"
            disabled={!analysis || locked}
            onClick={() => void exportPoster("svg")}
          >
            <FileCode2 size={16} /> SVG
          </button>
          <button
            className="primary-button export-button"
            disabled={!analysis || locked}
            onClick={() => void exportPoster("png")}
          >
            {exporting ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <ArrowDownToLine size={15} />
            )}{" "}
            EXPORTER PNG <ArrowUpRight size={14} />
          </button>
        </div>
      </header>
      <div className="studio-nav">
        <div>
          <span className="nav-active">
            <SlidersHorizontal size={13} /> CREATE STUDIO
          </span>
          <span className="nav-caption">YOUR SOUND. YOUR SIGNATURE.</span>
        </div>
        <span className="privacy-label">
          <LockKeyhole size={11} /> 100% LOCAL
        </span>
      </div>
      <main className="workspace">
        <aside className="library">
          <div className="panel-heading">
            <span>01 / SOURCE AUDIO</span>
            <Music2 size={13} />
          </div>
          <div
            className={`dropzone ${drag ? "dragging" : ""} ${file ? "has-file" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files[0];
              if (f) void importFile(f);
            }}
          >
            <input
              ref={input}
              type="file"
              accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importFile(f);
                e.target.value = "";
              }}
            />
            <button
              className="drop-button"
              disabled={locked}
              onClick={() => input.current?.click()}
            >
              {busy ? (
                <LoaderCircle className="spin" size={24} />
              ) : file ? (
                <Music2 size={22} />
              ) : (
                <Upload size={23} />
              )}
              <strong>
                {busy
                  ? "Analyse des fréquences…"
                  : file
                    ? file.name
                    : "Dépose ton fichier audio"}
              </strong>
              <span>
                {file
                  ? `${(file.size / 1024 / 1024).toFixed(2)} MO · ${analysis?.duration.toFixed(1)} SEC`
                  : "ou clique pour explorer tes fichiers"}
              </span>
              <small>
                {file ? "REMPLACER LE FICHIER ↗" : "MP3, WAV, OGG · MAX. 80 MO"}
              </small>
            </button>
          </div>
          {!file && (
            <button
              className="demo-button"
              disabled={locked}
              onClick={() => void importFile(demoFile())}
            >
              <Disc3 size={14} /> Essayer le son démo <ArrowUpRight size={13} />
            </button>
          )}
          {analysis && (
            <div className="audio-stats">
              <div>
                <span>TEMPO ESTIMÉ</span>
                <strong>
                  {analysis.bpm ? `≈ ${analysis.bpm}` : "—"}
                  <small>BPM</small>
                </strong>
              </div>
              <div>
                <span>ÉNERGIE / RMS</span>
                <strong>{analysis.rms.toFixed(3)}</strong>
              </div>
              <div className="band-meter">
                {(["bass", "mid", "high"] as const).map((key, i) => (
                  <div key={key}>
                    <span>
                      {["BASSES", "MÉDIUMS", "AIGUS"][i]}
                      <b>{Math.round(analysis.bands[key] * 100)}%</b>
                    </span>
                    <i style={{ width: `${analysis.bands[key] * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="spectrum" aria-label="Spectre moyen mesuré">
                {analysis.spectrum.map((v, i) => (
                  <i key={i} style={{ height: `${Math.max(1, v * 30)}px` }} />
                ))}
              </div>
              <small className="analysis-note">
                {analysis.bpm
                  ? "Tempo indicatif · demi/double tempo possible"
                  : "Tempo non déterminé pour ce signal"}
              </small>
            </div>
          )}
          <div className="panel-heading preset-heading">
            <span>02 / CHOISIS TON STYLE</span>
            <span>07</span>
          </div>
          <div className="preset-grid">
            {PRESETS.map((p, i) => (
              <button
                key={p.id}
                disabled={locked}
                aria-pressed={s.preset === p.id}
                className={`preset-card ${s.preset === p.id ? "selected" : ""}`}
                onClick={() =>
                  dispatch({ type: "set", value: applyPreset(s, p.id) })
                }
              >
                <div
                  className="preset-image"
                  style={{ background: p.colors[0] }}
                >
                  {thumbnails[i] ? (
                    <Image
                      src={thumbnails[i]}
                      alt={`Variation ${p.name}`}
                      width={200}
                      height={250}
                      unoptimized
                    />
                  ) : (
                    <span style={{ color: p.colors[1] }}>SP.</span>
                  )}
                  <span className="preset-number">0{i + 1}</span>
                  {s.preset === p.id && (
                    <span className="preset-check">
                      <Check size={11} />
                    </span>
                  )}
                </div>
                <strong>{p.name}</strong>
                <small>{p.tag}</small>
              </button>
            ))}
          </div>
          <div className="studio-note">
            <AudioLines size={17} />
            <p>
              Pas de template.
              <br />
              L’empreinte de ton son.
            </p>
            <span>
              Le signal devient une composition unique. Ajuste, expérimente,
              imprime.
            </span>
          </div>
          <div className="library-foot">
            <span className="status-dot" /> CLIENT-SIDE. ALWAYS.
          </div>
        </aside>
        <section className="artboard">
          <div className="canvas-toolbar">
            <span>
              <span className="status-dot" />
              {analysis ? "AUDIO ANALYSÉ" : "EN ATTENTE DE TON SON"}
            </span>
            <div
              className="canvas-mode"
              role="group"
              aria-label="Mode de rendu"
            >
              <button
                aria-pressed={!animated}
                onClick={() => setAnimated(false)}
              >
                AFFICHE
              </button>
              <button
                aria-pressed={animated}
                disabled={!analysis}
                onClick={() => setAnimated(true)}
              >
                ANIMÉ
              </button>
            </div>
          </div>
          <div className="canvas-stage">
            <div className="poster-topline">
              <span>{preset.name}</span>
              <span>EDITION {String(s.seed + 1).padStart(3, "0")}</span>
            </div>
            <div
              className={`poster-frame format-${s.format}`}
              style={{ aspectRatio: `${pw}/${ph}` }}
            >
              <span className="crop top-left" />
              <span className="crop top-right" />
              <span className="crop bottom-left" />
              <span className="crop bottom-right" />
              <Poster
                ref={poster}
                settings={s}
                analysis={analysis}
                animated={animated}
                playing={playing}
                current={current}
                getTime={getTime}
                onThumbnails={setThumbnails}
                onError={setError}
              />
              {busy && (
                <div className="analysis-overlay" role="status">
                  <LoaderCircle className="spin" size={30} />
                  <strong>READING YOUR FREQUENCIES</strong>
                  <span>
                    Décodage local → analyse spectrale → empreinte visuelle
                  </span>
                </div>
              )}
            </div>
            <div className="poster-caption">
              <span>
                FIG. {String(s.seed + 1).padStart(3, "0")} —{" "}
                {analysis ? "SOUND MADE VISIBLE" : "APERÇU ILLUSTRATIF"}
              </span>
              <span>
                {ew} × {eh} PX · {s.dpi} DPI
              </span>
            </div>
          </div>
          <div className="canvas-bottom">
            <div className="format-select">
              <span>FORMAT</span>
              <select
                aria-label="Format de l’affiche"
                value={s.format}
                disabled={locked}
                onChange={(e) =>
                  update({ format: e.target.value as Settings["format"] })
                }
              >
                <option value="portrait">Portrait · 4:5</option>
                <option value="square">Carré · 1:1</option>
                <option value="a4">Affiche · A4</option>
                <option value="a3">Affiche · A3</option>
                <option value="a2">Affiche · A2</option>
                <option value="custom">Personnalisé</option>
              </select>
              <button
                type="button"
                className={`icon-button ${s.landscape ? "active" : ""}`}
                aria-label="Format paysage"
                title="Portrait / paysage"
                aria-pressed={s.landscape}
                disabled={
                  locked || s.format === "square" || s.format === "custom"
                }
                onClick={() => update({ landscape: !s.landscape })}
              >
                <RectangleHorizontal size={16} />
              </button>
            </div>
            <button
              className="remix-button"
              disabled={locked}
              onClick={() => update({ seed: (s.seed + 1) % 1000000 })}
            >
              <Shuffle size={14} /> REMIX <span>↗</span>
            </button>
          </div>
          <div className="canvas-hint">{preset.description}</div>
        </section>
        <Controls settings={s} update={update} disabled={locked} />
      </main>
      <Player
        analysis={analysis}
        onSeek={(value) => {
          if (audio.current) audio.current.currentTime = value;
        }}
        onVolume={(value) => {
          if (audio.current) audio.current.volume = value;
        }}
        playing={playing}
        current={current}
        onPlay={() => void play()}
        range={range}
        setRange={setRange}
        loop={loop}
        setLoop={setLoop}
        disabled={locked}
      />
      <audio
        ref={audio}
        src={url || undefined}
        preload="metadata"
        onLoadedMetadata={() => {
          if (audio.current) audio.current.volume = 0.7;
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (loop && audio.current) {
            audio.current.currentTime = range[0];
            void audio.current
              .play()
              .catch(() => setError("Relance la lecture."));
          }
        }}
        onTimeUpdate={() => {
          const el = audio.current;
          if (!el) return;
          setCurrent(el.currentTime);
          if (el.currentTime >= range[1] && range[1] > 0) {
            if (loop) el.currentTime = range[0];
            else el.pause();
          }
        }}
        onError={() => {
          if (url) setError("Le navigateur ne peut pas lire ce fichier audio.");
        }}
      />
      {(error || notice) && (
        <div
          className={`toast ${error ? "error" : ""}`}
          role={error ? "alert" : "status"}
        >
          {error || notice}
          <button
            aria-label="Fermer le message"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

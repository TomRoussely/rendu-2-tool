"use client";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { drawPoster, posterCommands } from "@/lib/poster";
import { PRESETS, applyPreset } from "@/lib/presets";
import { liveAt } from "@/lib/signal";
import { embeddedFonts, posterSVG } from "@/lib/svg";
import { exportPixels, type AudioAnalysis, type Settings } from "@/lib/types";
export type PosterHandle = {
  png: () => HTMLCanvasElement;
  svg: () => Promise<string>;
};
type Props = {
  settings: Settings;
  analysis: AudioAnalysis | null;
  /** Animated mode follows playback; print mode always shows the whole file. */
  animated: boolean;
  playing: boolean;
  current: number;
  getTime: () => number;
  onThumbnails: (images: string[]) => void;
  onError: (error: string) => void;
};
const Poster = forwardRef<PosterHandle, Props>(function Poster(
  {
    settings,
    analysis,
    animated,
    playing,
    current,
    getTime,
    onThumbnails,
    onError,
  },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const running = animated && playing && !!analysis,
    // Paused: the frame under the cursor, at full quality. Print mode ignores time.
    still = animated && !running ? current : null;
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      document.fonts.load("16px Anton"),
      document.fonts.load('12px "IBM Plex Mono"'),
      document.fonts.load('800 16px "Inter Tight"'),
    ])
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch(() => {
        if (!cancelled)
          onError("Les polices n’ont pas pu être chargées. Recharge la page.");
      });
    return () => {
      cancelled = true;
    };
  }, [onError]);
  useEffect(() => {
    if (!ready || !canvas.current || running) return;
    // One draw per frame at most, however fast a slider moves.
    const frame = requestAnimationFrame(() => {
      try {
        drawPoster(canvas.current!, settings, analysis, {
          width: 1200,
          live: still !== null && analysis ? liveAt(analysis, still) : null,
        });
      } catch (e) {
        onError(e instanceof Error ? e.message : "Rendu impossible.");
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [settings, analysis, ready, running, still, onError]);
  useEffect(() => {
    if (!ready || !running || !analysis) return;
    let frame = 0,
      quality = 0.5,
      last = performance.now();
    const tick = (now: number) => {
      // Adaptive resolution: trade points for a steady frame rate.
      const elapsed = now - last;
      last = now;
      if (elapsed > 30) quality = Math.max(0.18, quality * 0.95);
      else if (elapsed < 19) quality = Math.min(0.6, quality * 1.01);
      try {
        drawPoster(canvas.current!, settings, analysis, {
          width: 800,
          // Discrete steps keep the reduced envelopes cacheable.
          quality: Math.round(quality * 12) / 12,
          live: liveAt(analysis, getTime()),
        });
        frame = requestAnimationFrame(tick);
      } catch (e) {
        onError(e instanceof Error ? e.message : "Rendu impossible.");
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [settings, analysis, ready, running, getTime, onError]);
  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    const images: string[] = [];
    // One thumbnail per frame, once the controls are at rest.
    const next = () => {
      try {
        const thumb = document.createElement("canvas");
        drawPoster(
          thumb,
          applyPreset(settings, PRESETS[images.length].id),
          analysis,
          { width: 200, quality: 0.3 },
        );
        images.push(thumb.toDataURL());
        if (images.length < PRESETS.length) frame = requestAnimationFrame(next);
        else onThumbnails(images);
      } catch {
        onError("Prévisualisations indisponibles.");
      }
    };
    const timer = setTimeout(() => (frame = requestAnimationFrame(next)), 250);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [settings, analysis, ready, onThumbnails, onError]);
  useImperativeHandle(ref, () => {
    const live = () =>
      animated && analysis ? liveAt(analysis, getTime()) : null;
    return {
      png: () => {
        if (!ready) throw new Error("Le rendu se prépare encore.");
        const target = document.createElement("canvas"),
          [width, height] = exportPixels(settings);
        drawPoster(target, settings, analysis, {
          width,
          height,
          live: live(),
        });
        return target;
      },
      svg: async () => {
        if (!ready) throw new Error("Le rendu se prépare encore.");
        const at = live();
        return posterSVG(
          settings,
          analysis,
          at,
          await embeddedFonts(posterCommands(settings, analysis, 0.1, at)),
        );
      },
    };
  }, [settings, analysis, ready, animated, getTime]);
  return (
    <canvas
      ref={canvas}
      className="poster-canvas"
      role="img"
      aria-label={`Affiche ${settings.title.replaceAll("\n", " ")} — ${settings.preset}`}
    />
  );
});
export default Poster;

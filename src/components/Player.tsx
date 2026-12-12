"use client";
import { Play, Pause, Repeat2, Volume2, AudioLines } from "lucide-react";
import { timeLabel, type AudioAnalysis } from "@/lib/types";
type Props = {
  analysis: AudioAnalysis | null;
  onSeek: (v: number) => void;
  onVolume: (v: number) => void;
  playing: boolean;
  current: number;
  onPlay: () => void;
  range: [number, number];
  setRange: (r: [number, number]) => void;
  loop: boolean;
  setLoop: (v: boolean) => void;
  disabled: boolean;
};
export default function Player({
  analysis: a,
  onSeek,
  onVolume,
  playing,
  current,
  onPlay,
  range,
  setRange,
  loop,
  setLoop,
  disabled,
}: Props) {
  return (
    <footer className="player">
      <div className="player-main">
        <button
          className="play-button"
          aria-label={playing ? "Pause" : "Lire"}
          disabled={!a || disabled}
          onClick={onPlay}
        >
          {playing ? (
            <Pause size={19} fill="currentColor" />
          ) : (
            <Play size={19} fill="currentColor" />
          )}
        </button>
        <div className="time-code">
          {timeLabel(current)}
          <span> / {timeLabel(a?.duration ?? 0)}</span>
        </div>
        <div className="waveform">
          <div className="wave-bars" aria-hidden="true">
            {(a?.waveform ?? Array(100).fill(0.035)).map((v, i) => (
              <i
                key={i}
                style={{
                  height: `${Math.max(2, v * 36)}px`,
                  background:
                    a && i / a.waveform.length < current / a.duration
                      ? "var(--acid)"
                      : undefined,
                }}
              />
            ))}
          </div>
          <input
            aria-label="Position de lecture"
            type="range"
            min={0}
            max={a?.duration ?? 1}
            step={0.01}
            value={current}
            disabled={!a || disabled}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
          <span
            className="wave-cursor"
            style={{ left: `${a ? (current / a.duration) * 100 : 0}%` }}
          />
        </div>
        <button
          className={`icon-button ${loop ? "active" : ""}`}
          aria-label="Boucler le passage"
          aria-pressed={loop}
          disabled={!a || disabled}
          onClick={() => setLoop(!loop)}
        >
          <Repeat2 size={18} />
        </button>
        <label className="volume">
          <Volume2 size={16} />
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            defaultValue={0.7}
            onChange={(e) => onVolume(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="player-bottom">
        <span>
          <AudioLines size={12} />
          {a
            ? "AUDIO LOCAL · AUCUN ENVOI SERVEUR"
            : "IMPORTE UN SON POUR COMMENCER"}
        </span>
        <div className="selection">
          <span>PASSAGE</span>
          <label>
            De{" "}
            <input
              aria-label="Début du passage"
              type="number"
              min={0}
              max={Math.max(0, range[1] - 0.1)}
              step={0.1}
              value={Number(range[0].toFixed(1))}
              disabled={!a || disabled}
              onChange={(e) =>
                setRange([
                  Math.min(Math.max(0, Number(e.target.value)), range[1] - 0.1),
                  range[1],
                ])
              }
            />
          </label>
          <label>
            à{" "}
            <input
              aria-label="Fin du passage"
              type="number"
              min={range[0] + 0.1}
              max={a?.duration ?? 0}
              step={0.1}
              value={Number(range[1].toFixed(1))}
              disabled={!a || disabled}
              onChange={(e) =>
                setRange([
                  range[0],
                  Math.min(
                    a?.duration ?? 0,
                    Math.max(range[0] + 0.1, Number(e.target.value)),
                  ),
                ])
              }
            />
          </label>
          <span>SEC</span>
        </div>
      </div>
    </footer>
  );
}

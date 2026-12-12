"use client";
import { ChevronDown } from "lucide-react";
import {
  FLOW_DEFAULTS,
  FLOW_PARAMS,
  RADIAL_DEFAULTS,
  RADIAL_PARAMS,
} from "@/lib/engines/params";
import { FONTS } from "@/lib/typography";
import type { Settings } from "@/lib/types";
type Props = {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  disabled: boolean;
};
export function Slider({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  onChange,
  suffix = "",
  hint,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
  suffix?: string;
  hint?: string;
}) {
  return (
    <label className="slider-label" title={hint}>
      <span>
        {label}
        <output>
          {suffix
            ? Number(value.toFixed(2))
            : step === 1
              ? value
              : Math.round(value * 100)}
          {suffix || (step === 1 ? "" : "%")}
        </output>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={
          {
            "--range": `${((value - min) / (max - min)) * 100}%`,
          } as React.CSSProperties
        }
      />
    </label>
  );
}
function Section({
  title,
  children,
  open = true,
}: {
  title: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details className="control-section" open={open}>
      <summary>
        {title}
        <ChevronDown size={13} />
      </summary>
      <div className="section-content">{children}</div>
    </details>
  );
}
/** Commits on blur or Enter, so half-typed sizes never reach the renderer. */
function SizeField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
}) {
  return (
    <label className="field">
      {label}
      <input
        key={value}
        type="number"
        min={50}
        max={900}
        defaultValue={value}
        onBlur={(e) => {
          const v = Math.round(Number(e.target.value)),
            next = v ? Math.max(50, Math.min(900, v)) : value;
          e.target.value = String(next);
          onCommit(next);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
export default function Controls({ settings: s, update, disabled }: Props) {
  const engine =
    s.preset === "radial-cut"
      ? {
          name: "Radial Cut",
          params: RADIAL_PARAMS,
          values: s.radial as Record<string, number>,
          set: (v: Record<string, number>) =>
            update({ radial: v as Settings["radial"] }),
          reset: () => update({ radial: RADIAL_DEFAULTS }),
        }
      : s.preset === "flow-distort"
        ? {
            name: "Flow Distort",
            params: FLOW_PARAMS,
            values: s.flow as Record<string, number>,
            set: (v: Record<string, number>) =>
              update({ flow: v as Settings["flow"] }),
            reset: () => update({ flow: FLOW_DEFAULTS }),
          }
        : null;
  return (
    <aside className="properties">
      <div className="panel-heading">
        <span>PROPRIÉTÉS</span>
        <span className="small-tag">LIVE</span>
      </div>
      <fieldset disabled={disabled}>
        <Section title="Texte & informations">
          <label className="field">
            Titre du morceau
            <textarea
              rows={2}
              value={s.title}
              maxLength={60}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <label className="field">
            Artiste
            <input
              value={s.artist}
              maxLength={38}
              onChange={(e) => update({ artist: e.target.value })}
            />
          </label>
          <label className="field">
            Sous-titre · facultatif
            <input
              value={s.subtitle}
              maxLength={64}
              onChange={(e) => update({ subtitle: e.target.value })}
            />
          </label>
          <div className="control-row">
            <label className="field">
              Genre · facultatif
              <input
                value={s.genre}
                maxLength={24}
                placeholder="TECHNO / AMBIENT…"
                onChange={(e) => update({ genre: e.target.value })}
              />
            </label>
            <label className="field">
              Date · facultative
              <input
                type="date"
                value={s.date}
                onChange={(e) => update({ date: e.target.value })}
              />
            </label>
          </div>
          <label className="field">
            Police de l’affiche
            <select
              value={s.font}
              onChange={(e) =>
                update({ font: e.target.value as Settings["font"] })
              }
            >
              {FONTS.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          <Slider
            label="Taille typographique"
            value={s.typeScale}
            min={0.6}
            max={1.4}
            onChange={(typeScale) => update({ typeScale })}
          />
          {FONTS.find((f) => f.name === s.font)!.weights && (
            <Slider
              label="Graisse"
              value={s.weight}
              min={100}
              max={900}
              step={1}
              onChange={(weight) => update({ weight })}
            />
          )}
          <Slider
            label="Espacement des lettres"
            value={s.tracking}
            min={-0.08}
            max={0.4}
            step={0.005}
            onChange={(tracking) => update({ tracking })}
          />
          <div className="control-row">
            <label className="field">
              Position du titre
              <select
                value={s.titlePosition}
                onChange={(e) =>
                  update({
                    titlePosition: e.target.value as Settings["titlePosition"],
                  })
                }
              >
                <option value="auto">Auto</option>
                <option value="top">Haut</option>
                <option value="middle">Centre</option>
                <option value="bottom">Bas</option>
              </select>
            </label>
            <label className="field">
              Alignement
              <select
                value={s.align}
                onChange={(e) =>
                  update({ align: e.target.value as Settings["align"] })
                }
              >
                <option value="left">Gauche</option>
                <option value="center">Centré</option>
                <option value="right">Droite</option>
              </select>
            </label>
          </div>
          {engine && (
            <>
              <label className="field">
                Titre et forme
                <select
                  value={s.titleMode}
                  onChange={(e) =>
                    update({
                      titleMode: e.target.value as Settings["titleMode"],
                    })
                  }
                >
                  <option value="cut">Le titre coupe la forme</option>
                  <option value="over">Le titre passe par-dessus</option>
                </select>
              </label>
              <label className="field">
                Informations complémentaires
                <input
                  value={s.notes}
                  maxLength={80}
                  placeholder="LABEL / CATALOGUE / LIEU…"
                  onChange={(e) => update({ notes: e.target.value })}
                />
              </label>
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={s.showData}
                  onChange={(e) => update({ showData: e.target.checked })}
                />
                Données techniques du morceau
              </label>
            </>
          )}
        </Section>
        <Section title="Palette">
          <div className="swatches">
            {(
              [
                ["background", "Fond"],
                ["foreground", "Forme"],
                ["secondary", "Second"],
                ["accent", "Accent"],
                ["typeColor", "Texte"],
              ] as const
            ).map(([key, name]) => (
              <label key={key}>
                <input
                  aria-label={name}
                  type="color"
                  value={s[key]}
                  onChange={(e) => update({ [key]: e.target.value })}
                />
                <span>{name}</span>
              </label>
            ))}
          </div>
          <div className="control-row">
            {engine && (
              <label className="field">
                Encres
                <select
                  value={s.colorMode}
                  onChange={(e) =>
                    update({
                      colorMode: e.target.value as Settings["colorMode"],
                    })
                  }
                >
                  <option value="mono">Monochrome</option>
                  <option value="duo">Bichrome</option>
                  <option value="multi">Multicolore</option>
                </select>
              </label>
            )}
            <button
              type="button"
              className="text-button"
              onClick={() =>
                update({
                  background: s.foreground,
                  foreground: s.background,
                  typeColor:
                    s.typeColor === s.foreground ? s.background : s.typeColor,
                })
              }
            >
              Inverser fond et forme
            </button>
          </div>
        </Section>
        {engine && (
          <Section title={engine.name} key={engine.name}>
            {engine.params.map((p) => (
              <Slider
                key={p.key}
                label={p.label}
                hint={p.hint}
                min={p.min}
                max={p.max}
                step={p.step}
                suffix={"unit" in p ? p.unit : ""}
                value={engine.values[p.key]}
                onChange={(v) => engine.set({ ...engine.values, [p.key]: v })}
              />
            ))}
            <Slider
              label="Grain"
              value={s.grain}
              max={0.6}
              onChange={(grain) => update({ grain })}
            />
            <button
              type="button"
              className="text-button"
              onClick={engine.reset}
            >
              Réinitialiser le moteur
            </button>
          </Section>
        )}
        {!engine && (
          <Section title="Signal & composition">
            <Slider
              label="Lissage"
              value={s.smoothing}
              onChange={(smoothing) => update({ smoothing })}
            />
            <Slider
              label="Épaisseur"
              value={s.thickness}
              min={0.25}
              max={4}
              step={0.05}
              suffix=" px"
              onChange={(thickness) => update({ thickness })}
            />
            <Slider
              label="Distorsion"
              value={s.distortion}
              onChange={(distortion) => update({ distortion })}
            />
            <label className="field">
              Orientation
              <select
                value={s.orientation}
                onChange={(e) =>
                  update({
                    orientation: e.target.value as Settings["orientation"],
                  })
                }
              >
                <option value="horizontal">Horizontale</option>
                <option value="vertical">Verticale</option>
                <option value="diagonal">Diagonale</option>
              </select>
            </label>
            <Slider
              label="Intensité"
              value={s.intensity}
              max={1.5}
              onChange={(intensity) => update({ intensity })}
            />
            <Slider
              label="Densité"
              value={s.density}
              onChange={(density) => update({ density })}
            />
            <Slider
              label="Échelle"
              value={s.scale}
              min={0.5}
              max={1.5}
              onChange={(scale) => update({ scale })}
            />
            <Slider
              label="Espacement"
              value={s.spacing}
              onChange={(spacing) => update({ spacing })}
            />
            <Slider
              label="Grain"
              value={s.grain}
              max={0.6}
              onChange={(grain) => update({ grain })}
            />
          </Section>
        )}
        <Section title="Format d’impression" open={s.format === "custom"}>
          {s.format === "custom" && (
            <div className="control-row">
              <SizeField
                label="Largeur · mm"
                value={s.customWidth}
                onCommit={(customWidth) => update({ customWidth })}
              />
              <SizeField
                label="Hauteur · mm"
                value={s.customHeight}
                onCommit={(customHeight) => update({ customHeight })}
              />
            </div>
          )}
          <label className="field">
            Résolution du PNG
            <select
              value={s.dpi}
              onChange={(e) => update({ dpi: Number(e.target.value) })}
            >
              <option value={300}>300 DPI · impression</option>
              <option value={150}>150 DPI · grand format</option>
              <option value={72}>72 DPI · écran</option>
            </select>
          </label>
        </Section>
      </fieldset>
      <div className="control-note">
        Le son dessine la forme.
        <br />
        Tu lui donnes une direction.
      </div>
    </aside>
  );
}

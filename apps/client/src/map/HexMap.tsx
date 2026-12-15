import { useGesture } from "@use-gesture/react";
import { memo, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { distance, type FieldView, type ForceView, type PlayerId, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { useLocalized } from "../state/localized.js";
import { useTheme } from "../theme/ThemeProvider.js";
import { aged, fieldFill, type AtlasView } from "./colors.js";
import { TerrainSymbols } from "./terrain-icons.js";
import { fieldLabel, isRoutesMap } from "./field-label.js";
import { GLYPHS } from "./glyphs.js";
import { hexBounds, hexCorners, hexToPixel } from "./hexLayout.js";

const SIZE = 30;
/** Hex outlines are the same for every field: built once. */
const CORNERS = hexCorners(SIZE * 0.97);
const INNER_CORNERS = hexCorners(SIZE * 0.8);
/** Star map (0.10.0): planet radius. */
const PLANET = SIZE * 0.52;

/**
 * Rounds until the next building or extension on the field is finished, or null (0.9.0). Other realms'
 * fields never carry construction in the view, so their work stays secret.
 */
export function constructionRounds(field: Pick<FieldView, "buildings">): number | null {
  const left = (field.buildings ?? []).flatMap((b) => [b.roundsLeft ?? 0, ...(b.pendingExtensions ?? []).map((x) => x.roundsLeft)]).filter((n) => n > 0);
  return left.length ? Math.min(...left) : null;
}

/** Hammer and rounds left at the field's right edge. */
function ConstructionMark({ rounds, ink }: { rounds: number; ink: boolean }) {
  const color = ink ? "#2b1b10" : "#fff";
  return (
    <g data-testid="construction" transform="translate(16 4)" pointerEvents="none">
      <rect x={-6.5} y={-8.5} width={13} height={21} rx={4} fill={ink ? "#f2e7cc" : "#07080b"} fillOpacity={ink ? 0.75 : 0.6} />
      <path data-glyph="hammer" d={GLYPHS.hammer} transform="translate(-5 -7.5) scale(0.62)" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <text y={10.5} textAnchor="middle" fontSize={9} fontWeight={700} fill={color}>
        {rounds}
      </text>
    </g>
  );
}

interface Props {
  view: PlayerView;
  mode: ModeData;
  atlasView: AtlasView;
  me: PlayerId | null;
  selected: string | null;
  onSelect(fieldId: string): void;
}

/** A small number from a planet's name, so every planet keeps its own tilt and continents. */
function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

interface PlanetLook {
  size: number;
  bands: boolean;
  ring: boolean;
  caps: boolean;
}

/**
 * A planet on the star map (0.10.1): the planet type's colour as a shaded sphere with a soft rim of atmosphere;
 * continents on rocky worlds, bands and a tilted ring on gas giants, ice caps where the mode says so.
 */
function Planet({ id, r, fill, opacity, stroke, look, ink }: { id: string; r: number; fill: string; opacity: number; stroke: string; look: PlanetLook | null; ink: boolean }) {
  const seed = seedOf(id);
  const clip = `wf-planet-clip-${id}`;
  const tilt = -28 + (seed % 22);
  const ringRx = r * 1.8;
  const ringRy = r * 0.42;
  const ringColor = ink ? "rgba(58,36,20,.55)" : "rgba(235,215,170,.7)";
  const dark = ink ? "#3a2414" : "#000";
  const blots = look && !look.bands ? [0, 1, 2].map((i) => ({ x: (((seed >> (i * 5)) % 13) - 6) * r * 0.11, y: (((seed >> (i * 5 + 3)) % 11) - 5) * r * 0.12, rx: r * (0.28 + ((seed >> (i * 4 + 1)) % 4) * 0.07), ry: r * (0.18 + ((seed >> (i * 4 + 2)) % 3) * 0.06) })) : [];
  return (
    <g data-testid="planet" pointerEvents="none">
      <clipPath id={clip}>
        <circle r={r} />
      </clipPath>
      {look?.ring && <ellipse data-testid="planet-ring" rx={ringRx} ry={ringRy} transform={`rotate(${tilt})`} fill="none" stroke={ringColor} strokeWidth={2.2} />}
      <circle r={r} fill={fill} fillOpacity={opacity} />
      <g clipPath={`url(#${clip})`}>
        {look?.bands && (
          <g data-testid="planet-bands" transform={`rotate(${tilt / 2})`}>
            {[-0.62, -0.25, 0.12, 0.5].map((y, i) => (
              <rect key={y} x={-r} y={y * r} width={r * 2} height={r * (i % 2 ? 0.16 : 0.24)} fill={i % 2 ? "#fff" : dark} opacity={i % 2 ? 0.16 : 0.2} />
            ))}
          </g>
        )}
        {blots.map((b, i) => (
          <ellipse key={i} cx={b.x} cy={b.y} rx={b.rx} ry={b.ry} transform={`rotate(${tilt + i * 40} ${b.x} ${b.y})`} fill={dark} opacity={0.17} />
        ))}
        {look?.caps && (
          <>
            <ellipse cy={-r * 0.95} rx={r * 0.62} ry={r * 0.3} fill="#f4fbff" opacity={0.85} />
            <ellipse cy={r * 0.97} rx={r * 0.5} ry={r * 0.24} fill="#f4fbff" opacity={0.75} />
          </>
        )}
        <circle r={r} fill="url(#wf-planet-shade)" />
      </g>
      <circle r={r} fill="none" stroke={ink ? stroke : "rgba(170,210,255,.45)"} strokeWidth={ink ? 1.2 : 1.4} />
      {look?.ring && <path d={`M ${-ringRx} 0 A ${ringRx} ${ringRy} 0 0 0 ${ringRx} 0`} transform={`rotate(${tilt})`} fill="none" stroke={ringColor} strokeWidth={2.2} />}
    </g>
  );
}

/** Wagon (colony ship) and convoy (food ships) markers (0.10.0): a badge with their sign. */
function SignMark({ kind, glyph, color, x, y }: { kind: "wagon" | "convoy" | "neutral-army" | "neutral-base"; glyph: string; color: string; x: number; y: number }) {
  return (
    <g data-testid={kind.startsWith("neutral") ? kind : `force-${kind}`} transform={`translate(${x} ${y})`} pointerEvents="none">
      <g className="wf-bob">
        <rect x={-8} y={-8} width={16} height={16} rx={4} fill={color} stroke="#fff" strokeWidth={1.4} />
        <path data-glyph={glyph} d={GLYPHS[glyph]} transform="translate(-6 -6) scale(0.75)" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  );
}

function ForceMark({ f, color, x, y, routes }: { f: ForceView; color: string; x: number; y: number; routes: boolean }) {
  if (f.kind === "wagon") return <SignMark kind="wagon" glyph={routes ? "rocket" : "cart"} color={color} x={x} y={y} />;
  if (f.kind === "convoy") return <SignMark kind="convoy" glyph="chest" color={color} x={x} y={y} />;
  const s = 9;
  const common = { fill: color, stroke: "#fff", strokeWidth: 1.6 };
  return (
    // The bobbing animation sits on an inner group: a CSS transform would replace the SVG translate.
    <g transform={`translate(${x} ${y})`} pointerEvents="none">
      <g className="wf-bob">
        {f.shape === "circle" && <circle r={s * 0.8} {...common} />}
        {f.shape === "square" && <rect x={-s * 0.75} y={-s * 0.75} width={s * 1.5} height={s * 1.5} {...common} />}
        {f.shape === "triangle" && <polygon points={`0,${-s} ${s},${s * 0.8} ${-s},${s * 0.8}`} {...common} />}
      </g>
    </g>
  );
}

/**
 * The Atlas: an SVG hex map with drag/pinch zoom, owner tints, armies and planned marches.
 * Memoised: the campaign screen re-renders often (busy flags, timers); the map only redraws when its own inputs change,
 * and panning or zooming moves one wrapper without redrawing the hexes.
 */
export const HexMap = memo(function HexMap({ view, mode, atlasView, me, selected, onSelect }: Props) {
  const { theme } = useTheme();
  const parchment = theme === "fantasy";
  const wrap = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const [tf, setTf] = useState({ x: 0, y: 0, s: 1 });

  useGesture(
    {
      onDragStart: () => {
        dragged.current = false;
      },
      onDrag: ({ offset: [x, y], movement: [mx, my] }) => {
        if (Math.abs(mx) + Math.abs(my) > 6) dragged.current = true;
        setTf((p) => ({ ...p, x, y }));
      },
      onPinch: ({ offset: [s] }) => setTf((p) => ({ ...p, s })),
      onWheel: ({ delta: [, dy], event }) => {
        event.preventDefault();
        setTf((p) => ({ ...p, s: Math.min(4, Math.max(0.5, p.s * (dy > 0 ? 0.9 : 1.1))) }));
      },
    },
    { target: wrap, eventOptions: { passive: false }, drag: { filterTaps: true, from: () => [tf.x, tf.y] }, pinch: { scaleBounds: { min: 0.5, max: 4 }, from: () => [tf.s, 0] } },
  );

  const bounds = useMemo(() => {
    const b = hexBounds(view.fields, SIZE);
    const pad = SIZE * 0.6;
    return { x: b.minX - pad, y: b.minY - pad, w: b.maxX - b.minX + pad * 2, h: b.maxY - b.minY + pad * 2 };
  }, [view.fields]);

  return (
    <div ref={wrap} className={parchment ? "wf-map wf-map-aged" : "wf-map"} style={{ position: "relative", overflow: "hidden", touchAction: "none", width: "100%", aspectRatio: `${bounds.w} / ${bounds.h}`, maxHeight: "62vh", minHeight: 260, cursor: "grab" }}>
      {/* Fantasy: the paper (grain and stains, a cached CSS background) moves with the map. */}
      <div className={parchment ? "wf-parchment" : undefined} data-testid={parchment ? "parchment" : undefined} style={{ width: "100%", height: "100%", transform: `translate(${tf.x}px, ${tf.y}px) scale(${tf.s})`, transformOrigin: "center" }}>
        <MapLayers view={view} mode={mode} atlasView={atlasView} me={me} selected={selected} onSelect={onSelect} dragged={dragged} viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`} />
      </div>
    </div>
  );
});

/** The SVG itself; it does not change while the player pans or zooms. */
const MapLayers = memo(function MapLayers({ view, mode, atlasView, me, selected, onSelect, dragged, viewBox }: Props & { dragged: RefObject<boolean>; viewBox: string }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const { theme } = useTheme();
  const colors = useMemo(() => Object.fromEntries(view.players.map((p) => [p.id, p.color])), [view.players]);
  const names = useMemo(() => Object.fromEntries(view.players.map((p) => [p.id, p.name])), [view.players]);
  const ink = theme === "fantasy";
  const terrainColors = useMemo(() => Object.fromEntries(Object.entries(mode.terrain).map(([id, d]) => [id, ink ? aged(d.color) : d.color])), [mode.terrain, ink]);
  const fields = useMemo(() => new Map(view.fields.map((f) => [f.id, f])), [view.fields]);
  // Realm colours as faded ink on the parchment.
  const fillColors = useMemo(() => (ink ? Object.fromEntries(Object.entries(colors).map(([id, c]) => [id, aged(c)])) : colors), [colors, ink]);
  const corners = CORNERS;
  const routesMap = isRoutesMap(mode);

  const roads = useMemo(() => {
    const out: [FieldView, FieldView][] = [];
    if (routesMap) return out;
    const withRoad = view.fields.filter((f) => f.road);
    for (const f of withRoad) for (const g of withRoad) if (g.id > f.id && distance(f, g) === 1) out.push([f, g]);
    return out;
  }, [view.fields, routesMap]);

  const label = (f: FieldView) => {
    const terrain = f.terrain === "unknown" ? t("campaign.unknownTerrain") : loc(mode.terrain[f.terrain]?.name);
    const owner = f.ownerId === "unknown" ? "" : f.ownerId ? ` · ${f.ownerId === me ? t("campaign.yours") : names[f.ownerId] ?? ""}` : "";
    return `${fieldLabel(t, loc, mode, f)} · ${terrain}${owner}`;
  };

  const battleFields = useMemo(() => new Set(view.battles.map((b) => b.fieldId)), [view.battles]);
  const embassiesByField = useMemo(() => {
    const m = new Map<string, PlayerView["diplomacy"]["embassies"]>();
    for (const e of view.diplomacy.embassies) m.set(e.fieldId, [...(m.get(e.fieldId) ?? []), e]);
    return m;
  }, [view.diplomacy.embassies]);
  const forcesByField = useMemo(() => {
    const out = new Map<string, ForceView[]>();
    for (const f of view.forces) out.set(f.fieldId, [...(out.get(f.fieldId) ?? []), f]);
    return out;
  }, [view.forces]);

  // Fantasy: all hex outlines as one wobbly ink path (one filter for the whole map, not one per field).
  const inkLines = useMemo(() => {
    if (!ink || routesMap) return "";
    const pts = CORNERS.split(" ");
    return view.fields
      .map((f) => {
        const { x, y } = hexToPixel(f.q, f.r, SIZE);
        return "M" + pts.map((p) => { const [a, b] = p.split(","); return `${(Number(a) + x).toFixed(1)},${(Number(b) + y).toFixed(1)}`; }).join("L") + "Z";
      })
      .join("");
  }, [ink, routesMap, view.fields]);
  const [vbX, vbY, vbW, vbH] = viewBox.split(" ").map(Number) as [number, number, number, number];

  return (
    <svg viewBox={viewBox} width="100%" height="100%" role="group" aria-label={t("campaign.atlas")} style={{ display: "block", mixBlendMode: ink ? "multiply" : undefined }}>
      <defs>
        <TerrainSymbols mode={mode} name={(id) => loc(mode.terrain[id]?.name) || id} />
        {ink && (
          <filter id="wf-ink" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="7" result="wobble" />
            <feDisplacementMap in="SourceGraphic" in2="wobble" scale="2.6" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        )}
        {routesMap && (
          // Light from the upper left, night side lower right (0.10.1).
          <radialGradient id="wf-planet-shade" cx="0.5" cy="0.5" r="0.5" fx="0.32" fy="0.28">
            <stop offset="0" stopColor="#fff" stopOpacity={ink ? 0.4 : 0.6} />
            <stop offset="0.38" stopColor="#fff" stopOpacity={0} />
            <stop offset="0.72" stopColor={ink ? "#3a2414" : "#000"} stopOpacity={ink ? 0.14 : 0.28} />
            <stop offset="1" stopColor={ink ? "#3a2414" : "#000"} stopOpacity={ink ? 0.42 : 0.72} />
          </radialGradient>
        )}
        <filter id="wf-glow">
          <feGaussianBlur stdDeviation="2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {routesMap &&
        view.routes.map(([a, b]) => {
          const fa = fields.get(a);
          const fb = fields.get(b);
          if (!fa || !fb) return null;
          const p = hexToPixel(fa.q, fa.r, SIZE);
          const q = hexToPixel(fb.q, fb.r, SIZE);
          return <line key={`route-${a}-${b}`} data-testid="route" x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={ink ? "#7a5230" : "#5f86b8"} strokeWidth={1.6} strokeOpacity={0.75} strokeLinecap="round" pointerEvents="none" />;
        })}
      {view.fields.map((f) => {
        const { x, y } = hexToPixel(f.q, f.r, SIZE);
        const owned = fieldFill(f, atlasView, me, fillColors, terrainColors);
        // A planet keeps its own colour in the normal view (0.10.1); the ring around it shows the owner.
        const base = routesMap && atlasView === "normal" && f.visibility !== "unexplored" && terrainColors[f.terrain] ? { ...owned, fill: terrainColors[f.terrain]!, opacity: f.visibility === "explored" ? 0.7 : 1 } : owned;
        // In the book, unexplored land is blank parchment ("terra incognita"); diplomatic view keeps it black.
        const c = ink && f.visibility === "unexplored" && atlasView !== "diplomatic" ? { fill: "#d6c29a", stroke: "rgba(43,27,16,.25)", opacity: 0.55 } : base;
        const capital = f.buildings?.some((bd) => bd.typeId === "capital");
        const settlement = f.buildings?.some((bd) => bd.typeId === "settlement");
        // Terrain icon in the middle of every field that has been seen; the crown, settlement or battle keep the middle,
        // an army standing there pushes the icon up.
        // Planets (0.10.1) show their type by their look, not by an icon.
        const terrainIcon = !routesMap && f.visibility !== "unexplored" && !!mode.terrain[f.terrain] && !capital && !settlement && !battleFields.has(f.id);
        const iconY = forcesByField.has(f.id) ? -18 : -8;
        const building = constructionRounds(f);
        const look = routesMap ? (mode.terrain[f.terrain]?.planet ?? null) : null;
        const r = PLANET * (look?.size ?? 1);
        return (
          <g
            key={f.id}
            transform={`translate(${x} ${y})`}
            role="button"
            tabIndex={0}
            aria-label={label(f)}
            aria-pressed={selected === f.id}
            className="wf-hex"
            onClick={() => {
              if (!dragged.current) onSelect(f.id);
            }}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(f.id)}
            style={{ cursor: "pointer" }}
          >
            {routesMap ? (
              <>
                {/* A larger, invisible target: planets are small to tap. */}
                <circle r={SIZE * 0.8} fill="transparent" />
                <Planet id={f.id} r={r} fill={c.fill} opacity={ink ? c.opacity * 0.85 : Math.max(c.opacity, f.visibility === "unexplored" ? 0 : 0.85)} stroke={ink ? "rgba(43,27,16,.6)" : c.stroke} look={look} ink={ink} />
                {f.ownerId && f.ownerId !== "unknown" && atlasView === "normal" && <circle data-testid="owner-ring" r={r + 3.5} fill="none" stroke={fillColors[f.ownerId]} strokeWidth={2.6} strokeOpacity={0.95} />}
              </>
            ) : (
              <>
                <polygon points={corners} fill={c.fill} fillOpacity={ink ? c.opacity * 0.85 : c.opacity} stroke={ink ? "none" : c.stroke} strokeWidth={ink ? 0 : 1.4} />
                {f.ownerId && f.ownerId !== "unknown" && atlasView === "normal" && <polygon points={INNER_CORNERS} fill="none" stroke={fillColors[f.ownerId]} strokeWidth={2} strokeOpacity={0.9} />}
              </>
            )}
            {terrainIcon && <use href={`#wf-terrain-${f.terrain}`} x={-8} y={iconY} width={16} height={16} color={ink ? "#3a2414" : "#eaf6ff"} opacity={ink ? 0.72 : 0.55} pointerEvents="none" />}
            {embassiesByField.get(f.id)?.map((e, i) => (
              <EmbassyFlag key={e.id} x={-SIZE * 0.5 + i * 7} y={-SIZE * 0.12} color={colors[e.ownerId] ?? "#999"} ink={ink} ready={view.round >= e.readyRound} />
            ))}
            {f.visibility === "explored" &&
              (routesMap ? (
                <circle r={r} fill={ink ? "#f2e7cc" : "#07080b"} fillOpacity={0.35} pointerEvents="none" />
              ) : (
                <polygon points={corners} fill={ink ? "#f2e7cc" : "#07080b"} fillOpacity={0.35} pointerEvents="none" />
              ))}
            {capital && (
              <path d="M-9 5 h18 M-9 5 l-1-10 5 4 5-7 5 7 5-4-1 10" transform="translate(0 -8)" fill="none" stroke={ink ? "#2b1b10" : "#fff"} strokeWidth={1.8} strokeLinejoin="round" pointerEvents="none" />
            )}
            {settlement && !capital && <circle r={4.5} cy={-9} fill={ink ? "#8e1b1b" : "#fff"} stroke={ink ? "#5e0f0f" : colors[f.ownerId as string] ?? "#fff"} strokeWidth={1.5} pointerEvents="none" />}
            {building != null && <ConstructionMark rounds={building} ink={ink} />}
            {routesMap && f.visibility !== "unexplored" && (
              <text y={r + 11} textAnchor="middle" fontSize={8.5} fill={ink ? "#3a2414" : "#cfe7ff"} opacity={0.8} pointerEvents="none">
                {f.id}
              </text>
            )}
          </g>
        );
      })}
      {ink && <path data-testid="ink-lines" d={inkLines} fill="none" stroke="rgba(43,27,16,.6)" strokeWidth={1.1} strokeLinejoin="round" filter="url(#wf-ink)" pointerEvents="none" />}
      {roads.map(([a, c]) => {
        const p = hexToPixel(a.q, a.r, SIZE);
        const q = hexToPixel(c.q, c.r, SIZE);
        return <line key={`${a.id}-${c.id}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={ink ? "#7a5230" : "#c9a24f"} strokeWidth={2.5} strokeDasharray="1 5" strokeLinecap="round" opacity={0.85} pointerEvents="none" />;
      })}
      {view.forces
        .filter((f) => f.plannedPath && f.plannedPath.length > 0)
        .map((f) => {
          const pts = [f.fieldId, ...f.plannedPath!].map((id) => fields.get(id)).filter((x): x is FieldView => !!x).map((x) => hexToPixel(x.q, x.r, SIZE));
          return <polyline key={`path-${f.id}`} className="wf-path" points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={colors[f.ownerId] ?? "#fff"} strokeWidth={3} strokeDasharray="7 6" strokeLinecap="round" filter={ink ? undefined : "url(#wf-glow)"} pointerEvents="none" />;
        })}
      {[...forcesByField.entries()].flatMap(([fid, list]) => {
        const fv = fields.get(fid);
        if (!fv) return [];
        const { x, y } = hexToPixel(fv.q, fv.r, SIZE);
        return list.map((f, i) => <ForceMark key={f.id} f={f} color={colors[f.ownerId] ?? "#999"} x={x + (i - (list.length - 1) / 2) * 14} y={y + 9} routes={routesMap} />);
      })}
      {/* 0.12.0: neutral bases (a tower) and armies (a skull), in a colour no realm uses. */}
      {view.neutrals.bases.map((b) => {
        const fv = fields.get(b.fieldId);
        if (!fv) return null;
        const { x, y } = hexToPixel(fv.q, fv.r, SIZE);
        return <SignMark key={b.id} kind="neutral-base" glyph="tower" color={ink ? "#4a3b2a" : "#55606e"} x={x - SIZE * 0.36} y={y - SIZE * 0.1} />;
      })}
      {view.neutrals.armies.map((a) => {
        const fv = fields.get(a.fieldId);
        if (!fv) return null;
        const { x, y } = hexToPixel(fv.q, fv.r, SIZE);
        return <SignMark key={a.id} kind="neutral-army" glyph="skull" color={ink ? "#6b2a1a" : "#8a3b2e"} x={x + SIZE * 0.36} y={y - SIZE * 0.1} />;
      })}
      {view.fields
        .filter((f) => f.infected || f.blocked)
        .map((f) => {
          const { x, y } = hexToPixel(f.q, f.r, SIZE);
          return (
            <g key={`plague-${f.id}`} transform={`translate(${x + SIZE * 0.42} ${y - SIZE * 0.36})`} pointerEvents="none" className="wf-plague-mark">
              {f.infected && <circle r={4.5} fill={ink ? "#5d7a2a" : "#9bff5a"} stroke={ink ? "#2f3d14" : "#1c3a0c"} strokeWidth={1.2} />}
              {f.blocked && <path d="M-5 5 L5 -5 M-1 5 L5 -1 M-5 1 L1 -5" transform="translate(-10 0)" stroke={ink ? "#5e4a2e" : "#8a93a6"} strokeWidth={1.6} strokeLinecap="round" />}
            </g>
          );
        })}
      {view.battles.map((b) => {
        const fv = fields.get(b.fieldId);
        if (!fv) return null;
        const { x, y } = hexToPixel(fv.q, fv.r, SIZE);
        const stroke = b.status === "resolved" ? (ink ? "#5e4a2e" : "#8a93a6") : ink ? "#8e1b1b" : "#ff3b47";
        return (
          <g key={`battle-${b.id}`} transform={`translate(${x} ${y - SIZE * 0.42})`} pointerEvents="none" className={b.status === "resolved" ? undefined : "wf-battle-mark"}>
            <path d="M-7 -7 L7 7 M7 -7 L-7 7 M-8 -3 L-3 -8 M8 -3 L3 -8" fill="none" stroke={stroke} strokeWidth={2.4} strokeLinecap="round" />
          </g>
        );
      })}
      {ink && <Compass x={vbX + vbW - 30} y={vbY + vbH - 30} />}
      {selected &&
        (() => {
          const f = fields.get(selected);
          if (!f) return null;
          const { x, y } = hexToPixel(f.q, f.r, SIZE);
          return ink ? (
            <circle key={`sel-${selected}`} cx={x} cy={y} r={SIZE * 0.82} fill="none" stroke="#8e1b1b" strokeWidth={2.5} strokeDasharray="4 3" className="wf-ink-ring" pointerEvents="none" />
          ) : (
            <g key={`sel-${selected}`} transform={`translate(${x} ${y})`} pointerEvents="none">
              <g className="wf-reticle">
                {[0, 90, 180, 270].map((r) => (
                  <path key={r} d={`M${-SIZE * 0.85} ${-SIZE * 0.45} V${-SIZE * 0.85} H${-SIZE * 0.45}`} transform={`rotate(${r})`} fill="none" stroke="#7fe3ff" strokeWidth={2.2} />
                ))}
              </g>
            </g>
          );
        })()}
    </svg>
  );
});

/** Fantasy: a small compass rose in the corner of the map. */
function Compass({ x, y }: { x: number; y: number }) {
  return (
    <g data-testid="compass" transform={`translate(${x} ${y})`} pointerEvents="none" aria-hidden="true" opacity={0.75}>
      <circle r={17} fill="none" stroke="#5b3b1c" strokeWidth={0.8} />
      <circle r={13} fill="none" stroke="#5b3b1c" strokeWidth={0.5} strokeDasharray="1.5 2" />
      <path d="M0 -21 L4 0 L0 21 L-4 0 Z" fill="#5b3b1c" />
      <path d="M-21 0 L0 -4 L21 0 L0 4 Z" fill="#8a6a3e" />
      <path d="M0 -21 L4 0 L0 0 Z" fill="#8e1b1b" />
      <text y={-24} textAnchor="middle" fontSize={8} fontFamily="var(--wf-font-display)" fill="#3a2414">
        N
      </text>
    </g>
  );
}

/** An embassy (0.7.0): a small pennant in the owner's colour; dimmed while it is built. */
function EmbassyFlag({ x, y, color, ink, ready }: { x: number; y: number; color: string; ink: boolean; ready: boolean }) {
  return (
    <g data-testid="embassy-flag" transform={`translate(${x} ${y})`} opacity={ready ? 1 : 0.5} pointerEvents="none">
      <path d="M0 8 V-9" stroke={ink ? "#2b1b10" : "#fff"} strokeWidth={1.4} strokeLinecap="round" />
      <path d="M0 -9 L9 -6 L0 -3 Z" fill={ink ? aged(color) : color} stroke={ink ? "#2b1b10" : "rgba(0,0,0,.45)"} strokeWidth={0.8} strokeLinejoin="round" />
    </g>
  );
}

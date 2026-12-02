import React, { useEffect, useRef, useState } from 'react';
import { Navigation, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  BUILDING_BOXES,
  COLLECTIBLES,
  DISTRICT_LIST,
  ROAD_COORDS,
  WORLD_LOCATIONS,
} from '../../data/worldLayout';
import { HudSnapshot, SaveSlotData } from '../../game/types';

interface WorldMapModalProps {
  hud: HudSnapshot;
  saveData: SaveSlotData;
  onSetWaypoint: (coords: [number, number] | null) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  saveData,
  onSetWaypoint,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState<[number, number]>([0, 0]);
  const draggingRef = useRef<{ active: boolean; moved: boolean; lx: number; ly: number }>({
    active: false,
    moved: false,
    lx: 0,
    ly: 0,
  });

  const baseScale = 0.56;
  const effectiveScale = baseScale * zoom;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2 + pan[0];
    const cz = h / 2 + pan[1];

    const toScreen = (wx: number, wz: number): [number, number] => [
      cx + wx * effectiveScale,
      cz + wz * effectiveScale,
    ];

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);

    // District Zone Tints
    for (const d of DISTRICT_LIST) {
      const [x0, z0] = toScreen(d.bounds.minX, d.bounds.minZ);
      const [x1, z1] = toScreen(d.bounds.maxX, d.bounds.maxZ);
      ctx.fillStyle = d.mapColor + '28';
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      ctx.strokeStyle = d.mapColor + '66';
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, z0, x1 - x0, z1 - z0);
    }

    // Coastal Ocean
    const [ox] = toScreen(475, 0);
    if (ox < w) {
      ctx.fillStyle = '#075985';
      ctx.fillRect(ox, 0, w - ox, h);
    }

    // Roads
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = Math.max(4, 15 * effectiveScale);
    for (const r of ROAD_COORDS) {
      const [rx, rz0] = toScreen(r, -440);
      const [, rz1] = toScreen(r, 440);
      ctx.beginPath();
      ctx.moveTo(rx, rz0);
      ctx.lineTo(rx, rz1);
      ctx.stroke();

      const [lx0, lz] = toScreen(-440, r);
      const [lx1] = toScreen(440, r);
      ctx.beginPath();
      ctx.moveTo(lx0, lz);
      ctx.lineTo(lx1, lz);
      ctx.stroke();
    }

    // Buildings
    ctx.fillStyle = '#27272a';
    for (const b of BUILDING_BOXES) {
      const [bx, bz] = toScreen(b.minX, b.minZ);
      ctx.fillRect(bx, bz, b.width * effectiveScale, b.depth * effectiveScale);
    }

    // Collectibles (uncollected)
    const collected = new Set(saveData.collectedIds);
    for (const c of COLLECTIBLES) {
      if (collected.has(c.id)) continue;
      const [sx, sz] = toScreen(c.x, c.z);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(sx, sz, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Locations & Missions
    for (const loc of WORLD_LOCATIONS) {
      const [sx, sz] = toScreen(loc.x, loc.z);
      ctx.fillStyle =
        loc.type === 'garage'
          ? '#f59e0b'
          : loc.type === 'dealership'
            ? '#06b6d4'
            : loc.type === 'wardrobe'
              ? '#a855f7'
              : loc.type === 'repair'
                ? '#22c55e'
                : '#f43f5e';
      ctx.beginPath();
      ctx.arc(sx, sz, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // District Names
    ctx.font = '700 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    for (const d of DISTRICT_LIST) {
      const [dx, dz] = toScreen(d.center[0], d.center[1]);
      ctx.fillStyle = 'rgba(244,244,245,0.88)';
      ctx.fillText(d.name.toUpperCase(), dx, dz);
    }

    // Custom Waypoint
    if (hud.waypoint) {
      const [wx, wz] = toScreen(hud.waypoint[0], hud.waypoint[1]);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wx, wz, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(wx, wz, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Marker
    const [px, pz] = toScreen(hud.playerX, hud.playerZ);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud, saveData, zoom, pan, effectiveScale]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (draggingRef.current.moved) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const sy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const wx = (sx - (canvas.width / 2 + pan[0])) / effectiveScale;
    const wz = (sy - (canvas.height / 2 + pan[1])) / effectiveScale;
    onSetWaypoint([Math.round(wx), Math.round(wz)]);
  };

  return (
    <div className="fixed inset-0 z-30 bg-zinc-950/92 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-5xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Meridian Bay World Map</h2>
            <p className="text-xs text-zinc-400">
              Click anywhere on the map to set a GPS waypoint · Drag to pan
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hud.waypoint && (
              <button
                onClick={() => onSetWaypoint(null)}
                className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-sky-300 flex items-center gap-1 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" /> Clear Waypoint
              </button>
            )}
            <button
              onClick={() => setZoom((z) => Math.min(2.4, z + 0.25))}
              className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.65, z - 0.25))}
              className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px]">
          <div className="bg-zinc-950 flex items-center justify-center p-2">
            <canvas
              ref={canvasRef}
              width={740}
              height={560}
              className="w-full h-auto max-h-[68vh] rounded border border-zinc-800 cursor-crosshair"
              onMouseDown={(e) => {
                draggingRef.current = { active: true, moved: false, lx: e.clientX, ly: e.clientY };
              }}
              onMouseMove={(e) => {
                if (!draggingRef.current.active) return;
                const dx = e.clientX - draggingRef.current.lx;
                const dy = e.clientY - draggingRef.current.ly;
                if (Math.hypot(dx, dy) > 3) draggingRef.current.moved = true;
                draggingRef.current.lx = e.clientX;
                draggingRef.current.ly = e.clientY;
                setPan(([px, py]) => [px + dx, py + dy]);
              }}
              onMouseUp={() => {
                draggingRef.current.active = false;
              }}
              onClick={handleCanvasClick}
            />
          </div>

          <div className="p-4 border-t lg:border-t-0 lg:border-l border-zinc-800 flex flex-col justify-between text-xs space-y-4">
            <div className="space-y-2.5">
              <div className="font-bold uppercase tracking-wider text-zinc-400 text-[11px]">
                Legend
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" /> Central Garage
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="w-3 h-3 rounded-full bg-cyan-500 inline-block" /> Dealership
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="w-3 h-3 rounded-full bg-purple-500 inline-block" /> Wardrobe Boutique
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Repair Service Bay
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" /> Mission Hub
              </div>
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-300 inline-block" /> Collectible Token
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-3 space-y-1.5 text-zinc-400 tabular-nums">
              <div className="flex justify-between">
                <span>Discovered Districts</span>
                <span className="text-zinc-100 font-semibold">
                  {saveData.discoveredDistricts.length}/6
                </span>
              </div>
              <div className="flex justify-between">
                <span>Collectibles</span>
                <span className="text-zinc-100 font-semibold">
                  {saveData.collectedIds.length}/{COLLECTIBLES.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Missions Cleared</span>
                <span className="text-zinc-100 font-semibold">
                  {saveData.completedMissions.length}/6
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef } from 'react';
import {
  Cloud,
  CloudFog,
  CloudRain,
  Navigation,
  ShieldAlert,
  Sun,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  BUILDING_BOXES,
  ROAD_COORDS,
  WORLD_LOCATIONS,
} from '../../data/worldLayout';
import { ControlMode, GameSettings, HudSnapshot, WeatherType } from '../../game/types';

interface GameplayHudProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onOpenPause: () => void;
}

function formatClock(hourFloat: number): string {
  const h = Math.floor(hourFloat) % 24;
  const m = Math.floor((hourFloat - Math.floor(hourFloat)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const GameplayHud: React.FC<GameplayHudProps> = ({
  hud,
  settings,
  onToggleMute,
  onOpenMap,
  onOpenPause,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!settings.gameplay.showMinimap) return;
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 152;
    const half = size / 2;
    const scale = 0.52; // pixels per meter

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    // Coastal ocean east of x=475
    const oceanScreenX = half + (475 - hud.playerX) * scale;
    if (oceanScreenX < size) {
      ctx.fillStyle = '#0c4a6e';
      ctx.fillRect(Math.max(0, oceanScreenX), 0, size - Math.max(0, oceanScreenX), size);
    }

    // Roads
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 8;
    for (const r of ROAD_COORDS) {
      const rx = half + (r - hud.playerX) * scale;
      const rz = half + (r - hud.playerZ) * scale;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, rz);
      ctx.lineTo(size, rz);
      ctx.stroke();
    }

    // Nearby Buildings
    ctx.fillStyle = '#1e293b';
    for (let i = 0; i < BUILDING_BOXES.length; i++) {
      const b = BUILDING_BOXES[i];
      if (Math.abs(b.centerX - hud.playerX) > 180 || Math.abs(b.centerZ - hud.playerZ) > 180) {
        continue;
      }
      const bx = half + (b.minX - hud.playerX) * scale;
      const bz = half + (b.minZ - hud.playerZ) * scale;
      const bw = b.width * scale;
      const bd = b.depth * scale;
      ctx.fillRect(bx, bz, bw, bd);
    }

    // World Locations
    for (const loc of WORLD_LOCATIONS) {
      const lx = half + (loc.x - hud.playerX) * scale;
      const lz = half + (loc.z - hud.playerZ) * scale;
      if (lx < -8 || lx > size + 8 || lz < -8 || lz > size + 8) continue;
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
      ctx.arc(lx, lz, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Custom Waypoint or Mission Target Vector
    const target =
      hud.activeMission?.targetX !== null && hud.activeMission?.targetX !== undefined
        ? ([hud.activeMission.targetX, hud.activeMission.targetZ!] as [number, number])
        : hud.waypoint;

    if (target) {
      const tx = half + (target[0] - hud.playerX) * scale;
      const tz = half + (target[1] - hud.playerZ) * scale;
      const clampedX = Math.max(8, Math.min(size - 8, tx));
      const clampedZ = Math.max(8, Math.min(size - 8, tz));

      ctx.strokeStyle = hud.activeMission ? 'rgba(245,158,11,0.6)' : 'rgba(56,189,248,0.6)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.lineTo(clampedX, clampedZ);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = hud.activeMission ? '#f59e0b' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(clampedX, clampedZ, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Directional Arrow at Center
    ctx.save();
    ctx.translate(half, half);
    // yaw=0 faces +Z (down on map), yaw=PI/2 faces +X (right on map)
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud, settings.gameplay.showMinimap]);

  const isDriving = hud.controlMode === ControlMode.Driving;
  const displaySpeed =
    settings.gameplay.speedUnit === 'mph'
      ? Math.round(hud.speedKmh * 0.621371)
      : Math.round(hud.speedKmh);
  const rpmPct = Math.max(0, Math.min(1, (hud.rpm - 800) / 7200));

  const targetCoords =
    hud.activeMission?.targetX !== null && hud.activeMission?.targetX !== undefined
      ? [hud.activeMission.targetX, hud.activeMission.targetZ!]
      : hud.waypoint;
  const distToTargetM = targetCoords
    ? Math.round(Math.hypot(targetCoords[0] - hud.playerX, targetCoords[1] - hud.playerZ))
    : null;

  const WeatherIcon =
    hud.weather === WeatherType.Rain
      ? CloudRain
      : hud.weather === WeatherType.Fog
        ? CloudFog
        : hud.weather === WeatherType.Cloudy
          ? Cloud
          : Sun;

  return (
    <div
      className="fixed inset-0 pointer-events-none select-none z-10 flex flex-col justify-between p-4"
      style={{ transform: `scale(${settings.gameplay.hudScale})`, transformOrigin: 'center' }}
    >
      {/* Top Row: Minimap + District (Left) | Cash, Wanted & Objective (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Cluster */}
        <div className="flex flex-col gap-2">
          {settings.gameplay.showMinimap && (
            <div className="pointer-events-auto relative rounded-lg overflow-hidden border border-zinc-700/90 bg-zinc-950/90 shadow-lg w-[152px] h-[152px]">
              <canvas
                ref={minimapRef}
                width={152}
                height={152}
                className="block cursor-pointer"
                onClick={onOpenMap}
                title="Click or press M to open World Map"
              />
              <div className="absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[10px] font-medium text-zinc-200 bg-zinc-950/85 px-1.5 py-0.5 rounded">
                <span className="truncate">{hud.districtName}</span>
                <span className="text-amber-400 tabular-nums ml-1">M</span>
              </div>
            </div>
          )}

          {/* Time, Weather & Quick Audio/Menu Buttons */}
          <div className="pointer-events-auto flex items-center gap-1.5 bg-zinc-950/90 border border-zinc-800 rounded-md px-2.5 py-1 text-xs text-zinc-200 w-fit">
            <WeatherIcon className="w-3.5 h-3.5 text-amber-400" />
            <span className="tabular-nums font-semibold">{formatClock(hud.timeOfDay)}</span>
            <span className="text-zinc-600">|</span>
            <span className="capitalize text-zinc-400">{hud.weather}</span>
            <span className="text-zinc-600">|</span>
            <button
              onClick={onToggleMute}
              className="text-zinc-300 hover:text-amber-400 transition-colors p-0.5"
              title="Toggle Mute"
            >
              {settings.audio.muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onOpenPause}
              className="text-[11px] font-semibold text-zinc-300 hover:text-white px-1.5 py-0.5 rounded bg-zinc-800/80"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Top-Right Cluster: Cash, Wanted Level, Active Objective */}
        <div className="flex flex-col items-end gap-2 max-w-xs">
          <div className="flex items-center gap-3 bg-zinc-950/90 border border-zinc-800 rounded-md px-3.5 py-1.5">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">Balance</div>
              <div className="text-base font-bold text-emerald-400 tabular-nums">
                ${hud.cash.toLocaleString()}
              </div>
            </div>
            <div className="h-6 w-px bg-zinc-800" />
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">Rep XP</div>
              <div className="text-sm font-semibold text-amber-400 tabular-nums">
                {hud.xp.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Wanted Stars */}
          {hud.wantedLevel > 0 && (
            <div className="bg-zinc-950/95 border border-rose-500/60 rounded-md px-3 py-1.5 flex flex-col items-end gap-1">
              <div className="flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-400" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                  {hud.wantedState === 'searching' ? 'MBPD Searching' : 'MBPD Pursuit'}
                </span>
                <div className="flex items-center gap-0.5 ml-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <svg
                      key={star}
                      viewBox="0 0 20 20"
                      className={`w-4 h-4 ${
                        star <= hud.wantedLevel ? 'text-amber-400 fill-amber-400' : 'text-zinc-700 fill-zinc-800'
                      }`}
                    >
                      <path d="M10 1.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
                    </svg>
                  ))}
                </div>
              </div>
              {hud.wantedState === 'searching' && (
                <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${Math.round(hud.wantedSearchProgress * 100)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Active Mission Card */}
          {hud.activeMission && (
            <div className="bg-zinc-950/92 border border-amber-500/50 rounded-md px-3.5 py-2.5 w-68 text-left">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  {hud.activeMission.title}
                </span>
                {hud.activeMission.timeRemainingSec !== null && (
                  <span
                    className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded ${
                      hud.activeMission.timeRemainingSec < 15
                        ? 'bg-rose-950 text-rose-300'
                        : 'bg-zinc-800 text-zinc-100'
                    }`}
                  >
                    {Math.ceil(hud.activeMission.timeRemainingSec)}s
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-200 mt-1 leading-snug">
                {hud.activeMission.stepDescription}
              </p>
              <div className="flex items-center justify-between mt-1.5 text-[11px] text-zinc-400 tabular-nums">
                {hud.activeMission.checkpointProgress ? (
                  <span>Gates: {hud.activeMission.checkpointProgress}</span>
                ) : (
                  <span>
                    Step {hud.activeMission.stepIndex + 1}/{hud.activeMission.totalSteps}
                  </span>
                )}
                {distToTargetM !== null && (
                  <span className="flex items-center gap-1 text-amber-300">
                    <Navigation className="w-3 h-3" /> {distToTargetM}m
                  </span>
                )}
              </div>
            </div>
          )}

          {!hud.activeMission && distToTargetM !== null && (
            <div className="bg-zinc-950/90 border border-sky-500/40 rounded-md px-3 py-1 text-xs text-sky-300 flex items-center gap-1.5 tabular-nums">
              <Navigation className="w-3.5 h-3.5" /> Waypoint {distToTargetM}m
            </div>
          )}
        </div>
      </div>

      {/* Center Toast Banner (non-blocking) */}
      <div className="flex flex-col items-center justify-center">
        {hud.toastMessage && (
          <div className="bg-zinc-950/92 border border-amber-500/50 text-zinc-100 px-4 py-1.5 rounded-md text-xs font-semibold tracking-wide shadow-lg">
            {hud.toastMessage}
          </div>
        )}
      </div>

      {/* Bottom Row: Interaction Prompt (Center) | Speedometer or Stamina (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Subtle Controls Line */}
        <div className="hidden md:block">
          {settings.gameplay.showControlHints && (
            <div className="bg-zinc-950/85 border border-zinc-800/90 rounded-md px-3 py-1.5 text-[11px] text-zinc-400 tracking-wide">
              {isDriving
                ? 'W/S Drive · A/D Steer · Space Handbrake · E Exit · C Camera · L Lights · H Horn'
                : 'WASD Move · Shift Sprint · Space Jump · E Enter/Interact · Drag Mouse Look · M Map'}
            </div>
          )}
        </div>

        {/* Bottom-Center: Contextual Interaction Prompt */}
        <div className="flex-1 flex justify-center">
          {hud.interactionPrompt && (
            <div className="bg-zinc-950/95 border border-amber-500/70 rounded-md px-4 py-2 flex items-center gap-3 shadow-lg">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-amber-500 text-zinc-950 font-black text-xs">
                {hud.interactionPrompt.keyHint}
              </span>
              <div>
                <div className="text-xs font-semibold text-zinc-100 leading-tight">
                  {hud.interactionPrompt.label}
                </div>
                {hud.interactionPrompt.sublabel && (
                  <div className="text-[10px] text-zinc-400 leading-tight">
                    {hud.interactionPrompt.sublabel}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom-Right: Driving Telemetry OR On-Foot Stamina */}
        <div className="min-w-[188px] flex justify-end">
          {isDriving ? (
            <div className="bg-zinc-950/92 border border-zinc-800 rounded-lg px-4 py-2.5 w-52">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                <span className="truncate font-semibold text-zinc-200">{hud.vehicleName}</span>
                <span>{hud.cameraModeName}</span>
              </div>

              <div className="flex items-baseline justify-between">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-zinc-50 tabular-nums leading-none">
                    {displaySpeed}
                  </span>
                  <span className="text-[10px] font-bold text-zinc-400 uppercase">
                    {settings.gameplay.speedUnit}
                  </span>
                </div>
                <div className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-sm font-black text-amber-400 tabular-nums">
                  {hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : hud.gear}
                </div>
              </div>

              {/* RPM Bar */}
              <div className="mt-2 h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    rpmPct > 0.85 ? 'bg-rose-500' : rpmPct > 0.65 ? 'bg-amber-400' : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.round(rpmPct * 100)}%` }}
                />
              </div>

              {/* Indicators, Headlights & Integrity */}
              <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-400">
                <div className="flex items-center gap-2">
                  <span className={hud.leftIndicator ? 'text-amber-400 font-bold' : 'text-zinc-600'}>
                    ◀ Q
                  </span>
                  <span className={hud.headlightsOn ? 'text-sky-300 font-bold' : 'text-zinc-600'}>
                    LIGHTS
                  </span>
                  <span className={hud.rightIndicator ? 'text-amber-400 font-bold' : 'text-zinc-600'}>
                    R ▶
                  </span>
                </div>
                <div className="flex items-center gap-1 tabular-nums">
                  <Wrench className="w-3 h-3 text-zinc-500" />
                  <span className={hud.vehicleHealth < 40 ? 'text-rose-400 font-bold' : 'text-zinc-300'}>
                    {Math.round(hud.vehicleHealth)}%
                  </span>
                </div>
              </div>
            </div>
          ) : (
            hud.stamina < 99 && (
              <div className="bg-zinc-950/90 border border-zinc-800 rounded-md px-3 py-2 w-40">
                <div className="flex justify-between text-[10px] uppercase tracking-wider text-zinc-400 mb-1">
                  <span>Stamina</span>
                  <span className="tabular-nums">{Math.round(hud.stamina)}%</span>
                </div>
                <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-75"
                    style={{ width: `${Math.round(hud.stamina)}%` }}
                  />
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};

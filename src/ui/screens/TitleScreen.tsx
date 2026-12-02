import React, { useEffect, useState } from 'react';
import { Play, FolderOpen, Settings, Trash2, AlertTriangle, Plus } from 'lucide-react';
import { CapabilityReport, SaveSlotMeta } from '../../game/types';

interface TitleScreenProps {
  capability: CapabilityReport;
  slots: SaveSlotMeta[];
  lastSlotId: string;
  onContinue: (slotId: string) => void;
  onNewGame: (slotId: string) => void;
  onDeleteSlot: (slotId: string) => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  capability,
  slots,
  lastSlotId,
  onContinue,
  onNewGame,
  onDeleteSlot,
  onOpenSettings,
}) => {
  const [showSlots, setShowSlots] = useState(false);

  const validSlots = slots.filter((s) => !s.corrupted);
  const primarySlot =
    validSlots.find((s) => s.slotId === lastSlotId) ?? validSlots[0] ?? null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showSlots) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (primarySlot) onContinue(primarySlot.slotId);
        else onNewGame('autosave');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [primarySlot, showSlots, onContinue, onNewGame]);

  const formatPlaytime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}m ${s}s`;
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12 pointer-events-none">
      {/* Left-framed calm dark gradient leaving 60%+ live 3D Meridian Bay skyline unobstructed */}
      <div
        className="fixed inset-y-0 left-0 w-full md:w-[540px] pointer-events-none -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(9,9,11,0.94) 0%, rgba(9,9,11,0.78) 68%, rgba(9,9,11,0) 100%)',
        }}
      />

      {/* Top Tag */}
      <div className="flex items-center justify-between pointer-events-auto">
        <div className="text-[11px] font-semibold uppercase tracking-[0.25em] text-amber-400">
          Meridian Bay · Open-World Action &amp; Driving
        </div>
        {capability.warnings.length > 0 && (
          <div className="bg-zinc-950/90 border border-amber-500/40 rounded px-3 py-1 text-[11px] text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{capability.warnings[0]}</span>
          </div>
        )}
      </div>

      {/* Main Title Lockup & Action Stack */}
      <div className="max-w-md pointer-events-auto my-auto">
        {/* Bespoke Inline SVG Title Lockup */}
        <svg viewBox="0 0 420 118" className="w-full max-w-[380px] mb-4" aria-label="DRIVE UNBOUND">
          <defs>
            <linearGradient id="duTitleGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e4e4e7" />
              <stop offset="100%" stopColor="#a1a1aa" />
            </linearGradient>
          </defs>
          <path d="M4 12 L42 12 L34 22 L4 22 Z" fill="#f59e0b" />
          <path d="M48 12 L72 12 L64 22 L40 22 Z" fill="#f59e0b" opacity="0.55" />
          <text
            x="4"
            y="64"
            fill="url(#duTitleGrad)"
            fontFamily="Inter, system-ui, sans-serif"
            fontWeight="900"
            fontSize="48"
            letterSpacing="3"
          >
            DRIVE
          </text>
          <text
            x="4"
            y="106"
            fill="#f59e0b"
            fontFamily="Inter, system-ui, sans-serif"
            fontWeight="900"
            fontSize="40"
            letterSpacing="5"
          >
            UNBOUND
          </text>
          <rect x="4" y="113" width="248" height="3" fill="#f59e0b" opacity="0.85" />
        </svg>

        <p className="text-sm text-zinc-300 leading-relaxed mb-7 max-w-sm">
          Explore six connected coastal and urban districts on foot or behind the wheel of eight
          tunable machines.
        </p>

        {!showSlots ? (
          <div className="flex flex-col gap-2.5 max-w-xs">
            {primarySlot ? (
              <button
                onClick={() => onContinue(primarySlot.slotId)}
                className="flex items-center justify-between px-5 py-3.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm tracking-wide transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4 fill-zinc-950" /> CONTINUE JOURNEY
                </span>
                <span className="text-[11px] font-semibold opacity-80 tabular-nums">
                  ${primarySlot.cash.toLocaleString()}
                </span>
              </button>
            ) : (
              <button
                onClick={() => onNewGame('autosave')}
                className="flex items-center justify-between px-5 py-3.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm tracking-wide transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-4 h-4 fill-zinc-950" /> START GAME
                </span>
                <span className="text-[11px] font-bold opacity-75">ENTER</span>
              </button>
            )}

            {primarySlot && (
              <button
                onClick={() => onNewGame('autosave')}
                className="flex items-center gap-2.5 px-5 py-3 rounded-md bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 font-semibold text-sm transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-400" /> New Game
              </button>
            )}

            <button
              onClick={() => setShowSlots(true)}
              className="flex items-center justify-between px-5 py-3 rounded-md bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-sm transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <FolderOpen className="w-4 h-4 text-sky-400" /> Save Slots
              </span>
              <span className="text-xs text-zinc-400 tabular-nums">{slots.length}/4</span>
            </button>

            <button
              onClick={onOpenSettings}
              className="flex items-center gap-2.5 px-5 py-3 rounded-md bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-semibold text-sm transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-zinc-400" /> Graphics &amp; Controls
            </button>
          </div>
        ) : (
          <div className="bg-zinc-950/95 border border-zinc-800 rounded-lg p-4 max-w-md space-y-2.5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-100">
                Save Profiles
              </h2>
              <button
                onClick={() => setShowSlots(false)}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                Back
              </button>
            </div>
            {(['autosave', 'slot_1', 'slot_2', 'slot_3'] as const).map((slotId) => {
              const meta = slots.find((s) => s.slotId === slotId);
              return (
                <div
                  key={slotId}
                  className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-bold text-zinc-100 uppercase">{slotId}</div>
                    {meta ? (
                      meta.corrupted ? (
                        <div className="text-[11px] text-rose-400">
                          Corrupted save detected — reset to recover
                        </div>
                      ) : (
                        <div className="text-[11px] text-zinc-400 tabular-nums">
                          ${meta.cash.toLocaleString()} · {meta.missionsCompleted} missions ·{' '}
                          {formatPlaytime(meta.playtimeSec)}
                        </div>
                      )
                    ) : (
                      <div className="text-[11px] text-zinc-500">Empty slot</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {meta && !meta.corrupted ? (
                      <button
                        onClick={() => onContinue(slotId)}
                        className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
                      >
                        Load
                      </button>
                    ) : (
                      <button
                        onClick={() => onNewGame(slotId)}
                        className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold cursor-pointer"
                      >
                        Start New
                      </button>
                    )}
                    {meta && (
                      <button
                        onClick={() => onDeleteSlot(slotId)}
                        className="p-1.5 rounded bg-zinc-800 hover:bg-rose-900 text-zinc-400 hover:text-rose-200 cursor-pointer"
                        title="Delete Save"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Single-Line Control Hint */}
      <div className="pointer-events-auto flex items-center justify-between text-xs text-zinc-400">
        <div>
          WASD Move/Drive · E Enter/Exit &amp; Interact · C Camera · M World Map · Esc Pause
        </div>
        <div className="hidden sm:block text-zinc-500 tabular-nums">
          Renderer: {capability.rendererName.slice(0, 38)}
        </div>
      </div>
    </div>
  );
};

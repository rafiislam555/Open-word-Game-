import React from 'react';
import { CheckCircle2, Flag, Navigation, X, XCircle } from 'lucide-react';
import { MISSIONS } from '../../data/missions';
import { DISTRICTS } from '../../data/worldLayout';
import { HudSnapshot, SaveSlotData } from '../../game/types';

interface MissionsModalProps {
  hud: HudSnapshot;
  saveData: SaveSlotData;
  onStartMission: (missionId: string) => void;
  onAbandonMission: () => void;
  onSetWaypoint: (coords: [number, number]) => void;
  onClose: () => void;
}

export const MissionsModal: React.FC<MissionsModalProps> = ({
  hud,
  saveData,
  onStartMission,
  onAbandonMission,
  onSetWaypoint,
  onClose,
}) => {
  const completedSet = new Set(saveData.completedMissions);

  return (
    <div className="fixed inset-0 z-30 bg-zinc-950/92 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-4xl max-h-[88vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Missions &amp; Street Contracts</h2>
            <p className="text-xs text-zinc-400">
              Start any available contract directly or track its district hub on GPS
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3">
          {MISSIONS.map((m) => {
            const done = completedSet.has(m.id);
            const active = hud.activeMission?.id === m.id;
            const distM = Math.round(Math.hypot(m.startX - hud.playerX, m.startZ - hud.playerZ));
            const districtName = DISTRICTS[m.districtId].name;

            return (
              <div
                key={m.id}
                className={`rounded-lg border p-4 flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-amber-500/10 border-amber-500/70'
                    : 'bg-zinc-950/80 border-zinc-800'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-wider font-bold text-amber-400">
                      {m.category} · {districtName}
                    </span>
                    {done && (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Cleared
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-zinc-100 mt-1">{m.title}</h3>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{m.summary}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                  <div className="text-xs tabular-nums">
                    <span className="text-emerald-400 font-bold">
                      +${done ? Math.round(m.rewardCash * 0.45) : m.rewardCash}
                    </span>
                    <span className="text-zinc-500 mx-1.5">·</span>
                    <span className="text-amber-300">+{m.rewardXp} XP</span>
                    {m.timeLimitSec && (
                      <span className="text-zinc-400 ml-2">({m.timeLimitSec}s limit)</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {active ? (
                      <button
                        onClick={onAbandonMission}
                        className="px-2.5 py-1.5 rounded bg-rose-900/70 hover:bg-rose-800 text-rose-100 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Abandon
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            onSetWaypoint([m.startX, m.startZ]);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold flex items-center gap-1 tabular-nums cursor-pointer"
                          title="Set GPS Waypoint to Hub"
                        >
                          <Navigation className="w-3 h-3 text-sky-400" /> {distM}m
                        </button>
                        <button
                          onClick={() => {
                            onStartMission(m.id);
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Flag className="w-3 h-3" /> {done ? 'Replay' : 'Start'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

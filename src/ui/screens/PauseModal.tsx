import React from 'react';
import {
  Car,
  Flag,
  Home,
  Map as MapIcon,
  Play,
  Save,
  Settings,
  Shirt,
} from 'lucide-react';
import { GameScreen, SaveSlotData } from '../../game/types';

interface PauseModalProps {
  saveData: SaveSlotData;
  onResume: () => void;
  onNavigate: (screen: GameScreen) => void;
  onManualSave: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  saveData,
  onResume,
  onNavigate,
  onManualSave,
  onReturnTitle,
}) => {
  const formatDist = (m: number) =>
    m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;

  return (
    <div className="fixed inset-0 z-30 bg-zinc-950/90 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-2xl overflow-hidden grid grid-cols-1 md:grid-cols-[260px_1fr]">
        {/* Left Navigation Stack */}
        <div className="p-5 border-b md:border-b-0 md:border-r border-zinc-800 flex flex-col gap-2">
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400 mb-2">
            Game Paused
          </div>

          <button
            onClick={onResume}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs cursor-pointer"
          >
            <Play className="w-4 h-4 fill-zinc-950" /> Resume Meridian Bay
          </button>

          <button
            onClick={() => onNavigate(GameScreen.Map)}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 font-semibold text-xs cursor-pointer"
          >
            <MapIcon className="w-4 h-4 text-sky-400" /> World Map (M)
          </button>

          <button
            onClick={() => onNavigate(GameScreen.Missions)}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 font-semibold text-xs cursor-pointer"
          >
            <Flag className="w-4 h-4 text-rose-400" /> Missions &amp; Contracts
          </button>

          <button
            onClick={() => onNavigate(GameScreen.Garage)}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 font-semibold text-xs cursor-pointer"
          >
            <Car className="w-4 h-4 text-amber-400" /> Garage &amp; Vehicles
          </button>

          <button
            onClick={() => onNavigate(GameScreen.Wardrobe)}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 font-semibold text-xs cursor-pointer"
          >
            <Shirt className="w-4 h-4 text-purple-400" /> Character Wardrobe
          </button>

          <button
            onClick={() => onNavigate(GameScreen.Settings)}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 font-semibold text-xs cursor-pointer"
          >
            <Settings className="w-4 h-4 text-zinc-400" /> Settings &amp; Weather
          </button>

          <button
            onClick={onManualSave}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-emerald-300 font-semibold text-xs cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save Progress
          </button>

          <button
            onClick={onReturnTitle}
            className="mt-2 flex items-center gap-2.5 px-4 py-2.5 rounded-md bg-zinc-950 hover:bg-rose-950/60 border border-zinc-800 text-zinc-400 hover:text-rose-200 font-semibold text-xs cursor-pointer"
          >
            <Home className="w-4 h-4" /> Save &amp; Exit to Title
          </button>
        </div>

        {/* Right Journey Stats */}
        <div className="p-6 flex flex-col justify-between bg-zinc-950/50">
          <div>
            <h3 className="text-sm font-bold text-zinc-100 mb-1">Profile Telemetry</h3>
            <p className="text-xs text-zinc-400 mb-4">
              Slot: <span className="uppercase text-zinc-200 font-semibold">{saveData.slotId}</span>
            </p>
            <div className="space-y-2.5 text-xs tabular-nums">
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span className="text-zinc-400">Cash Balance</span>
                <span className="font-bold text-emerald-400">${saveData.cash.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span className="text-zinc-400">Reputation XP</span>
                <span className="font-bold text-amber-400">{saveData.xp.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span className="text-zinc-400">Vehicles Owned</span>
                <span className="font-semibold text-zinc-100">{saveData.ownedVehicles.length} / 8</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span className="text-zinc-400">Missions Cleared</span>
                <span className="font-semibold text-zinc-100">{saveData.completedMissions.length} / 6</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span className="text-zinc-400">Distance Driven</span>
                <span className="font-semibold text-zinc-100">{formatDist(saveData.stats.distanceDrivenM)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span className="text-zinc-400">Distance Walked</span>
                <span className="font-semibold text-zinc-100">{formatDist(saveData.stats.distanceWalkedM)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-zinc-400">Pursuits Evaded</span>
                <span className="font-semibold text-zinc-100">{saveData.stats.pursuitsEvaded}</span>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-zinc-500 mt-4">
            Saves are stored transactionally in browser IndexedDB with checksum verification.
          </div>
        </div>
      </div>
    </div>
  );
};

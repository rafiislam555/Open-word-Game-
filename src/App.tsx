import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectBrowserCapabilities } from './game/capability';
import { DriveUnboundEngine } from './game/runtime/DriveUnboundEngine';
import {
  createNewSaveData,
  deleteSaveSlot,
  getLastPlayedSlotId,
  listSaveSlots,
  loadSettings,
  readSaveSlot,
  saveSettings,
  writeSaveSlot,
} from './game/save/saveManager';
import {
  ControlMode,
  GameScreen,
  GameSettings,
  HudSnapshot,
  MissionResultSummary,
  OwnedVehicleRecord,
  PlayerAppearance,
  SaveSlotData,
  SaveSlotMeta,
  WeatherType,
  WorldLocation,
} from './game/types';
import { GameplayHud } from './ui/hud/GameplayHud';
import { GarageModal } from './ui/screens/GarageModal';
import { MissionsModal } from './ui/screens/MissionsModal';
import { PauseModal } from './ui/screens/PauseModal';
import { ResultsModal } from './ui/screens/ResultsModal';
import { SettingsModal } from './ui/screens/SettingsModal';
import { TitleScreen } from './ui/screens/TitleScreen';
import { WardrobeModal } from './ui/screens/WardrobeModal';
import { WorldMapModal } from './ui/screens/WorldMapModal';

const INITIAL_HUD: HudSnapshot = {
  controlMode: ControlMode.OnFoot,
  playerX: 12,
  playerY: 0,
  playerZ: 16,
  playerYaw: 0.4,
  stamina: 100,
  health: 100,
  cash: 2500,
  xp: 0,
  districtId: 'downtown',
  districtName: 'Downtown Central',
  timeOfDay: 10.5,
  weather: WeatherType.Clear,
  speedKmh: 0,
  rpm: 850,
  gear: 0,
  vehicleName: '',
  vehicleHealth: 100,
  headlightsOn: false,
  leftIndicator: false,
  rightIndicator: false,
  cameraModeName: 'Chase',
  wantedLevel: 0,
  wantedState: 'none',
  wantedSearchProgress: 0,
  activeMission: null,
  waypoint: null,
  interactionPrompt: null,
  toastMessage: null,
  fps: 60,
  pointerLocked: false,
  nearbyVehicleId: null,
};

export default function App() {
  const capability = useMemo(() => detectBrowserCapabilities(), []);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DriveUnboundEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>(() =>
    capability.webgl2Supported ? GameScreen.Title : GameScreen.BootError
  );
  const [previousScreen, setPreviousScreen] = useState<GameScreen>(GameScreen.Title);
  const [settings, setSettings] = useState<GameSettings>(() =>
    loadSettings(capability.recommendedPreset)
  );
  const [saveData, setSaveData] = useState<SaveSlotData>(() => createNewSaveData('autosave'));
  const [saveSlots, setSaveSlots] = useState<SaveSlotMeta[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [missionResult, setMissionResult] = useState<MissionResultSummary | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const screenRef = useRef(screen);
  screenRef.current = screen;

  const refreshSlots = useCallback(async () => {
    const metas = await listSaveSlots();
    setSaveSlots(metas);
  }, []);

  useEffect(() => {
    refreshSlots();
  }, [refreshSlots]);

  // Mount Three.js Game Runtime ONCE inside isolated ref container
  useEffect(() => {
    if (!capability.webgl2Supported || !mountRef.current) return;

    const initialSave = createNewSaveData('autosave');
    let engine: DriveUnboundEngine;
    try {
      engine = new DriveUnboundEngine(mountRef.current, capability, initialSave, settings, {
        onHudUpdate: (snap) => setHud(snap),
        onOpenLocation: (loc: WorldLocation) => {
          if (loc.type === 'garage' || loc.type === 'dealership') {
            setSaveData(engine.getCurrentSaveSnapshot());
            setScreen(GameScreen.Garage);
          } else if (loc.type === 'wardrobe') {
            setSaveData(engine.getCurrentSaveSnapshot());
            setScreen(GameScreen.Wardrobe);
          }
        },
        onMissionComplete: (summary) => {
          setMissionResult(summary);
          setSaveData(engine.getCurrentSaveSnapshot());
          setScreen(GameScreen.Results);
        },
        onPauseRequested: () => {
          if (screenRef.current === GameScreen.Playing) {
            setSaveData(engine.getCurrentSaveSnapshot());
            setScreen(GameScreen.Paused);
          } else if (screenRef.current !== GameScreen.Title) {
            setScreen(GameScreen.Playing);
          }
        },
        onMapRequested: () => {
          if (screenRef.current === GameScreen.Playing) {
            setSaveData(engine.getCurrentSaveSnapshot());
            setScreen(GameScreen.Map);
          } else if (screenRef.current === GameScreen.Map) {
            setScreen(GameScreen.Playing);
          }
        },
        onContextLost: (lost) => setContextLost(lost),
        onSaveUpdated: (s) => setSaveData(s),
      });
    } catch {
      setScreen(GameScreen.BootError);
      return;
    }

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally mount engine once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capability]);

  // Keep engine simulation pause/title state synced with UI screen
  useEffect(() => {
    engineRef.current?.setScreenMode(screen);
  }, [screen]);

  const handleContinueSlot = useCallback(
    async (slotId: string) => {
      engineRef.current?.audio.initOnGesture(settings.audio);
      const { data, corrupted } = await readSaveSlot(slotId);
      const loaded = data && !corrupted ? data : createNewSaveData(slotId);
      setSaveData(loaded);
      engineRef.current?.loadSaveIntoWorld(loaded);
      setScreen(GameScreen.Playing);
      engineRef.current?.showToast(
        corrupted ? 'Corrupted save reset safely' : 'Welcome back to Meridian Bay'
      );
    },
    [settings.audio]
  );

  const handleNewGame = useCallback(
    async (slotId: string) => {
      engineRef.current?.audio.initOnGesture(settings.audio);
      const fresh = createNewSaveData(slotId);
      await writeSaveSlot(fresh);
      setSaveData(fresh);
      engineRef.current?.loadSaveIntoWorld(fresh);
      await refreshSlots();
      setScreen(GameScreen.Playing);
      engineRef.current?.showToast('Approach the Meridian GT-4 and press [E] to drive');
    },
    [settings.audio, refreshSlots]
  );

  const handleDeleteSlot = useCallback(
    async (slotId: string) => {
      await deleteSaveSlot(slotId);
      await refreshSlots();
    },
    [refreshSlots]
  );

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applySettings(next);
  };

  const handleToggleMute = () => {
    handleUpdateSettings({
      ...settings,
      audio: { ...settings.audio, muted: !settings.audio.muted },
    });
  };

  if (screen === GameScreen.BootError) {
    return (
      <div className="fixed inset-0 bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md bg-zinc-900 border border-rose-500/50 rounded-xl p-6 space-y-3 text-center">
          <h1 className="text-lg font-bold text-rose-400">WebGL 2 Required</h1>
          <p className="text-xs text-zinc-300 leading-relaxed">
            DRIVE UNBOUND requires WebGL 2 hardware or software graphics support to render Meridian
            Bay. Please enable hardware acceleration or use a modern desktop browser.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded bg-amber-500 text-zinc-950 font-bold text-xs cursor-pointer"
          >
            Retry Initialization
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-zinc-950">
      {/* Isolated WebGL Canvas Host — React HUD overlays never tear down or re-render this node */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 bg-zinc-950/95 flex items-center justify-center p-6">
          <div className="bg-zinc-900 border border-amber-500/50 rounded-xl p-6 max-w-sm text-center space-y-3">
            <h2 className="text-base font-bold text-amber-400">Graphics Context Interrupted</h2>
            <p className="text-xs text-zinc-300">
              Your browser reset the GPU context. Reload to restore your autosaved session safely.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded bg-amber-500 text-zinc-950 text-xs font-bold cursor-pointer"
            >
              Restore Session
            </button>
          </div>
        </div>
      )}

      {screen === GameScreen.Title && (
        <TitleScreen
          capability={capability}
          slots={saveSlots}
          lastSlotId={getLastPlayedSlotId()}
          onContinue={handleContinueSlot}
          onNewGame={handleNewGame}
          onDeleteSlot={handleDeleteSlot}
          onOpenSettings={() => {
            setPreviousScreen(GameScreen.Title);
            setScreen(GameScreen.Settings);
          }}
        />
      )}

      {screen === GameScreen.Playing && (
        <GameplayHud
          hud={hud}
          settings={settings}
          onToggleMute={handleToggleMute}
          onOpenMap={() => {
            setSaveData(engineRef.current?.getCurrentSaveSnapshot() ?? saveData);
            setScreen(GameScreen.Map);
          }}
          onOpenPause={() => {
            setSaveData(engineRef.current?.getCurrentSaveSnapshot() ?? saveData);
            setScreen(GameScreen.Paused);
          }}
        />
      )}

      {screen === GameScreen.Paused && (
        <PauseModal
          saveData={saveData}
          onResume={() => setScreen(GameScreen.Playing)}
          onNavigate={(target) => {
            setPreviousScreen(GameScreen.Paused);
            setScreen(target);
          }}
          onManualSave={async () => {
            await engineRef.current?.persistSave(true);
            await refreshSlots();
            engineRef.current?.showToast('Progress saved to IndexedDB');
            setScreen(GameScreen.Playing);
          }}
          onReturnTitle={async () => {
            await engineRef.current?.persistSave(true);
            await refreshSlots();
            setScreen(GameScreen.Title);
          }}
        />
      )}

      {screen === GameScreen.Map && (
        <WorldMapModal
          hud={hud}
          saveData={saveData}
          onSetWaypoint={(coords) => engineRef.current?.setWaypoint(coords)}
          onClose={() => setScreen(GameScreen.Playing)}
        />
      )}

      {screen === GameScreen.Garage && (
        <GarageModal
          saveData={saveData}
          capability={capability}
          onUpdateSave={(next) => {
            setSaveData(next);
            engineRef.current?.syncProgressionFromUi(next);
          }}
          onSelectActiveVehicle={(owned: OwnedVehicleRecord) => {
            engineRef.current?.spawnOrCustomizeActiveVehicle(owned);
            setScreen(GameScreen.Playing);
          }}
          onRepairVehicle={(cost) => {
            engineRef.current?.repairActiveVehicle(cost);
            setSaveData(engineRef.current?.getCurrentSaveSnapshot() ?? saveData);
          }}
          onClose={() => setScreen(GameScreen.Playing)}
        />
      )}

      {screen === GameScreen.Wardrobe && (
        <WardrobeModal
          appearance={saveData.appearance}
          capability={capability}
          onSaveAppearance={(app: PlayerAppearance) => {
            engineRef.current?.updateAppearance(app);
            setSaveData((s) => ({ ...s, appearance: app }));
          }}
          onClose={() => setScreen(GameScreen.Playing)}
        />
      )}

      {screen === GameScreen.Missions && (
        <MissionsModal
          hud={hud}
          saveData={saveData}
          onStartMission={(id) => engineRef.current?.startMission(id)}
          onAbandonMission={() => engineRef.current?.abandonMission()}
          onSetWaypoint={(coords) => engineRef.current?.setWaypoint(coords)}
          onClose={() => setScreen(GameScreen.Playing)}
        />
      )}

      {screen === GameScreen.Settings && (
        <SettingsModal
          settings={settings}
          capability={capability}
          timeOfDay={hud.timeOfDay}
          weather={hud.weather}
          inGame={previousScreen !== GameScreen.Title}
          onUpdateSettings={handleUpdateSettings}
          onSetEnvironment={(time, weather) => {
            engineRef.current?.setTimeAndWeather(time, weather);
          }}
          onClose={() =>
            setScreen(previousScreen === GameScreen.Title ? GameScreen.Title : GameScreen.Paused)
          }
        />
      )}

      {screen === GameScreen.Results && missionResult && (
        <ResultsModal
          result={missionResult}
          onRetry={(id) => {
            setMissionResult(null);
            engineRef.current?.startMission(id);
            setScreen(GameScreen.Playing);
          }}
          onContinue={() => {
            setMissionResult(null);
            setScreen(GameScreen.Playing);
          }}
        />
      )}
    </div>
  );
}

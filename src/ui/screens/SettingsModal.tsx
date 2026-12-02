import React from 'react';
import { X } from 'lucide-react';
import {
  CapabilityReport,
  GameSettings,
  QualityPreset,
  WeatherType,
} from '../../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  capability: CapabilityReport;
  timeOfDay: number;
  weather: WeatherType;
  inGame: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onSetEnvironment: (time: number, weather: WeatherType) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  capability,
  timeOfDay,
  weather,
  inGame,
  onUpdateSettings,
  onSetEnvironment,
  onClose,
}) => {
  const applyPreset = (preset: QualityPreset) => {
    const map: Record<QualityPreset, Partial<GameSettings['graphics']>> = {
      [QualityPreset.Low]: { shadows: false, trafficDensity: 0.45, pedestrianDensity: 0.4, viewDistance: 240 },
      [QualityPreset.Medium]: { shadows: !capability.isSoftwareGl, trafficDensity: 0.7, pedestrianDensity: 0.65, viewDistance: 340 },
      [QualityPreset.High]: { shadows: !capability.isSoftwareGl, trafficDensity: 0.9, pedestrianDensity: 0.85, viewDistance: 440 },
      [QualityPreset.Ultra]: { shadows: !capability.isSoftwareGl, trafficDensity: 1.0, pedestrianDensity: 1.0, viewDistance: 520 },
    };
    onUpdateSettings({
      ...settings,
      graphics: { ...settings.graphics, preset, ...map[preset] },
    });
  };

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/92 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-3xl max-h-[88vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Settings &amp; Environment</h2>
            <p className="text-xs text-zinc-400">
              Graphics quality, audio mix, driving assists, and Meridian Bay time/weather
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-6 text-xs">
          {/* Graphics */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Graphics Quality
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {([QualityPreset.Low, QualityPreset.Medium, QualityPreset.High, QualityPreset.Ultra] as const).map(
                (p) => {
                  const disabled = p === QualityPreset.Ultra && capability.isSoftwareGl;
                  return (
                    <button
                      key={p}
                      disabled={disabled}
                      onClick={() => applyPreset(p)}
                      className={`py-2 rounded font-bold uppercase border cursor-pointer ${
                        settings.graphics.preset === p
                          ? 'bg-amber-500 text-zinc-950 border-amber-400'
                          : disabled
                            ? 'bg-zinc-950 text-zinc-600 border-zinc-800 cursor-not-allowed'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      {p}
                    </button>
                  );
                }
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <label className="bg-zinc-950 border border-zinc-800 rounded p-3 flex items-center justify-between">
                <span className="text-zinc-200 font-medium">Dynamic Sun Shadows</span>
                <input
                  type="checkbox"
                  disabled={capability.isSoftwareGl}
                  checked={settings.graphics.shadows}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      graphics: { ...settings.graphics, shadows: e.target.checked },
                    })
                  }
                  className="accent-amber-500"
                />
              </label>

              <label className="bg-zinc-950 border border-zinc-800 rounded p-3 space-y-1">
                <div className="flex justify-between text-zinc-200">
                  <span>View Streaming Radius</span>
                  <span className="tabular-nums text-amber-400">{settings.graphics.viewDistance}m</span>
                </div>
                <input
                  type="range"
                  min={220}
                  max={520}
                  step={20}
                  value={settings.graphics.viewDistance}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      graphics: { ...settings.graphics, viewDistance: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </label>
            </div>
          </section>

          {/* Audio */}
          <section className="space-y-3 border-t border-zinc-800 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Procedural Audio Mix
              </h3>
              <button
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    audio: { ...settings.audio, muted: !settings.audio.muted },
                  })
                }
                className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                  settings.audio.muted
                    ? 'bg-rose-900 text-rose-100'
                    : 'bg-zinc-800 text-zinc-200'
                }`}
              >
                {settings.audio.muted ? 'MUTED' : 'ACTIVE'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ['master', 'Master Volume'],
                  ['engine', 'Vehicle Engine'],
                  ['effects', 'Effects & Collisions'],
                  ['ambience', 'Weather & Ambience'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="bg-zinc-950 border border-zinc-800 rounded p-3 space-y-1">
                  <div className="flex justify-between text-zinc-200">
                    <span>{label}</span>
                    <span className="tabular-nums text-amber-400">
                      {Math.round(settings.audio[k] * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.audio[k]}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        audio: { ...settings.audio, [k]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Controls & Gameplay */}
          <section className="space-y-3 border-t border-zinc-800 pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Controls &amp; HUD
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="bg-zinc-950 border border-zinc-800 rounded p-3 flex items-center justify-between">
                <span className="text-zinc-200 font-medium">Speedometer Units</span>
                <select
                  value={settings.gameplay.speedUnit}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: {
                        ...settings.gameplay,
                        speedUnit: e.target.value as 'kmh' | 'mph',
                      },
                    })
                  }
                  className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-zinc-100"
                >
                  <option value="kmh">KM/H</option>
                  <option value="mph">MPH</option>
                </select>
              </label>

              <label className="bg-zinc-950 border border-zinc-800 rounded p-3 flex items-center justify-between">
                <span className="text-zinc-200 font-medium">Speed-Sensitive Steering Assist</span>
                <input
                  type="checkbox"
                  checked={settings.controls.steeringAssist}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      controls: { ...settings.controls, steeringAssist: e.target.checked },
                    })
                  }
                  className="accent-amber-500"
                />
              </label>

              <label className="bg-zinc-950 border border-zinc-800 rounded p-3 flex items-center justify-between">
                <span className="text-zinc-200 font-medium">Show Minimap</span>
                <input
                  type="checkbox"
                  checked={settings.gameplay.showMinimap}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: { ...settings.gameplay, showMinimap: e.target.checked },
                    })
                  }
                  className="accent-amber-500"
                />
              </label>

              <label className="bg-zinc-950 border border-zinc-800 rounded p-3 space-y-1">
                <div className="flex justify-between text-zinc-200">
                  <span>Camera Sensitivity</span>
                  <span className="tabular-nums text-amber-400">
                    {settings.controls.mouseSensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.2}
                  step={0.1}
                  value={settings.controls.mouseSensitivity}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      controls: {
                        ...settings.controls,
                        mouseSensitivity: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </label>
            </div>
          </section>

          {/* World Time & Weather Controls when in-game */}
          {inGame && (
            <section className="space-y-3 border-t border-zinc-800 pt-4">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Time of Day &amp; Weather
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    ['Dawn', 6.2],
                    ['Midday', 12.0],
                    ['Sunset', 18.2],
                    ['Midnight', 23.0],
                  ] as const
                ).map(([label, hr]) => (
                  <button
                    key={label}
                    onClick={() => onSetEnvironment(hr, weather)}
                    className={`py-2 rounded border font-semibold cursor-pointer ${
                      Math.abs(timeOfDay - hr) < 1.5
                        ? 'bg-sky-500 text-zinc-950 border-sky-400'
                        : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {([WeatherType.Clear, WeatherType.Cloudy, WeatherType.Rain, WeatherType.Fog] as const).map(
                  (w) => (
                    <button
                      key={w}
                      onClick={() => onSetEnvironment(timeOfDay, w)}
                      className={`py-2 rounded border font-semibold capitalize cursor-pointer ${
                        weather === w
                          ? 'bg-amber-500 text-zinc-950 border-amber-400'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                      }`}
                    >
                      {w}
                    </button>
                  )
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Check, Lock, Wrench, X } from 'lucide-react';
import { PLAYER_VEHICLE_LIST, VEHICLE_SPECS, createDefaultCustomization } from '../../data/vehicles';
import { PAINT_SWATCHES } from '../../data/wardrobe';
import {
  CapabilityReport,
  FinishType,
  OwnedVehicleRecord,
  SaveSlotData,
  VehicleCustomization,
  VehicleUpgradeLevels,
} from '../../game/types';
import { createProceduralTextures } from '../../rendering/proceduralTextures';
import { buildVehicleMesh, VehicleRig } from '../../rendering/vehicleMesh';

interface GarageModalProps {
  saveData: SaveSlotData;
  capability: CapabilityReport;
  onUpdateSave: (next: SaveSlotData) => void;
  onSelectActiveVehicle: (owned: OwnedVehicleRecord) => void;
  onRepairVehicle: (cost: number) => void;
  onClose: () => void;
}

const UPGRADE_COST = [0, 600, 1200, 2200];

export const GarageModal: React.FC<GarageModalProps> = ({
  saveData,
  capability,
  onUpdateSave,
  onSelectActiveVehicle,
  onRepairVehicle,
  onClose,
}) => {
  const [selectedSpecId, setSelectedSpecId] = useState<string>(saveData.activeVehicleId);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<VehicleRig | null>(null);

  const spec = VEHICLE_SPECS[selectedSpecId] ?? PLAYER_VEHICLE_LIST[0];
  const ownedRecord = saveData.ownedVehicles.find((v) => v.specId === selectedSpecId) ?? null;
  const activeCustom: VehicleCustomization =
    ownedRecord?.customization ?? createDefaultCustomization(selectedSpecId);

  // Live 3D Vehicle Turntable Preview
  useEffect(() => {
    const mount = previewRef.current;
    if (!mount) return;
    const w = mount.clientWidth || 440;
    const h = mount.clientHeight || 280;
    const isSoft = capability.isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoft, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSoft ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111115);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 100);
    camera.position.set(4.8, 2.3, 5.4);
    camera.lookAt(0, 0.7, 0);

    const key = new THREE.DirectionalLight(0xfffbeb, 2.1);
    key.position.set(5, 8, 5);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0xbae6fd, 0x27272a, 0.7));

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 3.8, 0.14, 36),
      new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.45, roughness: 0.35 })
    );
    floor.position.y = -0.07;
    scene.add(floor);

    const tex = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const rig = buildVehicleMesh(spec, activeCustom, isSoft, tex.contactShadow, tex.headlightGlow);
    rigRef.current = rig;
    scene.add(rig.root);

    let raf = 0;
    let alive = true;
    const animate = () => {
      if (!alive) return;
      rig.root.rotation.y += 0.008;
      rig.updateVisuals({
        steerAngle: 0.18,
        wheelSpin: 0,
        roll: 0,
        pitch: 0,
        headlightsOn: true,
        braking: false,
        reversing: false,
        leftBlink: false,
        rightBlink: false,
        damagedRatio: 0,
      });
      renderer.render(scene, camera);
      if (isSoft) {
        raf = window.setTimeout(() => requestAnimationFrame(animate), 80);
      } else {
        raf = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(raf);
      rig.dispose();
      tex.dispose();
      floor.geometry.dispose();
      (floor.material as THREE.Material).dispose();
      renderer.dispose();
    };
  }, [selectedSpecId, capability.isSoftwareGl]);

  // Sync live paint/finish changes to turntable mesh without rebuilding renderer
  useEffect(() => {
    rigRef.current?.applyCustomization(activeCustom);
  }, [activeCustom]);

  const handleBuyVehicle = () => {
    if (ownedRecord || saveData.cash < spec.price) return;
    const newOwned: OwnedVehicleRecord = {
      specId: spec.id,
      customization: createDefaultCustomization(spec.id),
      health: 100,
    };
    const nextSave: SaveSlotData = {
      ...saveData,
      cash: saveData.cash - spec.price,
      activeVehicleId: spec.id,
      ownedVehicles: [...saveData.ownedVehicles, newOwned],
    };
    onUpdateSave(nextSave);
    onSelectActiveVehicle(newOwned);
  };

  const updateOwnedCustom = (updater: (c: VehicleCustomization) => VehicleCustomization) => {
    if (!ownedRecord) return;
    const nextCust = updater(ownedRecord.customization);
    const updatedOwned: OwnedVehicleRecord = { ...ownedRecord, customization: nextCust };
    const nextList = saveData.ownedVehicles.map((v) =>
      v.specId === selectedSpecId ? updatedOwned : v
    );
    const nextSave: SaveSlotData = { ...saveData, ownedVehicles: nextList };
    onUpdateSave(nextSave);
    if (saveData.activeVehicleId === selectedSpecId) {
      onSelectActiveVehicle(updatedOwned);
    }
  };

  const handleUpgrade = (key: keyof VehicleUpgradeLevels) => {
    if (!ownedRecord) return;
    const currentLv = ownedRecord.customization.upgrades[key];
    if (currentLv >= 3) return;
    const cost = UPGRADE_COST[currentLv + 1];
    if (saveData.cash < cost) return;

    const nextCust: VehicleCustomization = {
      ...ownedRecord.customization,
      upgrades: {
        ...ownedRecord.customization.upgrades,
        [key]: currentLv + 1,
      },
    };
    const updatedOwned: OwnedVehicleRecord = { ...ownedRecord, customization: nextCust };
    const nextSave: SaveSlotData = {
      ...saveData,
      cash: saveData.cash - cost,
      ownedVehicles: saveData.ownedVehicles.map((v) =>
        v.specId === selectedSpecId ? updatedOwned : v
      ),
    };
    onUpdateSave(nextSave);
    if (saveData.activeVehicleId === selectedSpecId) {
      onSelectActiveVehicle(updatedOwned);
    }
  };

  const upgradeBonus = (key: keyof VehicleUpgradeLevels) =>
    (ownedRecord?.customization.upgrades[key] ?? 0) * 6;

  return (
    <div className="fixed inset-0 z-30 bg-zinc-950/92 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-zinc-100">
              Meridian Garage &amp; Auto Gallery
            </h2>
            <p className="text-xs text-zinc-400">
              Purchase vehicles, customize finishes, and tune performance upgrades
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[10px] uppercase text-zinc-400">Available Cash</div>
              <div className="text-sm font-bold text-emerald-400 tabular-nums">
                ${saveData.cash.toLocaleString()}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr_300px] overflow-y-auto">
          {/* Vehicle Roster List */}
          <div className="border-b lg:border-b-0 lg:border-r border-zinc-800 p-3 space-y-1.5 max-h-[68vh] overflow-y-auto">
            {PLAYER_VEHICLE_LIST.map((v) => {
              const isOwned = saveData.ownedVehicles.some((ov) => ov.specId === v.id);
              const isActive = saveData.activeVehicleId === v.id;
              const isSel = selectedSpecId === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setSelectedSpecId(v.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-amber-500/15 border-amber-500/70 text-zinc-100'
                      : 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700 text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{v.name}</span>
                    {isActive ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500 text-zinc-950">
                        ACTIVE
                      </span>
                    ) : isOwned ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <span className="text-[11px] font-semibold text-zinc-400 tabular-nums">
                        ${v.price.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">{v.category}</div>
                </button>
              );
            })}
          </div>

          {/* Center 3D Preview & Specs */}
          <div className="p-4 flex flex-col justify-between gap-4 bg-zinc-950/60">
            <div>
              <div
                ref={previewRef}
                className="w-full h-[270px] rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950"
              />
              <div className="mt-3 flex items-start justify-between gap-4">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">
                    {spec.brand} · {spec.category}
                  </div>
                  <h3 className="text-xl font-black text-zinc-100">{spec.name}</h3>
                  <p className="text-xs text-zinc-400 mt-1">{spec.description}</p>
                </div>
                {ownedRecord ? (
                  <div className="flex items-center gap-2 shrink-0">
                    {ownedRecord.health < 100 && (
                      <button
                        onClick={() => onRepairVehicle(150)}
                        className="px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Wrench className="w-3.5 h-3.5" /> Repair ($150)
                      </button>
                    )}
                    <button
                      onClick={() => onSelectActiveVehicle(ownedRecord)}
                      className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
                    >
                      {saveData.activeVehicleId === spec.id ? 'Spawn in Street' : 'Drive This Vehicle'}
                    </button>
                  </div>
                ) : (
                  <button
                    disabled={saveData.cash < spec.price}
                    onClick={handleBuyVehicle}
                    className={`px-4 py-2 rounded text-xs font-bold shrink-0 flex items-center gap-1.5 cursor-pointer ${
                      saveData.cash >= spec.price
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    {saveData.cash < spec.price && <Lock className="w-3.5 h-3.5" />}
                    Buy ${spec.price.toLocaleString()}
                  </button>
                )}
              </div>
            </div>

            {/* Stat Bars */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800">
              {(
                [
                  ['Top Speed', spec.statRatings.speed + upgradeBonus('engine')],
                  ['Acceleration', spec.statRatings.acceleration + upgradeBonus('engine')],
                  ['Handling', spec.statRatings.handling + upgradeBonus('tires')],
                  ['Braking', 65 + upgradeBonus('brakes')],
                ] as const
              ).map(([label, val]) => (
                <div key={label}>
                  <div className="flex justify-between text-[11px] text-zinc-400 mb-1 tabular-nums">
                    <span>{label}</span>
                    <span className="text-zinc-200 font-semibold">{Math.min(100, val)}</span>
                  </div>
                  <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.min(100, val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Panel: Paint, Finish, Rims & Performance Upgrades */}
          <div className="border-t lg:border-t-0 lg:border-l border-zinc-800 p-4 space-y-4 max-h-[68vh] overflow-y-auto">
            {!ownedRecord ? (
              <div className="text-xs text-zinc-400 py-8 text-center">
                Purchase <strong className="text-zinc-200">{spec.name}</strong> to unlock custom
                paint, finishes, rims, and performance upgrades.
              </div>
            ) : (
              <>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                    Paint Color
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {PAINT_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        onClick={() =>
                          updateOwnedCustom((c) => ({ ...c, paintColor: sw.hex }))
                        }
                        title={sw.name}
                        className={`h-7 rounded border cursor-pointer ${
                          activeCustom.paintColor === sw.hex
                            ? 'border-white ring-2 ring-amber-400'
                            : 'border-zinc-700'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                    Paint Finish
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['metallic', 'gloss', 'matte'] as FinishType[]).map((f) => (
                      <button
                        key={f}
                        onClick={() => updateOwnedCustom((c) => ({ ...c, finish: f }))}
                        className={`py-1.5 rounded text-xs font-semibold capitalize border cursor-pointer ${
                          activeCustom.finish === f
                            ? 'bg-amber-500 text-zinc-950 border-amber-400'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                    Alloy Rims
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['sport', 'classic', 'offroad', 'turbine'] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => updateOwnedCustom((c) => ({ ...c, rimStyle: r }))}
                        className={`py-1.5 rounded text-xs font-semibold capitalize border cursor-pointer ${
                          activeCustom.rimStyle === r
                            ? 'bg-sky-500 text-zinc-950 border-sky-400'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-zinc-800 pt-3 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Performance Tuning
                  </div>
                  {(
                    [
                      ['engine', 'Engine & Turbo'],
                      ['brakes', 'Carbon Brakes'],
                      ['suspension', 'Coilover Suspension'],
                      ['tires', 'Grip Compound Tires'],
                    ] as const
                  ).map(([key, label]) => {
                    const lv = ownedRecord.customization.upgrades[key];
                    const nextCost = lv < 3 ? UPGRADE_COST[lv + 1] : null;
                    const canAfford = nextCost !== null && saveData.cash >= nextCost;
                    return (
                      <div
                        key={key}
                        className="bg-zinc-950 border border-zinc-800 rounded px-3 py-2 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-xs font-semibold text-zinc-200">{label}</div>
                          <div className="text-[10px] text-amber-400 tabular-nums">
                            Stage {lv} / 3
                          </div>
                        </div>
                        {nextCost !== null ? (
                          <button
                            disabled={!canAfford}
                            onClick={() => handleUpgrade(key)}
                            className={`px-2.5 py-1 rounded text-[11px] font-bold tabular-nums cursor-pointer ${
                              canAfford
                                ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                            }`}
                          >
                            ${nextCost}
                          </button>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-400">MAX</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

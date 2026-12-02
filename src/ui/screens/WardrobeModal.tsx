import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { X } from 'lucide-react';
import { CLOTHING_SWATCHES, JACKET_OPTIONS } from '../../data/wardrobe';
import { CapabilityReport, PlayerAppearance } from '../../game/types';
import { buildCharacterMesh, CharacterRig } from '../../rendering/characterMesh';
import { createProceduralTextures } from '../../rendering/proceduralTextures';

interface WardrobeModalProps {
  appearance: PlayerAppearance;
  capability: CapabilityReport;
  onSaveAppearance: (app: PlayerAppearance) => void;
  onClose: () => void;
}

export const WardrobeModal: React.FC<WardrobeModalProps> = ({
  appearance,
  capability,
  onSaveAppearance,
  onClose,
}) => {
  const [draft, setDraft] = useState<PlayerAppearance>(appearance);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<CharacterRig | null>(null);

  useEffect(() => {
    const mount = previewRef.current;
    if (!mount) return;
    const w = mount.clientWidth || 320;
    const h = mount.clientHeight || 360;
    const isSoft = capability.isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoft });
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

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.2, 50);
    camera.position.set(0, 1.35, 3.2);
    camera.lookAt(0, 0.95, 0);

    const key = new THREE.DirectionalLight(0xfffbeb, 1.8);
    key.position.set(3, 5, 4);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0xbae6fd, 0x27272a, 0.7));

    const tex = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const rig = buildCharacterMesh(draft, tex.contactShadow);
    rigRef.current = rig;
    scene.add(rig.root);

    let raf = 0;
    let alive = true;
    let t = 0;
    const animate = () => {
      if (!alive) return;
      t += 0.016;
      rig.root.rotation.y += 0.01;
      rig.updatePose('idle', t, 0);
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
      renderer.dispose();
    };
  }, [capability.isSoftwareGl]);

  useEffect(() => {
    rigRef.current?.applyAppearance(draft);
  }, [draft]);

  return (
    <div className="fixed inset-0 z-30 bg-zinc-950/92 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-4xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Vanguard Threads Wardrobe</h2>
            <p className="text-xs text-zinc-400">Customize your character style and gear</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[320px_1fr]">
          <div className="p-4 bg-zinc-950/60 border-b md:border-b-0 md:border-r border-zinc-800">
            <div
              ref={previewRef}
              className="w-full h-[340px] rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950"
            />
          </div>

          <div className="p-5 space-y-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Outerwear Style
              </div>
              <div className="grid grid-cols-2 gap-2">
                {JACKET_OPTIONS.map((j) => (
                  <button
                    key={j.id}
                    onClick={() => setDraft({ ...draft, jacketId: j.id })}
                    className={`px-3 py-2 rounded text-xs font-semibold border text-left cursor-pointer ${
                      draft.jacketId === j.id
                        ? 'bg-amber-500/20 border-amber-500 text-zinc-100'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    {j.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Jacket Color
              </div>
              <div className="flex flex-wrap gap-2">
                {CLOTHING_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setDraft({ ...draft, jacketColor: hex })}
                    className={`w-7 h-7 rounded border cursor-pointer ${
                      draft.jacketColor === hex
                        ? 'border-white ring-2 ring-amber-400'
                        : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Pants &amp; Sneakers
              </div>
              <div className="flex flex-wrap gap-2">
                {CLOTHING_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => setDraft({ ...draft, pantsColor: hex })}
                    className={`w-7 h-7 rounded border cursor-pointer ${
                      draft.pantsColor === hex
                        ? 'border-white ring-2 ring-sky-400'
                        : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  Headwear
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['none', 'cap', 'beanie', 'visor'] as const).map((h) => (
                    <button
                      key={h}
                      onClick={() => setDraft({ ...draft, hatId: h })}
                      className={`py-1.5 rounded text-xs font-semibold capitalize border cursor-pointer ${
                        draft.hatId === h
                          ? 'bg-purple-500 text-white border-purple-400'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                      }`}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  Eyewear
                </div>
                <button
                  onClick={() => setDraft({ ...draft, glasses: !draft.glasses })}
                  className={`w-full py-2 rounded text-xs font-semibold border cursor-pointer ${
                    draft.glasses
                      ? 'bg-amber-500 text-zinc-950 border-amber-400'
                      : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                  }`}
                >
                  {draft.glasses ? 'Shades Equipped' : 'No Shades'}
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-800 flex justify-end gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  onSaveAppearance(draft);
                  onClose();
                }}
                className="px-5 py-2 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                Save &amp; Equip Outfit
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

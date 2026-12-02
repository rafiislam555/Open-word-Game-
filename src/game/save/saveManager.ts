import { createDefaultCustomization } from '../../data/vehicles';
import { DEFAULT_APPEARANCE } from '../../data/wardrobe';
import {
  GameSettings,
  QualityPreset,
  SaveSlotData,
  SaveSlotMeta,
  WeatherType,
} from '../types';

const DB_NAME = 'drive_unbound_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_SCHEMA_VERSION = 1;
const SETTINGS_KEY = 'drive_unbound_settings_v1';
const LAST_SLOT_KEY = 'drive_unbound_last_slot_v1';

export const SAVE_SLOT_IDS = ['autosave', 'slot_1', 'slot_2', 'slot_3'] as const;

export function createDefaultSettings(recommendedPreset: QualityPreset): GameSettings {
  return {
    graphics: {
      preset: recommendedPreset,
      shadows: recommendedPreset !== QualityPreset.Low,
      trafficDensity: recommendedPreset === QualityPreset.Low ? 0.5 : 0.85,
      pedestrianDensity: recommendedPreset === QualityPreset.Low ? 0.45 : 0.8,
      viewDistance: recommendedPreset === QualityPreset.Low ? 260 : 420,
      timeCycleSpeed: 1.0,
    },
    audio: {
      master: 0.7,
      engine: 0.75,
      effects: 0.8,
      ambience: 0.65,
      ui: 0.75,
      muted: false,
    },
    controls: {
      mouseSensitivity: 1.0,
      invertY: false,
      toggleSprint: false,
      cameraShake: 0.85,
      steeringAssist: true,
    },
    gameplay: {
      speedUnit: 'kmh',
      showMinimap: true,
      showControlHints: true,
      hudScale: 1.0,
    },
  };
}

export function loadSettings(recommendedPreset: QualityPreset): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return createDefaultSettings(recommendedPreset);
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const base = createDefaultSettings(recommendedPreset);
    return {
      graphics: { ...base.graphics, ...parsed.graphics },
      audio: { ...base.audio, ...parsed.audio },
      controls: { ...base.controls, ...parsed.controls },
      gameplay: { ...base.gameplay, ...parsed.gameplay },
    };
  } catch {
    return createDefaultSettings(recommendedPreset);
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function createNewSaveData(slotId: string, label = 'Meridian Journey'): SaveSlotData {
  const base: Omit<SaveSlotData, 'checksum'> = {
    slotId,
    version: SAVE_SCHEMA_VERSION,
    label,
    savedAt: Date.now(),
    playerPos: [12, 0.1, 16],
    playerYaw: 0.4,
    cash: 2500,
    xp: 0,
    activeVehicleId: 'meridian_sedan',
    ownedVehicles: [
      {
        specId: 'meridian_sedan',
        customization: createDefaultCustomization('meridian_sedan'),
        health: 100,
      },
    ],
    appearance: { ...DEFAULT_APPEARANCE },
    completedMissions: [],
    collectedIds: [],
    discoveredDistricts: ['downtown'],
    timeOfDay: 10.5, // Crisp late-morning sunlight on start
    weather: WeatherType.Clear,
    stats: {
      playtimeSec: 0,
      distanceDrivenM: 0,
      distanceWalkedM: 0,
      missionsCompleted: 0,
      collectiblesFound: 0,
      pursuitsEvaded: 0,
    },
  };
  return { ...base, checksum: computeChecksum(base) };
}

function computeChecksum(data: Omit<SaveSlotData, 'checksum'>): string {
  const str = JSON.stringify({
    v: data.version,
    cash: data.cash,
    xp: data.xp,
    av: data.activeVehicleId,
    ov: data.ownedVehicles.length,
    cm: data.completedMissions,
    ci: data.collectedIds,
  });
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slotId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeSaveSlot(data: SaveSlotData): Promise<boolean> {
  const { checksum: _old, ...rest } = data;
  const payload: SaveSlotData = {
    ...rest,
    savedAt: Date.now(),
    checksum: computeChecksum(rest),
  };

  try {
    localStorage.setItem(LAST_SLOT_KEY, payload.slotId);
  } catch {
    // ignore
  }

  const db = await openDb();
  if (!db) {
    try {
      localStorage.setItem(`du_fallback_${payload.slotId}`, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function readSaveSlot(slotId: string): Promise<{ data: SaveSlotData | null; corrupted: boolean }> {
  const db = await openDb();
  let raw: SaveSlotData | null = null;

  if (db) {
    raw = await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(slotId);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as SaveSlotData) ?? null);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
  } else {
    try {
      const s = localStorage.getItem(`du_fallback_${slotId}`);
      raw = s ? (JSON.parse(s) as SaveSlotData) : null;
    } catch {
      return { data: null, corrupted: true };
    }
  }

  if (!raw) return { data: null, corrupted: false };

  const { checksum, ...rest } = raw;
  if (!checksum || computeChecksum(rest) !== checksum) {
    return { data: null, corrupted: true };
  }
  return { data: raw, corrupted: false };
}

export async function listSaveSlots(): Promise<SaveSlotMeta[]> {
  const metas: SaveSlotMeta[] = [];
  for (const slotId of SAVE_SLOT_IDS) {
    const { data, corrupted } = await readSaveSlot(slotId);
    if (corrupted) {
      metas.push({
        slotId,
        label: 'Corrupted Save',
        savedAt: 0,
        cash: 0,
        missionsCompleted: 0,
        playtimeSec: 0,
        corrupted: true,
      });
    } else if (data) {
      metas.push({
        slotId,
        label: data.label,
        savedAt: data.savedAt,
        cash: data.cash,
        missionsCompleted: data.completedMissions.length,
        playtimeSec: data.stats.playtimeSec,
      });
    }
  }
  return metas;
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.removeItem(`du_fallback_${slotId}`);
    } catch {
      // ignore
    }
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slotId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function getLastPlayedSlotId(): string {
  try {
    return localStorage.getItem(LAST_SLOT_KEY) || 'autosave';
  } catch {
    return 'autosave';
  }
}

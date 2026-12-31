import type { SaveData, SettingsState, VehicleId } from './types';
import { VEHICLE_ORDER, VEHICLE_SPECS } from './vehicles';

const STORAGE_KEY = 'easy_car_parking_3d_save_v1';

export const DEFAULT_SETTINGS: SettingsState = {
  transmission: 'auto',
  controlStyle: 'buttons',
  lighting: 'daylight',
  cameraSensitivity: 1.0,
  volume: 0.7,
  muted: false,
  showOnScreenControls: true,
};

export function createDefaultSave(): SaveData {
  const customizations = {} as SaveData['customizations'];
  for (const id of VEHICLE_ORDER) {
    customizations[id] = {
      paintColor: VEHICLE_SPECS[id].defaultColor,
      wheelStyle: 'standard',
      upgrades: { engine: 0, brakes: 0, handling: 0 },
    };
  }
  return {
    coins: 500,
    selectedVehicle: 'hatchback',
    unlockedVehicles: ['hatchback'],
    customizations,
    levelProgress: {},
    highestUnlockedLevel: 1,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const defaults = createDefaultSave();
    const unlocked = Array.isArray(parsed.unlockedVehicles)
      ? parsed.unlockedVehicles.filter((id): id is VehicleId => id in VEHICLE_SPECS)
      : defaults.unlockedVehicles;
    if (!unlocked.includes('hatchback')) unlocked.unshift('hatchback');

    const selected: VehicleId =
      parsed.selectedVehicle && unlocked.includes(parsed.selectedVehicle)
        ? parsed.selectedVehicle
        : 'hatchback';

    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : defaults.coins,
      selectedVehicle: selected,
      unlockedVehicles: unlocked,
      customizations: { ...defaults.customizations, ...(parsed.customizations ?? {}) },
      levelProgress: parsed.levelProgress ?? {},
      highestUnlockedLevel: Math.max(1, Math.min(56, Number(parsed.highestUnlockedLevel) || 1)),
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetSaveData(): SaveData {
  const fresh = createDefaultSave();
  persistSaveData(fresh);
  return fresh;
}

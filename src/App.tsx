/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ParkingGameEngine } from './game/engine';
import { ALL_LEVELS, getLevelById } from './game/levels';
import { loadSaveData, persistSaveData, resetSaveData } from './game/storage';
import { UPGRADE_COSTS, VEHICLE_SPECS } from './game/vehicles';
import type {
  AppScreen,
  GameMode,
  HudSnapshot,
  SaveData,
  ScoringResult,
  SettingsState,
  VehicleId,
  VehicleUpgradeLevels,
  WheelStyleId,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { GarageScreen } from './components/GarageScreen';
import { LevelSelectScreen } from './components/LevelSelectScreen';
import { SettingsModal } from './components/SettingsModal';
import { GameplayHUD } from './components/GameplayHUD';
import { PauseModal } from './components/PauseModal';
import { ResultsModal } from './components/ResultsModal';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  gearLabel: 'D',
  rpm: 0.12,
  timeRemaining: 70,
  elapsedTime: 0,
  collisions: 0,
  damage: 0,
  distanceToZone: 16,
  alignmentScore: 0,
  parkingProgress: 0,
  parkingState: 'far',
  cameraMode: 'chase',
  braking: false,
  reversing: false,
  handbraking: false,
  steerAngle: 0,
  levelId: 1,
  levelTitle: 'First Forward Bay',
  hintText: 'Drive straight ahead and stop inside the illuminated bay.',
  carX: 0,
  carZ: -4,
  carHeading: 0,
  zoneX: 0,
  zoneZ: 12,
  zoneHeading: 0,
  collisionFlash: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ParkingGameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<AppScreen>('title');
  const [previousScreen, setPreviousScreen] = useState<AppScreen>('title');
  const [gameMode, setGameMode] = useState<GameMode>('career');
  const [currentLevelId, setCurrentLevelId] = useState<number>(1);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [result, setResult] = useState<ScoringResult | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Refs so callbacks inside mounted WebGL engine always read fresh values
  const screenRef = useRef<AppScreen>(screen);
  const saveRef = useRef<SaveData>(save);
  const levelIdRef = useRef<number>(currentLevelId);
  const modeRef = useRef<GameMode>(gameMode);

  useEffect(() => {
    screenRef.current = screen;
    const bodyState =
      screen === 'playing'
        ? 'playing'
        : screen === 'paused'
          ? 'paused'
          : screen === 'results'
            ? 'gameover'
            : 'title';
    document.body.dataset.state = bodyState;
    engineRef.current?.setScreen(screen);
  }, [screen]);

  useEffect(() => {
    saveRef.current = save;
    persistSaveData(save);
    engineRef.current?.updateSettings(save.settings);
  }, [save]);

  useEffect(() => {
    levelIdRef.current = currentLevelId;
  }, [currentLevelId]);

  useEffect(() => {
    modeRef.current = gameMode;
  }, [gameMode]);

  const startLevel = (levelId: number, mode: GameMode) => {
    engineRef.current?.unlockAudio();
    engineRef.current?.playClickSound();
    const lv = getLevelById(levelId);
    setCurrentLevelId(levelId);
    setGameMode(mode);
    setResult(null);
    engineRef.current?.loadLevel(lv, mode, false);
    const activeCustom = saveRef.current.customizations[saveRef.current.selectedVehicle];
    engineRef.current?.setVehicle(
      saveRef.current.selectedVehicle,
      activeCustom.paintColor,
      activeCustom.wheelStyle,
      activeCustom.upgrades,
    );
    (document.activeElement as HTMLElement | null)?.blur?.();
    setScreen('playing');
  };

  // Mount isolated Three.js renderer ONCE
  useEffect(() => {
    if (!mountRef.current) return;
    const initialSave = saveRef.current;

    const engine = new ParkingGameEngine(mountRef.current, initialSave.settings, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onMissionComplete: (res) => {
        setResult(res);
        setScreen('results');
        const lvId = levelIdRef.current;
        if (lvId > 0) {
          setSave((prev) => {
            const prevProg = prev.levelProgress[lvId];
            const bestStars = Math.max(prevProg?.stars ?? 0, res.stars);
            const bestTime =
              res.passed && (prevProg?.bestTime == null || res.timeTaken < prevProg.bestTime)
                ? res.timeTaken
                : (prevProg?.bestTime ?? null);
            const bestAccuracy = Math.max(prevProg?.bestAccuracy ?? 0, res.accuracy);
            return {
              ...prev,
              coins: prev.coins + res.coinsEarned,
              highestUnlockedLevel: res.passed
                ? Math.max(prev.highestUnlockedLevel, Math.min(ALL_LEVELS.length, lvId + 1))
                : prev.highestUnlockedLevel,
              levelProgress: {
                ...prev.levelProgress,
                [lvId]: { stars: bestStars, bestTime, bestAccuracy },
              },
            };
          });
        }
      },
      onScreenShortcut: (action) => {
        if (action === 'start') {
          startLevel(Math.min(saveRef.current.highestUnlockedLevel, ALL_LEVELS.length), 'career');
        } else if (action === 'pause') {
          setScreen((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
        } else if (action === 'restart') {
          engine.restartMission();
          setResult(null);
          setScreen('playing');
        } else if (action === 'mute') {
          setSave((prev) => ({
            ...prev,
            settings: { ...prev.settings, muted: !prev.settings.muted },
          }));
        }
      },
      onContextLost: (lost) => setContextLost(lost),
    });

    engineRef.current = engine;
    const activeCustom = initialSave.customizations[initialSave.selectedVehicle];
    engine.setVehicle(
      initialSave.selectedVehicle,
      activeCustom.paintColor,
      activeCustom.wheelStyle,
      activeCustom.upgrades,
    );

    // Support ?autostart=1 for instant jump into gameplay
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.loadLevel(getLevelById(1), 'career', false);
      setScreen('playing');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleOpenSettings = () => {
    engineRef.current?.playClickSound();
    setPreviousScreen(screen);
    setScreen('settings');
  };

  const handleSelectVehicle = (id: VehicleId) => {
    engineRef.current?.playClickSound();
    const custom = save.customizations[id];
    engineRef.current?.setVehicle(id, custom.paintColor, custom.wheelStyle, custom.upgrades);
    setSave((prev) => ({ ...prev, selectedVehicle: id }));
  };

  const handleUnlockVehicle = (id: VehicleId) => {
    const price = VEHICLE_SPECS[id].price;
    if (save.coins < price || save.unlockedVehicles.includes(id)) return;
    engineRef.current?.playClickSound();
    const custom = save.customizations[id];
    engineRef.current?.setVehicle(id, custom.paintColor, custom.wheelStyle, custom.upgrades);
    setSave((prev) => ({
      ...prev,
      coins: prev.coins - price,
      unlockedVehicles: [...prev.unlockedVehicles, id],
      selectedVehicle: id,
    }));
  };

  const handleChangePaint = (id: VehicleId, hex: string) => {
    const custom = save.customizations[id];
    engineRef.current?.setVehicle(id, hex, custom.wheelStyle, custom.upgrades);
    setSave((prev) => ({
      ...prev,
      customizations: {
        ...prev.customizations,
        [id]: { ...prev.customizations[id], paintColor: hex },
      },
    }));
  };

  const handleChangeWheels = (id: VehicleId, wheelStyle: WheelStyleId) => {
    engineRef.current?.playClickSound();
    const custom = save.customizations[id];
    engineRef.current?.setVehicle(id, custom.paintColor, wheelStyle, custom.upgrades);
    setSave((prev) => ({
      ...prev,
      customizations: {
        ...prev.customizations,
        [id]: { ...prev.customizations[id], wheelStyle },
      },
    }));
  };

  const handleUpgrade = (id: VehicleId, stat: keyof VehicleUpgradeLevels) => {
    const current = save.customizations[id].upgrades[stat];
    if (current >= 3) return;
    const cost = UPGRADE_COSTS[current + 1];
    if (save.coins < cost) return;
    engineRef.current?.playClickSound();
    const nextUpgrades = { ...save.customizations[id].upgrades, [stat]: current + 1 };
    const custom = save.customizations[id];
    engineRef.current?.setVehicle(id, custom.paintColor, custom.wheelStyle, nextUpgrades);
    setSave((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      customizations: {
        ...prev.customizations,
        [id]: { ...prev.customizations[id], upgrades: nextUpgrades },
      },
    }));
  };

  const handleSettingsChange = (next: SettingsState) => {
    setSave((prev) => ({ ...prev, settings: next }));
  };

  const handleResetProgress = () => {
    const fresh = resetSaveData();
    setSave(fresh);
    const c = fresh.customizations[fresh.selectedVehicle];
    engineRef.current?.setVehicle(fresh.selectedVehicle, c.paintColor, c.wheelStyle, c.upgrades);
  };

  const activeLevel = getLevelById(currentLevelId);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0e14]">
      {/* Isolated Full-Bleed WebGL Canvas Container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6 text-center">
          <div className="hud-panel rounded-xl p-6 max-w-sm">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Lost</h2>
            <p className="text-xs text-slate-300 mt-2">
              Restoring the 3D viewport automatically. Reload if it stays paused.
            </p>
          </div>
        </div>
      )}

      {screen === 'title' && (
        <TitleScreen
          coins={save.coins}
          selectedVehicleName={VEHICLE_SPECS[save.selectedVehicle].name}
          highestLevel={save.highestUnlockedLevel}
          onPlay={() => startLevel(Math.min(save.highestUnlockedLevel, ALL_LEVELS.length), 'career')}
          onGarage={() => {
            engineRef.current?.playClickSound();
            setScreen('garage');
          }}
          onLevels={() => {
            engineRef.current?.playClickSound();
            setScreen('levels');
          }}
          onSettings={handleOpenSettings}
          onExit={() => {
            engineRef.current?.playClickSound();
            setScreen('exit');
          }}
        />
      )}

      {screen === 'garage' && (
        <GarageScreen
          coins={save.coins}
          selectedVehicle={save.selectedVehicle}
          unlockedVehicles={save.unlockedVehicles}
          customizations={save.customizations}
          onSelectVehicle={handleSelectVehicle}
          onUnlockVehicle={handleUnlockVehicle}
          onChangePaint={handleChangePaint}
          onChangeWheels={handleChangeWheels}
          onUpgrade={handleUpgrade}
          onBack={() => {
            const c = save.customizations[save.selectedVehicle];
            engineRef.current?.setVehicle(save.selectedVehicle, c.paintColor, c.wheelStyle, c.upgrades);
            setScreen('title');
          }}
          onDrive={() => startLevel(Math.min(save.highestUnlockedLevel, ALL_LEVELS.length), 'career')}
        />
      )}

      {screen === 'levels' && (
        <LevelSelectScreen
          levelProgress={save.levelProgress}
          highestUnlockedLevel={save.highestUnlockedLevel}
          selectedMode={gameMode}
          onSelectMode={setGameMode}
          onStartLevel={startLevel}
          onBack={() => setScreen('title')}
        />
      )}

      {screen === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onChange={handleSettingsChange}
          onResetProgress={handleResetProgress}
          onClose={() => setScreen(previousScreen)}
        />
      )}

      {screen === 'exit' && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Session paused"
        >
          <div className="hud-panel w-full max-w-sm rounded-xl p-6 text-center flex flex-col gap-4">
            <h2 className="font-display text-2xl font-bold text-white">Progress Saved</h2>
            <p className="text-sm text-slate-300">
              All coins, unlocked vehicles, and star ratings are saved in your browser. You can
              safely close this tab or jump back in anytime.
            </p>
            <button
              type="button"
              onClick={() => setScreen('title')}
              className="rounded-lg bg-amber-500 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Return to Menu
            </button>
          </div>
        </div>
      )}

      {screen === 'playing' && (
        <GameplayHUD
          hud={hud}
          isFreeDrive={gameMode === 'freedrive'}
          muted={save.settings.muted}
          transmission={save.settings.transmission}
          controlStyle={save.settings.controlStyle}
          showOnScreenControls={save.settings.showOnScreenControls}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleMute={() =>
            setSave((prev) => ({
              ...prev,
              settings: { ...prev.settings, muted: !prev.settings.muted },
            }))
          }
          onRestart={() => {
            engineRef.current?.restartMission();
            setResult(null);
          }}
          onPause={() => setScreen('paused')}
          onToggleReverse={() => engineRef.current?.toggleReverseGear()}
          onShiftGear={(d) => engineRef.current?.shiftGear(d)}
          onControlChange={(partial) => engineRef.current?.setDriveControls(partial)}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          levelTitle={activeLevel.title}
          onResume={() => setScreen('playing')}
          onRestart={() => {
            engineRef.current?.restartMission();
            setResult(null);
            setScreen('playing');
          }}
          onLevels={() => setScreen('levels')}
          onSettings={handleOpenSettings}
          onMainMenu={() => setScreen('title')}
        />
      )}

      {screen === 'results' && result && (
        <ResultsModal
          result={result}
          levelTitle={activeLevel.title}
          hasNextLevel={currentLevelId > 0 && currentLevelId < ALL_LEVELS.length}
          onNextLevel={() => startLevel(currentLevelId + 1, gameMode)}
          onRetry={() => {
            engineRef.current?.restartMission();
            setResult(null);
            setScreen('playing');
          }}
          onLevels={() => setScreen('levels')}
        />
      )}
    </div>
  );
}

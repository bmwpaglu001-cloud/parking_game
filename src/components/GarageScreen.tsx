import React, { useState } from 'react';
import { ArrowLeft, Check, Coins, Lock, Play, Wrench, Palette, CircleDot } from 'lucide-react';
import type {
  VehicleCustomization,
  VehicleId,
  VehicleUpgradeLevels,
  WheelStyleId,
} from '../game/types';
import {
  PAINT_SWATCHES,
  UPGRADE_COSTS,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  WHEEL_STYLES,
} from '../game/vehicles';

interface GarageScreenProps {
  coins: number;
  selectedVehicle: VehicleId;
  unlockedVehicles: VehicleId[];
  customizations: Record<VehicleId, VehicleCustomization>;
  onSelectVehicle: (id: VehicleId) => void;
  onUnlockVehicle: (id: VehicleId) => void;
  onChangePaint: (id: VehicleId, hex: string) => void;
  onChangeWheels: (id: VehicleId, style: WheelStyleId) => void;
  onUpgrade: (id: VehicleId, stat: keyof VehicleUpgradeLevels) => void;
  onBack: () => void;
  onDrive: () => void;
}

type GarageTab = 'paint' | 'wheels' | 'upgrades';

export const GarageScreen: React.FC<GarageScreenProps> = ({
  coins,
  selectedVehicle,
  unlockedVehicles,
  customizations,
  onSelectVehicle,
  onUnlockVehicle,
  onChangePaint,
  onChangeWheels,
  onUpgrade,
  onBack,
  onDrive,
}) => {
  const [tab, setTab] = useState<GarageTab>('paint');
  const [previewId, setPreviewId] = useState<VehicleId>(selectedVehicle);

  const spec = VEHICLE_SPECS[previewId];
  const isUnlocked = unlockedVehicles.includes(previewId);
  const custom = customizations[previewId];

  const handleCarClick = (id: VehicleId) => {
    setPreviewId(id);
    if (unlockedVehicles.includes(id)) {
      onSelectVehicle(id);
    } else {
      // Trigger live preview of paint/rims without purchasing yet
      onChangePaint(id, customizations[id].paintColor);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-6">
      {/* Top Bar */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="hud-panel flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>
          <div className="hud-panel rounded-lg px-4 py-2">
            <h1 className="font-display text-lg font-bold text-white leading-tight">
              {spec.name}
            </h1>
            <p className="text-xs text-slate-400">
              {spec.category} · Drag 3D view to rotate
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="hud-panel flex items-center gap-2 rounded-lg px-3.5 py-2.5">
            <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="font-display text-base font-bold tabular-nums text-white">
              {coins.toLocaleString()}
            </span>
          </div>
          {isUnlocked ? (
            <button
              type="button"
              onClick={onDrive}
              className="flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="h-4 w-4 fill-slate-950" aria-hidden="true" />
              Drive
            </button>
          ) : (
            <button
              type="button"
              disabled={coins < spec.price}
              onClick={() => onUnlockVehicle(previewId)}
              className="flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 font-display text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Unlock · {spec.price}
            </button>
          )}
        </div>
      </div>

      {/* Bottom Consolidated Garage Dock (keeps center 3D car completely unobstructed) */}
      <div className="pointer-events-auto mx-auto w-full max-w-[940px] hud-panel rounded-xl p-4 flex flex-col gap-3.5">
        {/* Vehicle Selector Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {VEHICLE_ORDER.map((id) => {
            const v = VEHICLE_SPECS[id];
            const unlocked = unlockedVehicles.includes(id);
            const active = previewId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleCarClick(id)}
                className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2 text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <div className="flex flex-col">
                  <span className="font-display text-sm font-semibold leading-tight">
                    {v.name}
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {unlocked ? v.category : `${v.price} coins`}
                  </span>
                </div>
                {unlocked && selectedVehicle === id && (
                  <Check className="h-4 w-4 text-amber-400 shrink-0" aria-label="Selected" />
                )}
                {!unlocked && <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-label="Locked" />}
              </button>
            );
          })}
        </div>

        {/* Customization Tabs + Compact Vehicle Stats Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-t border-white/10 pt-3">
          {/* Segmented Tabs */}
          <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1 shrink-0" role="tablist">
            {(
              [
                { id: 'paint', label: 'Paint', icon: Palette },
                { id: 'wheels', label: 'Wheels', icon: CircleDot },
                { id: 'upgrades', label: 'Upgrades', icon: Wrench },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {/* Active Tab Controls */}
          <div className="flex-1 flex items-center gap-2 overflow-x-auto">
            {tab === 'paint' &&
              PAINT_SWATCHES.map((swatch) => {
                const active = custom.paintColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    aria-label={`Paint ${swatch.name}`}
                    onClick={() => onChangePaint(previewId, swatch.hex)}
                    className={`h-8 w-8 rounded-full border-2 shrink-0 transition-transform cursor-pointer ${
                      active ? 'border-amber-400 scale-110' : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}

            {tab === 'wheels' &&
              WHEEL_STYLES.map((ws) => {
                const active = custom.wheelStyle === ws.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    onClick={() => onChangeWheels(previewId, ws.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                    }`}
                  >
                    {ws.name}
                  </button>
                );
              })}

            {tab === 'upgrades' &&
              (['engine', 'brakes', 'handling'] as const).map((stat) => {
                const lvl = custom.upgrades[stat];
                const maxed = lvl >= 3;
                const cost = maxed ? 0 : UPGRADE_COSTS[lvl + 1];
                const label = stat === 'engine' ? 'Engine' : stat === 'brakes' ? 'Brakes' : 'Handling';
                return (
                  <button
                    key={stat}
                    type="button"
                    disabled={!isUnlocked || maxed || coins < cost}
                    onClick={() => onUpgrade(previewId, stat)}
                    className="flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-amber-400/60 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{label}</span>
                    <span className="font-mono text-amber-400 tabular-nums">
                      Lv.{lvl}/3
                    </span>
                    {!maxed && (
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {cost}c
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          {/* Mini Stat Bars */}
          <div className="hidden lg:flex items-center gap-4 border-l border-white/10 pl-4 shrink-0">
            {(
              [
                ['SPD', spec.stats.speed + custom.upgrades.engine * 4],
                ['HND', spec.stats.handling + custom.upgrades.handling * 4],
                ['BRK', spec.stats.braking + custom.upgrades.brakes * 4],
              ] as const
            ).map(([k, val]) => (
              <div key={k} className="w-16 flex flex-col gap-1">
                <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                  <span>{k}</span>
                  <span className="tabular-nums text-slate-200">{Math.min(100, val)}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{ width: `${Math.min(100, val)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

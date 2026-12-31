import React, { useRef } from 'react';
import {
  Camera,
  Volume2,
  VolumeX,
  RotateCcw,
  Pause,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react';
import type { ControlStyle, HudSnapshot, TransmissionMode } from '../game/types';

interface GameplayHUDProps {
  hud: HudSnapshot;
  isFreeDrive: boolean;
  muted: boolean;
  transmission: TransmissionMode;
  controlStyle: ControlStyle;
  showOnScreenControls: boolean;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onPause: () => void;
  onToggleReverse: () => void;
  onShiftGear: (delta: 1 | -1) => void;
  onControlChange: (partial: {
    throttle?: number;
    brake?: number;
    steer?: number;
    handbrake?: boolean;
  }) => void;
}

const CAMERA_LABELS = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  bumper: 'Bumper',
  topdown: 'Top-Down',
} as const;

export const GameplayHUD: React.FC<GameplayHUDProps> = ({
  hud,
  isFreeDrive,
  muted,
  transmission,
  controlStyle,
  showOnScreenControls,
  onCycleCamera,
  onToggleMute,
  onRestart,
  onPause,
  onToggleReverse,
  onShiftGear,
  onControlChange,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const wheelDragging = useRef(false);

  const handleWheelPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelRef.current) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const dx = e.clientX - cx;
    const normalized = Math.max(-1, Math.min(1, -dx / (rect.width * 0.45)));
    onControlChange({ steer: normalized });
  };

  const formatTime = (secs: number) => {
    const s = Math.max(0, Math.floor(secs));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem.toString().padStart(2, '0')}`;
  };

  // SVG speedometer arc math
  const rpmPct = Math.max(0, Math.min(1, hud.rpm));
  const arcTotal = 180;
  const arcOffset = arcTotal * (1 - rpmPct);

  // Relative direction arrow to parking bay
  const dx = hud.zoneX - hud.carX;
  const dz = hud.zoneZ - hud.carZ;
  const targetWorldAngle = Math.atan2(dx, dz);
  const relAngleDeg = ((hud.carHeading - targetWorldAngle) * 180) / Math.PI;

  const statusText =
    hud.parkingState === 'hold'
      ? 'Hold Position...'
      : hud.parkingState === 'wrong_dir'
        ? 'Turn Around'
        : hud.parkingState === 'aligning'
          ? `Stop to Park (${hud.alignmentScore}%)`
          : hud.parkingState === 'parked'
            ? 'Parked!'
            : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3.5 md:p-5">
      {/* Brief red peripheral edge flash on collision */}
      {hud.collisionFlash > 0.04 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{
            boxShadow: `inset 0 0 90px rgba(239, 68, 68, ${Math.min(0.65, hud.collisionFlash * 0.6)})`,
          }}
        />
      )}

      {/* TOP BAR: Compact Left Mission Cluster + Right Utility Icon Buttons */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Mission, Timer, Hits & Distance */}
        <div className="hud-panel rounded-lg px-3.5 py-2.5 flex flex-col gap-1 min-w-[200px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display text-xs font-bold tracking-wide text-amber-400">
              {isFreeDrive ? 'FREE DRIVE' : `LEVEL ${hud.levelId}`}
            </span>
            {!isFreeDrive && (
              <span
                className={`font-display text-base font-bold tabular-nums leading-none ${
                  hud.timeRemaining < 12 ? 'text-red-400' : 'text-white'
                }`}
                aria-label="Time remaining"
              >
                {formatTime(hud.timeRemaining)}
              </span>
            )}
          </div>
          <span className="text-xs font-semibold text-slate-200 truncate max-w-[210px]">
            {hud.levelTitle}
          </span>
          <div className="flex items-center gap-3 pt-0.5 text-[11px] font-medium text-slate-400 tabular-nums border-t border-white/10 mt-0.5">
            <span className={hud.collisions > 0 ? 'text-red-400 font-semibold' : 'text-slate-300'}>
              Hits: {hud.collisions}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-300 flex items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block text-amber-400 font-bold"
                style={{ transform: `rotate(${relAngleDeg}deg)` }}
              >
                ▲
              </span>
              {hud.distanceToZone.toFixed(1)}m
            </span>
          </div>
        </div>

        {/* Center Top: Subtle Parking Lock-in / Alignment Bar (only when near bay) */}
        {!isFreeDrive && statusText && (
          <div className="hud-panel rounded-lg px-4 py-2 flex flex-col items-center gap-1.5">
            <div className="flex items-center gap-1.5">
              {hud.parkingState === 'wrong_dir' && (
                <AlertTriangle className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              )}
              <span
                className={`font-display text-sm font-bold tracking-wide ${
                  hud.parkingState === 'hold' || hud.parkingState === 'parked'
                    ? 'text-emerald-400'
                    : hud.parkingState === 'wrong_dir'
                      ? 'text-red-400'
                      : 'text-cyan-300'
                }`}
              >
                {statusText}
              </span>
            </div>
            {hud.parkingState === 'hold' && (
              <div className="h-1.5 w-32 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-75"
                  style={{ width: `${Math.round(hud.parkingProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Top-Right: Compact Utility Icon Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label={`Switch camera (${CAMERA_LABELS[hud.cameraMode]})`}
            className="hud-panel flex items-center gap-1.5 rounded-lg px-2.5 h-10 text-xs font-display font-semibold text-slate-100 hover:border-amber-400/60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="hud-panel flex items-center justify-center rounded-lg h-10 w-10 text-slate-100 hover:border-amber-400/60 cursor-pointer"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-red-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-slate-200" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            aria-label="Restart level"
            className="hud-panel flex items-center justify-center rounded-lg h-10 w-10 text-slate-100 hover:border-amber-400/60 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 text-slate-200" aria-hidden="true" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="hud-panel flex items-center justify-center rounded-lg h-10 w-10 text-slate-100 hover:border-amber-400/60 cursor-pointer"
          >
            <Pause className="h-4 w-4 text-slate-200" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* BOTTOM BAR: Left Steering Controls · Right Speedometer, Gear & Pedals */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Steering Controls */}
        <div className="pointer-events-auto flex items-end gap-2">
          {showOnScreenControls &&
            (controlStyle === 'wheel' ? (
              <div
                ref={wheelRef}
                role="slider"
                aria-label="Steering wheel"
                aria-valuemin={-100}
                aria-valuemax={100}
                aria-valuenow={Math.round(hud.steerAngle * 100)}
                onPointerDown={(e) => {
                  wheelDragging.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleWheelPointer(e);
                }}
                onPointerMove={(e) => {
                  if (wheelDragging.current) handleWheelPointer(e);
                }}
                onPointerUp={() => {
                  wheelDragging.current = false;
                  onControlChange({ steer: 0 });
                }}
                onPointerCancel={() => {
                  wheelDragging.current = false;
                  onControlChange({ steer: 0 });
                }}
                className="hud-panel relative h-28 w-28 md:h-32 md:w-32 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing"
              >
                <svg
                  viewBox="0 0 120 120"
                  className="w-24 h-24 md:w-28 md:h-28 transition-transform duration-75"
                  style={{ transform: `rotate(${-hud.steerAngle * 145}deg)` }}
                >
                  <circle cx="60" cy="60" r="46" stroke="#e2e8f0" strokeWidth="10" fill="none" />
                  <rect x="55" y="10" width="10" height="10" rx="2" fill="#f59e0b" />
                  <line x1="18" y1="62" x2="102" y2="62" stroke="#94a3b8" strokeWidth="8" />
                  <line x1="60" y1="62" x2="60" y2="102" stroke="#94a3b8" strokeWidth="8" />
                  <circle cx="60" cy="60" r="14" fill="#1e293b" stroke="#cbd5e1" strokeWidth="3" />
                </svg>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer left"
                  onPointerDown={() => onControlChange({ steer: 1 })}
                  onPointerUp={() => onControlChange({ steer: 0 })}
                  onPointerLeave={() => onControlChange({ steer: 0 })}
                  onPointerCancel={() => onControlChange({ steer: 0 })}
                  className="hud-panel flex h-14 w-14 md:h-16 md:w-16 items-center justify-center rounded-xl text-slate-100 active:bg-amber-500 active:text-slate-950 cursor-pointer"
                >
                  <ChevronLeft className="h-8 w-8" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Steer right"
                  onPointerDown={() => onControlChange({ steer: -1 })}
                  onPointerUp={() => onControlChange({ steer: 0 })}
                  onPointerLeave={() => onControlChange({ steer: 0 })}
                  onPointerCancel={() => onControlChange({ steer: 0 })}
                  className="hud-panel flex h-14 w-14 md:h-16 md:w-16 items-center justify-center rounded-xl text-slate-100 active:bg-amber-500 active:text-slate-950 cursor-pointer"
                >
                  <ChevronRight className="h-8 w-8" aria-hidden="true" />
                </button>
              </div>
            ))}
        </div>

        {/* Bottom-Right: Speedometer + Gear Selector + Pedals */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          {showOnScreenControls && (
            <div className="flex items-end gap-1.5">
              {/* Handbrake */}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Handbrake"
                onPointerDown={() => onControlChange({ handbrake: true })}
                onPointerUp={() => onControlChange({ handbrake: false })}
                onPointerLeave={() => onControlChange({ handbrake: false })}
                onPointerCancel={() => onControlChange({ handbrake: false })}
                className={`hud-panel flex h-12 w-12 items-center justify-center rounded-lg font-display text-xs font-bold cursor-pointer ${
                  hud.handbraking
                    ? 'bg-red-500 text-white border-red-400'
                    : 'text-red-300 hover:border-red-400/50'
                }`}
              >
                P
              </button>

              {/* Brake pedal */}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Brake pedal"
                onPointerDown={() => onControlChange({ brake: 1 })}
                onPointerUp={() => onControlChange({ brake: 0 })}
                onPointerLeave={() => onControlChange({ brake: 0 })}
                onPointerCancel={() => onControlChange({ brake: 0 })}
                className={`hud-panel flex h-14 w-12 flex-col items-center justify-center rounded-lg font-display text-[11px] font-bold cursor-pointer ${
                  hud.braking
                    ? 'bg-red-600/90 text-white border-red-400'
                    : 'text-slate-200 hover:border-red-400/50'
                }`}
              >
                BRK
              </button>

              {/* Accelerator / Gas pedal */}
              <button
                type="button"
                tabIndex={-1}
                aria-label="Gas pedal"
                onPointerDown={() => onControlChange({ throttle: 1 })}
                onPointerUp={() => onControlChange({ throttle: 0 })}
                onPointerLeave={() => onControlChange({ throttle: 0 })}
                onPointerCancel={() => onControlChange({ throttle: 0 })}
                className="hud-panel flex h-[74px] w-14 flex-col items-center justify-center rounded-lg font-display text-xs font-bold text-emerald-300 hover:border-emerald-400/60 active:bg-emerald-500 active:text-slate-950 cursor-pointer"
              >
                GAS
              </button>
            </div>
          )}

          {/* Speedometer & Gear Cluster */}
          <div className="hud-panel rounded-xl px-3.5 py-2.5 flex items-center gap-3">
            {/* Gear Toggle (Auto D/R or Manual +/-) */}
            <div className="flex flex-col items-center gap-1">
              {transmission === 'manual' && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Shift gear up"
                  onClick={() => onShiftGear(1)}
                  className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                >
                  +
                </button>
              )}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleReverse();
                }}
                aria-label={`Gear ${hud.gearLabel} — click to toggle reverse`}
                className={`flex h-9 w-9 items-center justify-center rounded-lg font-display text-lg font-bold border cursor-pointer ${
                  hud.gearLabel === 'R'
                    ? 'border-red-400 bg-red-500/25 text-red-300'
                    : 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                }`}
              >
                {hud.gearLabel}
              </button>
              {transmission === 'manual' && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Shift gear down"
                  onClick={() => onShiftGear(-1)}
                  className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                >
                  −
                </button>
              )}
            </div>

            {/* Digital Speedometer with subtle RPM arc */}
            <div className="relative flex flex-col items-center w-20">
              <svg viewBox="0 0 100 58" className="w-20 h-11 overflow-visible" aria-hidden="true">
                <path
                  d="M 10 52 A 40 40 0 0 1 90 52"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <path
                  d="M 10 52 A 40 40 0 0 1 90 52"
                  fill="none"
                  stroke={rpmPct > 0.85 ? '#ef4444' : '#f59e0b'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={arcTotal}
                  strokeDashoffset={arcOffset}
                />
              </svg>
              <span
                className="font-display text-2xl font-bold leading-none text-white tabular-nums -mt-5"
                data-testid="speedometer-value"
              >
                {hud.speedKmh}
              </span>
              <span className="text-[9px] font-semibold tracking-wider text-slate-400 mt-0.5">
                KM/H
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

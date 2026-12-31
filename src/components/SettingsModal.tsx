import React from 'react';
import { Volume2, VolumeX, RotateCcw, X } from 'lucide-react';
import type { ControlStyle, LightingPreset, SettingsState, TransmissionMode } from '../game/types';

interface SettingsModalProps {
  settings: SettingsState;
  onChange: (next: SettingsState) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onResetProgress,
  onClose,
}) => {
  const set = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="hud-panel w-full max-w-lg rounded-xl p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-xl font-bold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Transmission */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white">Transmission</p>
            <p className="text-xs text-slate-400">Manual uses Q / E keys to shift gears</p>
          </div>
          <div className="flex rounded-lg bg-black/40 p-1">
            {(['auto', 'manual'] as TransmissionMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => set('transmission', mode)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  settings.transmission === mode
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode === 'auto' ? 'Automatic' : 'Manual'}
              </button>
            ))}
          </div>
        </div>

        {/* On-Screen Steering Style */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white">Steering Control</p>
            <p className="text-xs text-slate-400">Choose touch/mouse steering layout</p>
          </div>
          <div className="flex rounded-lg bg-black/40 p-1">
            {(['buttons', 'wheel'] as ControlStyle[]).map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => set('controlStyle', style)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                  settings.controlStyle === style
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {style === 'buttons' ? 'Buttons' : 'Wheel'}
              </button>
            ))}
          </div>
        </div>

        {/* Show On-Screen Controls */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-white">On-Screen Pedals & Steering</p>
            <p className="text-xs text-slate-400">Display interactive touch controls on HUD</p>
          </div>
          <button
            type="button"
            onClick={() => set('showOnScreenControls', !settings.showOnScreenControls)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              settings.showOnScreenControls
                ? 'bg-amber-500 text-slate-950'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            {settings.showOnScreenControls ? 'Shown' : 'Hidden'}
          </button>
        </div>

        {/* Time of Day / Lighting */}
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-white">Outdoor Lighting</p>
          <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-black/40 p-1">
            {(
              [
                { id: 'daylight', label: 'Daylight' },
                { id: 'dusk', label: 'Dusk' },
                { id: 'night', label: 'Night' },
                { id: 'garage', label: 'Garage' },
              ] as { id: LightingPreset; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => set('lighting', opt.id)}
                className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                  settings.lighting === opt.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Volume & Mute */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="volume-slider" className="text-sm font-semibold text-white">
              Master Audio
            </label>
            <button
              type="button"
              onClick={() => set('muted', !settings.muted)}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
            >
              {settings.muted ? (
                <>
                  <VolumeX className="h-4 w-4 text-red-400" aria-hidden="true" /> Muted
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-amber-400" aria-hidden="true" /> {Math.round(settings.volume * 100)}%
                </>
              )}
            </button>
          </div>
          <input
            id="volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => set('volume', Number(e.target.value))}
            className="sim-slider"
          />
        </div>

        {/* Camera Responsiveness */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label htmlFor="cam-slider" className="text-sm font-semibold text-white">
              Camera Follow Speed
            </label>
            <span className="text-xs font-mono text-slate-300 tabular-nums">
              {settings.cameraSensitivity.toFixed(1)}x
            </span>
          </div>
          <input
            id="cam-slider"
            type="range"
            min={0.5}
            max={1.6}
            step={0.1}
            value={settings.cameraSensitivity}
            onChange={(e) => set('cameraSensitivity', Number(e.target.value))}
            className="sim-slider"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onResetProgress}
            className="flex items-center gap-1.5 rounded-md border border-red-500/30 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/15 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Save
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-5 py-2 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

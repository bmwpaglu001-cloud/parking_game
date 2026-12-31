import React from 'react';
import { Play, RotateCcw, Map, Settings, Home } from 'lucide-react';

interface PauseModalProps {
  levelTitle: string;
  onResume: () => void;
  onRestart: () => void;
  onLevels: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  levelTitle,
  onResume,
  onRestart,
  onLevels,
  onSettings,
  onMainMenu,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Game paused"
    >
      <div className="hud-panel w-full max-w-sm rounded-xl p-6 flex flex-col gap-4">
        <div className="text-center border-b border-white/10 pb-3">
          <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
          <p className="text-xs text-slate-400 mt-0.5">{levelTitle}</p>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-slate-950" aria-hidden="true" />
            Resume
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-100 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Restart Level
          </button>

          <button
            type="button"
            onClick={onLevels}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-100 hover:bg-white/10 cursor-pointer"
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            Level Selection
          </button>

          <button
            type="button"
            onClick={onSettings}
            className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-100 hover:bg-white/10 cursor-pointer"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Settings
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-slate-400 hover:text-white cursor-pointer"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

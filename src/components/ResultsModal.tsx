import React from 'react';
import { Star, RotateCcw, ArrowRight, Coins, Map } from 'lucide-react';
import type { ScoringResult } from '../game/types';

interface ResultsModalProps {
  result: ScoringResult;
  levelTitle: string;
  hasNextLevel: boolean;
  onNextLevel: () => void;
  onRetry: () => void;
  onLevels: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({
  result,
  levelTitle,
  hasNextLevel,
  onNextLevel,
  onRetry,
  onLevels,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={result.passed ? 'Mission completed' : 'Time expired'}
    >
      <div className="hud-panel w-full max-w-md rounded-xl p-6 flex flex-col gap-5">
        <div className="text-center flex flex-col items-center gap-2">
          <h2
            className={`font-display text-2xl font-bold ${
              result.passed ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {result.passed ? 'Parking Complete' : 'Time Expired'}
          </h2>
          <p className="text-xs text-slate-400">{levelTitle}</p>

          {/* 1-3 Stars */}
          <div className="flex items-center justify-center gap-2 py-2" aria-label={`${result.stars} out of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`h-10 w-10 ${
                  n <= result.stars
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-700'
                }`}
                aria-hidden="true"
              />
            ))}
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-3 gap-2.5 text-center border-y border-white/10 py-4">
          <div>
            <p className="text-[11px] font-medium text-slate-400">Time</p>
            <p className="font-display text-lg font-bold text-white tabular-nums">
              {result.timeTaken.toFixed(1)}s
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">Collisions</p>
            <p
              className={`font-display text-lg font-bold tabular-nums ${
                result.collisions === 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {result.collisions}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">Accuracy</p>
            <p className="font-display text-lg font-bold text-white tabular-nums">
              {result.accuracy}%
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">Alignment</p>
            <p className="font-display text-base font-semibold text-slate-200 tabular-nums">
              {result.alignment}%
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">Smoothness</p>
            <p className="font-display text-base font-semibold text-slate-200 tabular-nums">
              {result.smoothness}%
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-slate-400">Coins</p>
            <p className="font-display text-base font-bold text-amber-400 tabular-nums inline-flex items-center gap-1 justify-center">
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              +{result.coinsEarned}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          {result.passed && hasNextLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Next Level
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRetry}
              className="flex items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retry Level
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
            <button
              type="button"
              onClick={onLevels}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <Map className="h-4 w-4" aria-hidden="true" />
              Levels
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

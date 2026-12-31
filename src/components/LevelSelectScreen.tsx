import React, { useState } from 'react';
import { ArrowLeft, Compass, Lock, Star, Timer, Trophy, Zap } from 'lucide-react';
import type { GameMode, LevelProgress } from '../game/types';
import { ALL_LEVELS, TIER_META } from '../game/levels';

interface LevelSelectScreenProps {
  levelProgress: Record<number, LevelProgress>;
  highestUnlockedLevel: number;
  selectedMode: GameMode;
  onSelectMode: (mode: GameMode) => void;
  onStartLevel: (levelId: number, mode: GameMode) => void;
  onBack: () => void;
}

export const LevelSelectScreen: React.FC<LevelSelectScreenProps> = ({
  levelProgress,
  highestUnlockedLevel,
  selectedMode,
  onSelectMode,
  onStartLevel,
  onBack,
}) => {
  const [activeTier, setActiveTier] = useState<number>(1);
  const totalStars = Object.values(levelProgress).reduce((sum, p) => sum + (p?.stars ?? 0), 0);

  const visibleLevels =
    selectedMode === 'advanced'
      ? ALL_LEVELS.filter((l) => l.tier === 7)
      : selectedMode === 'timechallenge'
        ? ALL_LEVELS.filter((l) => l.tier >= 2 && l.tier <= 7 && l.id % 2 === 0)
        : ALL_LEVELS.filter((l) => l.tier === activeTier);

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-[#0b0e14]/92 p-4 md:p-8 overflow-hidden">
      {/* Header */}
      <div className="mx-auto w-full max-w-6xl flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="hud-panel flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>
          <div>
            <h1 className="font-display text-2xl font-bold text-white leading-tight">
              Missions & Game Modes
            </h1>
            <p className="text-xs text-slate-400">
              56 progressive parking challenges across 7 environments
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-sm font-semibold text-amber-400 tabular-nums">
          <Star className="h-4 w-4 fill-amber-400" aria-hidden="true" />
          <span>{totalStars} / {ALL_LEVELS.length * 3} Stars</span>
        </div>
      </div>

      {/* Mode Selector Tabs */}
      <div className="mx-auto w-full max-w-6xl flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-white/5 p-1">
          {(
            [
              { id: 'career', label: 'Career Mode', icon: Trophy },
              { id: 'freedrive', label: 'Free Drive', icon: Compass },
              { id: 'timechallenge', label: 'Time Challenge', icon: Timer },
              { id: 'advanced', label: 'Advanced Parking', icon: Zap },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectMode(id)}
              className={`flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedMode === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {selectedMode === 'career' && (
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {TIER_META.map((t) => (
              <button
                key={t.tier}
                type="button"
                onClick={() => setActiveTier(t.tier)}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeTier === t.tier
                    ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                }`}
              >
                {t.tier}. {t.name.replace(' Parking', '')}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="mx-auto w-full max-w-6xl flex-1 overflow-y-auto pr-1">
        {selectedMode === 'freedrive' ? (
          <div className="hud-panel rounded-xl p-8 max-w-2xl flex flex-col gap-4">
            <h2 className="font-display text-2xl font-bold text-white">
              City Plaza Free Drive
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Drive freely with no timer and no mission limit. Test acceleration, handbrake turns,
              cockpit steering, parallel bays, and reverse maneuvers with your customized vehicle.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onStartLevel(0, 'freedrive')}
                className="rounded-lg bg-amber-500 px-6 py-3 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Enter Free Drive
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-6">
            {visibleLevels.map((lv) => {
              const prog = levelProgress[lv.id];
              const stars = prog?.stars ?? 0;
              // Allow playing all career levels within tier 1 + unlocked progression, and all in time/advanced challenge modes
              const locked =
                selectedMode === 'career' && lv.id > Math.max(highestUnlockedLevel, 8);
              return (
                <button
                  key={lv.id}
                  type="button"
                  disabled={locked}
                  onClick={() => onStartLevel(lv.id, selectedMode)}
                  className={`hud-panel rounded-xl p-4 text-left flex flex-col justify-between gap-3 transition-colors ${
                    locked
                      ? 'opacity-45 cursor-not-allowed'
                      : 'hover:border-amber-400/70 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-display text-xs font-semibold text-amber-400 tabular-nums">
                        Level {lv.id}
                      </span>
                      <h3 className="font-display text-base font-bold text-white leading-snug mt-0.5">
                        {lv.title}
                      </h3>
                    </div>
                    {locked ? (
                      <Lock className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <div className="flex items-center gap-0.5 shrink-0" aria-label={`${stars} of 3 stars`}>
                        {[1, 2, 3].map((n) => (
                          <Star
                            key={n}
                            className={`h-3.5 w-3.5 ${
                              n <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {lv.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-white/10 pt-2 tabular-nums">
                    <span>{lv.tierName}</span>
                    <span>
                      {prog?.bestTime ? `${prog.bestTime.toFixed(1)}s` : `${lv.timeLimit}s limit`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

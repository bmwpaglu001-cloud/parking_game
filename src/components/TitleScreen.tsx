import React from 'react';
import { Play, CarFront, Map, Settings, LogOut, Coins } from 'lucide-react';

interface TitleScreenProps {
  coins: number;
  selectedVehicleName: string;
  highestLevel: number;
  onPlay: () => void;
  onGarage: () => void;
  onLevels: () => void;
  onSettings: () => void;
  onExit: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  coins,
  selectedVehicleName,
  highestLevel,
  onPlay,
  onGarage,
  onLevels,
  onSettings,
  onExit,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Top gradient scrim so typography has strong WCAG contrast over daylight or night sky */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-44 -z-10"
        style={{
          background: 'linear-gradient(to bottom, rgba(8,12,18,0.72), rgba(8,12,18,0))',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-44 -z-10"
        style={{
          background: 'linear-gradient(to top, rgba(8,12,18,0.82), rgba(8,12,18,0))',
        }}
      />

      {/* Top Row: Bespoke inline SVG Title Lockup + quiet coin readout */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          {/* Custom inline SVG emblem lockup */}
          <svg
            width="360"
            height="68"
            viewBox="0 0 360 68"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="Easy Car Parking 3D"
            className="max-w-[78vw] h-auto"
          >
            {/* Geometric parking bay badge */}
            <rect x="2" y="6" width="52" height="52" rx="10" fill="#f59e0b" />
            <rect x="7" y="11" width="42" height="42" rx="7" stroke="#0b0e14" strokeWidth="2.5" />
            <path
              d="M20 44V20H32.5C37.2 20 40 22.8 40 27.2C40 31.6 37.2 34.4 32.5 34.4H26V44H20ZM26 29.4H31.8C33.4 29.4 34.2 28.6 34.2 27.2C34.2 25.8 33.4 25 31.8 25H26V29.4Z"
              fill="#0b0e14"
            />
            <text
              x="68"
              y="33"
              fill="#f8fafc"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="26"
              letterSpacing="1.5"
            >
              EASY CAR
            </text>
            <text
              x="68"
              y="56"
              fill="#f59e0b"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="22"
              letterSpacing="2"
            >
              PARKING 3D
            </text>
          </svg>
          <p className="pl-[68px] text-xs font-medium text-slate-300 text-shadow-hud">
            {selectedVehicleName} · Level {highestLevel} Unlocked · 56 Missions
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 hud-panel rounded-lg px-3.5 py-2">
          <Coins className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span className="font-display text-base font-bold tabular-nums text-white">
            {coins.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Bottom Zone: Primary Play CTA + clean horizontal menu strip keeping center 3D car 100% open */}
      <div className="flex flex-col items-center gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlay}
            className="flex items-center gap-2.5 rounded-lg bg-amber-500 px-8 py-3.5 font-display text-base font-bold tracking-wider text-slate-950 shadow-lg transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-slate-950" aria-hidden="true" />
            Play
          </button>

          <button
            type="button"
            onClick={onGarage}
            className="hud-panel flex items-center gap-2 rounded-lg px-5 py-3.5 font-display text-sm font-semibold tracking-wide text-slate-100 transition-colors hover:border-amber-400/60 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CarFront className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Garage
          </button>

          <button
            type="button"
            onClick={onLevels}
            className="hud-panel flex items-center gap-2 rounded-lg px-5 py-3.5 font-display text-sm font-semibold tracking-wide text-slate-100 transition-colors hover:border-amber-400/60 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Map className="h-4 w-4 text-amber-400" aria-hidden="true" />
            Levels
          </button>

          <button
            type="button"
            onClick={onSettings}
            className="hud-panel flex items-center gap-2 rounded-lg px-5 py-3.5 font-display text-sm font-semibold tracking-wide text-slate-100 transition-colors hover:border-amber-400/60 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-4 w-4 text-slate-300" aria-hidden="true" />
            Settings
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="Exit game"
            className="hud-panel flex items-center gap-2 rounded-lg px-4 py-3.5 font-display text-sm font-semibold tracking-wide text-slate-300 transition-colors hover:border-red-400/60 hover:text-red-200 focus-visible:outline-2 focus-visible:outline-red-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Exit
          </button>
        </div>

        <p className="text-center text-xs font-medium tracking-wide text-slate-300 text-shadow-hud">
          WASD / Arrows Drive · G Reverse · Space Handbrake · C Camera · R Restart · P Pause
        </p>
      </div>
    </div>
  );
};

import { Power } from 'lucide-react';
import { formatPhaseLabel } from '../state/jarvisStateMachine';
import type { ReactorPhase, SystemActivity } from '../types/jarvis';

interface TopHudProps {
  phase: ReactorPhase;
  activity: SystemActivity;
  onTogglePower: () => void;
}

export function TopHud({ phase, activity, onTogglePower }: TopHudProps) {
  const isPowered = phase === 'online' || phase === 'initializing';
  const label = formatPhaseLabel(phase, activity);

  const stateColor =
    phase === 'error' || activity === 'disconnected'
      ? 'text-[#f88383]'
      : activity === 'thinking'
      ? 'text-[#f5b342]'
      : activity === 'researching'
      ? 'text-[#4eead2]'
      : phase === 'online'
      ? 'text-[#6bdcff]'
      : 'text-[#9cb1c7]';

  return (
    <header className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between gap-6 px-5 sm:px-7 py-4 pointer-events-none">
      <div className="flex items-baseline gap-3.5 pointer-events-auto">
        <h1 className="jarvis-display text-lg sm:text-xl font-semibold tracking-[0.06em] text-[#eef4fa] whitespace-nowrap shrink-0">
          JARVIS 2.0
        </h1>
        <span aria-hidden="true" className="text-white/20">
          /
        </span>
        <span
          className={`text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 ${stateColor}`}
          data-testid="reactor-phase-label"
        >
          {label}
        </span>
      </div>

      <button
        type="button"
        onClick={onTogglePower}
        disabled={phase === 'shutting_down'}
        aria-label={isPowered ? 'Power Off Reactor' : 'Power On Reactor'}
        className={`pointer-events-auto inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff] cursor-pointer disabled:opacity-50 ${
          isPowered
            ? 'bg-[#0c1622]/90 text-[#dce8f4] border-[rgba(56,210,255,0.42)] hover:bg-[#132234]'
            : 'bg-[#38d2ff] text-[#061018] border-[#38d2ff] hover:bg-[#61dcff]'
        }`}
      >
        <Power className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          {phase === 'online' || phase === 'initializing'
            ? 'Power Off'
            : phase === 'shutting_down'
            ? 'Powering Down'
            : 'Power On'}
        </span>
      </button>
    </header>
  );
}

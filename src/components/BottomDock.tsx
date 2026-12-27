import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CAMERA_PRESETS, QUALITY_SPECS } from '../state/jarvisStateMachine';
import type { CameraPreset, QualityPreset } from '../types/jarvis';

interface BottomDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  activeCamera: CameraPreset;
  onSelectCamera: (preset: CameraPreset) => void;
  quality: QualityPreset;
  onSelectQuality: (preset: QualityPreset) => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  micActive: boolean;
  onToggleMic: () => void;
  effectsEnabled: boolean;
  onToggleEffects: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onResetCamera: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  suggestedQuality?: QualityPreset | null;
}

const CAMERA_ORDER: CameraPreset[] = ['overview', 'core', 'console', 'elevation', 'orbit'];
const QUALITY_ORDER: QualityPreset[] = ['ultra', 'high', 'balanced', 'performance', 'mobile'];

export function BottomDock({
  collapsed,
  onToggleCollapsed,
  activeCamera,
  onSelectCamera,
  quality,
  onSelectQuality,
  audioEnabled,
  onToggleAudio,
  micActive,
  onToggleMic,
  effectsEnabled,
  onToggleEffects,
  drawerOpen,
  onToggleDrawer,
  onResetCamera,
  isFullscreen,
  onToggleFullscreen,
  suggestedQuality,
}: BottomDockProps) {
  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[95vw]">
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
        className="inline-flex items-center gap-1.5 px-3 py-1 mb-1.5 rounded-full border border-[rgba(142,184,220,0.2)] bg-[rgba(8,14,22,0.9)] text-[11px] font-medium text-[#b5c7d9] hover:text-white hover:border-[rgba(56,210,255,0.4)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff]"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {!collapsed && (
        <nav
          aria-label="Facility Controls"
          className="w-full overflow-x-auto rounded-xl border border-[rgba(142,184,220,0.18)] bg-[rgba(8,14,22,0.92)] px-2.5 py-2"
        >
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-max">
            {/* Camera presets */}
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white/[0.04]" role="group" aria-label="Camera views">
              {CAMERA_ORDER.map((preset) => {
                const active = activeCamera === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onSelectCamera(preset)}
                    aria-pressed={active}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff] ${
                      active
                        ? 'bg-[#38d2ff]/20 text-[#86e4ff]'
                        : 'text-[#9db1c5] hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    {CAMERA_PRESETS[preset].label}
                  </button>
                );
              })}
            </div>

            <div className="w-px h-5 bg-white/12 shrink-0" aria-hidden="true" />

            {/* Command Console trigger */}
            <button
              type="button"
              onClick={onToggleDrawer}
              aria-expanded={drawerOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff] ${
                drawerOpen
                  ? 'bg-[#38d2ff] text-[#051018]'
                  : 'bg-white/[0.06] text-[#dce8f4] hover:bg-white/[0.12]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Command</span>
            </button>

            <div className="w-px h-5 bg-white/12 shrink-0" aria-hidden="true" />

            {/* Audio toggle */}
            <button
              type="button"
              onClick={onToggleAudio}
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? 'Mute Audio' : 'Enable Audio'}
              title={audioEnabled ? 'Mute Audio' : 'Enable Audio'}
              className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff] ${
                audioEnabled
                  ? 'text-[#7fdfff] hover:bg-white/[0.08]'
                  : 'text-[#8195a8] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Mic reactive toggle */}
            <button
              type="button"
              onClick={onToggleMic}
              aria-pressed={micActive}
              aria-label={micActive ? 'Stop Microphone Reactivity' : 'Enable Microphone Reactivity'}
              title={micActive ? 'Stop Microphone Reactivity' : 'React to Microphone'}
              className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff] ${
                micActive
                  ? 'bg-[#38d2ff]/20 text-[#7fdfff]'
                  : 'text-[#8195a8] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              {micActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>

            {/* Environment effects toggle */}
            <button
              type="button"
              onClick={onToggleEffects}
              aria-pressed={effectsEnabled}
              aria-label={effectsEnabled ? 'Disable Environment Effects' : 'Enable Environment Effects'}
              title={effectsEnabled ? 'Environment Effects On' : 'Environment Effects Off'}
              className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff] ${
                effectsEnabled
                  ? 'text-[#f5b342] hover:bg-white/[0.08]'
                  : 'text-[#8195a8] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {/* Quality select */}
            <label className="sr-only" htmlFor="jarvis-quality-select">
              Rendering quality
            </label>
            <select
              id="jarvis-quality-select"
              value={quality}
              onChange={(e) => onSelectQuality(e.target.value as QualityPreset)}
              className="h-7 rounded-md bg-white/[0.06] border border-white/10 px-2 text-xs text-[#dce8f4] focus:outline-none focus:ring-2 focus:ring-[#38d2ff] cursor-pointer"
            >
              {QUALITY_ORDER.map((q) => (
                <option key={q} value={q} className="bg-[#0b131e] text-[#eef4fa]">
                  {QUALITY_SPECS[q].label}
                </option>
              ))}
            </select>

            {suggestedQuality && suggestedQuality !== quality && (
              <button
                type="button"
                onClick={() => onSelectQuality(suggestedQuality)}
                className="px-2 py-1 text-[11px] font-medium rounded-md bg-[#f5a64a]/20 text-[#f7c172] hover:bg-[#f5a64a]/30 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Switch to {QUALITY_SPECS[suggestedQuality].label}
              </button>
            )}

            {/* Reset view */}
            <button
              type="button"
              onClick={onResetCamera}
              aria-label="Reset Camera View"
              title="Reset Camera View (R)"
              className="p-1.5 rounded-md text-[#9db1c5] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff]"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
              className="p-1.5 rounded-md text-[#9db1c5] hover:text-white hover:bg-white/[0.08] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38d2ff]"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

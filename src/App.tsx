import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { CommandDrawer } from './components/CommandDrawer';
import { InspectionBadge } from './components/InspectionBadge';
import { TopHud } from './components/TopHud';
import { ViewportCanvas } from './components/ViewportCanvas';
import { JarvisAudioEngine } from './engine/audio/audioEngine';
import type { JarvisEngine } from './engine/scene/JarvisEngine';
import {
  fetchJarvisHealth,
  sendJarvisPrompt,
  synthesizeJarvisSpeech,
} from './services/jarvisApi';
import { detectInitialQualityPreset } from './state/jarvisStateMachine';
import type {
  CameraPreset,
  ChatMessage,
  InspectionInfo,
  QualityPreset,
  ReactorPhase,
  SystemActivity,
} from './types/jarvis';

function formatTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const autostartOnline = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const initialQuality = useMemo(() => {
    if (typeof window === 'undefined') return 'high';
    return detectInitialQualityPreset(
      window.innerWidth,
      navigator.hardwareConcurrency || 4,
    );
  }, []);

  const audioEngine = useMemo(() => new JarvisAudioEngine(), []);
  const engineRef = useRef<JarvisEngine | null>(null);
  const requestAbortRef = useRef<AbortController | null>(null);

  const [phase, setPhase] = useState<ReactorPhase>(autostartOnline ? 'online' : 'standby');
  const [activity, setActivity] = useState<SystemActivity>('idle');
  const [activeCamera, setActiveCamera] = useState<CameraPreset>('overview');
  const [quality, setQuality] = useState<QualityPreset>(initialQuality);
  const [suggestedQuality, setSuggestedQuality] = useState<QualityPreset | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [micActive, setMicActive] = useState(false);
  const [effectsEnabled, setEffectsEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [inspected, setInspected] = useState<InspectionInfo | null>(null);

  // Real Gemini intelligence state
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [researchMode, setResearchMode] = useState(false);
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Sync speaking state back from Web Audio API engine
  useEffect(() => {
    audioEngine.setOnSpeakingChange((speaking) => {
      setActivity((prev) => {
        if (speaking) {
          engineRef.current?.setActivity('speaking');
          return 'speaking';
        }
        if (prev === 'speaking') {
          engineRef.current?.setActivity('idle');
          return 'idle';
        }
        return prev;
      });
    });

    return () => {
      requestAbortRef.current?.abort();
      audioEngine.dispose();
    };
  }, [audioEngine]);

  // Check real backend capability status once on mount
  useEffect(() => {
    fetchJarvisHealth()
      .then((res) => {
        setApiConfigured(res.configured);
      })
      .catch(() => {
        setApiConfigured(false);
        setErrorBanner('Unable to reach the JARVIS backend server.');
        setActivity('disconnected');
        engineRef.current?.setActivity('disconnected');
      });
  }, []);

  // Track body data-state attribute for accessibility / automated inspection
  useEffect(() => {
    document.body.dataset.state = `${phase}:${activity}`;
  }, [phase, activity]);

  // Sync fullscreen state
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleEngineReady = useCallback((engine: JarvisEngine) => {
    engineRef.current = engine;
  }, []);

  const handleTogglePower = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (phase === 'online' || phase === 'initializing') {
      engine.powerOff();
    } else {
      engine.powerOn();
    }
  }, [phase]);

  const handleSelectCamera = useCallback(
    (preset: CameraPreset) => {
      setActiveCamera(preset);
      setInspected(null);
      audioEngine.playUiChime(580);
      engineRef.current?.transitionToCameraPreset(preset);
    },
    [audioEngine],
  );

  const handleSelectQuality = useCallback(
    (preset: QualityPreset) => {
      setQuality(preset);
      setSuggestedQuality(null);
      audioEngine.playUiChime(640);
      engineRef.current?.setQuality(preset);
    },
    [audioEngine],
  );

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      audioEngine.setEnabled(next);
      if (next) audioEngine.unlock();
      return next;
    });
  }, [audioEngine]);

  const handleToggleMic = useCallback(async () => {
    setErrorBanner(null);
    try {
      const active = await audioEngine.toggleMicrophone();
      setMicActive(active);
      if (active) {
        audioEngine.playUiChime(740);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to access microphone.');
      setMicActive(false);
    }
  }, [audioEngine]);

  const handleToggleEffects = useCallback(() => {
    setEffectsEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setEffectsEnabled(next);
      return next;
    });
  }, []);

  const handleResetCamera = useCallback(() => {
    setActiveCamera('overview');
    setInspected(null);
    audioEngine.playUiChime(520);
    engineRef.current?.resetCamera();
  }, [audioEngine]);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked inside embedded frames
    }
  }, []);

  const handleSubmitPrompt = useCallback(
    async (prompt: string) => {
      audioEngine.unlock();
      setErrorBanner(null);

      // Wake core automatically if in standby when user submits a command
      if (engineRef.current && engineRef.current.getPhase() === 'standby') {
        engineRef.current.powerOn();
      }

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: prompt,
        timestamp: formatTime(),
      };
      setMessages((prev) => [...prev, userMsg]);

      const nextAct: SystemActivity = researchMode ? 'researching' : 'thinking';
      setActivity(nextAct);
      engineRef.current?.setActivity(nextAct);

      requestAbortRef.current?.abort();
      const abort = new AbortController();
      requestAbortRef.current = abort;

      const historyPayload = messages
        .filter((m) => m.role === 'user' || (m.role === 'assistant' && !m.error))
        .slice(-6)
        .map((m) => ({ role: m.role as 'user' | 'assistant', text: m.text }));

      const assistantId = `a-${Date.now()}`;
      let insertedAssistant = false;
      const modeLabel: 'standard' | 'research' = researchMode ? 'research' : 'standard';

      try {
        const res = await sendJarvisPrompt({
          prompt,
          researchMode,
          history: historyPayload,
          signal: abort.signal,
          onDelta: (delta) => {
            if (!insertedAssistant) {
              insertedAssistant = true;
              setMessages((prev) => [
                ...prev,
                {
                  id: assistantId,
                  role: 'assistant',
                  text: delta,
                  mode: modeLabel,
                  timestamp: formatTime(),
                },
              ]);
            } else {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: m.text + delta } : m,
                ),
              );
            }
          },
        });

        setMessages((prev) => {
          if (!insertedAssistant) {
            return [
              ...prev,
              {
                id: assistantId,
                role: 'assistant',
                text: res.text,
                sources: res.sources,
                mode: res.mode,
                timestamp: formatTime(),
              },
            ];
          }
          return prev.map((m) =>
            m.id === assistantId
              ? { ...m, text: res.text, sources: res.sources, mode: res.mode }
              : m,
          );
        });
        setActivity('idle');
        engineRef.current?.setActivity('idle');
        audioEngine.playUiChime(700);

        // Optional real TTS speech playback routed into the Web Audio API analyser (non-blocking)
        if (voiceReplyEnabled && audioEnabled) {
          synthesizeJarvisSpeech(res.text, abort.signal)
            .then((tts) => audioEngine.playSpeechBase64(tts.audioBase64))
            .catch(() => {
              // Non-fatal: keep text response visible without faking audio
            });
        }
      } catch (err) {
        if (abort.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Unable to reach intelligence service.';
        setErrorBanner(message);
        setMessages((prev) => {
          if (insertedAssistant) {
            return prev.map((m) =>
              m.id === assistantId ? { ...m, error: true, text: m.text || message } : m,
            );
          }
          return [
            ...prev,
            {
              id: `e-${Date.now()}`,
              role: 'assistant',
              text: message,
              timestamp: formatTime(),
              error: true,
            },
          ];
        });
        setActivity('disconnected');
        engineRef.current?.setActivity('disconnected');
      }
    },
    [audioEngine, researchMode, messages, voiceReplyEnabled, audioEnabled],
  );

  // Keyboard shortcuts (H = hide/show controls, R = reset camera, Escape = close drawer/inspection)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isInput) {
        if (e.key === 'Escape') {
          setDrawerOpen(false);
        }
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetCamera();
      } else if (e.key === 'Escape') {
        setDrawerOpen(false);
        setInspected(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetCamera]);

  const engineCallbacks = useMemo(
    () => ({
      onPhaseChange: (nextPhase: ReactorPhase) => setPhase(nextPhase),
      onInspect: (info: InspectionInfo | null) => setInspected(info),
      onFpsSample: (_fps: number, sug?: QualityPreset) => {
        if (sug) setSuggestedQuality(sug);
      },
      onWebglLost: (lost: boolean) => setWebglLost(lost),
    }),
    [],
  );

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#070b11]">
      <ViewportCanvas
        audioEngine={audioEngine}
        initialQuality={initialQuality}
        autostartOnline={autostartOnline}
        callbacks={engineCallbacks}
        onEngineReady={handleEngineReady}
      />

      {webglLost && (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070b11]/95 px-6 text-center"
        >
          <div className="max-w-md rounded-xl border border-white/15 bg-[#0e1724] p-6">
            <h2 className="jarvis-display text-lg font-semibold text-white">
              Graphics Context Interrupted
            </h2>
            <p className="mt-2 text-sm text-[#9cb1c7]">
              Your browser suspended WebGL rendering. Reload the page or switch to a lower rendering quality tier.
            </p>
          </div>
        </div>
      )}

      <TopHud phase={phase} activity={activity} onTogglePower={handleTogglePower} />

      {inspected && (
        <InspectionBadge info={inspected} onClose={() => setInspected(null)} />
      )}

      <CommandDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        messages={messages}
        activity={activity}
        researchMode={researchMode}
        onToggleResearch={() => setResearchMode((v) => !v)}
        voiceReplyEnabled={voiceReplyEnabled}
        onToggleVoiceReply={() => setVoiceReplyEnabled((v) => !v)}
        apiConfigured={apiConfigured}
        errorBanner={errorBanner}
        onSubmitPrompt={handleSubmitPrompt}
        audioEngine={audioEngine}
      />

      <BottomDock
        collapsed={dockCollapsed}
        onToggleCollapsed={() => setDockCollapsed((v) => !v)}
        activeCamera={activeCamera}
        onSelectCamera={handleSelectCamera}
        quality={quality}
        onSelectQuality={handleSelectQuality}
        audioEnabled={audioEnabled}
        onToggleAudio={handleToggleAudio}
        micActive={micActive}
        onToggleMic={handleToggleMic}
        effectsEnabled={effectsEnabled}
        onToggleEffects={handleToggleEffects}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onResetCamera={handleResetCamera}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        suggestedQuality={suggestedQuality}
      />
    </main>
  );
}

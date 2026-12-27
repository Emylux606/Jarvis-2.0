import { useEffect, useRef } from 'react';
import type { JarvisAudioEngine } from '../engine/audio/audioEngine';
import { JarvisEngine } from '../engine/scene/JarvisEngine';
import type { EngineCallbacks, QualityPreset } from '../types/jarvis';

interface ViewportCanvasProps {
  audioEngine: JarvisAudioEngine;
  initialQuality: QualityPreset;
  autostartOnline: boolean;
  callbacks: EngineCallbacks;
  onEngineReady: (engine: JarvisEngine) => void;
}

export function ViewportCanvas({
  audioEngine,
  initialQuality,
  autostartOnline,
  callbacks,
  onEngineReady,
}: ViewportCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef(callbacks);
  const onReadyRef = useRef(onEngineReady);

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  useEffect(() => {
    onReadyRef.current = onEngineReady;
  }, [onEngineReady]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new JarvisEngine(
      container,
      audioEngine,
      initialQuality,
      autostartOnline,
      {
        onPhaseChange: (p) => callbacksRef.current.onPhaseChange?.(p),
        onInspect: (info) => callbacksRef.current.onInspect?.(info),
        onFpsSample: (fps, sug) => callbacksRef.current.onFpsSample?.(fps, sug),
        onWebglLost: (lost) => callbacksRef.current.onWebglLost?.(lost),
        onBootComplete: () => callbacksRef.current.onBootComplete?.(),
        onCameraUserStart: () => callbacksRef.current.onCameraUserStart?.(),
      },
    );

    onReadyRef.current(engine);

    return () => {
      engine.dispose();
    };
    // Mount WebGL canvas once so React UI updates never tear down the 3D scene
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full z-0 select-none"
      aria-label="JARVIS 2.0 3D Command Facility Viewport"
    />
  );
}

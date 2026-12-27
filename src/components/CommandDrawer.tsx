import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Globe, Loader2, Send, Volume2, VolumeX, X } from 'lucide-react';
import type { JarvisAudioEngine } from '../engine/audio/audioEngine';
import { sanitizeExternalUrl } from '../state/jarvisStateMachine';
import type { ChatMessage, SystemActivity } from '../types/jarvis';

interface CommandDrawerProps {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  activity: SystemActivity;
  researchMode: boolean;
  onToggleResearch: () => void;
  voiceReplyEnabled: boolean;
  onToggleVoiceReply: () => void;
  apiConfigured: boolean | null;
  errorBanner: string | null;
  onSubmitPrompt: (prompt: string) => void;
  audioEngine: JarvisAudioEngine;
}

export function CommandDrawer({
  open,
  onClose,
  messages,
  activity,
  researchMode,
  onToggleResearch,
  voiceReplyEnabled,
  onToggleVoiceReply,
  apiConfigured,
  errorBanner,
  onSubmitPrompt,
  audioEngine,
}: CommandDrawerProps) {
  const [draft, setDraft] = useState('');
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, open]);

  // Lightweight live Web Audio API oscilloscope drawn inside drawer
  useEffect(() => {
    if (!open) return;
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const samples = audioEngine.getWaveformSamples();
      const bands = audioEngine.getBands();

      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle =
        activity === 'thinking'
          ? '#f5b342'
          : activity === 'researching'
          ? '#2de2c8'
          : activity === 'disconnected'
          ? '#f45d5d'
          : '#38d2ff';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      const slice = w / Math.max(1, samples.length - 1);
      for (let i = 0; i < samples.length; i++) {
        const v = (samples[i] - 128) / 128;
        const amp = bands.active ? v * (h * 0.44) : v * (h * 0.2);
        const y = h / 2 + amp;
        const x = i * slice;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [open, audioEngine, activity]);

  if (!open) return null;

  const isBusy = activity === 'thinking' || activity === 'researching';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isBusy) return;
    onSubmitPrompt(trimmed);
    setDraft('');
  };

  return (
    <section
      aria-label="JARVIS Command Console"
      className="fixed bottom-[112px] left-1/2 -translate-x-1/2 z-30 w-[min(660px,94vw)] rounded-xl border border-[rgba(142,184,220,0.22)] bg-[rgba(8,14,22,0.94)] text-[#eef4fa] flex flex-col max-h-[56vh]"
    >
      {/* Header + live waveform */}
      <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="jarvis-display text-sm font-semibold tracking-[0.04em] whitespace-nowrap">
            Command Console
          </h2>
          <canvas
            ref={waveCanvasRef}
            width={140}
            height={26}
            className="hidden sm:block rounded bg-white/[0.03]"
            aria-hidden="true"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleResearch}
            aria-pressed={researchMode}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
              researchMode
                ? 'bg-[#2de2c8]/15 border-[#2de2c8]/50 text-[#66f3de]'
                : 'bg-white/[0.04] border-white/10 text-[#9cb1c7] hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Web Search</span>
          </button>

          <button
            type="button"
            onClick={onToggleVoiceReply}
            aria-pressed={voiceReplyEnabled}
            aria-label={voiceReplyEnabled ? 'Disable spoken replies' : 'Enable spoken replies'}
            title={voiceReplyEnabled ? 'Spoken replies on' : 'Spoken replies off'}
            className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
              voiceReplyEnabled
                ? 'bg-[#38d2ff]/15 border-[#38d2ff]/45 text-[#7fdfff]'
                : 'bg-white/[0.04] border-white/10 text-[#9cb1c7] hover:text-white'
            }`}
          >
            {voiceReplyEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Command Console"
            className="p-1.5 rounded-md text-[#93a7bc] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Real connection warnings */}
      {(apiConfigured === false || errorBanner) && (
        <div className="px-4 py-2 text-xs text-[#ffb4b4] bg-[#421418]/80 border-b border-[#f45d5d]/30">
          {errorBanner ||
            'Intelligence backend is not configured. Add GEMINI_API_KEY in Settings > Secrets to enable live responses and speech.'}
        </div>
      )}

      {/* Conversation thread */}
      <div className="flex-1 overflow-y-auto jarvis-scroll px-4 py-3 space-y-3 min-h-[120px]">
        {messages.length === 0 ? (
          <p className="text-xs text-[#8ba1b7] leading-relaxed py-2">
            Ask a question to interact with JARVIS. Toggle Web Search to ground answers with live sources and illuminate the facility data conduits. Enable spoken replies to drive the plasma core from live audio frequencies.
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#38d2ff]/18 text-[#eef8ff]'
                    : msg.error
                    ? 'bg-[#421418]/80 text-[#ffc0c0] border border-[#f45d5d]/35'
                    : 'bg-white/[0.06] text-[#dde8f3]'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-white/10 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {msg.sources.slice(0, 4).map((src, i) => {
                      const safeUrl = sanitizeExternalUrl(src.url);
                      if (!safeUrl) return null;
                      let label = src.title?.trim() || '';
                      if (!label) {
                        try {
                          label = new URL(safeUrl).hostname.replace(/^www\./, '');
                        } catch {
                          label = `Source ${i + 1}`;
                        }
                      }
                      return (
                        <a
                          key={safeUrl}
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#6bdcff] hover:underline truncate max-w-[200px]"
                        >
                          {label}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
              <span className="jarvis-mono text-[10px] text-[#6d8299] mt-1 px-1">
                {msg.role === 'user' ? 'You' : msg.mode === 'research' ? 'JARVIS · Search' : 'JARVIS'} · {msg.timestamp}
              </span>
            </div>
          ))
        )}

        {isBusy && messages[messages.length - 1]?.role !== 'assistant' && (
          <div className="flex items-center gap-2 text-xs text-[#9cb1c7] py-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38d2ff]" aria-hidden="true" />
            <span>{activity === 'researching' ? 'Searching sources...' : 'Processing...'}</span>
          </div>
        )}
        <div ref={threadEndRef} />
      </div>

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 px-3.5 py-2.5 border-t border-white/10"
      >
        <label htmlFor="jarvis-prompt-input" className="sr-only">
          Message JARVIS
        </label>
        <input
          id="jarvis-prompt-input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={researchMode ? 'Ask with live web search...' : 'Enter a command or question...'}
          disabled={isBusy}
          className="flex-1 bg-white/[0.05] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#eef4fa] placeholder:text-[#6f859b] focus:outline-none focus:ring-2 focus:ring-[#38d2ff] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={isBusy || !draft.trim()}
          aria-label="Send message"
          className="inline-flex items-center justify-center h-9 px-3.5 rounded-lg bg-[#38d2ff] text-[#051018] text-xs font-medium hover:bg-[#61dcff] transition-colors disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}

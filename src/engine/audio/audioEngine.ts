import { normalizeAudioBands } from '../../state/jarvisStateMachine';
import type { AudioBands } from '../../types/jarvis';

export class JarvisAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private waveBuffer: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));

  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;

  private speechSource: AudioBufferSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;

  private enabled = true;
  private ambientEnabled = true;
  private micActive = false;
  private isSpeaking = false;
  private onSpeakingChange: ((speaking: boolean) => void) | null = null;

  private lastBands: AudioBands = {
    bass: 0,
    mid: 0,
    high: 0,
    rms: 0,
    peak: 0,
    active: false,
  };

  setOnSpeakingChange(cb: (speaking: boolean) => void) {
    this.onSpeakingChange = cb;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = this.enabled ? 0.65 : 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;

    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;
    filter.Q.value = 2.0;

    // Subtle underground facility hum + turbine harmonic
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 46;

    const droneA = ctx.createOscillator();
    droneA.type = 'triangle';
    droneA.frequency.value = 92;

    const droneB = ctx.createOscillator();
    droneB.type = 'sawtooth';
    droneB.frequency.value = 138.5;

    const droneBGain = ctx.createGain();
    droneBGain.gain.value = 0.14;

    subOsc.connect(filter);
    droneA.connect(filter);
    droneB.connect(droneBGain);
    droneBGain.connect(filter);
    filter.connect(ambientGain);
    ambientGain.connect(analyser);
    analyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    subOsc.start();
    droneA.start();
    droneB.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.ambientGain = ambientGain;
    this.analyser = analyser;
    this.droneOscA = droneA;
    this.droneOscB = droneB;
    this.subOsc = subOsc;
    this.droneFilter = filter;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.waveBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize));

    return ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(enabled ? 0.65 : 0, now, 0.08);
    }
  }

  setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    if (!enabled && this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
  }

  updateReactorHum(powerFactor: number, activityBoost: number): void {
    if (!this.ctx || !this.ambientGain || !this.droneFilter || !this.droneOscA || !this.droneOscB || !this.subOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    const targetGain = this.ambientEnabled && this.enabled ? 0.04 + powerFactor * 0.095 + activityBoost * 0.03 : 0;
    this.ambientGain.gain.setTargetAtTime(targetGain, now, 0.2);

    const targetCutoff = 110 + powerFactor * 260 + activityBoost * 180;
    this.droneFilter.frequency.setTargetAtTime(targetCutoff, now, 0.25);

    this.subOsc.frequency.setTargetAtTime(42 + powerFactor * 16, now, 0.3);
    this.droneOscA.frequency.setTargetAtTime(84 + powerFactor * 28 + activityBoost * 8, now, 0.3);
    this.droneOscB.frequency.setTargetAtTime(126 + powerFactor * 42 + activityBoost * 14, now, 0.3);
  }

  playPowerOnSequence(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.analyser) return;

    const now = ctx.currentTime;

    // Deep sub-bass activation thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(110, now);
    thump.frequency.exponentialRampToValueAtTime(36, now + 0.6);
    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.38, now + 0.04);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    thump.connect(thumpGain);
    thumpGain.connect(this.analyser);
    thump.start(now);
    thump.stop(now + 0.95);

    // Turbine rising harmonic sweep
    const sweep = ctx.createOscillator();
    const sweepGain = ctx.createGain();
    const sweepFilter = ctx.createBiquadFilter();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(62, now + 0.15);
    sweep.frequency.exponentialRampToValueAtTime(340, now + 2.4);
    sweepFilter.type = 'bandpass';
    sweepFilter.frequency.setValueAtTime(180, now + 0.15);
    sweepFilter.frequency.exponentialRampToValueAtTime(920, now + 2.4);
    sweepFilter.Q.value = 3.2;

    sweepGain.gain.setValueAtTime(0.001, now + 0.15);
    sweepGain.gain.linearRampToValueAtTime(0.14, now + 0.8);
    sweepGain.gain.linearRampToValueAtTime(0.18, now + 2.2);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);

    sweep.connect(sweepFilter);
    sweepFilter.connect(sweepGain);
    sweepGain.connect(this.analyser);
    sweep.start(now + 0.15);
    sweep.stop(now + 2.9);

    // Stabilized readiness chime
    const chimeA = ctx.createOscillator();
    const chimeB = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chimeA.type = 'sine';
    chimeB.type = 'triangle';
    chimeA.frequency.setValueAtTime(523.25, now + 2.35);
    chimeB.frequency.setValueAtTime(783.99, now + 2.5);
    chimeGain.gain.setValueAtTime(0.001, now + 2.35);
    chimeGain.gain.linearRampToValueAtTime(0.11, now + 2.42);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 3.4);

    chimeA.connect(chimeGain);
    chimeB.connect(chimeGain);
    chimeGain.connect(this.analyser);
    chimeA.start(now + 2.35);
    chimeB.start(now + 2.5);
    chimeA.stop(now + 3.45);
    chimeB.stop(now + 3.45);
  }

  playPowerOffSequence(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 1.5);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.6);

    osc.connect(gain);
    gain.connect(this.analyser);
    osc.start(now);
    osc.stop(now + 1.65);
  }

  playUiChime(pitch = 620): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.18, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.05, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.analyser);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playArcCrackle(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser) return;

    const now = ctx.currentTime;
    const length = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600 + Math.random() * 1400;
    filter.Q.value = 4;

    const gain = ctx.createGain();
    gain.gain.value = 0.045;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.analyser);
    noise.start(now);
  }

  async playSpeechBase64(base64Audio: string): Promise<void> {
    this.stopSpeech();
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser) return;

    const binary = atob(base64Audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    const gain = ctx.createGain();
    gain.gain.value = 0.95;

    source.connect(gain);
    gain.connect(this.analyser);

    this.speechSource = source;
    this.isSpeaking = true;
    this.onSpeakingChange?.(true);

    source.onended = () => {
      if (this.speechSource === source) {
        this.speechSource = null;
        this.isSpeaking = false;
        this.onSpeakingChange?.(false);
      }
    };

    source.start();
  }

  stopSpeech(): void {
    if (this.speechSource) {
      try {
        this.speechSource.stop();
        this.speechSource.disconnect();
      } catch {
        // already stopped
      }
      this.speechSource = null;
    }
    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.onSpeakingChange?.(false);
    }
  }

  async toggleMicrophone(): Promise<boolean> {
    if (this.micActive) {
      this.stopMicrophone();
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.analyser || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone input is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const source = ctx.createMediaStreamSource(stream);
    const gain = ctx.createGain();
    // Route mic into analyser only (silent gain to speakers to prevent feedback)
    gain.gain.value = 1.0;

    source.connect(gain);
    gain.connect(this.analyser);

    this.micStream = stream;
    this.micSource = source;
    this.micGain = gain;
    this.micActive = true;
    return true;
  }

  stopMicrophone(): void {
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micGain) {
      this.micGain.disconnect();
      this.micGain = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
    this.micActive = false;
  }

  isMicActive(): boolean {
    return this.micActive;
  }

  getBands(): AudioBands {
    if (!this.analyser || !this.ctx || this.ctx.state !== 'running') {
      return this.lastBands;
    }
    this.analyser.getByteFrequencyData(this.freqBuffer);
    this.lastBands = normalizeAudioBands(
      this.freqBuffer,
      this.ctx.sampleRate,
      this.analyser.fftSize,
    );
    return this.lastBands;
  }

  getWaveformSamples(): Uint8Array {
    if (!this.analyser || !this.ctx || this.ctx.state !== 'running') {
      this.waveBuffer.fill(128);
      return this.waveBuffer;
    }
    this.analyser.getByteTimeDomainData(this.waveBuffer);
    return this.waveBuffer;
  }

  dispose(): void {
    this.stopSpeech();
    this.stopMicrophone();
    try {
      this.subOsc?.stop();
      this.droneOscA?.stop();
      this.droneOscB?.stop();
    } catch {
      // ignore
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

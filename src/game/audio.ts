import { RadioStation, VehicleType } from './types';

export class RajasthaniAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private radioTimer: number | null = null;
  private radioStep = 0;
  private station: RadioStation = 'off';
  private muted = false;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.35;
      this.masterGain.connect(this.ctx.destination);

      // Continuous engine hum
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();

      // Continuous police siren (modulated in update)
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 620;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.masterGain);
      this.sirenOsc.start();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
    }
  }

  public updateContinuous(
    inVehicle: boolean,
    vehicleType: VehicleType | null,
    speedNorm: number,
    wantedLevel: number,
    elapsed: number
  ) {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.sirenGain || !this.sirenOsc) return;
    const now = this.ctx.currentTime;

    if (inVehicle && vehicleType !== 'camel') {
      const baseFreq =
        vehicleType === 'auto' ? 74 : vehicleType === 'bullet' ? 52 : vehicleType === 'thar' ? 48 : 58;
      this.engineOsc.frequency.setTargetAtTime(baseFreq + speedNorm * 115, now, 0.08);
      this.engineGain.gain.setTargetAtTime(0.06 + speedNorm * 0.09, now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.1);
    }

    if (wantedLevel > 0) {
      const wail = 560 + Math.sin(elapsed * 6.5) * 190;
      this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.03);
      this.sirenGain.gain.setTargetAtTime(0.045, now, 0.1);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  public setRadioStation(station: RadioStation) {
    this.station = station;
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    if (station === 'off') return;
    this.unlock();
    this.radioStep = 0;

    const intervalMs = station === 'mirchi' ? 190 : station === 'jaipur' ? 165 : 360;
    this.radioTimer = window.setInterval(() => {
      this.playRadioBeat();
    }, intervalMs);
  }

  private playRadioBeat() {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const step = this.radioStep++ % 16;

    if (this.station === 'mirchi') {
      // Rajasthani Bhairavi / Mand folk scale + dholak pulse
      const scale = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33];
      const pattern = [0, 2, 4, 3, 2, 1, 0, 4, 5, 4, 3, 2, 4, 2, 1, 0];
      if (step % 2 === 0) {
        this.tone(scale[pattern[step]], 'triangle', 0.14, 0.07, now);
      }
      // Dholak bass thump on 0, 3, 6, 8, 12
      if (step === 0 || step === 3 || step === 6 || step === 8 || step === 12) {
        this.kick(98, 0.12, 0.12, now);
      }
      // Khartal clack
      if (step % 4 === 2) {
        this.tone(1420, 'square', 0.03, 0.025, now);
      }
    } else if (this.station === 'jaipur') {
      // Jaipur electronic bassline
      const bass = [110, 110, 146.83, 130.81, 110, 110, 164.81, 146.83];
      this.tone(bass[step % bass.length], 'sawtooth', 0.13, 0.06, now, 420);
      if (step % 4 === 0) {
        this.kick(120, 0.14, 0.15, now);
      }
      if (step % 4 === 2) {
        this.tone(880, 'sine', 0.06, 0.04, now);
      }
    } else if (this.station === 'thar') {
      // Calm desert sitar-like pluck
      const raga = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      if (step % 2 === 0) {
        const freq = raga[(step * 3) % raga.length];
        this.tone(freq, 'sawtooth', 0.34, 0.045, now, 950);
      }
      if (step % 8 === 0) {
        this.tone(130.81, 'sine', 0.9, 0.04, now);
      }
    }
  }

  private tone(
    freq: number,
    type: OscillatorType,
    dur: number,
    vol: number,
    startTime: number,
    cutoff = 2400
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private kick(startFreq: number, dur: number, vol: number, startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(38, startTime + dur);
    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  public playHorn(vehicleType: VehicleType | null) {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (vehicleType === 'camel') {
      // Deep camel grunt
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(92, now + 0.35);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
      return;
    }
    // Classic Indian double-honk "peep-peep"
    const f1 = vehicleType === 'auto' ? 540 : 410;
    const f2 = vehicleType === 'auto' ? 680 : 515;
    this.tone(f1, 'sawtooth', 0.11, 0.11, now, 1600);
    this.tone(f2, 'sawtooth', 0.11, 0.09, now, 1600);
    this.tone(f1, 'sawtooth', 0.14, 0.11, now + 0.15, 1600);
    this.tone(f2, 'sawtooth', 0.14, 0.09, now + 0.15, 1600);
  }

  public playPatakha() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.kick(220, 0.22, 0.25, now);
    this.tone(920, 'sawtooth', 0.09, 0.1, now, 3000);
  }

  public playPickup() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.tone(660, 'triangle', 0.09, 0.13, now);
    this.tone(990, 'triangle', 0.18, 0.14, now + 0.07);
  }

  public playMissionComplete() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => this.tone(n, 'triangle', 0.24, 0.14, now + idx * 0.09));
  }

  public playImpact() {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.kick(130, 0.16, 0.18, this.ctx.currentTime);
  }

  public dispose() {
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
    }
    this.engineOsc?.stop();
    this.sirenOsc?.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}

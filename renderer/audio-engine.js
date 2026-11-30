const dbToGain = (db) => 10 ** (db / 20);
const gainToDb = (gain) => (gain > 0.000001 ? 20 * Math.log10(gain) : -120);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export class AudioEngine {
  constructor() {
    this.context = null;
    this.stream = null;
    this.nodes = {};
    this.params = {};
    this.enabled = {};
    this.lowLatency = true;
    this.monitoring = false;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.gateGain = 1;
    this._inputWave = new Float32Array(2048);
    this._outputWave = new Float32Array(2048);
    this._spectrum = new Uint8Array(1024);
  }

  get running() {
    return Boolean(this.context && this.context.state !== 'closed');
  }

  async listInputs() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === 'audioinput');
  }

  async start(deviceId, params, enabled, options = {}) {
    await this.stop();
    this.lowLatency = options.lowLatency !== false;
    const audioConstraints = {
      channelCount: { ideal: 1 },
      sampleRate: { ideal: 48000 },
      sampleSize: { ideal: 24 },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
    if (deviceId) audioConstraints.deviceId = { exact: deviceId };

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
    this.context = new AudioContext({
      latencyHint: this.lowLatency ? 0.001 : 'interactive',
      sampleRate: 48000,
    });
    await this.context.audioWorklet.addModule('./worklets/voice-processor.js');
    await this.context.resume();

    const context = this.context;
    const source = context.createMediaStreamSource(this.stream);
    const inputGain = context.createGain();
    const preAnalyser = context.createAnalyser();
    preAnalyser.fftSize = 2048;
    preAnalyser.smoothingTimeConstant = 0.72;

    const gate = new AudioWorkletNode(context, 'voxmiko-gate', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    gate.port.onmessage = (event) => {
      if (event.data?.type === 'gate') this.gateGain = event.data.gain;
    };

    const denoiser = new AudioWorkletNode(context, 'voxmiko-denoiser', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });

    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.Q.value = 0.707;
    const body = context.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 260;
    body.Q.value = 0.9;
    const presence = context.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3200;
    presence.Q.value = 0.8;
    const air = context.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 9200;

    const deesser = new AudioWorkletNode(context, 'voxmiko-deesser', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    const compressor = context.createDynamicsCompressor();
    compressor.knee.value = 7;
    const makeup = context.createGain();
    const bassEnhancer = context.createBiquadFilter();
    bassEnhancer.type = 'lowshelf';
    bassEnhancer.frequency.value = 135;
    const voice = new AudioWorkletNode(context, 'voxmiko-voice', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });

    const pluginMix = context.createGain();
    const pluginDry = context.createGain();
    const exciterHighpass = context.createBiquadFilter();
    exciterHighpass.type = 'highpass';
    exciterHighpass.frequency.value = 4300;
    exciterHighpass.Q.value = 0.7;
    const exciterDrive = context.createWaveShaper();
    exciterDrive.curve = this.#createSaturationCurve(2.5);
    exciterDrive.oversample = this.lowLatency ? 'none' : '2x';
    const exciterGain = context.createGain();

    const mixBus = context.createGain();
    const dryBus = context.createGain();
    const reverbSend = context.createGain();
    const convolver = context.createConvolver();
    convolver.buffer = this.#createImpulse(1.25);
    const delaySend = context.createGain();
    const delay = context.createDelay(1.5);
    const delayFeedback = context.createGain();
    delayFeedback.gain.value = 0.23;
    const delayTone = context.createBiquadFilter();
    delayTone.type = 'lowpass';
    delayTone.frequency.value = 4800;

    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -1;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.07;
    const masterGain = context.createGain();
    const outputAnalyser = context.createAnalyser();
    outputAnalyser.fftSize = 2048;
    outputAnalyser.smoothingTimeConstant = 0.76;
    outputAnalyser.minDecibels = -100;
    outputAnalyser.maxDecibels = -10;
    const monitorGain = context.createGain();
    monitorGain.gain.value = 0;
    const recordDestination = context.createMediaStreamDestination();

    source.connect(inputGain).connect(preAnalyser).connect(highpass).connect(denoiser).connect(gate).connect(body).connect(presence).connect(air).connect(deesser).connect(compressor).connect(makeup).connect(bassEnhancer).connect(voice);
    voice.connect(pluginDry).connect(pluginMix);
    voice.connect(exciterHighpass).connect(exciterDrive).connect(exciterGain).connect(pluginMix);
    pluginMix.connect(dryBus).connect(mixBus);
    pluginMix.connect(reverbSend).connect(convolver).connect(mixBus);
    pluginMix.connect(delaySend).connect(delay).connect(delayTone).connect(mixBus);
    delayTone.connect(delayFeedback).connect(delay);
    mixBus.connect(limiter).connect(masterGain).connect(outputAnalyser);
    outputAnalyser.connect(monitorGain).connect(context.destination);
    outputAnalyser.connect(recordDestination);

    this.nodes = {
      source, inputGain, preAnalyser, denoiser, gate, highpass, body, presence, air, deesser,
      compressor, makeup, bassEnhancer, voice, pluginMix, pluginDry, exciterHighpass,
      exciterDrive, exciterGain, mixBus, dryBus, reverbSend, convolver, delaySend,
      delay, delayFeedback, delayTone, limiter, masterGain, outputAnalyser,
      monitorGain, recordDestination,
    };
    this.params = { ...params };
    this.enabled = { ...enabled };
    this.applyAll();
    this.setMonitoring(false);

    const settings = this.stream.getAudioTracks()[0]?.getSettings?.() ?? {};
    return {
      sampleRate: settings.sampleRate || context.sampleRate,
      channelCount: settings.channelCount || 1,
      latencyMs: Math.max(1, Math.round((context.baseLatency || (128 / context.sampleRate)) * 1000)),
      monitorLatencyMs: Math.round(((context.baseLatency || 0) + (context.outputLatency || 0)) * 1000),
      deviceLabel: this.stream.getAudioTracks()[0]?.label || 'Microphone',
    };
  }

  async stop() {
    if (this.mediaRecorder?.state === 'recording') this.mediaRecorder.stop();
    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.context && this.context.state !== 'closed') await this.context.close();
    this.context = null;
    this.nodes = {};
    this.monitoring = false;
    this.gateGain = 1;
  }

  setMonitoring(enabled) {
    this.monitoring = Boolean(enabled);
    if (!this.context || !this.nodes.monitorGain) return;
    const now = this.context.currentTime;
    this.nodes.monitorGain.gain.cancelScheduledValues(now);
    this.nodes.monitorGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.012);
  }

  setParam(name, value) {
    this.params[name] = Number(value);
    if (this.running) this.#applyParameter(name);
  }

  setModuleEnabled(name, enabled) {
    this.enabled[name] = Boolean(enabled);
    if (this.running) this.applyAll();
  }

  applyAll() {
    if (!this.running) return;
    Object.keys(this.params).forEach((name) => this.#applyParameter(name));
    this.#applyModuleStates();
  }

  #setWorklet(node, name, value) {
    const param = node?.parameters?.get(name);
    if (!param || !this.context) return;
    param.setTargetAtTime(value, this.context.currentTime, 0.008);
  }

  #applyParameter(name) {
    const n = this.nodes;
    const p = this.params;
    const t = this.context?.currentTime ?? 0;
    if (!this.running) return;
    switch (name) {
      case 'inputGain': n.inputGain.gain.setTargetAtTime(dbToGain(p.inputGain), t, 0.01); break;
      case 'noiseReduction': this.#setWorklet(n.denoiser, 'reduction', p.noiseReduction); break;
      case 'gateThreshold': this.#setWorklet(n.gate, 'threshold', p.gateThreshold); break;
      case 'gateFloor': this.#setWorklet(n.gate, 'floor', p.gateFloor); break;
      case 'highpass': n.highpass.frequency.setTargetAtTime(p.highpass, t, 0.01); break;
      case 'eqBody': n.body.gain.setTargetAtTime(p.eqBody, t, 0.01); break;
      case 'eqPresence': n.presence.gain.setTargetAtTime(p.eqPresence, t, 0.01); break;
      case 'eqAir': n.air.gain.setTargetAtTime(p.eqAir, t, 0.01); break;
      case 'deEssThreshold': this.#setWorklet(n.deesser, 'threshold', p.deEssThreshold); break;
      case 'deEssAmount': this.#setWorklet(n.deesser, 'amount', p.deEssAmount); break;
      case 'deEssFrequency': this.#setWorklet(n.deesser, 'frequency', p.deEssFrequency); break;
      case 'compThreshold': n.compressor.threshold.setTargetAtTime(p.compThreshold, t, 0.01); break;
      case 'compRatio': n.compressor.ratio.setTargetAtTime(p.compRatio, t, 0.01); break;
      case 'compMakeup': n.makeup.gain.setTargetAtTime(dbToGain(p.compMakeup), t, 0.01); break;
      case 'bassEnhance': n.bassEnhancer.gain.setTargetAtTime(p.bassEnhance, t, 0.01); break;
      case 'exciterAmount': n.exciterGain.gain.setTargetAtTime(p.exciterAmount, t, 0.01); break;
      case 'voicePitch': this.#setWorklet(n.voice, 'semitones', p.voicePitch); break;
      case 'voiceMix': this.#setWorklet(n.voice, 'mix', p.voiceMix); break;
      case 'robotAmount': this.#setWorklet(n.voice, 'robot', p.robotAmount); break;
      case 'robotRate': this.#setWorklet(n.voice, 'robotRate', p.robotRate); break;
      case 'drive': this.#setWorklet(n.voice, 'drive', p.drive); break;
      case 'reverbMix': n.reverbSend.gain.setTargetAtTime(p.reverbMix, t, 0.01); break;
      case 'delayMix': n.delaySend.gain.setTargetAtTime(p.delayMix, t, 0.01); break;
      case 'delayTime': n.delay.delayTime.setTargetAtTime(p.delayTime, t, 0.01); break;
      case 'delayFeedback': n.delayFeedback.gain.setTargetAtTime(p.delayFeedback, t, 0.01); break;
      case 'masterGain': n.masterGain.gain.setTargetAtTime(dbToGain(p.masterGain), t, 0.01); break;
      case 'limiterThreshold': n.limiter.threshold.setTargetAtTime(p.limiterThreshold, t, 0.01); break;
      default: break;
    }
    this.#applyModuleStates();
  }

  #applyModuleStates() {
    if (!this.running) return;
    const n = this.nodes;
    const p = this.params;
    const e = this.enabled;
    const t = this.context.currentTime;
    n.inputGain.gain.setTargetAtTime(dbToGain(e.input === false ? 0 : p.inputGain), t, 0.008);
    this.#setWorklet(n.denoiser, 'reduction', e.denoise === false ? 0 : p.noiseReduction);
    this.#setWorklet(n.gate, 'floor', e.gate === false ? 0 : p.gateFloor);
    n.highpass.frequency.setTargetAtTime(e.eq === false ? 10 : p.highpass, t, 0.008);
    n.body.gain.setTargetAtTime(e.eq === false ? 0 : p.eqBody, t, 0.008);
    n.presence.gain.setTargetAtTime(e.eq === false ? 0 : p.eqPresence, t, 0.008);
    n.air.gain.setTargetAtTime(e.eq === false ? 0 : p.eqAir, t, 0.008);
    this.#setWorklet(n.deesser, 'amount', e.deesser === false ? 0 : p.deEssAmount);
    n.compressor.ratio.setTargetAtTime(e.compressor === false ? 1 : p.compRatio, t, 0.008);
    n.makeup.gain.setTargetAtTime(dbToGain(e.compressor === false ? 0 : p.compMakeup), t, 0.008);
    n.bassEnhancer.gain.setTargetAtTime(e.bass === false ? 0 : p.bassEnhance, t, 0.008);
    n.exciterGain.gain.setTargetAtTime(e.exciter === false ? 0 : p.exciterAmount, t, 0.008);
    const pitchNeedsBuffer = Math.abs(p.voicePitch) > 0.05 && p.voiceMix > 0;
    this.#setWorklet(n.voice, 'mix', e.voice === false || (this.lowLatency && pitchNeedsBuffer) ? 0 : p.voiceMix);
    this.#setWorklet(n.voice, 'robot', e.voice === false ? 0 : p.robotAmount);
    this.#setWorklet(n.voice, 'drive', e.voice === false ? 0 : p.drive);
    n.reverbSend.gain.setTargetAtTime(e.fx === false ? 0 : p.reverbMix, t, 0.008);
    n.delaySend.gain.setTargetAtTime(e.fx === false ? 0 : p.delayMix, t, 0.008);
    n.masterGain.gain.setTargetAtTime(dbToGain(e.master === false ? 0 : p.masterGain), t, 0.008);
  }

  getMetrics() {
    if (!this.running) return { inputDb: -120, outputDb: -120, inputPeak: -120, outputPeak: -120, compression: 0, gateGain: 1 };
    this.nodes.preAnalyser.getFloatTimeDomainData(this._inputWave);
    this.nodes.outputAnalyser.getFloatTimeDomainData(this._outputWave);
    const input = this.#measure(this._inputWave);
    const output = this.#measure(this._outputWave);
    return {
      inputDb: input.rms,
      outputDb: output.rms,
      inputPeak: input.peak,
      outputPeak: output.peak,
      compression: Math.abs(Math.min(0, this.nodes.compressor.reduction || 0)),
      gateGain: this.gateGain,
    };
  }

  getSpectrum() {
    if (!this.running) return null;
    this.nodes.outputAnalyser.getByteFrequencyData(this._spectrum);
    return this._spectrum;
  }

  #measure(data) {
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < data.length; i += 1) {
      const absolute = Math.abs(data[i]);
      sum += data[i] * data[i];
      if (absolute > peak) peak = absolute;
    }
    return { rms: gainToDb(Math.sqrt(sum / data.length)), peak: gainToDb(peak) };
  }

  startRecording() {
    if (!this.running || this.mediaRecorder?.state === 'recording') return false;
    const preferred = ['audio/webm;codecs=opus', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported(type));
    this.recordedChunks = [];
    this.mediaRecorder = new MediaRecorder(this.nodes.recordDestination.stream, {
      ...(preferred ? { mimeType: preferred } : {}),
      audioBitsPerSecond: 192000,
    });
    this.mediaRecorder.addEventListener('dataavailable', (event) => {
      if (event.data.size) this.recordedChunks.push(event.data);
    });
    this.mediaRecorder.start(250);
    return true;
  }

  stopRecording() {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state !== 'recording') {
        resolve(null);
        return;
      }
      const recorder = this.mediaRecorder;
      recorder.addEventListener('stop', () => {
        const blob = new Blob(this.recordedChunks, { type: recorder.mimeType || 'audio/webm' });
        this.mediaRecorder = null;
        this.recordedChunks = [];
        resolve(blob);
      }, { once: true });
      recorder.addEventListener('error', (event) => reject(event.error), { once: true });
      recorder.stop();
    });
  }

  #createImpulse(seconds) {
    const length = Math.max(1, Math.floor(this.context.sampleRate * seconds));
    const impulse = this.context.createBuffer(2, length, this.context.sampleRate);
    let seed = 0x4d494b4f;
    const random = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const envelope = (1 - i / length) ** 2.7;
        data[i] = (random() * 2 - 1) * envelope * 0.58;
      }
    }
    return impulse;
  }

  #createSaturationCurve(amount) {
    const size = 2048;
    const curve = new Float32Array(size);
    const scale = Math.tanh(amount);
    for (let i = 0; i < size; i += 1) {
      const x = (i * 2) / (size - 1) - 1;
      curve[i] = Math.tanh(x * amount) / scale;
    }
    return curve;
  }
}

export { clamp, dbToGain, gainToDb };


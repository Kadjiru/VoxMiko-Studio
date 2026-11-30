class VoxMikoDenoiser extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'reduction', defaultValue: 9, minValue: 0, maxValue: 24, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.states = [];
    this.samples = 0;
    this.learningSamples = Math.floor(sampleRate * 0.45);
  }

  createState() {
    return {
      low: 0,
      wide: 0,
      envelope: [0, 0, 0],
      noise: [0, 0, 0],
      gain: [1, 1, 1],
    };
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input?.length || !output?.length) return true;
    while (this.states.length < output.length) this.states.push(this.createState());

    const reduction = parameters.reduction[0];
    const minimumGain = 10 ** (-reduction / 20);
    const lowAlpha = 1 - Math.exp((-2 * Math.PI * 240) / sampleRate);
    const wideAlpha = 1 - Math.exp((-2 * Math.PI * 3800) / sampleRate);
    const detectorAttack = Math.exp(-1 / (sampleRate * 0.004));
    const detectorRelease = Math.exp(-1 / (sampleRate * 0.075));
    const gainAttack = Math.exp(-1 / (sampleRate * 0.004));
    const gainRelease = Math.exp(-1 / (sampleRate * 0.095));
    const frames = output[0].length;

    for (let index = 0; index < frames; index += 1) {
      const learning = this.samples < this.learningSamples;
      for (let channel = 0; channel < output.length; channel += 1) {
        const state = this.states[channel];
        const sample = input[channel]?.[index] || input[0]?.[index] || 0;
        state.low += lowAlpha * (sample - state.low);
        state.wide += wideAlpha * (sample - state.wide);
        const bands = [state.low, state.wide - state.low, sample - state.wide];
        let processed = 0;

        for (let band = 0; band < 3; band += 1) {
          const level = Math.abs(bands[band]);
          const detector = level > state.envelope[band] ? detectorAttack : detectorRelease;
          state.envelope[band] = detector * state.envelope[band] + (1 - detector) * level;

          if (learning) {
            const count = Math.max(1, this.samples + 1);
            state.noise[band] += (state.envelope[band] - state.noise[band]) / count;
          } else {
            const currentNoise = Math.max(1e-6, state.noise[band]);
            const tracking = state.envelope[band] < currentNoise ? 0.0003
              : state.envelope[band] < currentNoise * 1.8 ? 0.00001 : 0;
            state.noise[band] = Math.max(1e-6, currentNoise + tracking * (state.envelope[band] - currentNoise));
          }

          const noise = Math.max(1e-5, state.noise[band] * 1.2);
          const snr = state.envelope[band] / noise;
          const linear = Math.max(0, Math.min(1, (snr - 1) / 2.6));
          const openness = linear * linear * (3 - 2 * linear);
          const target = learning || reduction < 0.5 ? 1 : minimumGain + (1 - minimumGain) * openness;
          const coefficient = target > state.gain[band] ? gainAttack : gainRelease;
          state.gain[band] = coefficient * state.gain[band] + (1 - coefficient) * target;
          processed += bands[band] * state.gain[band];
        }

        output[channel][index] = Math.max(-1, Math.min(1, processed));
      }
      this.samples += 1;
    }
    return true;
  }
}

class VoxMikoGate extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -46, minValue: -80, maxValue: 0, automationRate: 'k-rate' },
      { name: 'floor', defaultValue: -38, minValue: -80, maxValue: 0, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.envelope = 0;
    this.gain = 1;
    this.frames = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input?.length || !output?.length) return true;
    const threshold = parameters.threshold[0];
    const floorGain = 10 ** (parameters.floor[0] / 20);
    const attack = Math.exp(-1 / (sampleRate * 0.004));
    const release = Math.exp(-1 / (sampleRate * 0.16));
    const gateAttack = Math.exp(-1 / (sampleRate * 0.006));
    const gateRelease = Math.exp(-1 / (sampleRate * 0.11));
    const frames = output[0].length;

    for (let index = 0; index < frames; index += 1) {
      let detector = 0;
      for (let channel = 0; channel < input.length; channel += 1) detector = Math.max(detector, Math.abs(input[channel]?.[index] || 0));
      this.envelope = detector > this.envelope
        ? attack * this.envelope + (1 - attack) * detector
        : release * this.envelope + (1 - release) * detector;
      const levelDb = 20 * Math.log10(this.envelope + 1e-8);
      const openness = Math.max(0, Math.min(1, (levelDb - (threshold - 5)) / 5));
      const target = floorGain + (1 - floorGain) * openness * openness * (3 - 2 * openness);
      const coefficient = target > this.gain ? gateAttack : gateRelease;
      this.gain = coefficient * this.gain + (1 - coefficient) * target;
      for (let channel = 0; channel < output.length; channel += 1) {
        output[channel][index] = (input[channel]?.[index] || input[0]?.[index] || 0) * this.gain;
      }
    }
    this.frames += frames;
    if (this.frames >= sampleRate / 20) {
      this.frames = 0;
      this.port.postMessage({ type: 'gate', gain: this.gain });
    }
    return true;
  }
}

class VoxMikoDeEsser extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -27, minValue: -60, maxValue: -4, automationRate: 'k-rate' },
      { name: 'amount', defaultValue: 0.42, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'frequency', defaultValue: 6200, minValue: 2500, maxValue: 12000, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.previousInput = [];
    this.previousHigh = [];
    this.envelope = 0;
    this.gain = 1;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input?.length || !output?.length) return true;
    const threshold = parameters.threshold[0];
    const amount = parameters.amount[0];
    const frequency = Math.min(sampleRate * 0.42, parameters.frequency[0]);
    const dt = 1 / sampleRate;
    const rc = 1 / (2 * Math.PI * frequency);
    const alpha = rc / (rc + dt);
    const detectorAttack = Math.exp(-1 / (sampleRate * 0.0015));
    const detectorRelease = Math.exp(-1 / (sampleRate * 0.045));
    const gainAttack = Math.exp(-1 / (sampleRate * 0.002));
    const gainRelease = Math.exp(-1 / (sampleRate * 0.075));
    const frames = output[0].length;

    for (let index = 0; index < frames; index += 1) {
      let detector = 0;
      for (let channel = 0; channel < input.length; channel += 1) {
        const sample = input[channel]?.[index] || 0;
        const high = alpha * ((this.previousHigh[channel] || 0) + sample - (this.previousInput[channel] || 0));
        this.previousInput[channel] = sample;
        this.previousHigh[channel] = high;
        detector = Math.max(detector, Math.abs(high));
      }
      this.envelope = detector > this.envelope
        ? detectorAttack * this.envelope + (1 - detectorAttack) * detector
        : detectorRelease * this.envelope + (1 - detectorRelease) * detector;
      const detectorDb = 20 * Math.log10(this.envelope + 1e-8);
      const excess = Math.max(0, Math.min(1, (detectorDb - threshold) / 14));
      const target = Math.max(0.22, 1 - amount * excess * 0.78);
      const coefficient = target < this.gain ? gainAttack : gainRelease;
      this.gain = coefficient * this.gain + (1 - coefficient) * target;
      for (let channel = 0; channel < output.length; channel += 1) {
        output[channel][index] = (input[channel]?.[index] || input[0]?.[index] || 0) * this.gain;
      }
    }
    return true;
  }
}

class VoxMikoVoice extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'semitones', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'mix', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'robot', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'robotRate', defaultValue: 72, minValue: 10, maxValue: 240, automationRate: 'k-rate' },
      { name: 'drive', defaultValue: 0.06, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.bufferSize = 1;
    while (this.bufferSize < sampleRate * 0.18) this.bufferSize *= 2;
    this.mask = this.bufferSize - 1;
    this.buffers = [];
    this.writeIndex = 0;
    this.phaseA = 0;
    this.phaseB = 0.5;
    this.robotPhase = 0;
  }

  read(buffer, delay) {
    let position = this.writeIndex - delay;
    while (position < 0) position += this.bufferSize;
    const indexA = Math.floor(position) & this.mask;
    const indexB = (indexA + 1) & this.mask;
    const fraction = position - Math.floor(position);
    return buffer[indexA] * (1 - fraction) + buffer[indexB] * fraction;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input?.length || !output?.length) return true;
    while (this.buffers.length < output.length) this.buffers.push(new Float32Array(this.bufferSize));

    const semitones = parameters.semitones[0];
    const mix = parameters.mix[0];
    const robot = parameters.robot[0];
    const robotRate = parameters.robotRate[0];
    const drive = parameters.drive[0];
    const factor = 2 ** (semitones / 12);
    const windowSamples = Math.max(256, Math.floor(sampleRate * 0.042));
    const minimumDelay = Math.floor(sampleRate * 0.007);
    const phaseStep = Math.abs(1 - factor) / windowSamples;
    const robotStep = (2 * Math.PI * robotRate) / sampleRate;
    const frames = output[0].length;

    for (let index = 0; index < frames; index += 1) {
      for (let channel = 0; channel < output.length; channel += 1) {
        const dry = input[channel]?.[index] || input[0]?.[index] || 0;
        const buffer = this.buffers[channel];
        buffer[this.writeIndex] = dry;
        let shifted = dry;
        if (Math.abs(semitones) >= 0.05 && mix > 0.0001) {
          const delayA = minimumDelay + (factor > 1 ? 1 - this.phaseA : this.phaseA) * windowSamples;
          const delayB = minimumDelay + (factor > 1 ? 1 - this.phaseB : this.phaseB) * windowSamples;
          const weightA = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phaseA);
          const weightB = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phaseB);
          shifted = (this.read(buffer, delayA) * weightA + this.read(buffer, delayB) * weightB) / Math.max(0.001, weightA + weightB);
        }
        let voiced = dry * (1 - mix) + shifted * mix;
        if (robot > 0.0001) voiced *= (1 - robot) + robot * Math.sin(this.robotPhase);
        if (drive > 0.0001) {
          const driveGain = 1 + drive * 8;
          voiced = Math.tanh(voiced * driveGain) / Math.tanh(driveGain);
        }
        output[channel][index] = Math.max(-1, Math.min(1, voiced));
      }
      this.writeIndex = (this.writeIndex + 1) & this.mask;
      this.phaseA = (this.phaseA + phaseStep) % 1;
      this.phaseB = (this.phaseB + phaseStep) % 1;
      this.robotPhase = (this.robotPhase + robotStep) % (2 * Math.PI);
    }
    return true;
  }
}

registerProcessor('voxmiko-denoiser', VoxMikoDenoiser);
registerProcessor('voxmiko-gate', VoxMikoGate);
registerProcessor('voxmiko-deesser', VoxMikoDeEsser);
registerProcessor('voxmiko-voice', VoxMikoVoice);


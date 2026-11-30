import { AudioEngine, clamp } from './audio-engine.js';
import { MikoBrain, mikoActionLabel } from './miko-core.js';

const STORAGE_KEY = 'voxmiko-state-v1';
const engine = new AudioEngine();
const mikoBrain = new MikoBrain();

const DEFAULT_PARAMS = Object.freeze({
  inputGain: 0,
  noiseReduction: 9,
  bassEnhance: 0,
  exciterAmount: 0.08,
  gateThreshold: -46,
  gateFloor: -38,
  highpass: 70,
  eqBody: -2.5,
  eqPresence: 2,
  eqAir: 1,
  deEssThreshold: -27,
  deEssAmount: 0.42,
  deEssFrequency: 6200,
  compThreshold: -22,
  compRatio: 3.2,
  compMakeup: 3,
  voicePitch: 0,
  voiceMix: 0,
  robotAmount: 0,
  robotRate: 72,
  drive: 0.06,
  reverbMix: 0.08,
  delayMix: 0,
  delayTime: 0.18,
  delayFeedback: 0.23,
  masterGain: -2,
  limiterThreshold: -1,
});

const DEFAULT_ENABLED = Object.freeze({
  input: true,
  denoise: true,
  bass: true,
  exciter: true,
  gate: true,
  eq: true,
  deesser: true,
  compressor: true,
  voice: false,
  fx: true,
  master: true,
});

const makeParams = (overrides = {}) => ({ ...DEFAULT_PARAMS, ...overrides });
const makePreset = (name, description, params, enabled = {}) => ({
  name,
  description,
  params: makeParams(params),
  enabled: { ...DEFAULT_ENABLED, ...enabled },
});

const SOUND_PRESETS = {
  'am8-natural': makePreset('AM8 Natural', 'Универсальный старт для FIFINE AM8.', {}),
  'warm-broadcast': makePreset('Warm Broadcast', 'Плотный стриминговый голос.', {
    highpass: 62, eqBody: 1.5, eqPresence: 0.5, eqAir: -0.5,
    compThreshold: -25, compRatio: 4.2, compMakeup: 4, drive: 0.12,
    reverbMix: 0.035, masterGain: -2.5,
  }, { voice: true }),
  'clean-stream': makePreset('Clean Stream', 'Ясный голос поверх плотного микса.', {
    highpass: 82, eqBody: -3.5, eqPresence: 3.5, eqAir: 1.5,
    deEssAmount: 0.55, compThreshold: -24, compRatio: 3.8, compMakeup: 3.5,
    reverbMix: 0.025,
  }),
  'night-whisper': makePreset('Night Whisper', 'Тихая близкая речь без резких закрытий гейта.', {
    inputGain: 4, noiseReduction: 6, gateThreshold: -55, gateFloor: -24, highpass: 78,
    eqBody: -1, eqPresence: 1.5, eqAir: 0.5, compThreshold: -31,
    compRatio: 2.4, compMakeup: 5, deEssThreshold: -32, deEssAmount: 0.36,
    masterGain: -4,
  }),
};

const MICROPHONE_PRESETS = [
  {
    id: 'fifine-am8', name: 'FIFINE AM8', type: 'DYNAMIC', band: '50 Hz–16 kHz', tag: 'BASS CONTROL',
    description: 'Убирает избыточную теплоту и добавляет разборчивость.',
    preset: SOUND_PRESETS['am8-natural'],
  },
  {
    id: 'fifine-k688', name: 'FIFINE K688', type: 'DYNAMIC', band: '50 Hz–16 kHz', tag: 'MID SMOOTH',
    description: 'Сдерживает выраженные верхние середины, сохраняя плотность.',
    preset: makePreset('K688 Balanced', 'Стартовая коррекция FIFINE K688.', {
      gateThreshold: -47, highpass: 65, eqBody: 0.8, eqPresence: -1.2, eqAir: 0,
      deEssThreshold: -29, deEssAmount: 0.5, deEssFrequency: 6500,
      compThreshold: -23, compRatio: 3.1, compMakeup: 3,
    }),
  },
  {
    id: 'fifine-k669b', name: 'FIFINE K669B', type: 'CONDENSER', band: '20 Hz–20 kHz', tag: 'ROOM CONTROL',
    description: 'Более строгий гейт, HPF и спокойный верх для чувствительного капсюля.',
    preset: makePreset('K669B Focus', 'Стартовая коррекция FIFINE K669B.', {
      inputGain: -2, noiseReduction: 12, gateThreshold: -41, gateFloor: -46, highpass: 88,
      eqBody: -1.5, eqPresence: 0.5, eqAir: -1.5, deEssThreshold: -30,
      deEssAmount: 0.58, deEssFrequency: 6800, compThreshold: -24,
      compRatio: 2.8, compMakeup: 2.5, reverbMix: 0.025,
    }),
  },
  {
    id: 'fifine-a6-a8', name: 'FIFINE A6 / A8', type: 'CONDENSER', band: 'USB GAMING', tag: 'STREAM READY',
    description: 'Контроль комнаты и сибилянтов для популярных AmpliGame.',
    preset: makePreset('A6/A8 Stream', 'Стартовая коррекция FIFINE A6, A6T, A8 и A8T.', {
      inputGain: -1.5, noiseReduction: 10, gateThreshold: -42, gateFloor: -44, highpass: 85,
      eqBody: -1, eqPresence: 1, eqAir: -1, deEssThreshold: -29,
      deEssAmount: 0.52, deEssFrequency: 6700, compThreshold: -24,
      compRatio: 3, compMakeup: 2.5, reverbMix: 0.03,
    }),
  },
  {
    id: 'fifine-am6', name: 'FIFINE AM6 / AM6T', type: 'CONDENSER', band: '70 Hz–20 kHz', tag: 'CHAT FOCUS',
    description: 'Мягкая первичная настройка для dual-mic denoise и игрового ChatMix.',
    preset: makePreset('AM6 Chat Focus', 'Стартовая коррекция FIFINE AM6 и AM6T.', {
      inputGain: -1.5, noiseReduction: 5, gateThreshold: -44, gateFloor: -34, highpass: 76,
      eqBody: -1, eqPresence: 1.2, eqAir: -0.5, deEssThreshold: -29,
      deEssAmount: 0.48, deEssFrequency: 6500, compThreshold: -24,
      compRatio: 3, compMakeup: 2.5, reverbMix: 0.025,
    }),
  },
  {
    id: 'fifine-k658', name: 'FIFINE K658', type: 'DYNAMIC', band: 'USB · RGB', tag: 'PUNCH',
    description: 'Плотный динамический профиль для игр, подкастов и речи.',
    preset: makePreset('K658 Punch', 'Стартовая коррекция FIFINE K658.', {
      gateThreshold: -47, highpass: 68, eqBody: -1, eqPresence: 1.7, eqAir: 0.5,
      deEssThreshold: -27, deEssAmount: 0.44, compThreshold: -24,
      compRatio: 3.6, compMakeup: 3.5, drive: 0.08,
    }),
  },
  {
    id: 'fifine-t669', name: 'FIFINE T669', type: 'CONDENSER', band: '20 Hz–20 kHz', tag: 'HARSHNESS TAME',
    description: 'Смягчает яркий верх и напористую середину, подтягивает низ.',
    preset: makePreset('T669 Smooth', 'Стартовая коррекция FIFINE T669.', {
      inputGain: -1, noiseReduction: 11, gateThreshold: -43, gateFloor: -45, highpass: 80,
      eqBody: 0.5, eqPresence: -1.8, eqAir: -1.2, deEssThreshold: -31,
      deEssAmount: 0.6, deEssFrequency: 6500, compThreshold: -25,
      compRatio: 2.8, compMakeup: 2.5, reverbMix: 0.035,
    }),
  },
  {
    id: 'fifine-tank3', name: 'FIFINE Tank3', type: 'DYNAMIC', band: 'USB / XLR', tag: 'NEUTRAL START',
    description: 'Лёгкая коррекция для нейтрального динамического характера.',
    preset: makePreset('Tank3 Neutral', 'Стартовая коррекция FIFINE Tank3.', {
      gateThreshold: -48, highpass: 65, eqBody: 0, eqPresence: 0.8, eqAir: 0.5,
      deEssThreshold: -27, deEssAmount: 0.38, compThreshold: -23,
      compRatio: 3, compMakeup: 3,
    }),
  },
];

const VOICE_MODES = {
  natural: { title: 'Natural', description: 'Чистый тракт без изменения высоты.', enabled: false, params: { voicePitch: 0, voiceMix: 0, robotAmount: 0, drive: 0.06 } },
  deep: { title: 'Deep', description: 'Более низкий кинематографичный тембр.', enabled: true, params: { voicePitch: -4.5, voiceMix: 0.82, robotAmount: 0, drive: 0.1 } },
  anime: { title: 'Anime', description: 'Лёгкий высокий персонажный голос.', enabled: true, params: { voicePitch: 4, voiceMix: 0.76, robotAmount: 0, drive: 0.04 } },
  robot: { title: 'Robot', description: 'Кольцевая модуляция с синтетическим тоном.', enabled: true, params: { voicePitch: -1, voiceMix: 0.34, robotAmount: 0.86, robotRate: 72, drive: 0.16 } },
  radio: { title: 'Radio', description: 'Сжатый переговорный характер с лёгкой модуляцией.', enabled: true, params: { voicePitch: 0, voiceMix: 0, robotAmount: 0.13, robotRate: 44, drive: 0.38, highpass: 180, eqBody: -4, eqPresence: 3, eqAir: -6 } },
};

const state = loadState();
let activePresetId = state.activePresetId || 'am8-natural';
let activeVoiceMode = 'natural';
let animationFrame = 0;
let recordStartedAt = 0;
let recordTimer = 0;
let calibrationRunning = false;
let startupAudio = null;
let mikoChannel = null;
let mikoDiagnosticTimer = 0;

function loadState() {
  const fallback = {
    params: { ...DEFAULT_PARAMS }, enabled: { ...DEFAULT_ENABLED }, theme: 'sakura',
    anime: true, motion: true, sound: true, autoStartAudio: true, lowLatency: true, autoUpdate: true,
    mikoEnabled: true, mikoProactive: true, deviceId: '', activePresetId: 'am8-natural', customPresets: [],
  };
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return fallback;
    return {
      ...fallback,
      ...parsed,
      params: sanitiseParams(parsed.params, fallback.params),
      enabled: { ...fallback.enabled, ...(parsed.enabled || {}) },
      customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets.slice(0, 20) : [],
    };
  } catch {
    return fallback;
  }
}

function sanitiseParams(candidate, fallback = DEFAULT_PARAMS) {
  const result = { ...fallback };
  for (const key of Object.keys(DEFAULT_PARAMS)) {
    const value = Number(candidate?.[key]);
    if (Number.isFinite(value)) result[key] = value;
  }
  return result;
}

function saveState() {
  state.activePresetId = activePresetId;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatValue(name, value) {
  const plus = (number, digits = 1) => `${number > 0 ? '+' : number < 0 ? '−' : ''}${Math.abs(number).toFixed(digits)} dB`;
  if (['inputGain', 'eqBody', 'eqPresence', 'eqAir', 'compMakeup', 'masterGain'].includes(name)) return plus(value);
  if (['gateThreshold', 'gateFloor', 'deEssThreshold', 'compThreshold', 'limiterThreshold'].includes(name)) return `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(0)} dB`;
  if (name === 'noiseReduction') return `${Math.round(value)} dB`;
  if (name === 'bassEnhance') return `${value > 0 ? '+' : ''}${value.toFixed(1)} dB`;
  if (name === 'compRatio') return `${value.toFixed(1)}:1`;
  if (name === 'highpass') return `${Math.round(value)} Hz`;
  if (name === 'deEssFrequency') return `${(value / 1000).toFixed(1)} kHz`;
  if (name === 'voicePitch') return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)} st`;
  if (['voiceMix', 'robotAmount', 'drive', 'reverbMix', 'delayMix', 'exciterAmount'].includes(name)) return `${Math.round(value * 100)}%`;
  if (name === 'robotRate') return `${Math.round(value)} Hz`;
  if (name === 'delayTime') return `${Math.round(value * 1000)} ms`;
  return String(value);
}

function syncParamUI(name) {
  const value = state.params[name];
  document.querySelectorAll(`[data-param="${name}"]`).forEach((input) => {
    input.value = value;
    const min = Number(input.min);
    const max = Number(input.max);
    const percent = (value - min) / (max - min);
    const knob = input.closest('.knob');
    if (knob) {
      knob.style.setProperty('--knob-fill', `${clamp(percent, 0, 1) * 270}deg`);
      knob.style.setProperty('--knob-angle', `${-135 + clamp(percent, 0, 1) * 270}deg`);
    }
  });
  document.querySelectorAll(`[data-value-for="${name}"]`).forEach((output) => { output.textContent = formatValue(name, value); });
}

function setParam(name, value, persist = true) {
  if (!(name in DEFAULT_PARAMS)) return;
  state.params[name] = Number(value);
  engine.setParam(name, value);
  syncParamUI(name);
  if (['highpass', 'eqBody', 'eqPresence', 'eqAir'].includes(name)) drawEq();
  if (persist) saveState();
}

function syncModuleUI(name) {
  const enabled = state.enabled[name] !== false;
  document.querySelectorAll(`[data-module="${name}"]`).forEach((button) => button.classList.toggle('is-on', enabled));
  document.querySelectorAll(`[data-module-card="${name}"]`).forEach((card) => card.classList.toggle('is-bypassed', !enabled));
  if (name === 'voice') {
    const toggle = document.querySelector('#voiceEnableToggle');
    if (toggle) toggle.checked = enabled;
  }
}

function setModule(name, enabled, persist = true) {
  state.enabled[name] = Boolean(enabled);
  engine.setModuleEnabled(name, enabled);
  syncModuleUI(name);
  if (persist) saveState();
}

function syncPresetIdentity(preset) {
  const name = String(preset?.name || 'Пользовательский');
  const description = String(preset?.description || 'Пользовательская настройка текущей цепочки.');
  document.querySelector('#activePresetLabel').textContent = name;
  document.querySelector('#heroProfileLabel').textContent = `ПРОФИЛЬ · ${name.toLocaleUpperCase('ru-RU')}`;
  document.querySelector('#heroProfileDescription').textContent = `${description} Короткая калибровка подстроит гейт и усиление под комнату и голос.`;
}

function applyPreset(preset, id) {
  state.params = sanitiseParams(preset.params, DEFAULT_PARAMS);
  state.enabled = { ...DEFAULT_ENABLED, ...(preset.enabled || {}) };
  activePresetId = id;
  Object.keys(state.params).forEach((name) => {
    engine.setParam(name, state.params[name]);
    syncParamUI(name);
  });
  Object.keys(state.enabled).forEach((name) => {
    engine.setModuleEnabled(name, state.enabled[name]);
    syncModuleUI(name);
  });
  syncPresetIdentity(preset);
  document.querySelectorAll('[data-preset]').forEach((card) => card.classList.toggle('is-active', card.dataset.preset === id));
  drawEq();
  saveState();
  toast('Профиль применён', preset.name, 'success');
}

function renderMicrophonePresets() {
  const grid = document.querySelector('#microphonePresetGrid');
  grid.replaceChildren();
  MICROPHONE_PRESETS.forEach((item) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'mic-preset panel';
    card.dataset.preset = item.id;
    const header = document.createElement('header');
    const type = document.createElement('span');
    type.className = 'mic-type'; type.textContent = item.type;
    const band = document.createElement('span');
    band.className = 'mic-band'; band.textContent = item.band;
    header.append(type, band);
    const title = document.createElement('h3'); title.textContent = item.name;
    const description = document.createElement('p'); description.textContent = item.description;
    const footer = document.createElement('footer');
    const tag = document.createElement('b'); tag.textContent = item.tag;
    const action = document.createElement('span'); action.textContent = 'ПРИМЕНИТЬ →';
    footer.append(tag, action);
    card.append(header, title, description, footer);
    card.addEventListener('click', () => applyPreset(item.preset, item.id));
    grid.append(card);
  });
}

function renderCustomPresets() {
  const grid = document.querySelector('#customPresetGrid');
  grid.replaceChildren();
  state.customPresets.forEach((preset, index) => {
    const card = document.createElement('article'); card.className = 'custom-card panel';
    const title = document.createElement('h3'); title.textContent = preset.name;
    const text = document.createElement('p'); text.textContent = 'Пользовательский снимок цепочки';
    const apply = document.createElement('button'); apply.className = 'button button--ghost'; apply.textContent = 'Применить';
    apply.addEventListener('click', () => applyPreset(preset, `custom-${index}`));
    card.append(title, text, apply); grid.append(card);
  });
}

async function refreshDevices(preferred = state.deviceId) {
  const select = document.querySelector('#inputDevice');
  try {
    const devices = await engine.listInputs();
    select.replaceChildren();
    if (!devices.length) {
      select.add(new Option('Микрофоны не найдены', ''));
      document.querySelector('#deviceState strong').textContent = 'Нет микрофона';
      document.querySelector('#sessionLabel').textContent = 'НЕТ ВХОДА';
      return [];
    }
    devices.forEach((device, index) => select.add(new Option(device.label || `Микрофон ${index + 1}`, device.deviceId)));
    if (devices.some((device) => device.deviceId === preferred)) select.value = preferred;
    state.deviceId = select.value;
    saveState();
    return devices;
  } catch (error) {
    toast('Не удалось прочитать устройства', error.message, 'error');
    document.querySelector('#deviceState strong').textContent = 'Ошибка устройств';
    document.querySelector('#sessionLabel').textContent = 'ОШИБКА';
    return [];
  }
}

function friendlyMediaError(error) {
  if (error.name === 'NotAllowedError') return 'Доступ к микрофону запрещён. Разрешите его в настройках Windows.';
  if (error.name === 'NotFoundError') return 'Подходящий микрофон не найден.';
  if (error.name === 'OverconstrainedError') return 'Выбранное устройство больше недоступно. Обновите список.';
  return error.message || 'Не удалось запустить аудиодвижок.';
}

async function startEngine() {
  const button = document.querySelector('#engineButton');
  button.disabled = true;
  button.classList.add('is-loading');
  button.querySelector('b').textContent = 'Инициализация';
  try {
    const info = await engine.start(document.querySelector('#inputDevice').value, state.params, state.enabled, { lowLatency: state.lowLatency });
    document.querySelector('#formatLabel').textContent = `${Math.round(info.sampleRate / 1000)} kHz · ${info.channelCount === 1 ? 'mono' : `${info.channelCount} ch`}`;
    document.querySelector('#latencyLabel').textContent = info.latencyMs ? `DSP ≈ ${info.latencyMs} ms` : 'low latency';
    document.querySelector('#sessionLabel').textContent = 'LIVE';
    document.querySelector('.session-badge').classList.add('is-live');
    document.querySelector('#deviceState').classList.add('is-live');
    document.querySelector('#deviceState strong').textContent = 'Работает';
    button.classList.add('is-live');
    button.querySelector('b').textContent = 'Остановить';
    document.querySelector('#recordButton').disabled = false;
    document.querySelector('#monitorToggle').checked = false;
    await refreshDevices(document.querySelector('#inputDevice').value);
    toast('Аудиодвижок запущен', info.deviceLabel, 'success');
  } catch (error) {
    await engine.stop();
    document.querySelector('#sessionLabel').textContent = 'НЕТ ДОСТУПА';
    document.querySelector('#latencyLabel').textContent = 'проверьте микрофон';
    document.querySelector('#deviceState').classList.remove('is-live');
    document.querySelector('#deviceState strong').textContent = 'Нужен доступ';
    toast('Микрофон не запущен', friendlyMediaError(error), 'error');
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
    if (!engine.running) button.querySelector('b').textContent = 'Запустить';
  }
}

async function stopEngine() {
  if (engine.mediaRecorder?.state === 'recording') await stopRecording();
  await engine.stop();
  document.querySelector('#sessionLabel').textContent = 'ГОТОВ';
  document.querySelector('#latencyLabel').textContent = '— ms';
  document.querySelector('.session-badge').classList.remove('is-live');
  document.querySelector('#deviceState').classList.remove('is-live');
  document.querySelector('#deviceState strong').textContent = 'Готов к запуску';
  document.querySelector('#engineButton').classList.remove('is-live');
  document.querySelector('#engineButton b').textContent = 'Запустить';
  document.querySelector('#recordButton').disabled = true;
  document.querySelector('#monitorToggle').checked = false;
  document.querySelector('#formatLabel').textContent = '48 kHz · mono';
}

async function toggleEngine() {
  if (engine.running) await stopEngine(); else await startEngine();
}

async function startRecording() {
  if (!engine.startRecording()) return;
  recordStartedAt = Date.now();
  const button = document.querySelector('#recordButton');
  button.classList.add('is-recording');
  recordTimer = window.setInterval(() => {
    const seconds = Math.floor((Date.now() - recordStartedAt) / 1000);
    document.querySelector('#recordLabel').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  }, 250);
}

async function stopRecording() {
  window.clearInterval(recordTimer);
  const blob = await engine.stopRecording();
  document.querySelector('#recordButton').classList.remove('is-recording');
  document.querySelector('#recordLabel').textContent = 'Начать';
  if (!blob) return;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (window.voxMikoDesktop?.saveRecording) {
    const result = await window.voxMikoDesktop.saveRecording(bytes, `VoxMiko-${stamp}`);
    if (result?.ok) toast('Запись сохранена', result.filePath, 'success');
  } else {
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `VoxMiko-${stamp}.webm`; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}

function switchView(name) {
  document.querySelectorAll('.view').forEach((view) => view.classList.toggle('is-active', view.dataset.view === name));
  document.querySelectorAll('.main-nav .nav-item').forEach((button) => button.classList.toggle('is-active', button.dataset.viewTarget === name));
  document.querySelector(`[data-view="${name}"]`)?.scrollTo({ top: 0 });
}

function setTheme(theme) {
  if (!['sakura', 'midnight', 'polar'].includes(theme)) return;
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('[data-theme-choice]').forEach((button) => button.classList.toggle('is-active', button.dataset.themeChoice === theme));
  drawEq(); saveState();
}

function setVoiceMode(modeName) {
  const mode = VOICE_MODES[modeName];
  if (!mode) return;
  activeVoiceMode = modeName;
  setModule('voice', mode.enabled, false);
  Object.entries(mode.params).forEach(([name, value]) => setParam(name, value, false));
  document.querySelectorAll('[data-voice-mode]').forEach((button) => button.classList.toggle('is-active', button.dataset.voiceMode === modeName));
  document.querySelector('#voiceModeTitle').textContent = mode.title;
  document.querySelector('#voiceModeDescription').textContent = mode.description;
  saveState();
  toast('Voice Forge', `${mode.title}: ${mode.description}`, 'success');
}

function drawEq() {
  const canvas = document.querySelector('#eqCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const width = canvas.width; const height = canvas.height;
  const css = getComputedStyle(document.documentElement);
  const line = css.getPropertyValue('--line').trim();
  const accent = css.getPropertyValue('--accent').trim();
  const accent2 = css.getPropertyValue('--accent-2').trim();
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = line; ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += width / 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
  for (let y = 0; y <= height; y += height / 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  const responseAt = (frequency) => {
    const hp = frequency < state.params.highpass ? -12 * Math.log2(state.params.highpass / frequency) : 0;
    const bell = (center, widthOct, gain) => gain * Math.exp(-0.5 * (Math.log2(frequency / center) / widthOct) ** 2);
    const air = state.params.eqAir / (1 + Math.exp(-4 * Math.log2(frequency / 9200)));
    return clamp(hp + bell(260, 0.75, state.params.eqBody) + bell(3200, 0.9, state.params.eqPresence) + air, -18, 12);
  };
  const gradient = ctx.createLinearGradient(0, 0, width, 0); gradient.addColorStop(0, accent2); gradient.addColorStop(1, accent);
  ctx.beginPath();
  for (let x = 0; x < width; x += 2) {
    const frequency = 20 * (1000 ** (x / width));
    const y = height * (0.4 - responseAt(frequency) / 30);
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = gradient; ctx.lineWidth = 3; ctx.shadowColor = accent; ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
}

function drawSpectrum() {
  const canvas = document.querySelector('#spectrumCanvas');
  const ctx = canvas.getContext('2d');
  const width = canvas.width; const height = canvas.height;
  const css = getComputedStyle(document.documentElement);
  const line = css.getPropertyValue('--line').trim();
  const accent = css.getPropertyValue('--accent').trim();
  const accent2 = css.getPropertyValue('--accent-2').trim();
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = line; ctx.lineWidth = 1;
  for (let y = 0; y <= height; y += height / 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  const spectrum = engine.getSpectrum();
  const gradient = ctx.createLinearGradient(0, 0, width, 0); gradient.addColorStop(0, accent2); gradient.addColorStop(1, accent);
  ctx.beginPath();
  for (let x = 0; x < width; x += 2) {
    let magnitude;
    if (spectrum) {
      const frequency = 20 * (1000 ** (x / width));
      const bin = Math.min(spectrum.length - 1, Math.floor((frequency / 24000) * spectrum.length));
      magnitude = spectrum[bin] / 255;
    } else {
      magnitude = 0.045 + Math.sin(x * 0.025 + performance.now() * 0.0005) * 0.012;
    }
    const y = height - magnitude * height * 0.94;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = gradient; ctx.lineWidth = 2.5; ctx.shadowColor = accent2; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
  ctx.lineTo(width, height); ctx.lineTo(0, height); ctx.closePath();
  const fill = ctx.createLinearGradient(0, 0, 0, height); fill.addColorStop(0, `${accent}33`); fill.addColorStop(1, `${accent2}00`); ctx.fillStyle = fill; ctx.fill();
}

function animate() {
  drawSpectrum();
  const metrics = engine.getMetrics();
  const meterPercent = (db) => clamp((db + 60) / 60, 0, 1) * 100;
  document.querySelector('#inputMeter').style.height = `${meterPercent(metrics.inputPeak)}%`;
  document.querySelector('#outputMeter').style.height = `${meterPercent(metrics.outputPeak)}%`;
  document.querySelector('#inputDb').textContent = metrics.inputDb <= -80 ? '−∞' : `${Math.round(metrics.inputDb)} dB`;
  document.querySelector('#outputDb').textContent = metrics.outputDb <= -80 ? '−∞' : `${Math.round(metrics.outputDb)} dB`;
  document.querySelector('#headroomLabel').textContent = metrics.inputPeak <= -80 ? '— dB' : `${Math.max(0, -metrics.inputPeak).toFixed(1)} dB`;
  document.querySelector('#compressionMeter').style.width = `${clamp(metrics.compression / 18, 0, 1) * 100}%`;
  document.querySelector('#compressionLabel').textContent = `${metrics.compression.toFixed(1)} dB`;
  document.querySelector('#gateIndicator').style.setProperty('--gate-open', `${clamp(metrics.gateGain, 0, 1) * 100}%`);
  animationFrame = requestAnimationFrame(animate);
}

function toast(title, message, type = '') {
  const item = document.createElement('div'); item.className = `toast ${type ? `is-${type}` : ''}`;
  const strong = document.createElement('strong'); strong.textContent = title;
  const span = document.createElement('span'); span.textContent = message;
  item.append(strong, span); document.querySelector('#toastStack').append(item);
  window.setTimeout(() => item.remove(), 4300);
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function setUpdateProgress(percent, label) {
  const progress = document.querySelector('#updateProgress');
  progress.hidden = false;
  progress.querySelector('i').style.width = `${clamp(Number(percent) || 0, 0, 100)}%`;
  progress.querySelector('span').textContent = label;
  progress.querySelector('b').textContent = `${Math.round(Number(percent) || 0)}%`;
}

async function downloadAvailableUpdate() {
  const action = document.querySelector('#updateActionButton');
  action.disabled = true;
  action.textContent = 'Загрузка…';
  setUpdateProgress(0, 'Подготовка и проверка SHA-256');
  const result = await window.voxMikoDesktop?.downloadUpdate?.();
  if (!result?.ok) {
    action.disabled = false;
    action.textContent = 'Повторить загрузку';
    document.querySelector('#updateStatusChip').textContent = 'ОШИБКА';
    document.querySelector('#updateDescription').textContent = result?.message || 'Не удалось скачать обновление.';
    toast('Обновление не загружено', result?.message || 'Проверьте интернет-соединение.', 'error');
    return;
  }
  setUpdateProgress(100, 'SHA-256 подтверждён · готово к установке');
  document.querySelector('#updateStatusChip').textContent = 'ПРОВЕРЕНО';
  document.querySelector('#updateDescription').textContent = `Версия ${result.version} скачана и проверена. Установка откроется в фирменном мастере VoxMiko.`;
  action.disabled = false;
  action.dataset.action = 'install';
  action.textContent = 'Установить и перезапустить';
  toast('Обновление готово', `Версия ${result.version} прошла проверку SHA-256.`, 'success');
}

async function checkForUpdates({ silent = false, autoDownload = false } = {}) {
  if (!window.voxMikoDesktop?.checkForUpdates) return;
  const checkButton = document.querySelector('#checkUpdateButton');
  const action = document.querySelector('#updateActionButton');
  checkButton.disabled = true;
  checkButton.textContent = 'Проверка…';
  document.querySelector('#updateStatusChip').textContent = 'ПОИСК';
  const result = await window.voxMikoDesktop.checkForUpdates();
  checkButton.disabled = false;
  checkButton.textContent = 'Проверить сейчас';
  if (result.status === 'available') {
    document.querySelector('#updateStatusChip').textContent = `v${result.version}`;
    document.querySelector('#updateDescription').textContent = `Доступна версия ${result.version} · ${formatBytes(result.size)}. Скачивание идёт только с публичного GitHub Release.`;
    action.hidden = false;
    action.disabled = false;
    action.dataset.action = 'download';
    action.textContent = 'Скачать обновление';
    if (!silent) toast('Найдено обновление', `VoxMiko Studio ${result.version}`, 'success');
    if (autoDownload) await downloadAvailableUpdate();
    return;
  }
  action.hidden = true;
  if (result.status === 'up-to-date') {
    document.querySelector('#updateStatusChip').textContent = 'АКТУАЛЬНО';
    document.querySelector('#updateDescription').textContent = `Установлена актуальная версия ${result.currentVersion}.`;
    if (!silent) toast('Обновлений нет', 'Установлена последняя доступная версия.', 'success');
  } else {
    document.querySelector('#updateStatusChip').textContent = 'НЕТ СВЯЗИ';
    document.querySelector('#updateDescription').textContent = result.message || 'Сервер обновлений временно недоступен. Приложение продолжит работать офлайн.';
    if (!silent) toast('Проверка не удалась', result.message || 'Проверьте интернет-соединение.', 'error');
  }
}

async function handleUpdateAction() {
  const action = document.querySelector('#updateActionButton');
  if (action.dataset.action !== 'install') {
    await downloadAvailableUpdate();
    return;
  }
  action.disabled = true;
  action.textContent = 'Запуск установщика…';
  if (engine.running) await stopEngine();
  const result = await window.voxMikoDesktop?.installUpdate?.();
  if (!result?.ok) {
    action.disabled = false;
    action.textContent = 'Установить и перезапустить';
    toast('Установка не запущена', result?.message || 'Повторите попытку.', 'error');
  }
}

function getMikoContext() {
  const select = document.querySelector('#inputDevice');
  return {
    running: engine.running,
    deviceLabel: select?.selectedOptions?.[0]?.textContent || '',
    profile: document.querySelector('#activePresetLabel')?.textContent || 'Пользовательский',
    lowLatency: state.lowLatency,
    params: { ...state.params },
    enabled: { ...state.enabled },
    metrics: engine.getMetrics(),
  };
}

function updateMikoMemoryLabel() {
  const stats = mikoBrain.memoryStats();
  const size = stats.bytes < 1024 ? `${stats.bytes} Б` : `${(stats.bytes / 1024).toFixed(1)} КБ`;
  document.querySelectorAll('[data-miko-memory]').forEach((label) => { label.textContent = `Память ${size} · ${stats.facts} связей`; });
  mikoChannel?.postMessage({ type: 'memory', stats: { ...stats, size } });
}

function setMikoOpen(open) {
  const hud = document.querySelector('#mikoHud');
  if (!hud || !state.mikoEnabled) return;
  hud.classList.toggle('is-open', open);
  document.querySelector('#mikoPanel').hidden = !open;
  document.querySelector('#mikoLauncher').setAttribute('aria-expanded', String(open));
  if (open) {
    hud.classList.remove('has-advice');
    document.querySelector('#mikoAdviceBubble').hidden = true;
    window.setTimeout(() => document.querySelector('#mikoInput')?.focus(), 60);
  }
}

function appendMikoMessage(role, text, options = {}) {
  const log = document.querySelector('#mikoMessages');
  if (!log) return;
  const item = document.createElement('article');
  item.className = `miko-message miko-message--${role}`;
  const copy = document.createElement('p'); copy.textContent = text;
  item.append(copy);
  if (Array.isArray(options.actions) && options.actions.length) {
    const actions = document.createElement('div'); actions.className = 'miko-message-actions';
    options.actions.forEach((actionId) => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.mikoAction = actionId; button.textContent = mikoActionLabel(actionId);
      actions.append(button);
    });
    item.append(actions);
  }
  if (role === 'assistant' && options.id) {
    const feedback = document.createElement('div'); feedback.className = 'miko-feedback';
    const label = document.createElement('span'); label.textContent = 'Это помогло?';
    const yes = document.createElement('button'); yes.type = 'button'; yes.textContent = 'Да'; yes.dataset.mikoFeedback = 'yes'; yes.dataset.exchangeId = options.id;
    const no = document.createElement('button'); no.type = 'button'; no.textContent = 'Нет'; no.dataset.mikoFeedback = 'no'; no.dataset.exchangeId = options.id;
    feedback.append(label, yes, no); item.append(feedback);
  }
  log.append(item);
  while (log.children.length > 24) log.firstElementChild?.remove();
  log.scrollTop = log.scrollHeight;
}

function serialiseMikoResponse(response, requestId = '') {
  return {
    type: 'response', requestId, id: response.id, text: response.text,
    intent: response.intent, confidence: response.confidence,
    actions: response.actions.map((id) => ({ id, label: mikoActionLabel(id) })),
  };
}

function askMiko(text, { requestId = '', mirror = true } = {}) {
  const query = String(text || '').trim().slice(0, 500);
  if (!query) return null;
  if (mirror) appendMikoMessage('user', query);
  const response = mikoBrain.respond(query, getMikoContext());
  if (mirror) appendMikoMessage('assistant', response.text, { id: response.id, actions: response.actions });
  updateMikoMemoryLabel();
  mikoChannel?.postMessage(serialiseMikoResponse(response, requestId));
  return response;
}

async function executeMikoAction(actionId, { announce = true } = {}) {
  let message = 'Готово.';
  switch (actionId) {
    case 'start-audio':
      if (!engine.running) await startEngine();
      message = engine.running ? 'Аудиотракт запущен. Я продолжу наблюдать за уровнями.' : 'Запуск не удался — проверьте разрешение микрофона Windows.';
      break;
    case 'refresh-devices': {
      const devices = await refreshDevices(document.querySelector('#inputDevice').value);
      message = devices.length ? `Нашла входов: ${devices.length}. Выбран ${document.querySelector('#inputDevice').selectedOptions[0]?.textContent}.` : 'Входы не найдены. Переподключите USB и проверьте доступ Windows.';
      break;
    }
    case 'open-profiles': switchView('profiles'); setMikoOpen(false); message = 'Открыла библиотеку профилей.'; break;
    case 'run-calibration':
      setMikoOpen(false); document.querySelector('#calibrationDialog').showModal(); message = 'Калибровка готова. Начните с трёх секунд тишины.'; break;
    case 'reduce-input':
      setParam('inputGain', clamp(state.params.inputGain - 3, -24, 18)); message = `Trim уменьшен до ${state.params.inputGain.toFixed(1)} dB.`; break;
    case 'boost-input':
      setParam('inputGain', clamp(state.params.inputGain + 2, -24, 18)); message = `Trim увеличен до ${state.params.inputGain.toFixed(1)} dB. Проверьте громкую фразу.`; break;
    case 'reduce-noise': {
      const target = state.params.noiseReduction > 15 ? 12 : Math.min(15, state.params.noiseReduction + 3);
      setParam('noiseReduction', target); setModule('denoise', true); message = `Noise Reduction установлен на ${target.toFixed(0)} dB.`; break;
    }
    case 'soften-gate':
      setParam('gateThreshold', Math.max(-60, state.params.gateThreshold - 4)); message = `Gate смягчён до ${state.params.gateThreshold.toFixed(0)} dB.`; break;
    case 'enable-low-latency':
      state.lowLatency = true; document.querySelector('#lowLatencyToggle').checked = true; saveState();
      if (engine.running) { await stopEngine(); await startEngine(); }
      message = 'Low Latency включён. Pitch-shift обходится, основные DSP-модули активны.'; break;
    case 'tame-sibilance':
      setModule('deesser', true); setParam('deEssAmount', Math.min(0.78, state.params.deEssAmount + 0.12)); message = `De-Esser Amount: ${Math.round(state.params.deEssAmount * 100)}%.`; break;
    case 'open-plugins': switchView('plugins'); setMikoOpen(false); message = 'Открыла стойку плагинов.'; break;
    case 'open-voice': switchView('voice'); setMikoOpen(false); message = 'Открыла Voice Forge.'; break;
    case 'record-test':
      switchView('studio'); setMikoOpen(false); document.querySelector('#recordButton').classList.add('is-attention');
      window.setTimeout(() => document.querySelector('#recordButton').classList.remove('is-attention'), 3000);
      message = 'Открыла студию и подсветила запись. Запишите одинаковую фразу на 10–20 секунд.'; break;
    case 'check-update': switchView('settings'); setMikoOpen(false); await checkForUpdates(); message = 'Проверка канала обновлений завершена.'; break;
    default: message = 'Это действие пока недоступно.'; break;
  }
  mikoBrain.recordAction(actionId);
  updateMikoMemoryLabel();
  if (announce) appendMikoMessage('assistant', message);
  mikoChannel?.postMessage({ type: 'action-result', actionId, message, context: getMikoContext() });
  return message;
}

function initialiseMikoChannel() {
  if (!('BroadcastChannel' in window)) return;
  mikoChannel = new BroadcastChannel('voxmiko-miko');
  mikoChannel.addEventListener('message', async (event) => {
    const data = event.data || {};
    if (data.type === 'ready' || data.type === 'request-context') {
      mikoChannel.postMessage({ type: 'snapshot', context: getMikoContext(), recent: mikoBrain.getRecent().slice(-8) });
      updateMikoMemoryLabel();
    }
    if (data.type === 'query') askMiko(data.text, { requestId: data.requestId, mirror: true });
    if (data.type === 'action') await executeMikoAction(data.actionId, { announce: true });
    if (data.type === 'feedback') { mikoBrain.feedback(data.exchangeId, Boolean(data.helpful)); updateMikoMemoryLabel(); }
  });
}

function runMikoDiagnostics() {
  if (!state.mikoEnabled || !state.mikoProactive) return;
  const advice = mikoBrain.diagnose(getMikoContext());
  if (!advice) return;
  appendMikoMessage('assistant', advice.text, { actions: advice.actions });
  const bubble = document.querySelector('#mikoAdviceBubble');
  bubble.querySelector('span').textContent = advice.text;
  bubble.hidden = false;
  document.querySelector('#mikoHud').classList.add('has-advice');
  mikoChannel?.postMessage({ type: 'advice', text: advice.text, actions: advice.actions.map((id) => ({ id, label: mikoActionLabel(id) })) });
}

function initialiseMikoAssistant() {
  const hud = document.querySelector('#mikoHud');
  hud.hidden = !state.mikoEnabled;
  document.querySelector('#mikoToggle').checked = state.mikoEnabled;
  document.querySelector('#mikoProactiveToggle').checked = state.mikoProactive;
  const recent = mikoBrain.getRecent().slice(-6);
  if (recent.length) recent.forEach((message) => appendMikoMessage(message.role === 'miko' ? 'assistant' : 'user', message.text));
  else appendMikoMessage('assistant', 'Я Мико. Работаю полностью локально и могу помочь настроить микрофон, плагины, задержку и профили. Спросите меня о звуке.');
  updateMikoMemoryLabel();
  initialiseMikoChannel();
  window.clearInterval(mikoDiagnosticTimer);
  mikoDiagnosticTimer = window.setInterval(runMikoDiagnostics, 5000);
}

function playStartupSound() {
  if (!state.sound) return;
  try {
    startupAudio = new Audio('./assets/startup.wav');
    startupAudio.volume = 0.28;
    startupAudio.addEventListener('ended', () => { startupAudio = null; }, { once: true });
    startupAudio.play().catch(() => { startupAudio = null; });
  } catch {
    startupAudio = null;
  }
}

async function collectLevel(durationMs, onProgress) {
  const samples = [];
  const started = performance.now();
  while (performance.now() - started < durationMs) {
    const elapsed = performance.now() - started;
    const metrics = engine.getMetrics();
    if (metrics.inputDb > -115) samples.push(metrics.inputDb);
    onProgress?.(elapsed / durationMs);
    await wait(50);
  }
  samples.sort((a, b) => a - b);
  return samples.length ? samples[Math.floor(samples.length * 0.65)] : -80;
}

function setCalibrationStep(index, title, instruction) {
  document.querySelector('#calibrationTitle').textContent = title;
  document.querySelector('#calibrationInstruction').textContent = instruction;
  document.querySelectorAll('.calibration-steps span').forEach((step, stepIndex) => step.classList.toggle('is-active', stepIndex === index));
}

function setCalibrationProgress(progress, label) {
  document.querySelector('#calibrationProgress').style.strokeDashoffset = String(327 * (1 - clamp(progress, 0, 1)));
  document.querySelector('#calibrationCountdown').textContent = label;
}

async function runCalibration() {
  if (calibrationRunning) return;
  calibrationRunning = true;
  const startButton = document.querySelector('#startCalibration'); startButton.disabled = true;
  try {
    if (!engine.running) await startEngine();
    if (!engine.running) throw new Error('Сначала разрешите доступ к микрофону.');
    setCalibrationStep(0, 'Слушаем комнату', 'Не говорите и не трогайте стол в течение трёх секунд.');
    const noise = await collectLevel(3000, (progress) => setCalibrationProgress(progress, String(Math.max(1, Math.ceil(3 * (1 - progress))))));
    setCalibrationStep(1, 'Теперь ваш голос', 'Говорите обычной громкостью: «VoxMiko настраивает мой микрофон».');
    const voice = await collectLevel(5000, (progress) => setCalibrationProgress(progress, String(Math.max(1, Math.ceil(5 * (1 - progress))))));
    if (voice < noise + 5) throw new Error('Голос почти не отличается от шума. Приблизьте микрофон и повторите.');
    const gate = clamp(Math.round(noise + 8), -58, -28);
    const trimDelta = clamp(-20 - voice, -8, 8);
    const inputGain = clamp(state.params.inputGain + trimDelta, -12, 12);
    const threshold = clamp(Math.round(voice + 5), -32, -14);
    setParam('gateThreshold', gate, false);
    setParam('inputGain', inputGain, false);
    setParam('compThreshold', threshold, false);
    saveState();
    setCalibrationStep(2, 'Профиль готов', `Шум ${Math.round(noise)} dBFS · голос ${Math.round(voice)} dBFS. Гейт, trim и компрессор скорректированы.`);
    setCalibrationProgress(1, '✓');
    toast('Калибровка завершена', `Gate ${gate} dB · Trim ${formatValue('inputGain', inputGain)}`, 'success');
    startButton.textContent = 'Готово';
    startButton.disabled = false;
    startButton.onclick = () => document.querySelector('#calibrationDialog').close();
  } catch (error) {
    toast('Калибровка прервана', error.message, 'error');
    setCalibrationStep(0, 'Попробуем ещё раз', error.message);
    setCalibrationProgress(0, '!');
    startButton.textContent = 'Повторить'; startButton.disabled = false;
  } finally {
    calibrationRunning = false;
  }
}

async function exportCurrentPreset() {
  const payload = { type: 'voxmiko-preset', version: 1, name: document.querySelector('#activePresetLabel').textContent, params: state.params, enabled: state.enabled };
  if (window.voxMikoDesktop?.exportPreset) {
    const result = await window.voxMikoDesktop.exportPreset(payload);
    if (result?.ok) toast('Пресет экспортирован', result.filePath, 'success');
  } else {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `${payload.name}.voxmiko.json`; link.click();
  }
}

async function importPreset() {
  try {
    let content;
    if (window.voxMikoDesktop?.importPreset) {
      const result = await window.voxMikoDesktop.importPreset();
      if (!result?.ok) return;
      content = result.content;
    } else return;
    const parsed = JSON.parse(content);
    if (parsed.type !== 'voxmiko-preset' || parsed.version !== 1 || !parsed.params) throw new Error('Неподдерживаемый формат пресета.');
    const preset = { name: String(parsed.name || 'Imported').slice(0, 60), params: sanitiseParams(parsed.params), enabled: { ...DEFAULT_ENABLED, ...(parsed.enabled || {}) } };
    applyPreset(preset, 'imported');
  } catch (error) { toast('Импорт не выполнен', error.message, 'error'); }
}

function bindEvents() {
  document.querySelectorAll('[data-window]').forEach((button) => button.addEventListener('click', () => window.voxMikoDesktop?.windowControl(button.dataset.window)));
  document.querySelectorAll('[data-view-target]').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.viewTarget)));
  document.querySelectorAll('[data-param]').forEach((input) => input.addEventListener('input', () => setParam(input.dataset.param, input.value)));
  document.querySelectorAll('[data-module]').forEach((button) => button.addEventListener('click', () => setModule(button.dataset.module, !state.enabled[button.dataset.module])));
  document.querySelectorAll('[data-preset]').forEach((card) => {
    if (SOUND_PRESETS[card.dataset.preset]) card.addEventListener('click', () => applyPreset(SOUND_PRESETS[card.dataset.preset], card.dataset.preset));
  });
  document.querySelectorAll('[data-voice-mode]').forEach((button) => button.addEventListener('click', () => setVoiceMode(button.dataset.voiceMode)));
  document.querySelectorAll('[data-theme-choice]').forEach((button) => button.addEventListener('click', () => setTheme(button.dataset.themeChoice)));
  document.querySelector('#engineButton').addEventListener('click', toggleEngine);
  document.querySelector('#monitorToggle').addEventListener('change', (event) => {
    if (!engine.running) { event.target.checked = false; toast('Мониторинг недоступен', 'Сначала запустите аудиодвижок.', 'error'); return; }
    engine.setMonitoring(event.target.checked);
  });
  document.querySelector('#recordButton').addEventListener('click', () => engine.mediaRecorder?.state === 'recording' ? stopRecording() : startRecording());
  document.querySelector('#inputDevice').addEventListener('change', async (event) => {
    state.deviceId = event.target.value; saveState();
    if (engine.running) { await stopEngine(); await startEngine(); }
  });
  document.querySelector('#voiceEnableToggle').addEventListener('change', (event) => setModule('voice', event.target.checked));
  document.querySelector('#animeToggle').addEventListener('change', (event) => { state.anime = event.target.checked; document.querySelector('#animeVisual').classList.toggle('is-hidden', !state.anime); saveState(); });
  document.querySelector('#motionToggle').addEventListener('change', (event) => { state.motion = event.target.checked; document.body.classList.toggle('motion-off', !state.motion); saveState(); });
  document.querySelector('#soundToggle').addEventListener('change', (event) => {
    state.sound = event.target.checked;
    if (!state.sound && startupAudio) { startupAudio.pause(); startupAudio = null; }
    if (state.sound) playStartupSound();
    saveState();
  });
  document.querySelector('#autoStartToggle').addEventListener('change', async (event) => {
    state.autoStartAudio = event.target.checked;
    saveState();
    if (state.autoStartAudio && !engine.running && document.querySelector('#inputDevice').value) await startEngine();
  });
  document.querySelector('#lowLatencyToggle').addEventListener('change', async (event) => {
    state.lowLatency = event.target.checked;
    saveState();
    if (engine.running) { await stopEngine(); await startEngine(); }
    toast('Режим задержки', state.lowLatency ? 'Low Latency: pitch-shift обходится, DSP использует минимальный буфер.' : 'Balanced: доступны все Voice FX.', 'success');
  });
  document.querySelector('#autoUpdateToggle').addEventListener('change', (event) => {
    state.autoUpdate = event.target.checked;
    saveState();
    if (state.autoUpdate) checkForUpdates({ autoDownload: true });
  });
  document.querySelector('#checkUpdateButton').addEventListener('click', () => checkForUpdates());
  document.querySelector('#updateActionButton').addEventListener('click', handleUpdateAction);
  window.voxMikoDesktop?.onUpdateProgress?.(({ percent, received, total }) => {
    setUpdateProgress(percent, total ? `Скачано ${formatBytes(received)} из ${formatBytes(total)}` : `Скачано ${formatBytes(received)}`);
  });
  document.querySelector('#mikoLauncher').addEventListener('click', () => setMikoOpen(!document.querySelector('#mikoHud').classList.contains('is-open')));
  document.querySelector('#mikoClose').addEventListener('click', () => setMikoOpen(false));
  document.querySelector('#mikoAdviceBubble').addEventListener('click', () => setMikoOpen(true));
  document.querySelector('#mikoDetach').addEventListener('click', () => window.voxMikoDesktop?.openMikoWindow?.());
  document.querySelector('#mikoForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = document.querySelector('#mikoInput');
    const query = input.value.trim();
    if (!query) return;
    input.value = '';
    askMiko(query);
  });
  document.querySelectorAll('[data-miko-prompt]').forEach((button) => button.addEventListener('click', () => askMiko(button.dataset.mikoPrompt)));
  document.querySelector('#mikoMessages').addEventListener('click', async (event) => {
    const action = event.target.closest('[data-miko-action]');
    if (action) { action.disabled = true; await executeMikoAction(action.dataset.mikoAction); }
    const feedback = event.target.closest('[data-miko-feedback]');
    if (feedback) {
      mikoBrain.feedback(feedback.dataset.exchangeId, feedback.dataset.mikoFeedback === 'yes');
      feedback.parentElement.querySelectorAll('button').forEach((button) => { button.disabled = true; });
      feedback.parentElement.querySelector('span').textContent = 'Запомнила';
      updateMikoMemoryLabel();
    }
  });
  document.querySelector('#mikoToggle').addEventListener('change', (event) => {
    state.mikoEnabled = event.target.checked;
    document.querySelector('#mikoHud').hidden = !state.mikoEnabled;
    if (!state.mikoEnabled) setMikoOpen(false);
    saveState();
  });
  document.querySelector('#mikoProactiveToggle').addEventListener('change', (event) => { state.mikoProactive = event.target.checked; saveState(); });
  document.querySelector('#mikoResetMemory').addEventListener('click', () => {
    if (!window.confirm('Сбросить обученную память Мико? Настройки звука и пресеты не изменятся.')) return;
    mikoBrain.resetMemory();
    document.querySelector('#mikoMessages').replaceChildren();
    appendMikoMessage('assistant', 'Память очищена. Начинаю знакомство заново — настройки звука я не меняла.');
    updateMikoMemoryLabel();
  });
  document.querySelector('#calibrateButton').addEventListener('click', () => document.querySelector('#calibrationDialog').showModal());
  document.querySelector('#closeCalibration').addEventListener('click', () => { if (!calibrationRunning) document.querySelector('#calibrationDialog').close(); });
  document.querySelector('#startCalibration').addEventListener('click', runCalibration);
  document.querySelector('#exportPreset').addEventListener('click', exportCurrentPreset);
  document.querySelector('#importPreset').addEventListener('click', importPreset);
  document.querySelector('#saveCustomPreset').addEventListener('click', () => {
    const name = window.prompt('Название пользовательского пресета:', 'Мой голос');
    if (!name?.trim()) return;
    state.customPresets.push({ name: name.trim().slice(0, 60), params: { ...state.params }, enabled: { ...state.enabled } });
    state.customPresets = state.customPresets.slice(-20); saveState(); renderCustomPresets();
    toast('Снимок сохранён', name.trim(), 'success');
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => refreshDevices(document.querySelector('#inputDevice').value));
  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(animationFrame); window.clearInterval(mikoDiagnosticTimer); mikoChannel?.close(); engine.stop();
  });
}

async function initialise() {
  const boot = (percent, label) => {
    document.querySelector('#bootProgress').style.width = `${percent}%`;
    document.querySelector('#bootPercent').textContent = `${percent}%`;
    document.querySelector('#bootStatus').textContent = label;
  };
  playStartupSound();
  boot(12, 'Загрузка интерфейса…');
  await wait(120);
  renderMicrophonePresets(); renderCustomPresets(); bindEvents();
  boot(36, 'Подготовка пресетов FIFINE…');
  Object.keys(state.params).forEach(syncParamUI);
  Object.keys(state.enabled).forEach(syncModuleUI);
  setTheme(state.theme);
  document.querySelector('#animeToggle').checked = state.anime;
  document.querySelector('#animeVisual').classList.toggle('is-hidden', !state.anime);
  document.querySelector('#motionToggle').checked = state.motion;
  document.body.classList.toggle('motion-off', !state.motion);
  document.querySelector('#soundToggle').checked = state.sound;
  document.querySelector('#autoStartToggle').checked = state.autoStartAudio;
  document.querySelector('#lowLatencyToggle').checked = state.lowLatency;
  document.querySelector('#autoUpdateToggle').checked = state.autoUpdate;
  const currentPreset = SOUND_PRESETS[activePresetId] || MICROPHONE_PRESETS.find((item) => item.id === activePresetId)?.preset;
  syncPresetIdentity(currentPreset || { name: 'Custom', description: 'Сохранённая пользовательская настройка.' });
  document.querySelectorAll('[data-preset]').forEach((card) => card.classList.toggle('is-active', card.dataset.preset === activePresetId));
  boot(64, 'Поиск аудиоустройств…');
  const devices = await refreshDevices(state.deviceId);
  if (state.autoStartAudio && devices.length) {
    boot(76, 'Подключение микрофона…');
    await startEngine();
  } else if (devices.length) {
    document.querySelector('#deviceState strong').textContent = 'Готов к запуску';
    document.querySelector('#sessionLabel').textContent = 'ГОТОВ';
  }
  boot(84, 'Проверка DSP-модулей…');
  const version = await window.voxMikoDesktop?.getVersion?.();
  if (version) {
    document.querySelector('#versionLabel').textContent = `v${version} · EXPERIMENTAL`;
    document.querySelector('#currentUpdateVersion').textContent = `v${version}`;
  }
  boot(92, 'Запуск локального помощника Мико…');
  initialiseMikoAssistant();
  drawEq(); animate();
  boot(100, 'Студия готова');
  await wait(520);
  document.querySelector('#bootScreen').classList.add('is-ready');
  window.setTimeout(() => document.querySelector('#bootScreen')?.remove(), 900);
  if (state.autoUpdate) window.setTimeout(() => checkForUpdates({ silent: true, autoDownload: true }), 1500);
}

initialise().catch((error) => {
  document.querySelector('#bootStatus').textContent = `Ошибка запуска: ${error.message}`;
  document.querySelector('#bootPercent').textContent = '!';
  document.querySelector('#bootProgress').style.width = '100%';
});


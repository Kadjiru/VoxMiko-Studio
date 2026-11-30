const MIKO_MEMORY_KEY = 'voxmiko-miko-memory-v1';
const MAX_RECENT_MESSAGES = 14;
const MAX_LEARNED_TOKENS = 96;

const TRAINING = {
  greeting: ['привет мико', 'добрый вечер', 'как дела', 'ты кто', 'что ты умеешь', 'помоги мне'],
  status: ['проверь звук', 'как работает микрофон', 'все ли нормально', 'диагностика тракта', 'состояние аудио', 'что сейчас со звуком'],
  driver: ['драйвер офлайн', 'микрофон не работает', 'нет устройства', 'не видит микрофон', 'нет доступа к микрофону', 'аудио не запускается'],
  noise: ['слышен шум', 'шумит компьютер', 'фон в микрофоне', 'вентилятор слышно', 'убрать клавиатуру', 'шумоподавление'],
  quiet: ['меня тихо слышно', 'тихий микрофон', 'мало громкости', 'поднять громкость', 'слабый сигнал'],
  clipping: ['звук хрипит', 'перегруз микрофона', 'красный уровень', 'слишком громко', 'клипует голос', 'искажение на громких словах'],
  latency: ['задержка голоса', 'звук запаздывает', 'голос запаздывает', 'слышу себя позже', 'сделай меньше задержку', 'low latency', 'медленный мониторинг'],
  preset: ['какой пресет выбрать', 'настройка am8', 'пресет для am6', 'профиль fifine', 'подбери профиль', 'настрой микрофон'],
  calibration: ['как калибровать', 'запусти калибровку', 'настрой под комнату', 'измерить шум комнаты', 'автоматическая настройка'],
  sibilance: ['резкие с', 'свистят буквы', 'много сибилянтов', 'настроить деэссер', 'шипящие режут'],
  room: ['слышно комнату', 'эхо комнаты', 'слишком много отражений', 'далекий голос', 'гул комнаты'],
  dynamics: ['громкость прыгает', 'настроить компрессор', 'тихо и громко', 'компрессия голоса', 'голос качает'],
  voice: ['изменить голос', 'аниме голос', 'робот голос', 'сделать голос ниже', 'pitch эффект', 'voice forge'],
  plugins: ['какие плагины', 'открой плагины', 'эксайтер', 'усилить бас', 'что делает limiter', 'стойка эффектов'],
  update: ['есть обновление', 'обновить приложение', 'новая версия', 'проверить релиз', 'как обновиться'],
  memory: ['что ты запомнила', 'твоя память', 'как ты обучаешься', 'самообучение', 'сколько памяти занимаешь'],
};

const ACTION_LABELS = {
  'start-audio': 'Запустить аудио',
  'refresh-devices': 'Обновить устройства',
  'open-profiles': 'Открыть профили',
  'run-calibration': 'Калибровать',
  'reduce-input': 'Уменьшить Trim на 3 dB',
  'boost-input': 'Добавить Trim +2 dB',
  'reduce-noise': 'Настроить Noise Reduction',
  'soften-gate': 'Смягчить Gate',
  'enable-low-latency': 'Включить Low Latency',
  'tame-sibilance': 'Смягчить сибилянты',
  'open-plugins': 'Открыть плагины',
  'open-voice': 'Открыть Voice FX',
  'record-test': 'Записать тест',
  'check-update': 'Проверить обновление',
};

const normalize = (value) => String(value || '')
  .toLocaleLowerCase('ru-RU')
  .replace(/ё/g, 'е')
  .replace(/[^a-zа-я0-9+\-\s]/gi, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function features(value) {
  const words = normalize(value).split(' ').filter((word) => word.length > 1);
  const result = [...words];
  for (let index = 0; index < words.length - 1; index += 1) result.push(`${words[index]}_${words[index + 1]}`);
  return result;
}

function buildModel() {
  const vocabulary = new Set();
  const intents = {};
  Object.entries(TRAINING).forEach(([intent, phrases]) => {
    const counts = {};
    let total = 0;
    phrases.forEach((phrase) => features(phrase).forEach((feature) => {
      counts[feature] = (counts[feature] || 0) + 1;
      vocabulary.add(feature);
      total += 1;
    }));
    intents[intent] = { counts, total, documents: phrases.length };
  });
  return { vocabularySize: vocabulary.size, intents };
}

const MODEL = buildModel();

function fallbackMemory() {
  return {
    version: 1,
    intentCounts: {},
    intentBias: {},
    actionCounts: {},
    learnedTokens: {},
    recent: [],
    totalQuestions: 0,
    helpfulAnswers: 0,
    lastProfile: '',
  };
}

function loadMemory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(MIKO_MEMORY_KEY) || 'null');
    return parsed?.version === 1 ? { ...fallbackMemory(), ...parsed } : fallbackMemory();
  } catch {
    return fallbackMemory();
  }
}

function boundedText(value, length = 220) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, length);
}

export class MikoBrain {
  constructor() {
    this.memory = loadMemory();
    this.lastExchange = null;
    this.signalCounts = {};
    this.lastProactive = { key: '', time: 0 };
  }

  classify(text) {
    const inputFeatures = features(text);
    const intentNames = Object.keys(MODEL.intents);
    const documentCount = Object.values(MODEL.intents).reduce((sum, item) => sum + item.documents, 0);
    const scores = intentNames.map((intent) => {
      const model = MODEL.intents[intent];
      let score = Math.log(model.documents / documentCount) + Number(this.memory.intentBias[intent] || 0) * 0.12;
      inputFeatures.forEach((feature) => {
        const learned = Number(this.memory.learnedTokens[`${intent}:${feature}`] || 0);
        score += Math.log((Number(model.counts[feature] || 0) + Math.max(0, learned) + 1) / (model.total + MODEL.vocabularySize));
      });
      return { intent, score };
    }).sort((left, right) => right.score - left.score);
    const margin = scores.length > 1 ? scores[0].score - scores[1].score : 0;
    return { intent: scores[0]?.intent || 'status', confidence: Math.min(0.98, 0.46 + margin / 5), tokens: inputFeatures };
  }

  respond(text, context) {
    const classification = this.classify(text);
    const intent = classification.confidence < 0.5 ? 'status' : classification.intent;
    const response = this.#compose(intent, context);
    const exchangeId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.memory.totalQuestions += 1;
    this.memory.intentCounts[intent] = (this.memory.intentCounts[intent] || 0) + 1;
    this.memory.lastProfile = boundedText(context.profile, 80);
    this.#remember({ role: 'user', text: boundedText(text), intent, time: Date.now() });
    this.#remember({ role: 'miko', text: boundedText(response.text), intent, time: Date.now() });
    this.lastExchange = { id: exchangeId, intent, tokens: classification.tokens };
    this.#save();
    return { ...response, id: exchangeId, intent, confidence: classification.confidence };
  }

  diagnose(context) {
    const candidates = [];
    if (!context.deviceLabel) candidates.push({ key: 'no-device', text: 'Я не вижу микрофон во входах. Могу обновить список устройств.', actions: ['refresh-devices'] });
    else if (!context.running) candidates.push({ key: 'engine-stopped', text: 'Микрофон найден, но обработка остановлена. Запустить аудио?', actions: ['start-audio'] });
    if (context.running && context.metrics.inputPeak > -2) candidates.push({ key: 'clipping', text: `Пики доходят до ${context.metrics.inputPeak.toFixed(1)} dBFS — почти перегруз. Лучше немного уменьшить вход.`, actions: ['reduce-input'] });
    if (context.running && context.metrics.compression > 9) candidates.push({ key: 'over-compression', text: `Компрессор подавляет около ${context.metrics.compression.toFixed(1)} dB. Голос может начать «качать».`, actions: ['open-plugins'] });
    if (context.params.noiseReduction > 18) candidates.push({ key: 'heavy-nr', text: 'Noise Reduction выше 18 dB может сделать речь металлической. Я бы ослабила его.', actions: ['reduce-noise'] });
    if (context.params.gateThreshold > -32) candidates.push({ key: 'hard-gate', text: 'Gate настроен довольно жёстко и может обрезать окончания слов.', actions: ['soften-gate'] });
    if (!context.lowLatency) candidates.push({ key: 'balanced-latency', text: 'Low Latency выключен. Для чата и стрима можно сократить задержку.', actions: ['enable-low-latency'] });

    const activeKeys = new Set(candidates.map((item) => item.key));
    Object.keys(this.signalCounts).forEach((key) => { if (!activeKeys.has(key)) this.signalCounts[key] = 0; });
    candidates.forEach((item) => { this.signalCounts[item.key] = (this.signalCounts[item.key] || 0) + 1; });
    const issue = candidates.find((item) => this.signalCounts[item.key] >= 3);
    if (!issue) return null;
    const now = Date.now();
    if (this.lastProactive.key === issue.key && now - this.lastProactive.time < 120000) return null;
    this.lastProactive = { key: issue.key, time: now };
    return { ...issue, title: 'Мико заметила', severity: issue.key === 'clipping' ? 'warning' : 'info' };
  }

  feedback(exchangeId, helpful) {
    if (!this.lastExchange || this.lastExchange.id !== exchangeId) return;
    const direction = helpful ? 1 : -1;
    this.memory.intentBias[this.lastExchange.intent] = Math.max(-8, Math.min(12, Number(this.memory.intentBias[this.lastExchange.intent] || 0) + direction));
    this.lastExchange.tokens.slice(0, 8).forEach((token) => {
      const key = `${this.lastExchange.intent}:${token}`;
      this.memory.learnedTokens[key] = Math.max(-2, Math.min(8, Number(this.memory.learnedTokens[key] || 0) + direction));
    });
    if (helpful) this.memory.helpfulAnswers += 1;
    this.#compactLearnedTokens();
    this.#save();
  }

  recordAction(actionId) {
    this.memory.actionCounts[actionId] = Math.min(999, Number(this.memory.actionCounts[actionId] || 0) + 1);
    this.#save();
  }

  getRecent() {
    return [...this.memory.recent];
  }

  memoryStats() {
    const bytes = new Blob([JSON.stringify(this.memory)]).size;
    return {
      bytes,
      questions: this.memory.totalQuestions,
      helpful: this.memory.helpfulAnswers,
      facts: Object.keys(this.memory.learnedTokens).length + Object.keys(this.memory.actionCounts).length,
    };
  }

  resetMemory() {
    this.memory = fallbackMemory();
    this.lastExchange = null;
    this.#save();
  }

  #compose(intent, context) {
    const level = context.metrics.inputPeak <= -80 ? 'пока нет речи' : `пик ${context.metrics.inputPeak.toFixed(1)} dBFS`;
    const device = context.deviceLabel || 'микрофон не выбран';
    const map = {
      greeting: { text: `Я Мико — локальный помощник VoxMiko. Вижу ${device}, профиль «${context.profile}». Я умею проверять тракт, объяснять модули и предлагать безопасные настройки.`, actions: ['record-test', 'run-calibration'] },
      status: { text: context.running ? `Тракт работает: ${device}, ${level}, профиль «${context.profile}». ${context.lowLatency ? 'Low Latency включён.' : 'Можно включить Low Latency.'}` : `Микрофон «${device}» найден, но DSP сейчас остановлен.`, actions: context.running ? ['record-test'] : ['start-audio'] },
      driver: { text: context.running ? 'Аудиотракт уже работает — это не ошибка драйвера. Если устройство исчезнет, я обновлю входы и попробую запустить захват снова.' : 'Сначала обновим входы. Затем я запущу локальный DSP; отдельный платный или облачный драйвер Мико не нужен.', actions: ['refresh-devices', 'start-audio'] },
      noise: { text: `Сейчас Noise Reduction: ${context.params.noiseReduction.toFixed(0)} dB, Gate: ${context.params.gateThreshold.toFixed(0)} dB. Сначала держите микрофон ближе и уменьшите аппаратный gain; затем можно добавить умеренное подавление.`, actions: ['reduce-noise', 'run-calibration'] },
      quiet: { text: `Входной Trim сейчас ${context.params.inputGain.toFixed(1)} dB. Я могу аккуратно добавить 2 dB, но аппаратный gain и дистанция важнее программного усиления.`, actions: ['boost-input', 'record-test'] },
      clipping: { text: `Текущий ${level}. Если слышен хрип, уменьшим Trim на 3 dB; лимитер защищает выход, но не лечит уже перегруженный вход.`, actions: ['reduce-input', 'record-test'] },
      latency: { text: `${context.lowLatency ? 'Low Latency уже включён.' : 'Сейчас выбран Balanced.'} В низколатентном режиме pitch-shift обходится, а основные плагины продолжают работать.`, actions: context.lowLatency ? ['open-plugins'] : ['enable-low-latency'] },
      preset: { text: `Активен профиль «${context.profile}». Выберите точную модель FIFINE, затем калибруйте комнату — это надёжнее универсального пресета.`, actions: ['open-profiles', 'run-calibration'] },
      calibration: { text: 'Калибровка измерит тишину комнаты и обычную речь, затем подстроит Trim, Gate и Compressor. Во время первого этапа не касайтесь стола.', actions: ['run-calibration'] },
      sibilance: { text: `De-Esser сейчас работает на ${(context.params.deEssFrequency / 1000).toFixed(1)} кГц с Amount ${Math.round(context.params.deEssAmount * 100)}%. Могу мягко увеличить подавление без сильной шепелявости.`, actions: ['tame-sibilance', 'record-test'] },
      room: { text: 'Комнату лучше лечить позицией: поднесите микрофон ближе, отверните заднюю часть кардиоиды к шуму и уменьшите gain. Затем калибровка настроит Gate.', actions: ['run-calibration', 'soften-gate'] },
      dynamics: { text: `Компрессор: ${context.params.compRatio.toFixed(1)}:1, порог ${context.params.compThreshold.toFixed(0)} dB. Для естественной речи держите подавление примерно 3–6 dB.`, actions: ['open-plugins', 'record-test'] },
      voice: { text: 'Voice Forge умеет Robot, saturation и pitch. В Low Latency pitch временно обходится; Robot и плотность остаются доступны.', actions: ['open-voice'] },
      plugins: { text: 'В стойке восемь локальных модулей: Denoise, Bass, Exciter, EQ, De-Esser, Compressor, Voice Forge и Limiter. Каждый можно сравнить через bypass.', actions: ['open-plugins'] },
      update: { text: 'Обновления идут только из публичного GitHub Release. Установщик запускается лишь после совпадения SHA-256 и вашего подтверждения.', actions: ['check-update'] },
      memory: { text: `Я не храню аудио и не скачиваю модель. Сейчас моя сжатая память занимает ${this.#memorySizeLabel()}: агрегаты предпочтений, полезность ответов и последние ${MAX_RECENT_MESSAGES} коротких сообщений.`, actions: [] },
    };
    return map[intent] || map.status;
  }

  #memorySizeLabel() {
    const bytes = new Blob([JSON.stringify(this.memory)]).size;
    return bytes < 1024 ? `${bytes} Б` : `${(bytes / 1024).toFixed(1)} КБ`;
  }

  #remember(message) {
    this.memory.recent.push(message);
    this.memory.recent = this.memory.recent.slice(-MAX_RECENT_MESSAGES);
  }

  #compactLearnedTokens() {
    const entries = Object.entries(this.memory.learnedTokens)
      .filter(([, value]) => Math.abs(Number(value)) >= 1)
      .sort((left, right) => Math.abs(Number(right[1])) - Math.abs(Number(left[1])))
      .slice(0, MAX_LEARNED_TOKENS);
    this.memory.learnedTokens = Object.fromEntries(entries);
  }

  #save() {
    this.#compactLearnedTokens();
    localStorage.setItem(MIKO_MEMORY_KEY, JSON.stringify(this.memory));
  }
}

export const mikoActionLabel = (actionId) => ACTION_LABELS[actionId] || actionId;


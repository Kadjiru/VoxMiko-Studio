# VoxMiko Studio

> **Версия 0.1.0-beta.2 · Experimental.** Это публичный тестовый билд. Используйте наушники для мониторинга и обязательно сделайте короткую запись перед стримом, звонком или эфиром.

VoxMiko Studio — локальное Windows-приложение для точной настройки микрофона в реальном времени. Проект создаётся прежде всего для **FIFINE AM8**, но включает стартовые профили популярных микрофонов FIFINE и подходит для других USB-микрофонов и аудиоинтерфейсов. Вся обработка выполняется на компьютере: аудио не отправляется в облако.

## Установка без аккаунта GitHub

1. Откройте публичную страницу **Releases** репозитория VoxMiko Studio.
2. В последнем beta-релизе скачайте `VoxMiko-Studio-0.1.0-beta.2-win-x64-setup.exe`. Вход в GitHub не нужен.
3. Запустите установщик, ознакомьтесь с предупреждением Experimental и выберите папку. Права администратора для установки текущему пользователю не нужны.
4. После установки запустите VoxMiko Studio из меню «Пуск» или отмеченного в установщике ярлыка.
5. Windows SmartScreen может показать предупреждение, потому что экспериментальная сборка пока не подписана коммерческим сертификатом. Продолжайте только если архив получен из официального релиза этого репозитория.

Portable-вариант также доступен в `VoxMiko-Studio-0.1.0-beta.2-win-x64-portable.zip`. Не запускайте portable EXE прямо внутри ZIP: рядом с ним должны оставаться папка `resources` и DLL-файлы Electron.

## Первый запуск

1. Подключите микрофон до запуска приложения.
2. В поле **Источник** выберите нужный микрофон. AM8 по USB обычно отображается как FIFINE Microphone; при XLR-подключении будет показано имя аудиоинтерфейса.
3. Выберите профиль своей модели в разделе **Профили → FIFINE Library**.
4. Обработка запускается автоматически после загрузки. При первом запуске разрешите Windows доступ к микрофону; кнопка **Аудио** позволяет остановить или повторно запустить DSP вручную.
5. Откройте **Калибровать**: сначала соблюдайте тишину три секунды, затем пять секунд говорите обычной громкостью.
6. Включайте мониторинг только в наушниках и начинайте с небольшой громкости.
7. Запишите 10–20 секунд, послушайте результат и только затем используйте профиль в работе.

Отдельное меню **Справка** внутри приложения содержит быстрый старт, описание каждого модуля цепочки, режимов Voice FX, профилей FIFINE и решения типовых проблем. Меню **Плагины** собрано как единая стойка с быстрым bypass и основными параметрами восьми встроенных DSP-модулей.

## Автоматические обновления

VoxMiko проверяет публичные Releases репозитория `Kadjiru/VoxMiko-Studio` после запуска. При включённом переключателе **Автоматически** новая beta скачивается в системную временную папку в фоне. Перед предложением установки приложение обязательно загружает `SHA256SUMS.txt`, вычисляет SHA-256 установщика и удаляет файл при любом несовпадении. Установка не начинается без нажатия **Установить и перезапустить**: после него аудиодвижок останавливается, VoxMiko закрывается и открывает стилизованный мастер обновления.

Для корректного релиза должны быть опубликованы оба asset-файла:

- `VoxMiko-Studio-<version>-win-x64-setup.exe`;
- `SHA256SUMS.txt` со строкой SHA-256 для этого установщика.

Если GitHub недоступен, приложение продолжает полностью работать офлайн. Проверку можно повторить вручную в **Настройки → Обновления VoxMiko**.

## Мико · локальный персональный помощник

Мико — компактный экспертный ИИ, созданный специально для VoxMiko Studio. Он не использует GPT, платные API, облачную обработку или сторонний аккаунт. Помощник доступен как ненавязчивый HUD в правом нижнем углу и как отдельное окно.

- локальный классификатор понимает вопросы о шуме, задержке, драйверах, профилях, компрессии, сибилянтах, Voice FX и обновлениях;
- экспертная база объясняет причину проблемы с учётом текущего пресета и параметров;
- диагностический слой наблюдает за DSP-метриками и сообщает только об устойчивом перегрузе, чрезмерной компрессии, жёстком Gate или остановленном тракте;
- действия применяются только после нажатия пользователя — Мико не меняет звук самостоятельно;
- онлайн-обучение учитывает ответы «Да/Нет» и выбранные действия;
- память хранит агрегаты, до 96 обученных токен-связей и не более 14 коротких сообщений. Аудио не сохраняется;
- память можно полностью очистить отдельно от пресетов и настроек звука.

Это не универсальный чат-бот для любых тем: Мико намеренно умна в рамках микрофона и приложения. Такой подход занимает десятки килобайт вместо гигабайтных весов локальной языковой модели.

## Первичная настройка FIFINE AM8

- Говорите в верхний торец микрофона, а не в боковую грань.
- Рабочая дистанция — примерно 5–15 см. Чем дальше микрофон, тем больше усиление, шум комнаты и отражения.
- Начните с умеренного аппаратного gain. На громких фразах входной пик должен оставлять около 6–12 dB запаса и не доходить до 0 dBFS.
- Отключите сторонние улучшения Windows, AGC и шумоподавление, чтобы несколько обработчиков не конфликтовали друг с другом.
- Для USB выберите сам AM8. В XLR-режиме регуляторы, mute/RGB и мониторинг микрофона могут быть недоступны — управление выполняет аудиоинтерфейс.
- Выберите **FIFINE AM8**, затем пройдите калибровку. Базовый профиль слегка убирает мутность низкой середины, добавляет разборчивость и применяет умеренную компрессию.

## Первичная настройка FIFINE AM6 / AM6T

- Выберите вход **fifine Chat**: именно его производитель рекомендует как микрофонный вход для приложений. Устройства `fifine Game` и `fifine Chat` в секции воспроизведения относятся к ChatMix и не должны подменять вход.
- AM6 — кардиоидный USB-конденсатор с диапазоном 70 Hz–20 kHz и встроенной dual-mic системой шумоподавления. Поставьте микрофон перед собой и направьте рабочую сторону на рот.
- Сначала решите, используете ли аппаратную кнопку noise cancellation. Не переключайте её во время калибровки. При включённом встроенном denoise программный gate должен работать мягко, иначе окончания слов могут обрезаться.
- Выберите профиль **FIFINE AM6 / AM6T**: он использует HPF около 76 Hz, мягкий gate, всего 5 dB программного Noise Reduction, умеренный De-Esser и компрессию 3:1.
- После выбора обязательно пройдите калибровку. Если аппаратное шумоподавление позже переключено, повторите калибровку.
- ChatMix регулирует баланс игры и чата в наушниках, но не заменяет Input Trim и обработку VoxMiko.

## Объяснение пресетов FIFINE

Пресеты учитывают тип капсюля, заявленный частотный диапазон и характер модели. Они не могут заранее знать тембр голоса, расстояние, помещение и аппаратный gain, поэтому после выбора рекомендуется калибровка.

| Пресет | Для чего создан | Что делает |
| --- | --- | --- |
| **FIFINE AM8** | Динамический USB/XLR, басовитый характер | HPF около 70 Hz, уменьшение мутности, мягкий presence и компрессия 3.2:1. |
| **FIFINE AM6 / AM6T** | USB-конденсатор 70 Hz–20 kHz с dual-mic denoise и ChatMix | Мягкий gate, спокойный верх и умеренная компрессия, чтобы не конфликтовать с аппаратным denoise. |
| **FIFINE K688** | Динамический USB/XLR с более выраженными верхними серединами | Слегка смягчает presence и сибилянты, сохраняя тело голоса. |
| **FIFINE K669B** | Чувствительный USB-конденсатор | Более строгий gate, HPF около 88 Hz и спокойный верх для контроля комнаты. |
| **FIFINE A6 / A8** | Игровые USB-конденсаторы, включая A6T/A8T | Контролирует фоновый шум и сибилянты, оставляя разборчивость для стрима. |
| **FIFINE K658** | Динамический USB-микрофон | Плотная компрессия, умеренный presence и лёгкая сатурация для речи. |
| **FIFINE T669** | USB-конденсатор с ярким верхом и заметной серединой | Смягчает резкую середину/верх и усиливает контроль De-Esser. |
| **FIFINE Tank3** | Нейтральный динамический USB/XLR | Минимальная коррекция и мягкая компрессия, сохраняющие исходный тембр. |

Характерные пресеты не привязаны к одной модели:

- **AM8 Natural** — безопасный универсальный старт для речи.
- **Warm Broadcast** — плотнее и теплее для подкастов и спокойных стримов.
- **Clean Stream** — меньше низкой середины и больше ясности, чтобы голос читался поверх игры.
- **Night Whisper** — для тихой близкой речи; gate закрывается мягче, компрессор работает раньше.

## Как корректировать пресет

- Постоянно слышен вентилятор или ровный фон — поднимайте **Подавление фона** с 6 до 12 dB. Значения выше 15 dB используйте осторожно: адаптивный обработчик может придать речи металлический оттенок.
- Gate обрезает окончания слов — понизьте **Порог** на 3–6 dB или сделайте **Пол** менее глубоким.
- Слышно клавиатуру/комнату — приблизьте микрофон, уменьшите аппаратный gain и только затем поднимайте порог gate.
- Голос гудит или звучит «из коробки» — уменьшите **Тело** в районе 200–350 Hz.
- Голос тонкий — верните часть **Тела**, но не поднимайте низ до устранения шума и вибраций стола.
- Речь плохо читается — осторожно добавьте **Ясность**; если появились резкие «с/ш», сначала настройте De-Esser.
- Громкость «прыгает» — понижайте порог compressor небольшими шагами. Постоянное подавление более 6–8 dB обычно звучит неестественно.
- Слышен перегруз — уменьшите аппаратный gain или Input Trim. Limiter защищает выход, но не исправляет уже перегруженный вход.

Цепочка обработки: `Микрофон → Input Trim → HPF → адаптивный Noise Reduction → Gate → EQ → De-Esser → Compressor → Bass Foundation → Voice FX → Air Exciter → Reverb/Delay → Limiter → Monitor/Recorder`.

## Low Latency и встроенные плагины

Режим **Low Latency** включён по умолчанию. Он запрашивает у Windows/Web Audio минимальный доступный буфер, показывает в студии оценку именно DSP-задержки и отключает только pitch-shift, если тот требует накопления аудио. Noise Reduction, Gate, EQ, De-Esser, Compressor, Bass Foundation, Air Exciter, Robot/Saturation, Reverb/Delay и Limiter продолжают работать. Полная слышимая задержка мониторинга также зависит от USB-драйвера, устройства вывода и его системного буфера.

- **Adaptive Denoise** — адаптивное ослабление постоянного фона.
- **Bass Foundation** — мягкая low-shelf коррекция ниже 135 Hz.
- **Air Exciter** — параллельные гармоники выше 4.3 kHz для разборчивости.
- **Parametric EQ** — тембральная коррекция речи.
- **Smart De-Esser** — динамическое смягчение сибилянтов.
- **Voice Compressor** — выравнивание динамики.
- **Voice Forge** — Robot, saturation и экспериментальный pitch.
- **Brickwall Guard** — финальное ограничение пиков.

Сторонние VST3/AU/DLL-плагины в beta 2 не загружаются: встроенная стойка образует заранее проверенную цепочку и устанавливается вместе с приложением.

Noise Reduction и Gate решают разные задачи: первый многополосно ослабляет устойчивый фон даже между звуками речи, второй закрывает канал в паузах. Ни один алгоритм не способен идеально отделить голос от громкой клавиатуры, музыки или другого человека, поэтому правильная дистанция и умеренный аппаратный gain остаются важнее сильной обработки.

Статус **LIVE** означает, что приложение открыло микрофон и локальная DSP-цепочка работает. Статус **ГОТОВ** означает ручную остановку, а не неисправность аудиодрайвера. Автозапуск можно отключить в настройках.

## Ограничения beta 2

- Нет системного виртуального микрофона. Обработанный звук пока доступен для мониторинга и записи внутри VoxMiko.
- Pitch и Robot — экспериментальные real-time алгоритмы. В Low Latency pitch-shift обходится; в Balanced сильные значения могут добавить 20–45 ms задержки и слышимые артефакты.
- Сборка не подписана, поэтому возможен SmartScreen.
- Запись создаётся в WebM/Opus; экспорт WAV запланирован.
- Установщик и portable-сборка экспериментальные. Они включают оригинальное звуковое оформление; звук установщика можно выключить флажком, а startup chime — в настройках приложения.

Подробный список ограничений и безопасный сценарий теста: [BETA-NOTES.md](BETA-NOTES.md).

---

## Technical summary (English)

> **0.1.0-beta.2 · Experimental test build.** Use headphones for live monitoring and make a short test recording before a stream or call.

VoxMiko Studio is a Windows desktop microphone processor designed around the FIFINE AM8, while remaining useful with other USB and audio-interface microphones.

## First build scope

- automatic live low-latency microphone capture and monitoring;
- AM8-focused starting profiles and editable user presets;
- adaptive three-band noise reduction, noise gate, four-band EQ, de-esser, compressor, bass enhancer, parallel air exciter, saturation, pitch/robot voice effects, reverb, delay, and limiter;
- room-noise/voice calibration assistant;
- input/output meters, spectrum, and EQ response display;
- processed WebM/Opus recording;
- Sakura Pulse, Midnight Rack, and Polar Light themes;
- independently switchable anime artwork;
- Miko Local Expert AI with offline intent classification, bounded adaptive memory, DSP diagnostics, an in-app HUD, and a detachable window;
- built-in Russian function handbook and optional original startup/installer sound design;
- automatic GitHub Release checks, background download, mandatory SHA-256 verification, and a user-confirmed styled update installer;
- preset import/export.

## Run the packaged build

Download the public portable ZIP from GitHub Releases, unpack it, and launch `VoxMiko Studio.exe`. A GitHub account is not required. From a source checkout, run `Start-VoxMiko.ps1`, or launch `dist\VoxMiko-Studio-win32-x64\VoxMiko Studio.exe` after building.

## Build from source

```powershell
.\build.ps1
```

The build script downloads the official Electron 45.5.0 Windows archive, verifies it against the release SHA-256 list, and creates a portable build under `dist/`. No npm installation is required.

## Important audio routing note

The first build processes and monitors audio inside VoxMiko and can save the processed signal. To expose that result as a microphone in Discord, OBS, games, or another application, Windows needs a virtual audio device. That will be implemented as a separate integration layer; a signed kernel audio driver is intentionally not bundled into this prototype.

## Beta limitations

- The build is unsigned, so Windows SmartScreen may show a warning.
- Low Latency mode bypasses pitch-shift; Balanced mode can add 20–45 ms with strong pitch settings.
- There is no system-wide virtual microphone in beta 2.
- Processed recording is WebM/Opus; WAV export is planned.
- Always use headphones for monitoring to avoid acoustic feedback.

## Practical AM8 setup

Use USB mode for direct selection in the app. Speak into the top of the microphone from roughly 5–15 cm, keep Windows input enhancements disabled, and start with the hardware gain low enough that loud speech does not clip. XLR mode appears as the connected audio interface rather than as “AM8”.


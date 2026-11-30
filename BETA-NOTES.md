# VoxMiko Studio 0.1.0-beta.2 — Experimental

This is the first public test build intended to validate microphone capture, the processing chain, device compatibility, and the interface on Windows x64.

## Included

- Miko Local Expert AI: an offline microphone assistant with a compact intent classifier, DSP diagnostics, confirmed one-click actions, detachable window, and bounded adaptive memory.
- Miko does not use GPT, paid APIs, cloud inference, or stored audio. Learning is limited to explicit feedback and accepted actions.

- Automatic audio startup and Low Latency mode with a minimum Web Audio buffer request.
- Adaptive three-band Noise Reduction, gate, EQ, de-esser, compressor, Bass Foundation, Air Exciter, voice FX, reverb/delay, and limiter.
- Built-in plugin rack with per-module bypass and saved controls.
- Automatic public GitHub Release checks, background installer download, mandatory SHA-256 verification, and user-confirmed installation.
- FIFINE presets for AM8, AM6/AM6T, K688, K669B, A6/A8, K658, T669, and Tank3.
- AM8 room/voice calibration.
- Processed WebM/Opus recording and preset import/export.
- Three interface themes and optional anime artwork.
- Built-in function handbook plus optional startup and installer sound design.

## Experimental or incomplete

- Low Latency bypasses pitch-shift to keep the conversational path short. Balanced mode exposes pitch processing; moderate artifacts and 20–45 ms extra latency are possible.
- External VST3/AU/DLL plugins are not hosted in this beta; the included rack is built into the application.
- The updater requires both the setup EXE and `SHA256SUMS.txt` in a public release; without either asset it refuses installation.
- The output is not yet exposed as a Windows virtual microphone for Discord, games, or other programs.
- The portable executable is not code-signed; Windows SmartScreen may warn on first launch.
- Hot-plug recovery is basic; WAV export, multiband dynamics, external plugin hosting, and a signed installer are planned for later builds.

## Safe testing

1. Use headphones before enabling monitoring.
2. Start at low headphone volume.
3. Select the microphone, apply its FIFINE profile, and run calibration.
4. Record 10–20 seconds and listen back before using the settings live.
5. Report the microphone model, USB/XLR path, Windows version, and approximate latency with any issue.


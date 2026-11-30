# VoxMiko Studio — architecture and delivery plan

## Product principle

There is no single EQ/compressor preset that is optimal for every voice, room, distance, and gain setting. VoxMiko therefore combines a conservative AM8 baseline with a short calibration pass and fully editable processing.

## Audio path

`Microphone → Input trim → Gate → HPF/EQ → De-esser → Compressor → Voice FX/Saturation → Reverb/Delay sends → Limiter → Monitor + Recorder`

Custom real-time processing runs in `AudioWorklet`, off the UI thread. Standard Web Audio nodes handle filters, dynamics, routing, analysis, and recording. The renderer has no Node.js access. Privileged file dialogs are exposed through a narrow, validated preload bridge.

## Milestones

1. **Core test build (0.1)** — live capture, processing chain, meters, presets, calibration, recording, themes, and portable Windows package.
2. **Routing build (0.2)** — selectable output device, optional integration with an existing virtual cable, latency diagnostics, device hot-plug recovery.
3. **DSP build (0.3)** — higher-quality pitch/formant processing, multiband dynamics, expander, noise suppression option, A/B snapshots.
4. **Release candidate (0.8)** — automated audio tests, crash recovery, signed binaries, accessibility pass, localization, updater.
5. **Production (1.0)** — installer, documentation, telemetry-free update channel, compatibility matrix, and optional signed virtual-device component after driver review.

## Safety and quality constraints

- Monitoring starts disabled to prevent feedback.
- The limiter is enabled in every factory preset.
- No cloud audio upload; all DSP is local.
- Preset imports are size-limited and schema-validated.
- The first build does not claim to replace a Windows virtual audio driver.


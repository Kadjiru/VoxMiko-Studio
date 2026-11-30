# VoxMiko Studio — architecture and delivery plan

## Product principle

There is no single EQ/compressor preset that is optimal for every voice, room, distance, and gain setting. VoxMiko therefore combines a conservative AM8 baseline with a short calibration pass and fully editable processing.

## Audio path

`Microphone → Input trim → HPF → Adaptive Denoise → Gate → EQ → De-esser → Compressor → Bass Foundation → Voice FX → Air Exciter → Reverb/Delay sends → Limiter → Monitor + Recorder`

Custom real-time processing runs in `AudioWorklet`, off the UI thread. Standard Web Audio nodes handle filters, dynamics, routing, analysis, and recording. The renderer has no Node.js access. Privileged file dialogs are exposed through a narrow, validated preload bridge.

## Miko Local Expert AI

Miko deliberately avoids a general-purpose language model. A small multinomial intent classifier is trained from the bundled Russian audio-support corpus at startup, then combined with deterministic DSP knowledge and live engine context. Explicit helpful/not-helpful feedback adjusts bounded token weights; accepted actions become compact preference counters. Persistence is capped to 96 learned token links and 14 short messages, stores no audio, and can be reset without touching presets.

The main HUD owns the brain and engine actions. A detachable sandboxed BrowserWindow communicates through a same-origin BroadcastChannel, while privileged window creation remains behind a narrow IPC method. Proactive advice requires the same diagnostic condition across three checks, has a two-minute per-issue cooldown, and never changes parameters without a user action.

## Milestones

1. **Core test build (0.1)** — automatic live capture, low-latency processing and plugin rack, meters, presets, calibration, recording, themes, secure updater, installer, and portable Windows package.
2. **Routing build (0.2)** — selectable output device, optional integration with an existing virtual cable, latency diagnostics, device hot-plug recovery.
3. **DSP build (0.3)** — higher-quality pitch/formant processing, multiband dynamics, expander, noise suppression option, A/B snapshots.
4. **Release candidate (0.8)** — automated audio tests, crash recovery, signed binaries, accessibility pass, localization, and hardened updater rollout.
5. **Production (1.0)** — installer, documentation, telemetry-free update channel, compatibility matrix, and optional signed virtual-device component after driver review.

## Safety and quality constraints

- Monitoring starts disabled to prevent feedback.
- The limiter is enabled in every factory preset.
- No cloud audio upload; all DSP is local.
- Preset imports are size-limited and schema-validated.
- The first build does not claim to replace a Windows virtual audio driver.

## Update channel

The main process owns the update transport. The sandboxed renderer can only request check, download, or installation through narrow IPC handlers. Release metadata comes from `Kadjiru/VoxMiko-Studio`; asset URLs are never accepted from renderer input. The installer is streamed into the system temporary directory, hashed during download, compared with the release `SHA256SUMS.txt`, and only then exposed as ready. Installation is a visible Inno Setup process and requires a user action in the settings screen.


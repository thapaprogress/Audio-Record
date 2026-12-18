<div align="center">

# CloneDeck Studio

**All-in-One Voice Recording, Enhancement, Vocal/Background Removal & Dataset Studio**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-Desktop_.exe-47848F?logo=electron&logoColor=white)

</div>

---

## Screenshot

![CloneDeck Studio Booth](docs/screenshots/studio-booth.png)

---

## Voice Studio Features

| Feature | Description |
| :--- | :--- |
| **Enhance Voice** | Broadcast-grade DSP: 85Hz high-pass, +2.5dB warmth shelf, +4.5dB presence boost @ 3.2kHz, dynamics compressor & peak normalization. |
| **Remove Vocal** | Attenuates center/formant vocal frequencies (280Hz–3.6kHz) to isolate backing/instrumental audio. |
| **Remove Background** | Speech band-pass (110Hz–7.2kHz) + RMS noise-gate to suppress room hum and fan noise. |
| **1-Click WAV Export** | Export any original or processed clip directly as 16-bit PCM `.wav`. |
| **Booth & Dataset** | Live VU meter, waveform scrubbing, script manager, speaker profiles & ZIP dataset export. |
| **Windows `.exe` App** | Standalone Electron desktop build (`release/win-unpacked/CloneDeck Studio.exe`). |

---

## Quick Start

### 1. Web / Development Mode

```bash
git clone https://github.com/thapaprogress/Audio-Record.git
cd Audio-Record
npm install --legacy-peer-deps
npm run dev
```

Open **http://localhost:3000/** in your browser.

### 2. Production Build

```bash
npm run build
npm run preview
```

### 3. Windows Desktop App (`.exe`)

```bash
npm install --save-dev electron electron-builder --legacy-peer-deps
npm run desktop:build:win
```

Executable output: `release/win-unpacked/CloneDeck Studio.exe`

---

## How to Use

1. **Launch** `http://localhost:3000/` or `CloneDeck Studio.exe`.
2. **Allow Microphone Access** when prompted.
3. **Record** your voice in the **Booth** tab with live level metering.
4. **Apply Voice Studio FX** directly below any recorded clip waveform:
   - **Enhance Voice** — crisp broadcast clarity
   - **Remove Vocal** — isolate backing audio
   - **Remove Background** — strip room/fan noise
   - **Original** — revert anytime
   - **WAV** — download the processed audio file

---

## Environment Variables

Copy `.env.example` to `.env` if using Gemini AI features:

```env
GEMINI_API_KEY=your_api_key_here
```

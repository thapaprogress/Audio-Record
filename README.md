# CloneDeck Studio (Audio-Record)

A modern audio recording, voice-cloning, and studio workspace built with **React 19**, **Vite**, **Tailwind CSS**, **Google GenAI**, and **Electron**.

---

## Features

- **Audio Recording & Playback:** Record clean audio directly in the browser or desktop app.
- **Desktop App (`.exe`):** Packaged for Windows via Electron (`CloneDeck Studio.exe`).
- **PWA Support:** Installable Progressive Web App with offline caching (`vite-plugin-pwa`).
- **AI Integration:** Powered by `@google/genai` for audio/voice workflows.
- **Export & Packaging:** Built-in `jszip` support for exporting recordings and assets.

---

## Screenshots

> Add your screenshots to `docs/screenshots/` and link them below:
> - `docs/screenshots/main-studio.png` — Main Recording Studio
> - `docs/screenshots/desktop-app.png` — Windows Desktop App (`CloneDeck Studio.exe`)

---

## Installation & Running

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

Output executable:
`release/win-unpacked/CloneDeck Studio.exe`

---

## How to Use

1. **Launch** the web app (`http://localhost:3000/`) or double-click `CloneDeck Studio.exe`.
2. **Allow Microphone Access** when prompted.
3. **Record:** Click the Record button to capture audio, then Stop when finished.
4. **Review & Export:** Play back your recording, process with AI tools (if configured with your Gemini API key in `.env`), or export your audio files.

---

## Environment Variables

Copy `.env.example` to `.env` and add your API key if using AI features:

```env
GEMINI_API_KEY=your_api_key_here
```

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Build:** Vite 8, `vite-plugin-pwa`
- **Desktop:** Electron + `electron-builder`
- **Backend / AI:** Express, `@google/genai`

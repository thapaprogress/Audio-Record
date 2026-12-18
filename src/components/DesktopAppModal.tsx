import React from 'react';
import { CheckCircle2, Download, Monitor, Terminal, X } from 'lucide-react';

interface DesktopAppModalProps {
  isOpen: boolean;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstallPWA: () => Promise<boolean>;
  onClose: () => void;
}

export const DesktopAppModal: React.FC<DesktopAppModalProps> = ({
  isOpen,
  isInstallable,
  isInstalled,
  onInstallPWA,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="desktop-app-title"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#10141A] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/8">
          <div className="flex items-center gap-2.5">
            <Monitor className="w-4 h-4 text-sky-400" />
            <h2
              id="desktop-app-title"
              className="text-base font-semibold text-slate-100"
            >
              Run CloneDeck Studio on Your PC (.exe &amp; Desktop App)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close desktop app guide"
            className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
          {/* Option 1: Instant PC Desktop App (PWA) */}
          <div className="rounded-lg bg-[#090C10] border border-white/8 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">
                1. Instant PC Desktop App (Offline-Ready)
              </h3>
              {isInstalled && (
                <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Installed
                </span>
              )}
            </div>
            <p className="text-slate-400 leading-relaxed">
              Install CloneDeck Studio directly from Chrome or Edge onto your Windows desktop and Start Menu. It runs in its own distraction-free window with offline service worker caching and local IndexedDB storage.
            </p>
            {isInstallable ? (
              <button
                type="button"
                onClick={() => void onInstallPWA()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Install Desktop App Now
              </button>
            ) : !isInstalled ? (
              <p className="text-slate-300 bg-[#10141A] border border-white/8 rounded px-3 py-2">
                In Chrome or Edge on Windows, click the <strong>Install app</strong> icon in the address bar (or open the browser menu → <strong>Apps → Install CloneDeck Studio</strong>).
              </p>
            ) : null}
          </div>

          {/* Option 2: Build Standalone Windows .exe via Electron */}
          <div className="rounded-lg bg-[#090C10] border border-white/8 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-semibold text-slate-100">
                2. Standalone Windows Installer &amp; Portable .exe
              </h3>
            </div>
            <p className="text-slate-400 leading-relaxed">
              This project includes a pre-configured Electron desktop wrapper (<code className="font-mono text-slate-300">electron/main.cjs</code> and <code className="font-mono text-slate-300">electron-builder.json</code>). To compile the native Windows <code className="font-mono text-slate-300">.exe</code> installer and portable binary on your Windows PC:
            </p>
            <pre className="rounded bg-[#10141A] border border-white/8 p-3 font-mono text-[11px] text-slate-200 overflow-x-auto leading-relaxed">
{`npm install
npm install -D electron electron-builder
npm run desktop:build:win`}
            </pre>
            <p className="text-slate-400">
              Output binaries are generated in <code className="font-mono text-slate-300">release/</code> as both an NSIS installer (<code className="font-mono text-slate-300">CloneDeck Studio Setup.exe</code>) and a single-file portable <code className="font-mono text-slate-300">.exe</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

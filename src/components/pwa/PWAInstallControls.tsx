import { useState } from 'react';
import { Download, WifiOff, Zap } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../lib/usePWAInstall';
import { useDataSaverState } from '../../lib/offlineCache';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#3E7D1F] text-white font-bold hover:bg-[#316418] transition-colors ${
          compact ? 'px-2.5 min-h-[36px] text-[12px]' : 'px-3.5 min-h-[42px] text-[13px]'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-primary)] font-bold hover:bg-[var(--bg-zebra)] ${
            compact ? 'px-2.5 min-h-[36px] text-[12px]' : 'px-3 min-h-[42px] text-[13px]'
          }`}
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Install App</span>
        </button>
        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install app on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="w-full max-w-sm rounded-xl bg-[var(--bg-surface)] border border-[var(--line)] p-5 shadow-xl space-y-3">
              <h3 className="text-[17px] font-bold">Install KLBA Stud Book</h3>
              <p className="text-[14px] text-[var(--text-muted)]">
                1. Tap the <strong>Share</strong> button in Safari.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#7B1113] text-white font-bold min-h-[42px] text-[14px]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function DataSaverToggle({ compact = false }: { compact?: boolean }) {
  const { enabled: dataSaver, isAuto, network, setEnabled: setDataSaver } = useDataSaverState();
  const title = dataSaver
    ? isAuto
      ? 'Data saver turned ON automatically because you are on metered/mobile data. Tap to turn off.'
      : 'Data saver is ON (skips images to save bundles). Tap to turn off.'
    : network === 'wifi'
      ? 'Connected to Wi-Fi — Data saver stays OFF unless you turn it on.'
      : 'Turn on Data saver to save mobile bundles and speed up slow networks.';

  return (
    <button
      type="button"
      onClick={() => setDataSaver(!dataSaver)}
      aria-pressed={dataSaver}
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-bold transition-colors ${
        compact ? 'px-2.5 min-h-[36px] text-[12px]' : 'px-3 min-h-[40px] text-[13px]'
      } ${
        dataSaver
          ? 'border-[#3E7D1F] bg-[#EBF7E2] text-[#265011]'
          : 'border-[var(--line)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:bg-[var(--bg-zebra)]'
      }`}
    >
      <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>
        Data Saver: {dataSaver ? (isAuto ? 'ON (Auto)' : 'ON') : 'OFF'}
      </span>
    </button>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#B26A00] px-3 py-2 text-[12px] font-bold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>Offline — showing saved phone data</span>
    </div>
  );
}

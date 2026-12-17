'use client';

import { useEffect, useRef, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function PwaInstallButton() {
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isPrompting, setIsPrompting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register service worker so browser PWA install criteria are satisfied
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-blocking if SW registration fails in restricted environments
      });
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

    if (isStandalone) {
      setIsVisible(false);
      return;
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPromptRef.current = event as BeforeInstallPromptEvent;
      setIsVisible(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setIsVisible(false);
      setIsPrompting(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    const promptEvent = deferredPromptRef.current;
    if (!promptEvent || isPrompting) return;

    setIsPrompting(true);
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch {
      // Ignore prompt cancellation errors
    } finally {
      // Hide button once installed or dismissed (BeforeInstallPromptEvent is single-use)
      deferredPromptRef.current = null;
      setIsVisible(false);
      setIsPrompting(false);
    }
  }

  return (
    <button
      id="install-btn"
      type="button"
      className="pwa-install-btn"
      hidden={!isVisible}
      style={{ display: isVisible ? 'inline-flex' : 'none' }}
      aria-label="Install ALNOOR App"
      disabled={isPrompting}
      onClick={() => void handleInstallClick()}
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 21h14" />
      </svg>
      <span className="pwa-install-label">Install App</span>
    </button>
  );
}

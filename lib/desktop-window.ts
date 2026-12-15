type DesktopWindow = {
  setFullscreen: (enabled: boolean) => Promise<void>;
  isFullscreen: () => Promise<boolean>;
  onCloseRequested: (handler: (event: { preventDefault: () => void }) => void) => Promise<() => void>;
};

export function getDesktopWindow(): DesktopWindow | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & {
    __TAURI__?: { window?: { getCurrentWindow: () => DesktopWindow } };
  }).__TAURI__?.window?.getCurrentWindow();
}


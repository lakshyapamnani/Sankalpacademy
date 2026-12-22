/**
 * Utility to keep the screen always on (Wake Lock) during Pomodoro study sessions.
 * 
 * Implements a resilient 3-layer approach:
 * 1. Native Android Bridge (sets WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON via AndroidKeepAwake)
 * 2. W3C Screen Wake Lock API (navigator.wakeLock.request('screen'))
 * 3. Invisible canvas-stream HTML5 Video fallback (NoSleep pattern) for WebViews & older mobile browsers
 */

interface AndroidKeepAwakeBridge {
  setKeepScreenOn?: (keepOn: boolean) => void;
}

let wakeLockSentinel: any = null;
let noSleepVideo: HTMLVideoElement | null = null;
let isRequested = false;
let visibilityListenerAttached = false;

/**
 * Check if at least one keep-awake mechanism is supported in the current environment.
 */
export const isWakeLockSupported = (): boolean => {
  if (typeof window === "undefined") return false;
  const hasAndroidBridge = Boolean((window as unknown as { AndroidKeepAwake?: AndroidKeepAwakeBridge }).AndroidKeepAwake?.setKeepScreenOn);
  const hasWakeLock = Boolean("wakeLock" in navigator);
  const hasCanvasStream = Boolean(
    typeof HTMLCanvasElement !== "undefined" &&
    ("captureStream" in HTMLCanvasElement.prototype || (HTMLCanvasElement.prototype as unknown as { mozCaptureStream?: unknown }).mozCaptureStream)
  );
  return hasAndroidBridge || hasWakeLock || hasCanvasStream;
};

/**
 * Returns whether keep screen on is currently requested/active.
 */
export const isKeepScreenOnActive = (): boolean => {
  return isRequested;
};

/**
 * Internal helper to re-acquire wake lock when the page returns to visible state.
 */
const setupVisibilityListener = () => {
  if (visibilityListenerAttached || typeof document === "undefined") return;
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && isRequested) {
      await acquireNativeAndWakeLock();
    }
  });
  visibilityListenerAttached = true;
};

/**
 * Attempts all available keep-awake layers.
 */
const acquireNativeAndWakeLock = async (): Promise<boolean> => {
  let success = false;

  // Layer 1: Native Android Capacitor bridge
  try {
    const androidBridge = (window as unknown as { AndroidKeepAwake?: AndroidKeepAwakeBridge }).AndroidKeepAwake;
    if (androidBridge && typeof androidBridge.setKeepScreenOn === "function") {
      androidBridge.setKeepScreenOn(true);
      success = true;
    }
  } catch (err) {
    console.warn("[KeepAwake] Native Android bridge error:", err);
  }

  // Layer 1b: Capacitor Community KeepAwake plugin if installed
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { KeepAwake?: { keepAwake?: () => Promise<void> } } } }).Capacitor;
    if (cap?.Plugins?.KeepAwake?.keepAwake) {
      await cap.Plugins.KeepAwake.keepAwake();
      success = true;
    }
  } catch {
    // ignore
  }

  // Layer 2: Standard Screen Wake Lock API
  try {
    if ("wakeLock" in navigator && (navigator as unknown as { wakeLock: { request: (type: string) => Promise<unknown> } }).wakeLock) {
      wakeLockSentinel = await (navigator as unknown as { wakeLock: { request: (type: string) => Promise<unknown> } }).wakeLock.request("screen");
      if (wakeLockSentinel && typeof wakeLockSentinel.addEventListener === "function") {
        wakeLockSentinel.addEventListener("release", () => {
          wakeLockSentinel = null;
        });
      }
      success = true;
    }
  } catch (err) {
    console.info("[KeepAwake] Screen WakeLock API request failed or was dismissed:", err);
  }

  // Layer 3: Invisible looping canvas stream video fallback (NoSleep pattern)
  try {
    if (!noSleepVideo && typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = 2;
      canvas.height = 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, 2, 2);
      }

      const captureStream = (canvas as unknown as { captureStream?: (fps?: number) => MediaStream; mozCaptureStream?: (fps?: number) => MediaStream }).captureStream ||
        (canvas as unknown as { mozCaptureStream?: (fps?: number) => MediaStream }).mozCaptureStream;

      if (typeof captureStream === "function") {
        const stream = captureStream.call(canvas, 1);
        const video = document.createElement("video");
        video.setAttribute("playsinline", "");
        video.setAttribute("webkit-playsinline", "");
        video.setAttribute("muted", "");
        video.muted = true;
        video.loop = true;
        video.style.position = "fixed";
        video.style.top = "-9999px";
        video.style.left = "-9999px";
        video.style.width = "1px";
        video.style.height = "1px";
        video.style.opacity = "0.01";
        video.style.pointerEvents = "none";
        video.style.zIndex = "-999";
        video.srcObject = stream;
        document.body.appendChild(video);
        await video.play().catch(() => {});
        noSleepVideo = video;
        success = true;
      }
    } else if (noSleepVideo && noSleepVideo.paused) {
      await noSleepVideo.play().catch(() => {});
      success = true;
    }
  } catch (err) {
    console.warn("[KeepAwake] Video stream fallback error:", err);
  }

  return success;
};

/**
 * Keeps the screen awake / always on.
 */
export const acquireKeepScreenOn = async (): Promise<boolean> => {
  isRequested = true;
  setupVisibilityListener();
  return acquireNativeAndWakeLock();
};

/**
 * Releases the wake lock, allowing the device screen to turn off normally according to system settings.
 */
export const releaseKeepScreenOn = async (): Promise<void> => {
  isRequested = false;

  // Release Layer 1: Native Android
  try {
    const androidBridge = (window as unknown as { AndroidKeepAwake?: AndroidKeepAwakeBridge }).AndroidKeepAwake;
    if (androidBridge && typeof androidBridge.setKeepScreenOn === "function") {
      androidBridge.setKeepScreenOn(false);
    }
  } catch {
    // ignore
  }

  // Release Layer 1b: Capacitor plugin
  try {
    const cap = (window as unknown as { Capacitor?: { Plugins?: { KeepAwake?: { allowSleep?: () => Promise<void> } } } }).Capacitor;
    if (cap?.Plugins?.KeepAwake?.allowSleep) {
      await cap.Plugins.KeepAwake.allowSleep();
    }
  } catch {
    // ignore
  }

  // Release Layer 2: WakeLockSentinel
  try {
    if (wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch {
    // ignore
  }

  // Release Layer 3: Invisible video fallback
  try {
    if (noSleepVideo) {
      noSleepVideo.pause();
      if (noSleepVideo.parentNode) {
        noSleepVideo.parentNode.removeChild(noSleepVideo);
      }
      noSleepVideo = null;
    }
  } catch {
    // ignore
  }
};

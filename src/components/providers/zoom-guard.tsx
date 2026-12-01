"use client";

import * as React from "react";

/**
 * Zoom-disable guard (owner decision, applied to the whole app):
 *
 *   - viewport maximumScale=1 + userScalable=false (see src/app/layout.tsx)
 *     blocks pinch/double-tap zoom on Android Chrome and desktop browsers.
 *   - `touch-action: manipulation` on html/body (globals.css) kills
 *     double-tap zoom while keeping scroll/pan and gallery swipes working.
 *   - iOS Safari IGNORES user-scalable=no, so the non-standard
 *     gesturestart/gesturechange/gestureend events are preventDefault-ed
 *     here to block pinch zoom.
 *   - Desktop keyboard zoom (Ctrl/Cmd + "+", "-", "0") and Ctrl/Cmd + wheel
 *     are intercepted and cancelled.
 *
 * What CANNOT be blocked (browser UI, outside any web app's control):
 *   - The browser menu's zoom controls (Chrome ⋮ → Zoom, Safari View menu).
 *   - OS-level screen magnification (Windows Magnifier, macOS Zoom,
 *     Android Magnification Gestures, iOS Zoom accessibility).
 *   - Pinch zoom inside embedded webviews that swallow gestures before the
 *     page sees them.
 *
 * Accessibility note: disabling zoom harms low-vision users (WCAG 1.4.4).
 * It is an explicit owner requirement for this store; the compensation is a
 * 16px base font, >=16px input text and 44px tap targets everywhere.
 */
export function ZoomGuard() {
  React.useEffect(() => {
    // iOS Safari pinch-zoom gestures.
    const onGesture = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", onGesture, { passive: false });
    document.addEventListener("gesturechange", onGesture, { passive: false });
    document.addEventListener("gestureend", onGesture, { passive: false });

    // Desktop Ctrl/Cmd + wheel zoom (Chrome/Firefox/Safari trackpad pinch
    // arrives as a ctrl-keyed wheel event too).
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    document.addEventListener("wheel", onWheel, { passive: false });

    // Desktop Ctrl/Cmd +/-/0 keyboard zoom.
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_" || e.key === "0") {
        e.preventDefault();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("gesturestart", onGesture);
      document.removeEventListener("gesturechange", onGesture);
      document.removeEventListener("gestureend", onGesture);
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return null;
}

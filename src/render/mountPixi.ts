/** Imperative Pixi v8 mount behind one host div, safe under React 19 StrictMode double-mount. */
import { Application } from 'pixi.js';

export interface PixiHandle {
  dispose(): void;
}

/**
 * Creates a Pixi Application, awaits its async init, and appends the canvas to `host`.
 * If dispose() runs before init resolves (StrictMode mount -> unmount -> remount), the app is
 * destroyed as soon as init finishes. destroy() is never called twice.
 */
export function mountPixi(host: HTMLElement, onReady?: (app: Application) => void): PixiHandle {
  const app = new Application();
  let initialized = false;
  let disposed = false;
  let destroyed = false;

  const destroyOnce = () => {
    if (destroyed) return;
    destroyed = true;
    app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
  };

  app
    .init({ resizeTo: host, antialias: false, background: '#0b0f0c', preference: 'webgl' })
    .then(() => {
      initialized = true;
      if (disposed) {
        destroyOnce();
        return;
      }
      host.appendChild(app.canvas);
      onReady?.(app);
    })
    .catch((err: unknown) => {
      if (!disposed) console.error('[mountPixi] init failed', err);
    });

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      if (initialized) destroyOnce();
    },
  };
}

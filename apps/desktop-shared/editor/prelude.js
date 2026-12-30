
/* @neuromap-map-core */
/* @neuromap-theme-picker */
/* @neuromap-localization */
/* @neuromap-ai-workflows */
/* @neuromap-graphics */
/* @neuromap-drag-preview */
/* @neuromap-lifecycle */
/* @neuromap-desktop-workflows */
/* @neuromap-continuation-layout */
    // Lightweight cross-platform lifecycle hook registry (Phase 2 foundation
    // to migrate gradually away from chained prototype monkey-patches).
    globalThis.GlaukaHooks = globalThis.GlaukaHooks || (() => {
      const listeners = new Map();
      const on = (name, fn) => {
        if (typeof name !== 'string' || !name || typeof fn !== 'function') return () => {};
        const list = listeners.get(name) || [];
        list.push(fn);
        listeners.set(name, list);
        return () => off(name, fn);
      };
      const off = (name, fn) => {
        const list = listeners.get(name);
        if (!list) return;
        const next = list.filter(item => item !== fn);
        if (next.length) listeners.set(name, next);
        else listeners.delete(name);
      };
      const emit = (name, payload) => {
        const list = listeners.get(name);
        if (!list?.length) return 0;
        let ran = 0;
        for (const fn of list.slice()) {
          fn(payload);
          ran++;
        }
        return ran;
      };
      return Object.freeze({ on, off, emit, has: name => Boolean(listeners.get(name)?.length) });
    })();
    /**
     * ============================================================================
     * 1. HARMONIC COLOR PALETTE, GLOBAL THEMES & ASYNC IMAGE CACHE SINGLETON
     * ============================================================================
     */
/* @neuromap-editor-colors */

/*
 * Pawn to King — talks to the engine worker. Falls back to the main thread
 * (with shorter thinking time) if workers are unavailable.
 */
(function (root) {
  'use strict';
  class EngineClient {
    constructor() {
      this.seq = 0;
      this.pending = new Map();
      this.useWorker = typeof Worker !== 'undefined';
      this.spawn();
    }
    spawn() {
      if (!this.useWorker) return;
      try {
        this.worker = new Worker('js/engine-worker.js');
        this.worker.onmessage = e => {
          const p = this.pending.get(e.data.id);
          if (!p) return;
          this.pending.delete(e.data.id);
          if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data.result);
        };
        this.worker.onerror = () => {
          // Worker could not start (e.g. blocked): switch to the main thread and retry what was queued.
          this.useWorker = false;
          try { this.worker.terminate(); } catch (_) { /* ignore */ }
          this.worker = null;
          const queued = [...this.pending.values()];
          this.pending.clear();
          for (const q of queued) this.runLocal(q);
        };
      } catch (_) {
        this.useWorker = false;
        this.worker = null;
      }
    }
    /** Analyse the position reached from `fen` after `moves` (SAN list). */
    analyze(fen, moves, opts) {
      return new Promise((resolve, reject) => {
        const id = ++this.seq;
        const job = { id, fen, moves: moves || [], opts: opts || {}, resolve, reject };
        if (this.useWorker && this.worker) {
          this.pending.set(id, job);
          this.worker.postMessage({ id, fen: job.fen, moves: job.moves, opts: job.opts });
        } else this.runLocal(job);
      });
    }
    runLocal(job) {
      setTimeout(() => {
        try {
          const o = Object.assign({}, job.opts, { timeMs: Math.min(job.opts.timeMs || 800, 900) });
          job.resolve(root.ChessEngine.analyzeFrom(job.fen, job.moves, o));
        } catch (err) { job.reject(err); }
      }, 30);
    }
    /** Stop everything in flight; pending promises resolve to null. */
    cancel() {
      for (const p of this.pending.values()) p.resolve(null);
      this.pending.clear();
      if (this.worker) { this.worker.terminate(); this.worker = null; this.spawn(); }
    }
  }
  root.EngineClient = EngineClient;
})(typeof self !== 'undefined' ? self : this);

export class Metrics {
  loops = 0;
  signals = 0;
  buys = 0;
  sells = 0;
  rejects = 0;
  errors = 0;
  lastError: string | undefined;

  snapshot() {
    return {
      loops: this.loops,
      signals: this.signals,
      buys: this.buys,
      sells: this.sells,
      rejects: this.rejects,
      errors: this.errors,
      lastError: this.lastError,
    };
  }
}

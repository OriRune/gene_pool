/** Monotonic id source. Reset between worlds for deterministic replays. */
export class IdGen {
  private counter = 0;
  next(): number {
    return ++this.counter;
  }
  reset(): void {
    this.counter = 0;
  }
}

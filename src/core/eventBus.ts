/**
 * Tiny typed publish/subscribe bus. Decouples the simulation from UI,
 * auto-pause triggers, the fossil record, and achievements: systems emit
 * domain events; listeners react without the sim knowing about them.
 */
export type Listener<T> = (payload: T) => void;

export class EventBus<Events> {
  private listeners = new Map<keyof Events, Set<Listener<unknown>>>();

  on<K extends keyof Events>(type: K, fn: Listener<Events[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn as Listener<unknown>);
    return () => set!.delete(fn as Listener<unknown>);
  }

  emit<K extends keyof Events>(type: K, payload: Events[K]): void {
    const set = this.listeners.get(type);
    if (set) for (const fn of set) (fn as Listener<Events[K]>)(payload);
  }
}

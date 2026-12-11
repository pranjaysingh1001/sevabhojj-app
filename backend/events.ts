import type { RealtimeEvent } from '../database/schema';

class RealtimeEventBus {
  private listeners = new Set<(event: RealtimeEvent) => void>();
  private recent: RealtimeEvent[] = [];

  public subscribe(listener: (event: RealtimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public emit(event: RealtimeEvent) {
    this.recent = [event, ...this.recent].slice(0, 20);
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public getRecent(): RealtimeEvent[] {
    return this.recent;
  }
}

export const eventBus = new RealtimeEventBus();

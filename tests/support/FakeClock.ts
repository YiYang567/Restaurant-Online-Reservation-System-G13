import type { Clock } from "../../src/application/clock.js";

export class FakeClock implements Clock {
  private current: Date;

  constructor(initial: Date) {
    this.current = new Date(initial);
  }

  now(): Date {
    return new Date(this.current);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

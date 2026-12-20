/**
 * Enforces download limits to protect the public asset repository:
 * - Max 2 concurrent downloads
 * - Max 30 item downloads per 10-minute sliding window
 */
export const MAX_CONCURRENT_DOWNLOADS = 2;
export const MAX_ITEMS_PER_WINDOW = 30;
export const RATE_WINDOW_MS = 10 * 60 * 1000;

export class DownloadRateLimiter {
  private timestamps: number[] = [];
  private active = 0;

  private prune(now: number): void {
    const cutoff = now - RATE_WINDOW_MS;
    this.timestamps = this.timestamps.filter((t) => t > cutoff);
  }

  canStart(now = Date.now()): { allowed: boolean; reason?: string } {
    this.prune(now);
    if (this.active >= MAX_CONCURRENT_DOWNLOADS) {
      return {
        allowed: false,
        reason: `Maximum ${MAX_CONCURRENT_DOWNLOADS} concurrent downloads reached. Please wait a moment.`
      };
    }
    if (this.timestamps.length >= MAX_ITEMS_PER_WINDOW) {
      return {
        allowed: false,
        reason: `Download limit reached (${MAX_ITEMS_PER_WINDOW} items per 10 minutes). Please try again shortly.`
      };
    }
    return { allowed: true };
  }

  acquire(now = Date.now()): boolean {
    if (!this.canStart(now).allowed) return false;
    this.active += 1;
    this.timestamps.push(now);
    return true;
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
  }

  getRemainingInWindow(now = Date.now()): number {
    this.prune(now);
    return Math.max(0, MAX_ITEMS_PER_WINDOW - this.timestamps.length);
  }

  getActiveCount(): number {
    return this.active;
  }
}

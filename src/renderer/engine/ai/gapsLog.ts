import type { GapEntry, ScenePlanSubstitution } from './types';

/**
 * Tracks concepts missing from the catalog that required a substitute,
 * and exports ready-to-paste Markdown lines for VidCast-assets/ASSET_PLAN.md.
 */
export class GapsLog {
  private entries = new Map<string, GapEntry>();

  recordSubstitutions(subs: ScenePlanSubstitution[], nowIso = new Date().toISOString()): void {
    for (const sub of subs) {
      if (sub.kind === 'transition') continue;
      const key = `${sub.kind}:${sub.requestedId.toLowerCase()}`;
      const existing = this.entries.get(key);
      if (existing) {
        existing.occurrences += 1;
        existing.lastSeenAt = nowIso;
      } else {
        this.entries.set(key, {
          concept: sub.requestedId,
          kind: sub.kind,
          substitutedWith: sub.usedId,
          occurrences: 1,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso
        });
      }
    }
  }

  getAll(): GapEntry[] {
    return Array.from(this.entries.values()).sort((a, b) => b.occurrences - a.occurrences);
  }

  exportToWishlistMarkdown(): string {
    const items = this.getAll();
    if (items.length === 0) return '<!-- No catalog gaps recorded yet. -->\n';
    return items
      .map(
        (g) =>
          `- ${g.concept} (${g.kind}) — needed ${g.occurrences}x; currently substituted with \`${g.substitutedWith}\``
      )
      .join('\n');
  }
}

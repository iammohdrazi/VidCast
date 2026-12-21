import type {
  AiProviderId,
  PlanScriptRequest,
  ProviderConfig,
  ScenePlan
} from './types';
import type { AiProvider } from './providers/base';
import { validateAndRepairScenePlan } from './validator';

export interface OrchestratorOptions {
  providers: AiProvider[];
  configs: ProviderConfig[];
  privateMode: boolean;
  raceTimeoutMs?: number;
  maxJsonRetries?: number;
}

interface ProviderHealth {
  failures: number;
  cooldownUntil: number;
}

/**
 * Reliability layer for Script-to-Video planning:
 * - Enforces Private Mode (blocks all cloud providers)
 * - Orders providers by configured priority
 * - Rotates API keys on HTTP 429 / quota failures
 * - Tracks in-memory provider health cooldowns
 * - Races next provider if current exceeds `raceTimeoutMs`
 * - Retries invalid JSON up to `maxJsonRetries` times
 * - Caches successful plans by script + options hash
 */
export class AiOrchestrator {
  private health = new Map<AiProviderId, ProviderHealth>();
  private cache = new Map<string, ScenePlan>();

  private cacheKey(request: PlanScriptRequest): string {
    return `${request.options.aspectRatio}|${request.options.style}|${request.options.language}|${request.script.trim()}`;
  }

  private isCoolingDown(id: AiProviderId, now = Date.now()): boolean {
    const h = this.health.get(id);
    return Boolean(h && h.cooldownUntil > now);
  }

  private recordFailure(id: AiProviderId, isRateLimit: boolean, now = Date.now()): void {
    const prev = this.health.get(id) ?? { failures: 0, cooldownUntil: 0 };
    const failures = prev.failures + 1;
    const cooldownMs = isRateLimit ? 60_000 : Math.min(30_000, failures * 5_000);
    this.health.set(id, { failures, cooldownUntil: now + cooldownMs });
  }

  private recordSuccess(id: AiProviderId): void {
    this.health.set(id, { failures: 0, cooldownUntil: 0 });
  }

  clearCache(): void {
    this.cache.clear();
  }

  async planWithFallback(
    request: PlanScriptRequest,
    opts: OrchestratorOptions
  ): Promise<ScenePlan> {
    const key = this.cacheKey(request);
    const cached = this.cache.get(key);
    if (cached) return cached;

    const maxRetries = opts.maxJsonRetries ?? 2;
    const configMap = new Map(opts.configs.map((c) => [c.id, c]));

    const ordered = [...opts.providers]
      .filter((p) => {
        if (opts.privateMode && p.capabilities.isCloud) return false;
        const cfg = configMap.get(p.id);
        if (cfg && !cfg.enabled) return false;
        if (p.capabilities.requiresKey && (!cfg || cfg.apiKeys.length === 0)) return false;
        if (this.isCoolingDown(p.id)) return false;
        return true;
      })
      .sort((a, b) => {
        const pa = configMap.get(a.id)?.priority ?? 99;
        const pb = configMap.get(b.id)?.priority ?? 99;
        return pa - pb;
      });

    let lastErr: unknown = null;

    for (const provider of ordered) {
      const cfg = configMap.get(provider.id);
      const keys = provider.capabilities.requiresKey ? cfg?.apiKeys ?? [] : [undefined];

      for (const apiKey of keys) {
        let feedback: string | undefined;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            request.onProgress?.('Planning', `Trying ${provider.label}...`);
            const rawPlan = await withTimeout(
              provider.planScript(
                { ...request, validationErrorFeedback: feedback },
                apiKey,
                cfg?.model
              ),
              opts.raceTimeoutMs ?? 8000
            );
            const validation = validateAndRepairScenePlan(rawPlan, request.shortlist);
            if (validation.valid && validation.plan) {
              this.recordSuccess(provider.id);
              const finalPlan: ScenePlan = {
                ...validation.plan,
                providerUsed: rawPlan.providerUsed ?? provider.id
              };
              this.cache.set(key, finalPlan);
              return finalPlan;
            }
            feedback = validation.errors.join('; ');
          } catch (err) {
            lastErr = err;
            const status = (err as { status?: number })?.status;
            const msg = err instanceof Error ? err.message : String(err);
            const is429 = status === 429 || msg.includes('429');
            const isTimeout = /timed out|timeout|abort/i.test(msg);
            this.recordFailure(provider.id, is429);
            if (is429 || isTimeout) {
              // Immediately rotate key or move to next provider
              break;
            }
          }
        }
      }
    }

    throw lastErr instanceof Error
      ? lastErr
      : new Error('All configured AI providers failed. Please enable the Offline Planner.');
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Provider timed out after ${ms}ms`)), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

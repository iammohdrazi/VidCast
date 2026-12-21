import type {
  DiscoveredModel,
  PlanScriptRequest,
  ProviderCapabilities,
  ScenePlan
} from '../types';
import {
  buildPlannerSystemPrompt,
  extractJsonFromText,
  pickRecommendedModel,
  type AiProvider
} from './base';

export class OllamaProvider implements AiProvider {
  readonly id = 'ollama' as const;
  readonly label = 'Ollama (Local — slower on most PCs)';
  readonly capabilities: ProviderCapabilities = {
    jsonMode: true,
    streaming: true,
    maxContext: 8192,
    requiresKey: false,
    isCloud: false
  };
  private readonly baseUrl: string;

  constructor(baseUrl = 'http://127.0.0.1:11434') {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async listModels(): Promise<DiscoveredModel[]> {
    const res = await fetch(`${this.baseUrl}/api/tags`);
    if (!res.ok) throw new Error('Ollama is not running locally.');
    const body = (await res.json()) as { models?: Array<{ name: string }> };
    const list = (body.models ?? []).map((m) => ({
      id: m.name,
      name: m.name,
      recommended: false
    }));
    const rec = pickRecommendedModel(list);
    if (rec) rec.recommended = true;
    return list;
  }

  async planScript(
    request: PlanScriptRequest,
    _apiKey?: string,
    model?: string
  ): Promise<ScenePlan> {
    let chosen = model;
    if (!chosen) {
      const models = await this.listModels();
      chosen = pickRecommendedModel(models)?.id;
      if (!chosen) throw new Error('No Ollama models installed locally.');
    }

    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      signal: request.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: chosen,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: buildPlannerSystemPrompt() },
          {
            role: 'user',
            content: JSON.stringify({
              script: request.script,
              options: request.options,
              shortlist: request.shortlist
            })
          }
        ]
      })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from Ollama`);
    const data = (await res.json()) as { message?: { content?: string } };
    const parsed = extractJsonFromText(data.message?.content ?? '') as ScenePlan;
    return { ...parsed, providerUsed: `ollama:${chosen}` };
  }
}

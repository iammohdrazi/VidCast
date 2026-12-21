import type {
  AiProviderId,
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

export interface OpenAiCompatConfig {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  signupUrl?: string;
  freeModelsOnly?: boolean;
}

export class OpenAiCompatProvider implements AiProvider {
  readonly id: AiProviderId;
  readonly label: string;
  readonly signupUrl?: string;
  readonly capabilities: ProviderCapabilities = {
    jsonMode: true,
    streaming: true,
    maxContext: 32000,
    requiresKey: true,
    isCloud: true
  };
  private readonly baseUrl: string;
  private readonly freeModelsOnly: boolean;

  constructor(config: OpenAiCompatConfig) {
    this.id = config.id;
    this.label = config.label;
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.signupUrl = config.signupUrl;
    this.freeModelsOnly = Boolean(config.freeModelsOnly);
  }

  async listModels(apiKey?: string): Promise<DiscoveredModel[]> {
    const res = await fetch(`${this.baseUrl}/models`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {}
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} listing models for ${this.label}`);
    const body = (await res.json()) as { data?: Array<{ id: string; name?: string }> };
    let list = (body.data ?? []).map((m) => ({
      id: m.id,
      name: m.name ?? m.id,
      recommended: false
    }));
    if (this.freeModelsOnly) {
      list = list.filter((m) => m.id.endsWith(':free'));
    }
    const rec = pickRecommendedModel(list);
    if (rec) rec.recommended = true;
    return list;
  }

  async planScript(
    request: PlanScriptRequest,
    apiKey?: string,
    model?: string
  ): Promise<ScenePlan> {
    if (!apiKey) throw new Error(`Missing API key for ${this.label}`);
    let chosenModel = model;
    if (!chosenModel) {
      const models = await this.listModels(apiKey);
      chosenModel = pickRecommendedModel(models)?.id;
      if (!chosenModel) throw new Error(`No suitable models discovered for ${this.label}`);
    }

    const userPrompt = JSON.stringify({
      script: request.script,
      options: request.options,
      shortlist: request.shortlist,
      fixPreviousError: request.validationErrorFeedback
    });

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: request.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: chosenModel,
        temperature: 0.3,
        max_tokens: 4096,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildPlannerSystemPrompt() },
          { role: 'user', content: userPrompt }
        ]
      })
    });

    if (res.status === 429) {
      const err = new Error(`Rate limited (429) by ${this.label}`) as Error & { status?: number };
      err.status = 429;
      throw err;
    }
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status} from ${this.label}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? '';
    const parsed = extractJsonFromText(content) as ScenePlan;
    return { ...parsed, providerUsed: `${this.id}:${chosenModel}` };
  }
}

export function createGroqProvider(): AiProvider {
  return new OpenAiCompatProvider({
    id: 'groq',
    label: 'Groq (Free Tier, Very Fast)',
    baseUrl: 'https://api.groq.com/openai/v1',
    signupUrl: 'https://console.groq.com/keys'
  });
}

export function createCerebrasProvider(): AiProvider {
  return new OpenAiCompatProvider({
    id: 'cerebras',
    label: 'Cerebras (Free Tier)',
    baseUrl: 'https://api.cerebras.ai/v1',
    signupUrl: 'https://cloud.cerebras.ai/'
  });
}

export function createOpenRouterFreeProvider(): AiProvider {
  return new OpenAiCompatProvider({
    id: 'openrouter',
    label: 'OpenRouter (:free models only)',
    baseUrl: 'https://openrouter.ai/api/v1',
    signupUrl: 'https://openrouter.ai/keys',
    freeModelsOnly: true
  });
}

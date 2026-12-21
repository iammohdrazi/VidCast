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

export class GeminiProvider implements AiProvider {
  readonly id = 'gemini' as const;
  readonly label = 'Google Gemini (AI Studio Free Tier)';
  readonly signupUrl = 'https://aistudio.google.com/app/apikey';
  readonly capabilities: ProviderCapabilities = {
    jsonMode: true,
    streaming: true,
    maxContext: 128000,
    requiresKey: true,
    isCloud: true
  };

  async listModels(apiKey?: string): Promise<DiscoveredModel[]> {
    if (!apiKey) return [];
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status} listing Gemini models`);
    const body = (await res.json()) as {
      models?: Array<{ name: string; displayName?: string; supportedGenerationMethods?: string[] }>;
    };
    const list = (body.models ?? [])
      .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        name: m.displayName ?? m.name,
        recommended: false
      }));
    const rec = pickRecommendedModel(list);
    if (rec) rec.recommended = true;
    return list;
  }

  async planScript(
    request: PlanScriptRequest,
    apiKey?: string,
    model?: string
  ): Promise<ScenePlan> {
    if (!apiKey) throw new Error('Missing Gemini API key');
    let chosenModel = model;
    if (!chosenModel) {
      const models = await this.listModels(apiKey);
      chosenModel = pickRecommendedModel(models)?.id;
      if (!chosenModel) throw new Error('No Gemini generateContent models available.');
    }

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(chosenModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildPlannerSystemPrompt() }] },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: JSON.stringify({
                    script: request.script,
                    options: request.options,
                    shortlist: request.shortlist,
                    fixPreviousError: request.validationErrorFeedback
                  })
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json'
          }
        })
      }
    );

    if (res.status === 429) {
      const err = new Error('Rate limited (429) by Gemini') as Error & { status?: number };
      err.status = 429;
      throw err;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} from Gemini`);

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const parsed = extractJsonFromText(text) as ScenePlan;
    return { ...parsed, providerUsed: `gemini:${chosenModel}` };
  }
}

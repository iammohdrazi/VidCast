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

  private cachedModels: { at: number; list: DiscoveredModel[] } | null = null;

  async listModels(apiKey?: string): Promise<DiscoveredModel[]> {
    if (!apiKey) return [];
    if (this.cachedModels && Date.now() - this.cachedModels.at < 24 * 60 * 60 * 1000) {
      return this.cachedModels.list;
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) throw new Error(`HTTP ${res.status} listing Gemini models`);
    const body = (await res.json()) as {
      models?: Array<{ name: string; displayName?: string; supportedGenerationMethods?: string[] }>;
    };
    const list = (body.models ?? [])
      .filter((m) => {
        const methods = m.supportedGenerationMethods ?? [];
        if (!methods.includes('generateContent')) return false;
        const idLower = m.name.toLowerCase();
        // Exclude specialized non-JSON models (TTS, image gen, audio, embeddings, robotics)
        return !/(tts|image|audio|embedding|aqa|imagen|veo|lyria|robotics|computer-use)/.test(
          idLower
        );
      })
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        name: m.displayName ?? m.name,
        recommended: false
      }));
    // Dynamically rank fast flash-lite / flash models far above heavy models
    const scoreModel = (id: string): number => {
      const verMatch = id.match(/gemini-(\d+(?:\.\d+)?)/i);
      const ver = verMatch?.[1] ? parseFloat(verMatch[1]) : 0;
      let bonus = 0;
      if (/flash-lite/i.test(id)) bonus += 1000;
      else if (/flash/i.test(id)) bonus += 800;
      if (/preview|exp/i.test(id)) bonus -= 50;
      return bonus + ver * 10;
    };
    list.sort((a, b) => scoreModel(b.id) - scoreModel(a.id));
    if (list[0]) list[0].recommended = true;
    this.cachedModels = { at: Date.now(), list };
    return list;
  }

  async planScript(
    request: PlanScriptRequest,
    apiKey?: string,
    model?: string
  ): Promise<ScenePlan> {
    if (!apiKey) throw new Error('Missing Gemini API key');
    let chosenModel = model;
    let discovered: DiscoveredModel[] | null = null;
    if (!chosenModel) {
      discovered = await this.listModels(apiKey);
      chosenModel = (discovered.find((m) => m.recommended) ?? pickRecommendedModel(discovered))?.id;
      if (!chosenModel) throw new Error('No Gemini generateContent models available.');
    }

    const compactShortlist = {
      characters: request.shortlist.characters.map((c) => c.id),
      elements: request.shortlist.elements.map((e) => e.id),
      backgrounds: request.shortlist.backgrounds.map((b) => b.id),
      animations: request.shortlist.animations.map((a) => a.id),
      sfx: request.shortlist.sfx.map((s) => s.id),
      transitions: request.shortlist.transitions.map((t) => t.id)
    };

    const callModel = async (targetModel: string): Promise<ScenePlan> => {
      const timeoutSignal = AbortSignal.timeout(25000);
      const signal = request.signal
        ? AbortSignal.any([request.signal, timeoutSignal])
        : timeoutSignal;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          signal,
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
                      shortlist: compactShortlist,
                      fixPreviousError: request.validationErrorFeedback
                    })
                  }
                ]
              }
            ],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 4096,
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
      if (!res.ok) {
        let detail = '';
        try {
          const errBody = (await res.json()) as { error?: { message?: string } };
          detail = errBody.error?.message ? `: ${errBody.error.message}` : '';
        } catch {
          // Ignore parse error
        }
        const err = new Error(`HTTP ${res.status} from Gemini (${targetModel})${detail}`) as Error & {
          status?: number;
        };
        err.status = res.status;
        throw err;
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const parsed = extractJsonFromText(text) as ScenePlan;
      return { ...parsed, providerUsed: `gemini:${targetModel}` };
    };

    try {
      return await callModel(chosenModel);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryableModelErr =
        status === 404 ||
        status === 503 ||
        (err as { name?: string })?.name === 'TimeoutError' ||
        /no longer available|not found|deprecated|high demand|overloaded|unavailable|timed out|abort/i.test(msg);
      if (!isRetryableModelErr) throw err;

      // Re-discover models and try 1 fast alternative candidate before giving up
      const models = discovered ?? (await this.listModels(apiKey));
      const alternatives = models.filter((m) => m.id !== chosenModel).slice(0, 1);
      let lastModelErr: unknown = err;
      for (const alt of alternatives) {
        try {
          return await callModel(alt.id);
        } catch (altErr) {
          lastModelErr = altErr;
        }
      }
      throw lastModelErr;
    }
  }
}

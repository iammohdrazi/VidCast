/**
 * Pluggable Text-to-Speech (TTS) provider interface.
 *
 * Offline Provider Recommendation:
 * - Windows SAPI (System.Speech.Synthesis) via a lightweight local CLI wrapper
 * - Piper TTS (https://github.com/rhasspy/piper) — fast, fully offline neural voices (MIT)
 * - Coqui XTTS (local Python server) for multilingual expressive narration
 */
export interface TtsVoice {
  id: string;
  name: string;
  locale: string;
  gender?: 'neutral' | 'female' | 'male';
}

export interface TtsSynthesisRequest {
  text: string;
  voiceId: string;
  rate?: number; // 0.5 - 2.0
  pitch?: number; // 0.5 - 2.0
}

export interface TtsSynthesisResult {
  audioUrl: string;
  durationSec: number;
  providerName: string;
}

export interface TtsProvider {
  readonly name: string;
  listVoices(): Promise<TtsVoice[]>;
  synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResult>;
}

/**
 * Default offline stub provider using estimated speech duration.
 * Replace or register a Piper / Windows SAPI implementation via setTtsProvider().
 */
export class OfflineStubTtsProvider implements TtsProvider {
  readonly name = 'Offline Stub (configure Piper or Windows SAPI)';

  async listVoices(): Promise<TtsVoice[]> {
    return [
      { id: 'en-us-narrator', name: 'Narrator (Neutral)', locale: 'en-US', gender: 'neutral' },
      { id: 'en-us-bright', name: 'Explainer (Bright)', locale: 'en-US', gender: 'female' },
      { id: 'en-us-warm', name: 'Storyteller (Warm)', locale: 'en-US', gender: 'male' }
    ];
  }

  async synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResult> {
    const words = request.text.trim().split(/\s+/).filter(Boolean).length;
    const wpm = 145 * Math.max(0.5, Math.min(2, request.rate ?? 1));
    const durationSec = Math.max(1.0, (words / wpm) * 60);
    return {
      audioUrl: '',
      durationSec: Number(durationSec.toFixed(2)),
      providerName: this.name
    };
  }
}

let activeProvider: TtsProvider = new OfflineStubTtsProvider();

export function getTtsProvider(): TtsProvider {
  return activeProvider;
}

export function setTtsProvider(provider: TtsProvider): void {
  activeProvider = provider;
}

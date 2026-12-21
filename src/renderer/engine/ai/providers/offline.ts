import type { PlanScriptRequest, ProviderCapabilities, ScenePlan } from '../types';
import { runRuleBasedPlanner } from '../ruleBasedPlanner';
import type { AiProvider } from './base';

export class OfflineRuleBasedProvider implements AiProvider {
  readonly id = 'offline' as const;
  readonly label = 'Offline Rule-Based Planner';
  readonly capabilities: ProviderCapabilities = {
    jsonMode: true,
    streaming: false,
    maxContext: 100000,
    requiresKey: false,
    isCloud: false
  };

  async planScript(request: PlanScriptRequest): Promise<ScenePlan> {
    return runRuleBasedPlanner(request.script, request.options, request.shortlist);
  }
}

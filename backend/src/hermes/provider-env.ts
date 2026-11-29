import type { AgentConfigDto } from '@evals/types';

const PROVIDER_ENV: Record<string, string> = {
  openrouter: 'OPENROUTER_API_KEY',
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  nous: 'NOUS_API_KEY',
};

export function providerEnv(config: AgentConfigDto, source: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const target = PROVIDER_ENV[config.provider] ?? 'OPENAI_API_KEY';
  const key = source[target] || source.PROVIDER_API_KEY;
  return key ? { [target]: key } : {};
}

export function redactProviderKeys(text: string, env: NodeJS.ProcessEnv): string {
  let redacted = text;
  for (const [name, value] of Object.entries(env)) {
    if (name.endsWith('_API_KEY') && value) redacted = redacted.split(value).join('[REDACTED]');
  }
  return redacted;
}
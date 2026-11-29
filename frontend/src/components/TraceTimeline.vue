<script setup lang="ts">
import type { TraceEvent } from '@evals/types';
defineProps<{ events: TraceEvent[] }>();
const label = (e: TraceEvent) =>
  e.kind === 'tool_call' ? `→ ${e.tool}(${JSON.stringify(e.args).slice(0, 80)})`
  : e.kind === 'tool_result' ? `← ${e.tool} ${e.ok ? 'ok' : 'FAILED'}`
  : e.kind === 'message' ? `${e.role}: ${e.text.slice(0, 120)}`
  : e.kind === 'final' ? `final: ${e.text.slice(0, 160)}`
  : 'llm_call';
</script>

<template>
  <ol class="timeline">
    <li v-for="(e, i) in events" :key="i" :class="{ fail: e.kind === 'tool_result' && !e.ok }">
      <span class="timeline-kind">{{ e.kind.replace('_', ' ') }}</span>
      <span class="timeline-text">{{ label(e) }}</span>
      <time>{{ new Date(e.at).toLocaleTimeString() }}</time>
    </li>
  </ol>
</template>

<style scoped>
.timeline { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.timeline li { display: grid; grid-template-columns: 90px minmax(0, 1fr) 75px; gap: 12px; align-items: start; padding: 12px 4px; border-bottom: 1px solid #edf1f2; }
.timeline-kind { color: #087f75; font-size: 10px; font-weight: 700; text-transform: uppercase; }
.timeline-text { overflow-wrap: anywhere; color: #344a58; font: 11px/1.5 ui-monospace, Consolas, monospace; }
.timeline time { color: #8a989f; font-size: 10px; text-align: right; }
.fail .timeline-kind, .fail .timeline-text { color: #a13d3d; }
@media (max-width: 650px) { .timeline li { grid-template-columns: 72px minmax(0, 1fr); gap: 8px; } .timeline time { grid-column: 2; text-align: left; } }
</style>
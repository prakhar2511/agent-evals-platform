<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import type { TraceEvent } from '@evals/types';
import { getJson } from '../api/client';
import type { RunRecord } from '../api/types';
import TraceTimeline from '../components/TraceTimeline.vue';

const route = useRoute();
const run = ref<RunRecord | null>(null);
const error = ref('');
const loading = ref(true);
const finalAnswer = computed(() => run.value?.tracePayload?.slice().reverse().find((event) => event.kind === 'final')?.text ?? '');
const events = computed<TraceEvent[]>(() => run.value?.tracePayload ?? []);

onMounted(async () => {
  try {
    run.value = await getJson<RunRecord>(`/runs/${route.params.id}`);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <main class="page">
    <div v-if="loading" class="empty-state">Loading run record…</div>
    <div v-else-if="error" class="alert" role="alert">Could not load run: {{ error }}</div>
    <template v-else-if="run">
      <header class="page-heading">
        <div><RouterLink class="back-link" :to="`/experiments/${run.experimentId}`">← Experiment</RouterLink><h1>Run inspection</h1><p>{{ run.task.name }} · {{ run.config.name }}<span v-if="run.config.version"> v{{ run.config.version }}</span> · trial {{ run.repetitionIndex + 1 }}</p></div>
        <span :class="['badge', `badge--${run.status.toLowerCase()}`]">{{ run.status }}</span>
      </header>
      <div class="metric-grid">
        <article class="metric-card"><div class="metric-label">Score</div><div class="metric-value">{{ run.score == null ? '—' : `${(run.score * 100).toFixed(0)}%` }}</div><div class="metric-sub">Grader result</div></article>
        <article class="metric-card"><div class="metric-label">Latency</div><div class="metric-value">{{ run.latencyMs == null ? '—' : `${(run.latencyMs / 1000).toFixed(1)}s` }}</div><div class="metric-sub">Recorded execution time</div></article>
        <article class="metric-card"><div class="metric-label">Started</div><div class="metric-value metric-value--small">{{ new Date(run.startedAt).toLocaleTimeString() }}</div><div class="metric-sub">{{ new Date(run.startedAt).toLocaleDateString() }}</div></article>
        <article class="metric-card"><div class="metric-label">Trace events</div><div class="metric-value">{{ events.length }}</div><div class="metric-sub">{{ run.traceDegraded ? 'Trace incomplete or capped' : 'Captured events' }}</div></article>
      </div>
      <div v-if="run.errorMessage" class="alert"><strong>Run error</strong><p>{{ run.errorMessage }}</p></div>
      <div v-if="run.traceDegraded" class="notice">Trace capture was degraded or exceeded the storage cap; the event list may be incomplete.</div>
      <section v-if="finalAnswer" class="surface surface-pad">
        <h2 class="section-title section-title--first">Final answer</h2>
        <pre class="answer-block">{{ finalAnswer }}</pre>
      </section>
      <section class="surface surface-pad">
        <h2 class="section-title section-title--first">Execution trace</h2>
        <TraceTimeline v-if="events.length" :events="events" />
        <div v-else class="empty-state">No structured trace was captured for this run.</div>
      </section>
      <section v-if="run.scorerOutput" class="surface surface-pad">
        <h2 class="section-title section-title--first">Grader details</h2>
        <pre class="json-block">{{ JSON.stringify(run.scorerOutput, null, 2) }}</pre>
      </section>
      <section v-if="run.usage" class="surface surface-pad">
        <h2 class="section-title section-title--first">Usage record</h2>
        <dl class="usage-grid"><div><dt>Input tokens</dt><dd>{{ run.usage.inputTokens }}</dd></div><div><dt>Output tokens</dt><dd>{{ run.usage.outputTokens }}</dd></div><div><dt>Estimated cost</dt><dd>{{ run.usage.computedCostUsd == null ? 'Not available' : `$${run.usage.computedCostUsd.toFixed(5)}` }}</dd></div></dl>
      </section>
    </template>
    <div v-else class="empty-state">Run not found.</div>
  </main>
</template>

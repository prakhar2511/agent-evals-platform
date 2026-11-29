<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { getJson } from '../api/client';
import type { ComparisonRecord, ConfigRecord, ExperimentRecord, RunRecord } from '../api/types';
import StatComparisonCard from '../components/StatComparisonCard.vue';

const route = useRoute();
const experiment = ref<ExperimentRecord | null>(null);
const comparisons = ref<ComparisonRecord[]>([]);
const configs = ref<ConfigRecord[]>([]);
const runs = ref<RunRecord[]>([]);
const progress = ref({ completed: 0, total: 0 });
const error = ref('');
const loading = ref(true);
let es: EventSource | null = null;
let pollTimer: number | null = null;

function configLabel(id: string): string {
  const config = configs.value.find((item) => item.id === id);
  return config ? `${config.name} v${config.version} (${config.model})` : id;
}

function stopUpdates() {
  es?.close();
  es = null;
  if (pollTimer != null) clearInterval(pollTimer);
  pollTimer = null;
}

function connect(id: string) {
  if (es != null || pollTimer != null) return;
  es = new EventSource(`/api/experiments/${id}/events`);
  es.addEventListener('progress', (event) => {
    try { progress.value = JSON.parse((event as MessageEvent).data) as { completed: number; total: number }; }
    catch { /* The next API refresh provides authoritative progress. */ }
  });
  es.addEventListener('completed', () => { void refresh(); });
  es.addEventListener('failed', () => { void refresh(); });
  es.onerror = () => {
    es?.close();
    es = null;
  };
}

async function refresh() {
  const id = String(route.params.id);
  try {
    const [nextExperiment, nextComparisons, nextRuns, nextConfigs] = await Promise.all([
      getJson<ExperimentRecord>(`/experiments/${id}`),
      getJson<ComparisonRecord[]>(`/experiments/${id}/comparisons`),
      getJson<RunRecord[]>(`/runs/experiment/${id}`),
      getJson<ConfigRecord[]>('/configs'),
    ]);
    experiment.value = nextExperiment;
    comparisons.value = nextComparisons;
    runs.value = nextRuns;
    configs.value = nextConfigs;
    progress.value = {
      completed: nextRuns.length,
      total: nextExperiment.taskIds.length * nextExperiment.configIds.length * nextExperiment.repetitionsPerTask,
    };
    error.value = '';
    if (nextExperiment.status === 'RUNNING' || nextExperiment.status === 'PENDING') {
      connect(id);
      if (pollTimer == null) pollTimer = window.setInterval(() => { void refresh(); }, 3000);
    } else {
      stopUpdates();
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}

onMounted(() => { void refresh(); });
onBeforeUnmount(stopUpdates);
</script>

<template>
  <main class="page">
    <div v-if="loading" class="empty-state">Loading experiment…</div>
    <div v-else-if="error" class="alert" role="alert">Could not load experiment: {{ error }}</div>
    <template v-else-if="experiment">
      <header class="page-heading">
        <div>
          <RouterLink class="back-link" to="/">← All experiments</RouterLink>
          <h1>{{ experiment.name }}</h1>
          <p>Created {{ new Date(experiment.createdAt).toLocaleString() }} · {{ experiment.taskIds.length }} tasks · {{ experiment.configIds.length }} configurations · {{ experiment.repetitionsPerTask }} trials each</p>
        </div>
        <span :class="['badge', `badge--${experiment.status.toLowerCase()}`]">{{ experiment.status }}</span>
      </header>

      <section class="surface surface-pad progress-panel">
        <div class="progress-label"><div><strong>Run progress</strong><span class="muted">{{ progress.completed }} of {{ progress.total }} runs recorded</span></div><strong>{{ progress.total ? Math.round(progress.completed / progress.total * 100) : 0 }}%</strong></div>
        <div class="progress-track"><div class="progress-fill" :style="{ width: `${progress.total ? Math.min(100, progress.completed / progress.total * 100) : 0}%` }"></div></div>
        <p class="field-hint">Estimated run cost: {{ experiment.totalCostUsd == null ? 'Not available' : `$${experiment.totalCostUsd.toFixed(4)}` }}</p>
        <p class="field-hint">Provider charges are not forecast by this platform. Check your provider account for billing.</p>
      </section>

      <section v-if="comparisons.length" class="comparison-section">
        <div class="section-intro"><h2 class="section-title">Comparison evidence</h2><p class="muted">Posterior estimates and paired-task diagnostics. Treat inconclusive results as insufficient evidence, not proof of equivalence.</p></div>
        <StatComparisonCard v-for="comparison in comparisons" :key="comparison.id" :comparison="comparison" :config-a="configLabel(comparison.configAId)" :config-b="configLabel(comparison.configBId)" />
      </section>
      <section v-else-if="experiment.status === 'COMPLETED'" class="notice">No comparison is available yet. Check the run outcomes and the minimum-evidence requirements.</section>

      <section class="surface list-surface">
        <div class="list-heading"><div><h2 class="section-title">Run records</h2><p class="muted">Inspect scores, errors and captured execution traces</p></div><button class="btn btn-secondary" type="button" @click="refresh">Refresh</button></div>
        <div v-if="runs.length === 0" class="empty-state">No run records have been persisted yet.</div>
        <div v-else class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Task</th><th>Configuration</th><th>Trial</th><th>Status</th><th>Score</th><th>Latency</th><th></th></tr></thead>
            <tbody>
              <tr v-for="run in runs" :key="run.id">
                <td>{{ run.task.name }}</td><td>{{ run.config.name }}<span v-if="run.config.version"> v{{ run.config.version }}</span></td>
                <td>{{ run.repetitionIndex + 1 }}</td><td><span :class="['badge', `badge--${run.status.toLowerCase()}`]">{{ run.status }}</span></td>
                <td>{{ run.score == null ? '—' : `${(run.score * 100).toFixed(0)}%` }}</td><td>{{ run.latencyMs == null ? '—' : `${(run.latencyMs / 1000).toFixed(1)}s` }}</td>
                <td><RouterLink class="btn btn-secondary btn-small" :to="`/runs/${run.id}`">Inspect</RouterLink></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
    <div v-else class="empty-state">Experiment not found.</div>
  </main>
</template>

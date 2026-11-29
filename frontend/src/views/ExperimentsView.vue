<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { getJson, postJson } from '../api/client';
import type { ConfigRecord, ExperimentRecord, TaskRecord } from '../api/types';

const router = useRouter();
const experiments = ref<ExperimentRecord[]>([]);
const tasks = ref<TaskRecord[]>([]);
const configs = ref<ConfigRecord[]>([]);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const formError = ref('');
const name = ref('');
const repetitions = ref(3);
const selectedTasks = ref<string[]>([]);
const selectedConfigs = ref<string[]>([]);

const estimatedRuns = computed(() => selectedTasks.value.length * selectedConfigs.value.length * repetitions.value);
const ready = computed(() => selectedTasks.value.length > 0 && selectedConfigs.value.length >= 2
  && Number.isInteger(repetitions.value) && repetitions.value >= 1 && repetitions.value <= 100 && estimatedRuns.value <= 5000);
const completed = computed(() => experiments.value.filter((item) => item.status === 'COMPLETED').length);
const active = computed(() => experiments.value.filter((item) => ['PENDING', 'RUNNING'].includes(item.status)).length);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    [experiments.value, tasks.value, configs.value] = await Promise.all([
      getJson<ExperimentRecord[]>('/experiments'),
      getJson<TaskRecord[]>('/tasks'),
      getJson<ConfigRecord[]>('/configs'),
    ]);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    loading.value = false;
  }
}

async function createExperiment() {
  formError.value = '';
  if (!name.value.trim()) { formError.value = 'Give this experiment a name.'; return; }
  if (!ready.value) { formError.value = 'Choose at least one task and two configurations; keep the run count at or below 5,000.'; return; }
  const models = configs.value.filter((config) => selectedConfigs.value.includes(config.id))
    .map((config) => `${config.name}: ${config.provider}/${config.model}`).join('\n');
  if (!window.confirm(
    `Start "${name.value.trim()}" with ${estimatedRuns.value} runs?\n\n${models}\n\n`
    + 'Prompts are sent to the selected providers. Calls may incur charges, including preflight calls. '
    + 'The platform does not enforce a spending limit.',
  )) return;
  saving.value = true;
  try {
    const experiment = await postJson<ExperimentRecord>('/experiments', {
      name: name.value.trim(),
      taskIds: selectedTasks.value,
      configIds: selectedConfigs.value,
      repetitionsPerTask: repetitions.value,
    });
    await router.push(`/experiments/${experiment.id}`);
  } catch (e) {
    formError.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}

onMounted(() => { void load(); });
</script>

<template>
  <main class="page">
    <header class="page-heading">
      <div>
        <h1>Experiments</h1>
        <p>Run paired evaluations across the same task set, then inspect the evidence and individual traces.</p>
      </div>
      <span class="local-badge"><span class="status-dot"></span> Local-first evaluation</span>
    </header>

    <div v-if="error" class="alert" role="alert">{{ error }}</div>
    <div class="metric-grid">
      <article class="metric-card"><div class="metric-label">Total experiments</div><div class="metric-value">{{ experiments.length }}</div><div class="metric-sub">All saved evaluation runs</div></article>
      <article class="metric-card"><div class="metric-label">Completed</div><div class="metric-value">{{ completed }}</div><div class="metric-sub">Results available to inspect</div></article>
      <article class="metric-card"><div class="metric-label">In progress</div><div class="metric-value">{{ active }}</div><div class="metric-sub">Queued or currently running</div></article>
      <article class="metric-card"><div class="metric-label">Task suite</div><div class="metric-value">{{ tasks.length }}</div><div class="metric-sub">Reusable evaluation cases</div></article>
    </div>

    <section class="surface surface-pad">
      <header class="section-heading">
        <div><h2 class="section-title">Start an experiment</h2><p class="muted">Every selected configuration runs each selected task the same number of times.</p></div>
      </header>
      <form class="form-grid" @submit.prevent="createExperiment">
        <div class="field field--wide">
          <label for="experiment-name">Experiment name</label>
          <input id="experiment-name" v-model="name" maxlength="120" placeholder="e.g. Baseline vs. tool-enabled" required>
        </div>
        <div class="field">
          <label for="repetitions">Trials per task and configuration</label>
          <input id="repetitions" v-model.number="repetitions" type="number" min="1" max="100">
          <span class="field-hint">More trials help characterize run-to-run variability.</span>
        </div>
        <div class="field">
          <span class="field-label">Planned runs</span>
          <div class="summary-value">{{ estimatedRuns }} <span class="muted">total</span></div>
          <span class="field-hint">No provider-cost forecast is available; live calls may incur provider charges.</span>
        </div>
        <fieldset class="field field--wide selection-field">
          <legend class="field-label">Tasks <span class="muted">({{ selectedTasks.length }} selected)</span></legend>
          <div v-if="tasks.length" class="check-list">
            <label v-for="task in tasks" :key="task.id" class="check-row">
              <input v-model="selectedTasks" type="checkbox" :value="task.id">
              <span><strong>{{ task.name }}</strong><small>{{ task.category }} · {{ task.difficulty }} · {{ task.scoringType.toLowerCase() }}</small></span>
            </label>
          </div>
          <div v-else class="notice">No tasks yet. Add tasks in <RouterLink to="/tasks">Task suite</RouterLink> first.</div>
        </fieldset>
        <fieldset class="field field--wide selection-field">
          <legend class="field-label">Agent configurations <span class="muted">({{ selectedConfigs.length }} selected)</span></legend>
          <div v-if="configs.length" class="check-list">
            <label v-for="config in configs" :key="config.id" class="check-row">
              <input v-model="selectedConfigs" type="checkbox" :value="config.id">
              <span><strong>{{ config.name }} <span class="muted">v{{ config.version }}</span></strong><small>{{ config.model }} · {{ config.provider }} · {{ config.toolsets.join(', ') || 'no tools' }}</small></span>
            </label>
          </div>
          <div v-else class="notice">No configurations yet. Create them in <RouterLink to="/configs">Configurations</RouterLink>.</div>
        </fieldset>
        <div v-if="formError" class="alert field--wide" role="alert">{{ formError }}</div>
        <div class="form-actions field--wide">
          <button class="btn btn-primary" type="submit" :disabled="saving || !ready">{{ saving ? 'Starting…' : 'Start experiment' }}</button>
        </div>
      </form>
    </section>

    <section class="surface list-surface">
      <div class="list-heading"><div><h2 class="section-title">Recent experiments</h2><p class="muted">Execution status and evaluation history</p></div><button class="btn btn-secondary" type="button" :disabled="loading" @click="load">Refresh</button></div>
      <div v-if="loading" class="empty-state">Loading experiments…</div>
      <div v-else-if="experiments.length === 0" class="empty-state">No experiments yet. Choose tasks and configurations above to start your first evaluation.</div>
      <div v-else class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Experiment</th><th>Status</th><th>Tasks</th><th>Configurations</th><th>Trials</th><th>Created</th></tr></thead>
          <tbody>
            <tr v-for="item in experiments" :key="item.id">
              <td><RouterLink :to="`/experiments/${item.id}`">{{ item.name }}</RouterLink><div class="small-muted mono">{{ item.id.slice(0, 8) }}</div></td>
              <td><span :class="['badge', `badge--${item.status.toLowerCase()}`]">{{ item.status }}</span></td>
              <td>{{ item.taskIds.length }}</td><td>{{ item.configIds.length }}</td><td>{{ item.repetitionsPerTask }}×</td>
              <td>{{ new Date(item.createdAt).toLocaleString() }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </main>
</template>
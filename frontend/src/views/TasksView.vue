<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getJson, patchJson, postJson } from '../api/client';
import type { TaskRecord } from '../api/types';

const tasks = ref<TaskRecord[]>([]);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const name = ref('');
const instruction = ref('');
const category = ref('reasoning');
const difficulty = ref('medium');
const rule = ref<'text_exact' | 'text_contains'>('text_exact');
const expectedText = ref('');
const caseSensitive = ref(false);
const editingId = ref<string | null>(null);
const editingScoringType = ref<TaskRecord['scoringType']>('DETERMINISTIC');
const supportsTextRule = ref(true);
const timeoutSeconds = ref(120);

async function load() {
  loading.value = true;
  error.value = '';
  try { tasks.value = await getJson<TaskRecord[]>('/tasks'); }
  catch (e) { error.value = e instanceof Error ? e.message : String(e); }
  finally { loading.value = false; }
}

async function createTask() {
  error.value = '';
  saving.value = true;
  try {
    const payload = {
      name: name.value.trim(),
      instruction: instruction.value.trim(),
      category: category.value.trim(),
      difficulty: difficulty.value,
      timeoutSeconds: timeoutSeconds.value,
      ...(supportsTextRule.value
        ? {
            scoringType: editingScoringType.value,
            scoringConfig: { type: rule.value, expectedText: expectedText.value, caseSensitive: caseSensitive.value },
          }
        : {}),
    };
    if (editingId.value) await patchJson<TaskRecord>(`/tasks/${editingId.value}`, payload);
    else await postJson<TaskRecord>('/tasks', payload);
    resetForm();
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}

function editTask(task: TaskRecord) {
  editingId.value = task.id;
  name.value = task.name;
  instruction.value = task.instruction;
  category.value = task.category;
  difficulty.value = task.difficulty;
  timeoutSeconds.value = task.timeoutSeconds;
  editingScoringType.value = task.scoringType;
  supportsTextRule.value = task.scoringType === 'DETERMINISTIC'
    && ['text_exact', 'text_contains'].includes(String(task.scoringConfig.type));
  rule.value = task.scoringConfig.type === 'text_contains' ? 'text_contains' : 'text_exact';
  expectedText.value = typeof task.scoringConfig.expectedText === 'string' ? task.scoringConfig.expectedText : '';
  caseSensitive.value = task.scoringConfig.caseSensitive === true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetForm() {
  editingId.value = null;
  editingScoringType.value = 'DETERMINISTIC';
  supportsTextRule.value = true;
  name.value = '';
  instruction.value = '';
  category.value = 'reasoning';
  difficulty.value = 'medium';
  timeoutSeconds.value = 120;
  rule.value = 'text_exact';
  expectedText.value = '';
  caseSensitive.value = false;
}

onMounted(() => { void load(); });
</script>

<template>
  <main class="page">
    <header class="page-heading">
      <div><h1>Task suite</h1><p>Build reusable evaluation cases with explicit instructions and safe, deterministic answer checks.</p></div>
      <span class="badge">{{ tasks.length }} tasks</span>
    </header>
    <div v-if="error" class="alert" role="alert">{{ error }}</div>
    <div class="grid grid-2 task-layout">
      <section class="surface surface-pad">
        <h2 class="section-title section-title--first">{{ editingId ? 'Edit task' : 'Create a task' }}</h2>
        <p class="muted explanatory">New tasks are scored against the agent’s final response using a built-in text rule. This does not execute user-supplied shell commands.</p>
        <form class="form-grid" @submit.prevent="createTask">
          <div class="field field--wide"><label for="task-name">Task name</label><input id="task-name" v-model="name" maxlength="120" required placeholder="e.g. Identify the requested value"></div>
          <div class="field"><label for="task-category">Category</label><input id="task-category" v-model="category" maxlength="60" required placeholder="reasoning"></div>
          <div class="field"><label for="task-difficulty">Difficulty</label><select id="task-difficulty" v-model="difficulty"><option>easy</option><option>medium</option><option>hard</option></select></div>
          <div class="field"><label for="task-timeout">Timeout (seconds)</label><input id="task-timeout" v-model.number="timeoutSeconds" type="number" min="5" max="900" required><span class="field-hint">Between 5 and 900 seconds.</span></div>
          <div class="field field--wide"><label for="task-instruction">Agent instruction</label><textarea id="task-instruction" v-model="instruction" required maxlength="10000" placeholder="Describe the task clearly, including the expected response format."></textarea></div>
          <template v-if="supportsTextRule">
            <div class="field"><label for="task-rule">Answer check</label><select id="task-rule" v-model="rule"><option value="text_exact">Exact text (trimmed)</option><option value="text_contains">Contains text</option></select></div>
            <div class="field"><label for="expected-text">Expected text</label><input id="expected-text" v-model="expectedText" maxlength="2000" required placeholder="The expected answer"></div>
            <label class="check-row field--wide"><input v-model="caseSensitive" type="checkbox"><span><strong>Case-sensitive comparison</strong><small>By default, the check ignores letter case.</small></span></label>
          </template>
          <div v-else class="notice field--wide">This task uses its existing fixture-based grader, which is preserved while you edit its instructions and metadata.</div>
          <div class="form-actions field--wide"><button class="btn btn-primary" type="submit" :disabled="saving || !name.trim() || !instruction.trim() || (supportsTextRule && !expectedText.trim())">{{ saving ? 'Saving…' : editingId ? 'Save changes' : 'Add task' }}</button><button v-if="editingId" class="btn btn-secondary" type="button" @click="resetForm">Cancel</button></div>
        </form>
      </section>

      <section class="surface list-surface">
        <div class="list-heading"><div><h2 class="section-title">Available tasks</h2><p class="muted">Tasks used in experiment comparisons</p></div><button class="btn btn-secondary" type="button" :disabled="loading" @click="load">Refresh</button></div>
        <div v-if="loading" class="empty-state">Loading task suite…</div>
        <div v-else-if="tasks.length === 0" class="empty-state">No tasks yet. Create the first one using the form.</div>
        <div v-else class="task-list">
          <article v-for="task in tasks" :key="task.id" class="task-row">
            <div class="task-row-top"><h3>{{ task.name }}</h3><div class="task-row-actions"><span class="badge">{{ task.difficulty }}</span><button class="btn btn-secondary btn-small" type="button" @click="editTask(task)">Edit</button></div></div>
            <p>{{ task.instruction }}</p>
            <div class="pill-row"><span class="badge">{{ task.category }}</span><span class="badge">{{ task.scoringType === 'DETERMINISTIC' ? String(task.scoringConfig.type ?? 'deterministic') : 'judge' }}</span><span v-if="task.taskDir" class="badge">fixture-backed</span></div>
          </article>
        </div>
      </section>
    </div>
  </main>
</template>

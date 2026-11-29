<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getJson, patchJson, postJson } from '../api/client';
import type { ConfigRecord } from '../api/types';

const configs = ref<ConfigRecord[]>([]);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const name = ref('');
const model = ref('anthropic/claude-sonnet-4');
const provider = ref('openrouter');
const toolsets = ref('web,terminal,files');
const skills = ref('');
const memoryEnabled = ref(false);
const editingId = ref<string | null>(null);

async function load() {
  loading.value = true;
  error.value = '';
  try { configs.value = await getJson<ConfigRecord[]>('/configs'); }
  catch (e) { error.value = e instanceof Error ? e.message : String(e); }
  finally { loading.value = false; }
}

async function createConfig() {
  error.value = '';
  saving.value = true;
  try {
    const payload = {
      name: name.value.trim(),
      model: model.value.trim(),
      provider: provider.value.trim(),
      toolsets: toolsets.value.split(',').map((item) => item.trim()).filter(Boolean),
      skills: skills.value.split(',').map((item) => item.trim()).filter(Boolean),
      memoryEnabled: memoryEnabled.value,
      terminalBackend: 'local',
      extra: {},
    };
    if (editingId.value) await patchJson<ConfigRecord>(`/configs/${editingId.value}`, payload);
    else await postJson<ConfigRecord>('/configs', payload);
    resetForm();
    await load();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    saving.value = false;
  }
}

async function cloneConfig(config: ConfigRecord) {
  error.value = '';
  try {
    const created = await postJson<ConfigRecord>(`/configs/${config.id}/clone`, {});
    await load();
    editingId.value = created.id;
    name.value = created.name;
    model.value = created.model;
    provider.value = created.provider;
    toolsets.value = created.toolsets.join(', ');
    skills.value = created.skills.join(', ');
    memoryEnabled.value = created.memoryEnabled;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  }
}

function resetForm() {
  editingId.value = null;
  name.value = '';
  model.value = 'anthropic/claude-sonnet-4';
  provider.value = 'openrouter';
  toolsets.value = 'web,terminal,files';
  skills.value = '';
  memoryEnabled.value = false;
}

onMounted(() => { void load(); });
</script>

<template>
  <main class="page">
    <header class="page-heading">
      <div><h1>Configurations</h1><p>Versioned agent setups make comparisons reproducible. Clone a setup to create a distinct version before changing it.</p></div>
      <span class="badge">{{ configs.length }} versions</span>
    </header>
    <div v-if="error" class="alert" role="alert">{{ error }}</div>
    <div class="grid grid-2 config-layout">
      <section class="surface surface-pad">
        <h2 class="section-title section-title--first">{{ editingId ? 'Edit cloned configuration' : 'Create a configuration' }}</h2>
        <form class="form-grid" @submit.prevent="createConfig">
          <div class="field field--wide"><label for="config-name">Configuration name</label><input id="config-name" v-model="name" maxlength="100" required placeholder="e.g. Baseline"></div>
          <div class="field"><label for="config-provider">Provider</label><input id="config-provider" v-model="provider" maxlength="80" required placeholder="openrouter"></div>
          <div class="field"><label for="config-model">Model identifier</label><input id="config-model" v-model="model" maxlength="160" required placeholder="provider/model-name"></div>
          <div class="field field--wide"><label for="config-tools">Toolsets</label><input id="config-tools" v-model="toolsets" placeholder="web, terminal, files"><span class="field-hint">Comma-separated Hermes toolsets; preflight may reject unsupported names.</span></div>
          <div class="field field--wide"><label for="config-skills">Skills</label><input id="config-skills" v-model="skills" placeholder="Optional comma-separated skill names"></div>
          <label class="check-row field--wide"><input v-model="memoryEnabled" type="checkbox"><span><strong>Enable memory</strong><small>Each run starts with a fresh Hermes home; memory is not shared across runs.</small></span></label>
          <div class="notice field--wide">Model calls use the configured provider credentials and may incur charges. This form does not store API keys.</div>
          <div class="form-actions field--wide"><button class="btn btn-primary" type="submit" :disabled="saving || !name.trim() || !provider.trim() || !model.trim()">{{ saving ? 'Saving…' : editingId ? 'Save new version' : 'Add configuration' }}</button><button v-if="editingId" class="btn btn-secondary" type="button" @click="resetForm">Cancel</button></div>
        </form>
      </section>
      <section class="surface list-surface">
        <div class="list-heading"><div><h2 class="section-title">Saved versions</h2><p class="muted">Clone creates a new editable version</p></div><button class="btn btn-secondary" type="button" :disabled="loading" @click="load">Refresh</button></div>
        <div v-if="loading" class="empty-state">Loading configurations…</div>
        <div v-else-if="configs.length === 0" class="empty-state">No configurations yet. Create one to compare agent setups.</div>
        <div v-else class="config-list">
          <article v-for="config in configs" :key="config.id" class="config-row">
            <div class="task-row-top"><div><h3>{{ config.name }} <span class="version-tag">v{{ config.version }}</span></h3><p class="config-model">{{ config.model }}</p></div><button class="btn btn-secondary btn-small" type="button" @click="cloneConfig(config)">Clone &amp; edit</button></div>
            <div class="pill-row"><span class="badge">{{ config.provider }}</span><span v-for="tool in config.toolsets" :key="tool" class="badge">{{ tool }}</span><span class="badge">{{ config.memoryEnabled ? 'memory on' : 'memory off' }}</span></div>
            <p v-if="config.skills.length" class="small-muted">Skills: {{ config.skills.join(', ') }}</p>
          </article>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import type { ComparisonResult } from '@evals/types';
defineProps<{ comparison: ComparisonResult; configA: string; configB: string }>();
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const num = (x: number, d = 3) => Number.isFinite(x) ? x.toFixed(d) : '—';
</script>

<template>
  <article class="surface comparison-card">
    <header class="comparison-head">
      <span :class="['verdict', `verdict--${comparison.verdict.toLowerCase()}`]">{{ comparison.verdict }}</span>
      <strong>{{ comparison.metricName }}</strong>
    </header>
    <p><strong>A:</strong> {{ configA }}<br><strong>B:</strong> {{ configB }}</p>

    <template v-if="comparison.verdict !== 'DATA_INSUFFICIENT'">
      <p>P(A better) = {{ pct(comparison.detail.probABetter) }} · within ROPE: {{ pct(comparison.detail.probWithinRope) }}</p>
      <p>Δ log-odds: {{ num(comparison.detail.posteriorMedian) }} [{{ num(comparison.detail.hdiLower) }}, {{ num(comparison.detail.hdiUpper) }}] (HDI {{ pct(comparison.detail.hdiLevel) }})</p>
      <p>Δ probability: {{ pct(comparison.detail.probabilityDifference) }} [{{ pct(comparison.detail.probabilityDiffHdiLower) }}, {{ pct(comparison.detail.probabilityDiffHdiUpper) }}]</p>

      <dl class="evidence">
        <div><dt>Paired</dt><dd>{{ comparison.detail.effectiveTasks }}</dd></div>
        <div><dt>Excluded</dt><dd>{{ comparison.detail.excludedTasks }}</dd></div>
        <div><dt>Discordant</dt><dd>{{ comparison.detail.discordant }}</dd></div>
        <div><dt>MDE (π)</dt><dd>{{ comparison.detail.minDetectablePi ?? 'n/a' }}</dd></div>
      </dl>

      <dl class="diag">
        <div><dt>R-hat αA/αB/δ</dt><dd>{{ num(comparison.detail.rHatAlphaA) }} / {{ num(comparison.detail.rHatAlphaB) }} / {{ num(comparison.detail.rHatDelta) }}</dd></div>
        <div><dt>R-hat μ/σA/σδ</dt><dd>{{ num(comparison.detail.rHatMuAlpha) }} / {{ num(comparison.detail.rHatSigmaAlpha) }} / {{ num(comparison.detail.rHatSigmaDelta) }}</dd></div>
        <div><dt>ESS αA/αB/δmin</dt><dd>{{ Math.round(comparison.detail.essAlphaA) }} / {{ Math.round(comparison.detail.essAlphaB) }} / {{ Math.round(comparison.detail.essDelta) }}</dd></div>
        <div><dt>ESS μ/σA/σδ</dt><dd>{{ Math.round(comparison.detail.essMuAlpha) }} / {{ Math.round(comparison.detail.essSigmaAlpha) }} / {{ Math.round(comparison.detail.essSigmaDelta) }}</dd></div>
        <div><dt>MH acceptance (α/δ/σδ)</dt><dd>{{ num(comparison.detail.acceptance.alpha, 2) }} / {{ num(comparison.detail.acceptance.delta, 2) }} / {{ num(comparison.detail.acceptance.logSigmaDelta, 2) }}</dd></div>
      </dl>

      <p v-if="comparison.detail.ppcMisspecified" class="warn">Posterior predictive check failed ({{ comparison.detail.ppcOutsideCount }}/{{ comparison.detail.ppcTotalCount }} outside).</p>
      <p v-if="comparison.detail.priorSensitive" class="warn">Prior-sensitive: ΔP(A&gt;B) = {{ pct(comparison.detail.priorSensitivityDelta ?? 0) }}.</p>
      <p v-if="comparison.detail.scaleConflict === 'log_odds_only'" class="warn">Log-odds HDI excludes ROPE but probability HDI overlaps it.</p>
      <p v-if="comparison.detail.scaleConflict === 'probability_only'" class="warn">Probability HDI excludes ROPE but log-odds HDI overlaps it.</p>
      <p v-if="comparison.detail.scaleConflict === 'opposite_directions'" class="warn">Scales point in opposite directions — treat as inconclusive.</p>

      <details>
        <summary>Frequentist cross-check (diagnostic)</summary>
        <p>McNemar mid-p: {{ num(comparison.detail.mcnemarMidP, 4) }} · exact: {{ num(comparison.detail.mcnemarExact, 4) }} · sign-flip p: {{ num(comparison.detail.permutationP, 4) }}</p>
        <p>Bootstrap CI: [{{ num(comparison.detail.bootstrapLower) }}, {{ num(comparison.detail.bootstrapUpper) }}]</p>
      </details>

      <section v-if="comparison.detail.reliabilityA.length" class="rel">
        <h4>Reliability posterior (median + {{ Math.round(comparison.detail.hdiLevel * 100) }}% HDI)</h4>
        <div v-for="cfg in [{ label: 'A', pts: comparison.detail.reliabilityA }, { label: 'B', pts: comparison.detail.reliabilityB }]" :key="cfg.label" class="row">
          <span class="label">{{ cfg.label }}</span>
          <div class="bars">
            <div v-for="p in cfg.pts" :key="p.k" class="bar"
                 :style="{ height: `${p.median * 100}%` }"
                 :title="`pass^${p.k} = ${pct(p.median)} [${pct(p.hdiLower)}, ${pct(p.hdiUpper)}]`" />
          </div>
        </div>
        <p class="axis">k = 1…K; bar = posterior median; tooltip = HDI.</p>
      </section>
    </template>

    <p v-if="comparison.verdict === 'INCONCLUSIVE'" class="hint">
      Inconclusive. With {{ comparison.detail.discordant }} discordant task(s), MDE is
      {{ comparison.detail.minDetectablePi ?? 'beyond 0.995' }}.
    </p>
    <p v-if="comparison.verdict === 'DATA_INSUFFICIENT'" class="hint">
      {{ comparison.detail.reason === 'convergence_failure'
          ? 'The sampler failed its convergence diagnostics. Do not interpret this comparison as a verdict.'
          : 'Fewer than 10 tasks have a valid run on both sides. This experiment cannot support a verdict.' }}
      Paired tasks: {{ comparison.detail.effectiveTasks }}; excluded: {{ comparison.detail.excludedTasks }}.
    </p>
  </article>
</template>

<style scoped>
.comparison-card { padding: 19px; margin: 14px 0; }
.comparison-head { display: flex; align-items: center; gap: 10px; }
.comparison-head strong { font: 700 14px Manrope, sans-serif; }
.comparison-card p { color: #536773; font-size: 11px; line-height: 1.55; }
.verdict { padding: 2px 8px; border-radius: 4px; font-weight: 600; }
.verdict--a_better, .verdict--b_better { background: #d7f5dd; }
.verdict--equivalent { background: #d1e7ff; }
.verdict--inconclusive { background: #fff3cd; }
.verdict--data_insufficient { background: #f8d7da; }
.evidence, .diag { display: flex; flex-wrap: wrap; gap: 13px 20px; font-size: 0.85em; color: #444; margin: 12px 0; }
.evidence > div, .diag > div { padding: 7px 10px; border: 1px solid #e8edef; border-radius: 6px; background: #fafcfc; }
dt { font-weight: 600; display: inline; }
dd { margin: 0; display: inline; }
.warn { color: #8a4b00; background: #fff3cd; padding: 2px 6px; border-radius: 3px; }
.hint { color: #555; font-size: 0.9em; }
details { margin-top: 8px; font-size: 0.85em; color: #666; }
.rel .row { display: flex; align-items: flex-end; gap: 8px; margin: 4px 0; }
.rel .label { width: 24px; font-size: 0.85em; }
.rel .bars { display: flex; align-items: flex-end; gap: 3px; height: 60px; }
.rel .bar { width: 12px; background: #4a7; border-radius: 2px 2px 0 0; }
.rel .axis { font-size: 0.75em; color: #666; }
</style>
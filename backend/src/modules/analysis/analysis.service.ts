import { Injectable } from '@nestjs/common';
import type { ComparisonResult, TaskEvidence } from '@evals/types';
import { sampleHierarchical, TaskBinomial } from './bayes/hierarchical';
import { summarizeEffect, posteriorPredictivePassK, posteriorPredictiveCheck } from './bayes/posterior-predictive';
import { parameterDiagnostics } from './bayes/diagnostics';
import { priorSensitivity } from './bayes/prior-sensitivity';
import { mcnemarMidP, mcnemarExact } from './mcnemar';
import { bootstrapDiff, signFlipPermutation } from './bootstrap';
import { holmBonferroni } from './correction';
import { minDetectablePi } from './power';

const MIN_EFFECTIVE_TASKS = 10;
const MIN_ESS = 400;
const MAX_RHAT = 1.1;
const ROPE_LOG_ODDS: [number, number] = [-0.1, 0.1];
const ROPE_PROBABILITY: [number, number] = [-0.05, 0.05];

type Direction = 'A' | 'B' | 'EQ' | 'INC';

function classifyInterval(lo: number, hi: number, rope: [number, number]): Direction {
  if (lo > rope[1]) return 'A';
  if (hi < rope[0]) return 'B';
  if (lo > rope[0] && hi < rope[1]) return 'EQ';
  return 'INC';
}

@Injectable()
export class AnalysisService {
  compare(
    evidence: TaskEvidence[],
    K: number,
    opts: { alpha?: number; comparisonsInFamily?: number; skipPriorSensitivity?: boolean } = {},
  ): ComparisonResult {
    const alpha = opts.alpha ?? 0.05;
    const m = Math.max(1, opts.comparisonsInFamily ?? 1);
    const hdiLevel = 1 - alpha / m;

    const tasks: TaskBinomial[] = evidence.map((e) => ({
      taskId: e.taskId,
      counts: [
        { passes: e.aPasses, valid: e.aValid },
        { passes: e.bPasses, valid: e.bValid },
      ],
    }));
    const paired = tasks.filter((t) => t.counts[0].valid > 0 && t.counts[1].valid > 0);
    const excludedTasks = tasks.length - paired.length;

    if (paired.length < MIN_EFFECTIVE_TASKS) {
      return this.insufficient(paired.length, excludedTasks, 'too_few_paired_tasks');
    }

    const post = sampleHierarchical(paired, { chains: 4, warmup: 2000, draws: 4000, thin: 2 });

    // Per-α and per-δ diagnostics.
    const diagA = parameterDiagnostics(post.alphaByChain.map((c) => c.map((d) => d[0])));
    const diagB = parameterDiagnostics(post.alphaByChain.map((c) => c.map((d) => d[1])));
    const diagMuAlpha = parameterDiagnostics(post.muAlphaByChain);
    const diagSigmaAlpha = parameterDiagnostics(post.sigmaAlphaByChain);
    const diagSigmaDelta = parameterDiagnostics(post.sigmaDeltaByChain);
    let worstDeltaRHat = 0;
    let worstDeltaESS = Infinity;
    for (let j = 0; j < paired.length; j++) {
      const chainsForJ = post.deltaByChain.map((c) => c.map((d) => d[j]));
      const d = parameterDiagnostics(chainsForJ);
      worstDeltaRHat = Math.max(worstDeltaRHat, d.rHat);
      worstDeltaESS = Math.min(worstDeltaESS, d.ess);
    }

    const converged =
      diagA.rHat <= MAX_RHAT && diagB.rHat <= MAX_RHAT && worstDeltaRHat <= MAX_RHAT &&
      diagMuAlpha.rHat <= MAX_RHAT && diagSigmaAlpha.rHat <= MAX_RHAT && diagSigmaDelta.rHat <= MAX_RHAT &&
      diagA.ess >= MIN_ESS && diagB.ess >= MIN_ESS && worstDeltaESS >= MIN_ESS &&
      diagMuAlpha.ess >= MIN_ESS && diagSigmaAlpha.ess >= MIN_ESS && diagSigmaDelta.ess >= MIN_ESS;

    if (!converged) {
      return this.insufficient(paired.length, excludedTasks, 'convergence_failure', {
        rHatAlphaA: diagA.rHat, rHatAlphaB: diagB.rHat, rHatDelta: worstDeltaRHat,
        rHatMuAlpha: diagMuAlpha.rHat, rHatSigmaAlpha: diagSigmaAlpha.rHat,
        rHatSigmaDelta: diagSigmaDelta.rHat,
        essAlphaA: diagA.ess, essAlphaB: diagB.ess, essDelta: worstDeltaESS,
        essMuAlpha: diagMuAlpha.ess, essSigmaAlpha: diagSigmaAlpha.ess,
        essSigmaDelta: diagSigmaDelta.ess,
      });
    }

    const effect = summarizeEffect(post, 0, 1, ROPE_LOG_ODDS, hdiLevel);
    const reliabilityA = posteriorPredictivePassK(post, 0, K, hdiLevel);
    const reliabilityB = posteriorPredictivePassK(post, 1, K, hdiLevel);
    const ppc = posteriorPredictiveCheck(post, paired);

    const prior = opts.skipPriorSensitivity
      ? { deltaProb: 0, deltaMedian: 0, sensitive: false }
      : priorSensitivity(paired, { probABetter: effect.probABetter, median: effect.median });

    const aOut = paired.map((t) => (t.counts[0].passes === t.counts[0].valid ? 1 : 0));
    const bOut = paired.map((t) => (t.counts[1].passes === t.counts[1].valid ? 1 : 0));
    const b = aOut.filter((x, i) => x === 1 && bOut[i] === 0).length;
    const c = aOut.filter((x, i) => x === 0 && bOut[i] === 1).length;
    const diffs = aOut.map((x, i) => x - bOut[i]);
    const boot = bootstrapDiff(diffs.map((d) => ({ a: d, b: 0 })), alpha / m, 10_000);
    const pMid = mcnemarMidP(b, c);
    const pExact = mcnemarExact(b, c);
    const pPerm = signFlipPermutation(diffs);
    const conflict = (pMid < alpha) !== (effect.hdiLower > 0 || effect.hdiUpper < 0);

    const dirLog = classifyInterval(effect.hdiLower, effect.hdiUpper, ROPE_LOG_ODDS);
    const dirProb = classifyInterval(
      effect.probabilityDiffHdiLower, effect.probabilityDiffHdiUpper, ROPE_PROBABILITY,
    );
    let scaleConflict: 'none' | 'log_odds_only' | 'probability_only' | 'opposite_directions';
    if (dirLog === dirProb) scaleConflict = 'none';
    else if (dirLog === 'INC') scaleConflict = 'probability_only';
    else if (dirProb === 'INC') scaleConflict = 'log_odds_only';
    else scaleConflict = 'opposite_directions';

    const verdict = this.verdictFrom(dirLog, dirProb, prior.sensitive, ppc.misspecified);

    return {
      metricName: `hierarchical-pass^${K}`,
      valueA: effect.probabilityScaleA,
      valueB: effect.probabilityScaleB,
      difference: effect.median,
      ciLower: effect.hdiLower,
      ciUpper: effect.hdiUpper,
      pValueMid: pMid, pValueExact: pExact, pPermutation: pPerm,
      correctedP: null,
      verdict,
      detail: {
        posteriorMedian: effect.median,
        hdiLower: effect.hdiLower, hdiUpper: effect.hdiUpper, hdiLevel,
        probABetter: effect.probABetter, probWithinRope: effect.probWithinRope,
        probabilityScaleA: effect.probabilityScaleA, probabilityScaleB: effect.probabilityScaleB,
        probabilityDifference: effect.probabilityDifference,
        probabilityDiffHdiLower: effect.probabilityDiffHdiLower,
        probabilityDiffHdiUpper: effect.probabilityDiffHdiUpper,
        ropeLogOdds: ROPE_LOG_ODDS, ropeProbability: ROPE_PROBABILITY,
        scaleConflict,
        rHatAlphaA: diagA.rHat, rHatAlphaB: diagB.rHat, rHatDelta: worstDeltaRHat,
        rHatMuAlpha: diagMuAlpha.rHat, rHatSigmaAlpha: diagSigmaAlpha.rHat,
        rHatSigmaDelta: diagSigmaDelta.rHat,
        essAlphaA: diagA.ess, essAlphaB: diagB.ess, essDelta: worstDeltaESS,
        essMuAlpha: diagMuAlpha.ess, essSigmaAlpha: diagSigmaAlpha.ess,
        essSigmaDelta: diagSigmaDelta.ess,
        acceptance: post.acceptance,
        ppcOutsideCount: ppc.outsideCount, ppcTotalCount: ppc.totalCount, ppcMisspecified: ppc.misspecified,
        priorSensitivityDelta: prior.deltaProb, priorSensitive: prior.sensitive,
        mcnemarMidP: pMid, mcnemarExact: pExact, permutationP: pPerm,
        bootstrapLower: boot.lower, bootstrapUpper: boot.upper,
        frequentistBayesianConflict: conflict,
        effectiveTasks: paired.length, excludedTasks,
        discordant: b + c, minDetectablePi: minDetectablePi(b + c),
        reliabilityA, reliabilityB,
      },
    };
  }

  private verdictFrom(dirLog: Direction, dirProb: Direction, priorSensitive: boolean, ppcMisspecified: boolean): ComparisonResult['verdict'] {
    if (priorSensitive || ppcMisspecified) return 'INCONCLUSIVE';
    if (dirLog === 'A' && dirProb === 'A') return 'A_BETTER';
    if (dirLog === 'B' && dirProb === 'B') return 'B_BETTER';
    if (dirLog === 'EQ' && dirProb === 'EQ') return 'EQUIVALENT';
    return 'INCONCLUSIVE';
  }

  private insufficient(
    effective: number, excluded: number, reason: string,
    extra: Partial<Record<string, number>> = {},
  ): ComparisonResult {
    return {
      metricName: 'hierarchical', valueA: 0, valueB: 0, difference: 0,
      ciLower: 0, ciUpper: 0, pValueMid: 1, pValueExact: 1, pPermutation: 1,
      correctedP: null, verdict: 'DATA_INSUFFICIENT',
      detail: {
        posteriorMedian: 0, hdiLower: 0, hdiUpper: 0, hdiLevel: 0.95,
        probABetter: 0.5, probWithinRope: 0,
        probabilityScaleA: 0, probabilityScaleB: 0,
        probabilityDifference: 0, probabilityDiffHdiLower: 0, probabilityDiffHdiUpper: 0,
        ropeLogOdds: ROPE_LOG_ODDS, ropeProbability: ROPE_PROBABILITY,
        scaleConflict: 'none',
        rHatAlphaA: extra.rHatAlphaA ?? NaN, rHatAlphaB: extra.rHatAlphaB ?? NaN, rHatDelta: extra.rHatDelta ?? NaN,
        rHatMuAlpha: extra.rHatMuAlpha ?? NaN, rHatSigmaAlpha: extra.rHatSigmaAlpha ?? NaN,
        rHatSigmaDelta: extra.rHatSigmaDelta ?? NaN,
        essAlphaA: extra.essAlphaA ?? NaN, essAlphaB: extra.essAlphaB ?? NaN,
        essDelta: extra.essDelta ?? NaN, essMuAlpha: extra.essMuAlpha ?? NaN,
        essSigmaAlpha: extra.essSigmaAlpha ?? NaN, essSigmaDelta: extra.essSigmaDelta ?? NaN,
        acceptance: {},
        ppcOutsideCount: 0, ppcTotalCount: 0, ppcMisspecified: false,
        priorSensitivityDelta: null, priorSensitive: false,
        mcnemarMidP: 1, mcnemarExact: 1, permutationP: 1,
        bootstrapLower: 0, bootstrapUpper: 0,
        frequentistBayesianConflict: false,
        effectiveTasks: effective, excludedTasks: excluded,
        discordant: 0, minDetectablePi: null,
        reliabilityA: [], reliabilityB: [],
        reason,
      },
    };
  }

  applyFamilyCorrection(results: ComparisonResult[]): ComparisonResult[] {
    const { adjusted } = holmBonferroni(results.map((r) => r.pValueMid));
    return results.map((r, i) => ({ ...r, correctedP: adjusted[i] }));
  }
}
import { Rng } from './rng';
import { sigmoid, normalLogPdf, halfNormalLogPdf, binomialLogPmfWithLogChoose, logGamma } from './math';

export interface TaskBinomial {
  taskId: string;
  counts: Array<{ passes: number; valid: number }>;
}

export interface HierarchicalOptions {
  chains?: number;
  warmup?: number;
  draws?: number;
  thin?: number;
  seed?: number;
  targetAccept?: number;
  priors?: { muAlphaSigma?: number; sigmaScale?: number };
}

export interface HierarchicalPosterior {
  alpha: number[][];
  delta: number[][];
  alphaByChain: number[][][];
  deltaByChain: number[][][];
  muAlphaByChain: number[][];
  sigmaAlphaByChain: number[][];
  sigmaDeltaByChain: number[][];
  muAlpha: number[];
  sigmaAlpha: number[];
  sigmaDelta: number[];
  acceptance: { alpha: number; delta: number; logSigmaDelta: number };
  configIds: string[];
  taskIds: string[];
  drawCount: number;
  chainCount: number;
}

interface State {
  alpha: number[]; delta: number[];
  muAlpha: number; logSigmaAlpha: number; logSigmaDelta: number;
  tauAlpha: number; tauDelta: number; tauLogSigmaDelta: number;
}

function sliceSample(current: number, logDensity: (value: number) => number, rng: Rng): number {
  const height = logDensity(current) + Math.log(Math.max(Number.MIN_VALUE, rng.next()));
  const width = 1;
  let left = current - width * rng.next();
  let right = left + width;
  let leftSteps = Math.floor(rng.next() * 50);
  let rightSteps = 49 - leftSteps;
  while (leftSteps > 0 && logDensity(left) > height) {
    left -= width;
    leftSteps--;
  }
  while (rightSteps > 0 && logDensity(right) > height) {
    right += width;
    rightSteps--;
  }

  for (let attempt = 0; attempt < 1000; attempt++) {
    const proposal = left + rng.next() * (right - left);
    if (logDensity(proposal) >= height) return proposal;
    if (proposal < current) left = proposal;
    else right = proposal;
  }
  throw new Error('slice sampler failed to find a valid scale draw');
}

function logScaleDensity(logSigma: number, values: number[], mean: number, priorScale: number): number {
  const sigma = Math.exp(logSigma);
  if (!Number.isFinite(sigma) || sigma <= 0) return -Infinity;
  return values.reduce((sum, value) => sum + normalLogPdf(value, mean, sigma), 0)
    + halfNormalLogPdf(sigma, priorScale) + logSigma;
}

function configLikelihood(alpha: number, delta: number[], data: number[], n: number[], logChoose: number[]): number {
  let value = 0;
  for (let j = 0; j < delta.length; j++) {
    if (n[j] === 0) continue;
    value += binomialLogPmfWithLogChoose(data[j], n[j], sigmoid(alpha - delta[j]), logChoose[j]);
  }
  return value;
}

function taskLikelihood(
  delta: number, alpha: number[], data: number[][], n: number[][], logChoose: number[][], taskIndex: number,
): number {
  let value = 0;
  for (let c = 0; c < alpha.length; c++) {
    if (n[c][taskIndex] === 0) continue;
    value += binomialLogPmfWithLogChoose(
      data[c][taskIndex], n[c][taskIndex], sigmoid(alpha[c] - delta), logChoose[c][taskIndex],
    );
  }
  return value;
}

function adaptStepSize(tau: number, rate: number, target: number, iter: number): number {
  const gamma = 1 / Math.pow(iter + 10, 0.6);
  const logTau = Math.log(tau) + gamma * (rate - target);
  return Math.exp(Math.max(Math.log(1e-3), Math.min(Math.log(10), logTau)));
}

export function sampleHierarchical(tasks: TaskBinomial[], opts: HierarchicalOptions = {}): HierarchicalPosterior {
  const C = tasks[0]?.counts.length ?? 0;
  const J = tasks.length;
  if (C < 2 || J === 0) throw new Error('need at least two configurations and one task');
  if (tasks.some((task) =>
    task.counts.length !== C ||
    task.counts.some(({ passes, valid }) =>
      !Number.isInteger(passes) || !Number.isInteger(valid) || valid < 0 || passes < 0 || passes > valid,
    ),
  )) {
    throw new Error('task evidence must contain valid pass counts for every configuration');
  }

  const chains = opts.chains ?? 4;
  const warmup = opts.warmup ?? 2000;
  const draws = opts.draws ?? 4000;
  const thin = opts.thin ?? 2;
  const target = opts.targetAccept ?? 0.44;
  const baseSeed = opts.seed ?? 20260501;
  const muPriorSigma = opts.priors?.muAlphaSigma ?? 1.5;
  const sigmaPriorScale = opts.priors?.sigmaScale ?? 1;
  if (!Number.isInteger(chains) || chains < 1 ||
    !Number.isInteger(warmup) || warmup < 0 ||
    !Number.isInteger(draws) || draws < 1 ||
    !Number.isInteger(thin) || thin < 1 ||
    !Number.isFinite(target) || target <= 0 || target >= 1 ||
    !Number.isFinite(baseSeed) ||
    !Number.isFinite(muPriorSigma) || muPriorSigma <= 0 ||
    !Number.isFinite(sigmaPriorScale) || sigmaPriorScale <= 0) {
    throw new Error('sampler options must use positive counts, valid probabilities, and positive finite prior scales');
  }

  const data = Array.from({ length: C }, (_, c) => tasks.map((t) => t.counts[c].passes));
  const n = Array.from({ length: C }, (_, c) => tasks.map((t) => t.counts[c].valid));
  const logChoose = Array.from({ length: C }, (_, c) => tasks.map(({ counts }) => {
    const { passes, valid } = counts[c];
    return logGamma(valid + 1) - logGamma(passes + 1) - logGamma(valid - passes + 1);
  }));

  const alphaByChain: number[][][] = [];
  const deltaByChain: number[][][] = [];
  const muAlphaByChain: number[][] = [];
  const sigmaAlphaByChain: number[][] = [];
  const sigmaDeltaByChain: number[][] = [];
  const muOut: number[] = [];
  const sigAOut: number[] = [];
  const sigDOut: number[] = [];
  let aAcc = 0, aTot = 0, dAcc = 0, dTot = 0, sDAcc = 0, sDTot = 0;

  for (let chain = 0; chain < chains; chain++) {
    const rng = new Rng(baseSeed + chain * 7919);
    const s: State = {
      alpha: Array.from({ length: C }, () => rng.normal(0, 0.5)),
      delta: Array.from({ length: J }, () => rng.normal(0, 0.5)),
      muAlpha: rng.normal(0, 0.5),
      logSigmaAlpha: Math.log(0.5 + Math.abs(rng.normal(0, 0.2))),
      logSigmaDelta: Math.log(0.5 + Math.abs(rng.normal(0, 0.2))),
      tauAlpha: 0.5, tauDelta: 0.5, tauLogSigmaDelta: 0.15,
    };
    let taskEffects = s.delta.map((value) => value * Math.exp(s.logSigmaDelta));
    const likelihoodByConfig = s.alpha.map((alpha, c) =>
      configLikelihood(alpha, taskEffects, data[c], n[c], logChoose[c]));
    const alphaPriorByConfig = s.alpha.map((alpha) =>
      normalLogPdf(alpha, s.muAlpha, Math.exp(s.logSigmaAlpha)));
    const deltaPriorByTask = s.delta.map((delta) => normalLogPdf(delta, 0, 1));
    const totalIter = warmup + draws * thin;
    const chainAlpha: number[][] = [];
    const chainDelta: number[][] = [];
    const chainMuAlpha: number[] = [];
    const chainSigmaAlpha: number[] = [];
    const chainSigmaDelta: number[] = [];

    for (let it = 0; it < totalIter; it++) {
      const inWarmup = it < warmup;

      let aAccIt = 0;
      for (let c = 0; c < C; c++) {
        const old = s.alpha[c];
        s.alpha[c] = old + rng.normal(0, s.tauAlpha);
        const nextLikelihood = configLikelihood(s.alpha[c], taskEffects, data[c], n[c], logChoose[c]);
        const nextAlphaPrior = normalLogPdf(s.alpha[c], s.muAlpha, Math.exp(s.logSigmaAlpha));
        const logRatio = nextLikelihood - likelihoodByConfig[c]
          + nextAlphaPrior - alphaPriorByConfig[c];
        if (Math.log(rng.next()) < logRatio) {
          likelihoodByConfig[c] = nextLikelihood;
          alphaPriorByConfig[c] = nextAlphaPrior;
          aAccIt++;
        } else s.alpha[c] = old;
      }
      if (inWarmup) s.tauAlpha = adaptStepSize(s.tauAlpha, aAccIt / C, target, it);
      else { aAcc += aAccIt; aTot += C; }

      let dAccIt = 0;
      const currentSigmaDelta = Math.exp(s.logSigmaDelta);
      for (let j = 0; j < J; j++) {
        const old = s.delta[j];
        s.delta[j] = old + rng.normal(0, s.tauDelta);
        const nextLikelihood = taskLikelihood(s.delta[j] * currentSigmaDelta, s.alpha, data, n, logChoose, j);
        const nextDeltaPrior = normalLogPdf(s.delta[j], 0, 1);
        const logRatio = nextLikelihood - taskLikelihood(old * currentSigmaDelta, s.alpha, data, n, logChoose, j)
          + nextDeltaPrior - deltaPriorByTask[j];
        if (Math.log(rng.next()) < logRatio) {
          deltaPriorByTask[j] = nextDeltaPrior;
          dAccIt++;
        } else s.delta[j] = old;
      }
      if (inWarmup) s.tauDelta = adaptStepSize(s.tauDelta, dAccIt / J, target, it);
      else { dAcc += dAccIt; dTot += J; }
      taskEffects = s.delta.map((value) => value * currentSigmaDelta);
      s.alpha.forEach((alpha, i) => {
        likelihoodByConfig[i] = configLikelihood(alpha, taskEffects, data[i], n[i], logChoose[i]);
      });

      {
        const sigA = Math.exp(s.logSigmaAlpha);
        const prec = C / (sigA * sigA) + 1 / (muPriorSigma * muPriorSigma);
        const mean = (s.alpha.reduce((a, b) => a + b, 0) / (sigA * sigA)) / prec;
        s.muAlpha = rng.normal(mean, Math.sqrt(1 / prec));
        for (let c = 0; c < C; c++) {
          alphaPriorByConfig[c] = normalLogPdf(s.alpha[c], s.muAlpha, sigA);
        }
      }

      s.logSigmaAlpha = sliceSample(
        s.logSigmaAlpha,
        (value) => logScaleDensity(value, s.alpha, s.muAlpha, sigmaPriorScale),
        rng,
      );
      const sigmaAlpha = Math.exp(s.logSigmaAlpha);
      s.alpha.forEach((alpha, i) => { alphaPriorByConfig[i] = normalLogPdf(alpha, s.muAlpha, sigmaAlpha); });

      const oldLogSigmaDelta = s.logSigmaDelta;
      const nextLogSigmaDelta = oldLogSigmaDelta + rng.normal(0, s.tauLogSigmaDelta);
      const nextSigmaDelta = Math.exp(nextLogSigmaDelta);
      const nextTaskEffects = s.delta.map((value) => value * nextSigmaDelta);
      const nextLikelihoodByConfig = s.alpha.map((alpha, i) =>
        configLikelihood(alpha, nextTaskEffects, data[i], n[i], logChoose[i]));
      const currentScale = Math.exp(oldLogSigmaDelta);
      const logRatio = nextLikelihoodByConfig.reduce((sum, value) => sum + value, 0)
        - likelihoodByConfig.reduce((sum, value) => sum + value, 0)
        + halfNormalLogPdf(nextSigmaDelta, sigmaPriorScale) + nextLogSigmaDelta
        - halfNormalLogPdf(currentScale, sigmaPriorScale) - oldLogSigmaDelta;
      const sigmaAccepted = Math.log(rng.next()) < logRatio;
      if (sigmaAccepted) {
        s.logSigmaDelta = nextLogSigmaDelta;
        taskEffects = nextTaskEffects;
        nextLikelihoodByConfig.forEach((value, i) => { likelihoodByConfig[i] = value; });
      }
      if (inWarmup) {
        s.tauLogSigmaDelta = adaptStepSize(s.tauLogSigmaDelta, Number(sigmaAccepted), target, it);
      } else {
        sDTot++;
        if (sigmaAccepted) sDAcc++;
      }

      if (it >= warmup && (it - warmup) % thin === 0) {
        chainAlpha.push([...s.alpha]);
        chainDelta.push(taskEffects.slice());
        muOut.push(s.muAlpha);
        sigAOut.push(Math.exp(s.logSigmaAlpha));
        sigDOut.push(Math.exp(s.logSigmaDelta));
        chainMuAlpha.push(s.muAlpha);
        chainSigmaAlpha.push(Math.exp(s.logSigmaAlpha));
        chainSigmaDelta.push(Math.exp(s.logSigmaDelta));
      }
    }
    alphaByChain.push(chainAlpha);
    deltaByChain.push(chainDelta);
    muAlphaByChain.push(chainMuAlpha);
    sigmaAlphaByChain.push(chainSigmaAlpha);
    sigmaDeltaByChain.push(chainSigmaDelta);
  }

  const alpha = alphaByChain.flat();
  const delta = deltaByChain.flat();

  return {
    alpha, delta, alphaByChain, deltaByChain,
    muAlphaByChain, sigmaAlphaByChain, sigmaDeltaByChain,
    muAlpha: muOut, sigmaAlpha: sigAOut, sigmaDelta: sigDOut,
    acceptance: {
      alpha: aTot ? aAcc / aTot : 0,
      delta: dTot ? dAcc / dTot : 0,
      logSigmaDelta: sDTot ? sDAcc / sDTot : 0,
    },
    configIds: [],
    taskIds: tasks.map((t) => t.taskId),
    drawCount: alpha.length,
    chainCount: chains,
  };
}
import { DeterministicScorer } from '../src/scorers/deterministic.scorer';

describe('built-in deterministic text graders', () => {
  const scorer = new DeterministicScorer();
  const input = {
    taskId: 'text-task',
    workdir: '.',
    finalText: '',
  };

  it('matches exact answers ignoring outer whitespace and case by default', async () => {
    await expect(scorer.score({
      ...input,
      finalText: '  The answer is 42.\n',
      scoringConfig: { type: 'text_exact', expectedText: 'the answer is 42.' },
    })).resolves.toMatchObject({ pass: true, score: 1 });
  });

  it('supports case-sensitive matching and contained answers', async () => {
    const exact = await scorer.score({
      ...input,
      finalText: 'Answer',
      scoringConfig: { type: 'text_exact', expectedText: 'answer', caseSensitive: true },
    });
    const contains = await scorer.score({
      ...input,
      finalText: 'The result is 42.',
      scoringConfig: { type: 'text_contains', expectedText: '42' },
    });
    expect(exact.pass).toBe(false);
    expect(contains.pass).toBe(true);
  });

  it('fails closed when the expected answer is missing', async () => {
    await expect(scorer.score({
      ...input,
      finalText: 'anything',
      scoringConfig: { type: 'text_contains', expectedText: ' ' },
    })).resolves.toMatchObject({ pass: false, details: { error: 'expected_text_required' } });
  });
});

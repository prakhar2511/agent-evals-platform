Score 1 if the summary (a) states the main claim, (b) cites the evidence, and
(c) is at most 3 sentences. Return JSON:
{ "pass": bool, "score": float, "details": { "claim": bool, "evidence": bool, "length_ok": bool } }
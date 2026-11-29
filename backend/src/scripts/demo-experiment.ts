const API = process.env.API_URL ?? 'http://backend:3000/api';

async function main() {
  const configs = await fetch(`${API}/configs`).then((r) => r.json());
  const tasks = await fetch(`${API}/tasks`).then((r) => r.json());
  if (configs.length < 2) throw new Error('seed at least two configs first');
  if (tasks.length < 10) throw new Error(`need >= 10 tasks; found ${tasks.length}`);

  const body = {
    name: `demo: ${configs[0].name} vs ${configs[1].name}`,
    taskIds: tasks.map((t: any) => t.id),
    configIds: [configs[0].id, configs[1].id],
    repetitionsPerTask: 5,
  };
  const exp = await fetch(`${API}/experiments`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json());
  console.log(`experiment ${exp.id} started`);

  for (let i = 0; i < 600; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    const list = await fetch(`${API}/experiments`).then((r) => r.json());
    const cur = list.find((e: any) => e.id === exp.id);
    console.log(`status=${cur.status}`);
    if (cur.status === 'COMPLETED' || cur.status === 'FAILED') break;
  }

  const comparisons = await fetch(`${API}/experiments/${exp.id}/comparisons`).then((r) => r.json());
  for (const c of comparisons) {
    console.log(`\n${c.metricName}: ${c.verdict}`);
    console.log(`  Δ log-odds: ${c.difference.toFixed(3)} [${c.ciLower.toFixed(3)}, ${c.ciUpper.toFixed(3)}]`);
    console.log(`  P(A better): ${(c.detail.probABetter * 100).toFixed(1)}%`);
    console.log(`  Effective T: ${c.detail.effectiveTasks}, excluded: ${c.detail.excludedTasks}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
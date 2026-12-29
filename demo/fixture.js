// Three synthetic intervals. The last two tasks share a single worker.
function replay(delay, acknowledged) {
  if (!Number.isInteger(delay) || delay < 0 || delay > 60) throw new RangeError("Delay must be 0–60 s");
  const start = Date.UTC(2026, 0, 1, 12);
  const at = seconds => start + seconds * 1000;
  const tasks = [
    { title: "Code review", offset: 0, duration: 60 },
    { title: "Test suite", offset: delay, duration: 40 },
    { title: "Test report", offset: delay + 40, duration: 30 }
  ];
  const t = { id: "demo", environmentId: "offline", source: { latestRunId: "run" } };
  const detail = {
    environmentId: t.environmentId,
    thread: { id: t.id },
    runs: [{ id: "run", threadId: t.id, status: "completed", startedAt: start, completedAt: at(delay + 70) }],
    subagents: tasks.map(({ title, offset, duration }, i) => ({
      id: "task-" + i, threadId: t.id, runId: "run", origin: "app_owned", title,
      status: "completed", requestedAt: at(offset), startedAt: at(offset),
      completedAt: at(offset + duration),
      completionDelivery: i === 2 && !acknowledged
        ? { state: "delivered" }
        : { state: "acknowledged", observedByRunId: "run" }
    })),
    turnItems: []
  };
  return { tasks, timeline: r145BuildTimeline({ t, online: true }, detail, at(140)) };
}

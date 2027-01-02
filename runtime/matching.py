"""Single-tick deterministic assignment. One job per worker, no I/O."""
POLICIES = ("fifo", "greedy", "maximum", "weighted")


def match(tasks, workers, policy="weighted", tick=0, load=None):
    if policy not in POLICIES:
        raise ValueError("unknown scheduling policy")
    load = load or {}
    roster = sorted((w for w in workers if w.online), key=lambda w: w.name)
    by_id = {t["id"]: t for t in tasks}
    if len(by_id) != len(tasks) or len(set(w.name for w in roster)) != len(roster):
        raise ValueError("duplicate task or worker")
    if policy == "weighted":
        tasks = sorted(tasks, key=lambda t: -(t.get("priority", 0) * 10 + tick - t.get("created", 0)))
        roster.sort(key=lambda w: (len(set(w.skills)), load.get(w.name, 0)))
    edges = {t["id"]: [w.name for w in roster if t["skill"] in w.skills] for t in tasks}
    assigned, holder = {}, {}

    def augment(start):
        # Breadth-first alternating paths keep earlier jobs assigned.
        queue = [start]
        parent = {}
        for job in queue:
            for name in edges[job]:
                if name in parent:
                    continue
                parent[name] = job
                if name not in holder:
                    while name is not None:
                        job = parent[name]
                        prior = assigned.get(job)
                        assigned[job] = name
                        holder[name] = job
                        name = prior
                    return True
                if policy in ("maximum", "weighted"):
                    queue.append(holder[name])
        return False

    for task in tasks:
        if len(holder) == len(roster):
            break
        if not augment(task["id"]) and policy == "fifo":
            break
    return assigned

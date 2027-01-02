"""Assignment microbenchmark. No clocks participate in scheduling decisions."""
import json
import platform
import time
from .ledger import Worker
from .matching import POLICIES, match


def measure():
    for size in (100, 1000, 10000):
        for count in (2, 4, 8, 16, 32):
            pool = [Worker(str(i), ("read", "write") if i % 2 == 0 else ("read",))
                    for i in range(count)]
            tasks = [dict(id=str(i), skill="write" if i % 2 else "read", priority=i % 3)
                     for i in range(size)]
            for policy in POLICIES:
                start = time.perf_counter()
                assigned = match(tasks, pool, policy)
                yield dict(tasks=size, slots=count, policy=policy, started=len(assigned),
                           idle=count-len(assigned), elapsed_ms=round(1000*(time.perf_counter()-start), 3))


if __name__ == "__main__":
    print(json.dumps(dict(python=platform.python_version(), os=platform.system(), runs=list(measure())), indent=2))

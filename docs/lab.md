# Recovery lab

Run in the project root with Python 3.12+ and Node 24. Use new destination folders.

~~~sh
python -m runtime.process ../faults
python -m runtime.benchmark
python -m unittest discover -s tests -v
npm ci --ignore-scripts
npm test
~~~

Open the generated index.html to rewind 15 separate experiments. Orange bars indicate unsuccessful attempts. A cancellation request occupies a slot until explicitly acknowledged. The simulations use logical time and a local SQLite file. Process exit, timeout, concurrent claims and transaction close use local OS or database operations. The fixed sample programs run with the local user's permissions.

The policy selector compares one tick. FIFO stops at a blocked head, greedy takes the first available name, maximum uses augmenting paths and weighted preserves this cardinality while prioritizing older or higher priority tasks. Ten waiting ticks offset one priority point. Workers with fewer skills and fewer previous starts break ties. No policy proves minimum makespan. [Measurements](matching.json) time one matching call with 100 to 10,000 ready jobs and 2 to 32 slots. Timings are machine dependent. The small independent oracle checks 1,000 seeded instances.

## Six local repositories

Clone trusted versions of agentflow-studio, skill-lab, local-agent-orchestrator, runforge and agent-workflow-evals alongside agentdeck. The bridge executes reviewed code from those checkouts. No credentials, service or paid provider are required.

~~~sh
python -m runtime.pipeline ../baseline
python -m runtime.pipeline ../recovered --inject
~~~

The [contracts](../contracts) describe one required capability per task. The analysis recipe validates four numbers, calculates their mean in Python and their sum in Node, then checks the values independently. The injected failure happens before the first mean calculation. RunForge decides whether to retry. Compare the two attempt files and the final receipt digest with delivery.json. The Skill Lab inventory checks structure and references only. The pipeline executes the evaluator separately. A zero process exit alone never signs off a delivery. Uncertain external effects need reconciliation outside this local example.

## Test scope

The default Node suite runs the timeline, fairness, task center and public tests. Older manager tests exercise named host versions, historic bundles or optional desktop behavior. They are retained separately. Neither this lab nor these tests modify or verify a running host.

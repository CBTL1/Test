# Rating Instructions for Scopus Records

You are rating Scopus records for a PhD literature review on virtual commissioning (VC). Work only from the title, author keywords and abstract in the input file. Do not search the web and do not use outside knowledge about the papers. When the abstract does not cover a question, leave that rating empty.

OUTPUT: a JSON list with exactly one object per input record, in the same order, with the keys
`id, rq1, rq2, rq3, t1, t3, t4, t5, t6, note, relevance, screen, screen_reason`.

## THE EIGHT QUESTIONS

- **rq1 Time saved:** How much commissioning time does VC save, in which phase (design, FAT, SAT, on-site commissioning), and does the saving outweigh the effort of building the model? (Includes reported time or cost savings, ramp-up reduction, modelling effort, cost-benefit.)
- **rq2 Faults:** Which faults are tested in VC (fault injection, abnormal situations, error handling, disturbances), and does this reduce faults at FAT, SAT or in operation? (Includes reliability of control software, detected errors and bugs.)
- **rq3 Fidelity:** How is the fidelity of VC models quantified (metric, physical reference, accuracy against the real system), and how is adequacy for a test argued (level of detail, fit for purpose, validity)?
- **t1 Use and validated scope:** What is VC or the digital twin used for (purposes, life-cycle phases, digital model/shadow/twin level), and which behaviour does it validate (logic, kinematics, dynamics, timing) depending on how the controller is represented?
- **t3 Model availability:** When in the delivery of a machine is the VC model available; practices for developing the model alongside the machine and keeping them aligned (including automatic model generation from engineering data).
- **t4 Co-simulation:** How are several simulators or emulators coupled (FMI/FMU, co-simulation, OPC UA coupling, synchronisation, which component owns the clock), and is reproducibility of runs ensured?
- **t5 X-in-the-loop:** Which configuration (MiL, SiL, HiL, virtual or emulated PLC versus real PLC, virtual robot controller) is used, which tests go with which, and what does real hardware reveal that emulation does not?
- **t6 Reconfigurability:** Is the twin built modular, component-based or generated so it can be adapted as the machine changes, and what effort is reported for adapting it?

## RATING SCALE (exactly these strings)

- `"Yes"` = addresses the question directly and reports an answer (a method with results, or measured data).
- `"Partly"` = addresses part of the question, or states the answer as a claim without data.
- `"Mentions"` = the topic is named but not worked on.
- `""` = not covered.

Be strict with "Yes": a claim like "VC reduces commissioning time" without numbers is "Partly". Most records will have several empty ratings.

## OTHER FIELDS

- **note:** one sentence, at most 30 words, in your own words (do not copy the abstract), saying what the paper reports that is relevant to the questions. If nothing is relevant, say in a few words what the paper is about.
- **relevance:** "High" (directly informs rq1, rq2 or rq3 with a method or data), "Medium" (relevant to one of the eight questions, or useful background) or "Low" (VC only in passing, or off-topic).
- **screen:** the suggested abstract-stage (S2) decision, "Include", "Maybe" or "Exclude". Be inclusive when in doubt: use "Maybe" rather than "Exclude" when unsure.
  - **Include** when all of these hold: (1) a peer-reviewed journal article, conference paper or book chapter; (2) English; (3) the subject is a simulation, emulation or twin of a discrete manufacturing or machine-building system (production lines, cells, robots, PLC-controlled equipment), with adjacent domains only where the commissioning problem transfers; (4) it reports an architecture, a method or an implementation, not a vision, roadmap or editorial.
  - **Exclude:** digital twins of humans, cities, buildings as buildings, energy grids, vehicles in operation, or product life cycles without a production system; pure machine-learning papers where the twin is a surrogate with no physical system in the loop; papers where simulation is only a data source for optimisation, with no commissioning or validation question; editorials, extended abstracts and posters. Building and HVAC "commissioning" papers are Exclude. Mark secondary studies (reviews, surveys) "Exclude" with screen_reason "Secondary study: harvest references".
- **screen_reason:** a few words naming the criterion that decided it (for example "Discrete manufacturing VC method", "Building energy commissioning", "Secondary study: harvest references", "Education/training only").

## AGGREGATION AND RANKING (post-screening)

After all five independent rounds are complete, the results are aggregated to identify the most relevant articles. Each record receives a composite score computed as:

```
composite = include_count × 10 + avg_relevance × 5 + rq_total + yes_count × 2
```

Where:
- **include_count**: number of rounds (0–5) that screened the record as "Include".
- **avg_relevance**: mean relevance score across rounds, mapping High = 3, Medium = 2, Low = 1.
- **rq_total**: sum of rating scores across all 8 questions and all 5 rounds, mapping Yes = 3, Partly = 2, Mentions = 1, empty = 0 (theoretical max: 8 × 5 × 3 = 120).
- **yes_count**: total number of "Yes" ratings across all 8 questions and all 5 rounds (theoretical max: 40).

Records are sorted by composite score descending. The top 10 are reported with their scores, majority screening decision, per-question rating distributions, and a one-line summary of each article's key contribution.

The weighting prioritises unanimous inclusion (50 pts for 5/5 Include) and breadth of research-question coverage (rq_total) over depth on a single question (yes_count), so an article that is relevant across several questions outranks one that answers a single question deeply but is otherwise narrow.

## REPRODUCIBILITY

The published results were produced on 30 November 2026 by five independent Claude Opus 5.5 (`claude-opus-5-5`) agents, one per round. Each agent received only this file and `DatasetOfFiles.csv`, had no shared context and no access to earlier results, and did all rating itself (no helper agents, no rule-based scripts; scripts were used only to split the CSV and validate output).

### How to reproduce

1. Download `DatasetOfFiles.csv` (321 records, Scopus export, UTF-8 with BOM).
2. Assign sequential IDs: S001 through S321 in CSV row order.
3. Split into 4 batches in order: 81 + 81 + 81 + 78 records.
4. For each of the 5 rounds, start a **fresh** Claude session (no memory of prior rounds). Provide this file as the screening prompt. Feed each batch as a separate message containing the JSON array of records with fields: `id, authors, title, year, source, doc_type, abstract, keywords`. Collect the JSON output for each batch.
5. Validate each output: 13 fields per record (`id, rq1, rq2, rq3, t1, t3, t4, t5, t6, note, relevance, screen, screen_reason`), ratings from the allowed set (`"Yes"`, `"Partly"`, `"Mentions"`, `""`), screen values from (`"Include"`, `"Maybe"`, `"Exclude"`).
6. Aggregate across the 5 rounds and compute the composite score per the formula above. Sort descending to identify the top 10.

### What to expect

- **Screening decisions** (Include/Maybe/Exclude) are the most reproducible part. The same articles will consistently be included or excluded across independent runs.
- **RQ ratings** are more subjective. The Yes/Partly boundary varies between runs and especially between model versions — a re-run on a different Claude model (or a future version) will shift individual ratings.
- **Top 10 ranking** will show the same cluster of articles near the top, but exact scores and positions will shift due to LLM non-determinism, model version differences, and minor batch-ordering effects.
- **The 5-round design exists precisely to absorb this variation.** Majority votes and composite scores smooth out single-round noise, making the aggregate result robust even when individual rounds disagree.

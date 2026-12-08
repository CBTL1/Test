# Screening prompt: Scopus records, virtual commissioning review (four questions)

This is the exact instruction given to every AI screening agent (Claude Opus 5.5, `claude-opus-5-5`), followed by
the steps used to split the export, combine the five rounds, compute the agreement statistics and rank the records.
The four review questions are those of 2026-12-08: RQ1 fidelity, RQ2 faults, RQ3 time, RQ4 coupling and
reconfigurability.

## 1. Rating instructions (given to each agent verbatim, with its own input and output paths)

> You are rating Scopus records for a PhD literature review on virtual commissioning (VC) of production machinery.
> Work only from the title, author keywords and abstract in the input file. Do not search the web and do not use
> outside knowledge about the papers. When the abstract does not cover a question, leave that rating empty.
>
> OUTPUT: a JSON list with exactly one object per input record, in the same order, with the keys
> `id, rq1, rq2, rq3, rq4, note, relevance, screen, screen_reason`.
>
> THE FOUR QUESTIONS:
> - rq1 Fidelity: How is the fidelity of virtual machines (VC models) quantified (a metric, a physical reference,
>   accuracy against the real system), and how is their adequacy for a given test argued (level of detail,
>   fit for purpose, validity)?
> - rq2 Faults: Which faults are tested in virtual commissioning (fault injection, abnormal situations, error
>   handling, disturbances), and does this reduce faults at design, FAT, SAT or on site? (This includes detected
>   errors or bugs in control software.)
> - rq3 Time: How much commissioning time does virtual commissioning save, in which phase, and does the saving
>   outweigh the effort of building the model? (This includes reported time or cost savings, ramp-up reduction,
>   modelling effort, cost-benefit, and reported limitations or barriers.)
> - rq4 Coupling and reconfigurability: How are VC models coupled and structured (co-simulation, FMI/FMU,
>   OPC UA, synchronisation, which component owns the clock; modular, component-based or generated models), and
>   does this make runs reproducible and the model easy to adapt when the machine changes?
>
> RATING SCALE (use exactly these strings):
> - "Yes" = addresses the question directly and reports an answer (a method with results, or measured data).
> - "Partly" = addresses part of the question, or states the answer as a claim without data.
> - "Mentions" = the topic is named but not worked on.
> - "" = not covered.
> Be strict with "Yes": a claim like "VC reduces commissioning time" without numbers is "Partly". Most records
> will have several empty ratings.
>
> note: one sentence, at most 30 words, in your own words (do not copy the abstract), saying what the paper
> reports that is relevant to the questions. If nothing is relevant, say in a few words what the paper is about.
>
> relevance: "High" (directly informs one of the four questions with a method or data), "Medium" (touches one of
> the questions, or is useful background) or "Low" (VC only in passing, or off-topic).
>
> screen: the suggested abstract-stage (S2) decision, "Include", "Maybe" or "Exclude". Be inclusive when in doubt:
> use "Maybe" rather than "Exclude" when unsure.
> - Include when all of these hold:
>   1. A peer-reviewed journal article, conference paper, book chapter or book.
>   2. English.
>   3. The subject is a simulation, emulation or twin of a discrete manufacturing or machine-building system
>      (production lines, cells, robots, PLC-controlled equipment). Adjacent domains count only where the
>      commissioning problem transfers.
>   4. It reports an architecture, a method or an implementation, not a vision, roadmap or editorial.
> - Exclude:
>   - Digital twins of humans, cities, buildings as buildings, energy grids, vehicles in operation, or product
>     life cycles without a production system.
>   - Pure machine-learning papers where the twin is a surrogate with no physical system in the loop.
>   - Papers where simulation is only a data source for optimisation, with no commissioning or validation
>     question.
>   - Hardware-in-the-loop work in automotive, power electronics or aerospace with no production machine.
>   - Building and HVAC "commissioning" papers.
>   - Editorials, extended abstracts and posters.
>   - Secondary studies (reviews, surveys): mark them "Exclude" with screen_reason "Secondary study: harvest
>     references".
>
> screen_reason: a few words naming the criterion that decided it (for example "Discrete manufacturing VC
> method", "Automotive HiL, no production machine", "Building energy commissioning", "Secondary study: harvest
> references").
>
> WHEN DONE: check with Python that the output has the same number of objects as the input, with the same ids in
> the same order, and that every rating is one of "Yes", "Partly", "Mentions", "". Fix any problem. Report back only
> the number of records rated, the counts of Include, Maybe and Exclude, and the count of "Yes" per question.

## 2. Reproducibility

1. **Input.** Read the Scopus CSV export with `utf-8-sig`. Give each record an id `S001`, `S002`, … in export order.
2. **Batches.** Write JSON batches of at most ~85 records (here 7 × 77) with the keys
   `id, title, year, venue, type, keywords, abstract`, taken from the CSV columns Title, Year, Source title,
   Document Type, Author Keywords and Abstract. The References column is not given to the rater.
3. **Rounds.** Use the same batches in every round. For each round r = 1 … 5, start one fresh agent per batch with
   only the instructions in section 1 and its batch file: no shared context, no earlier results, no helper agents,
   no rule-based scripts for the rating. Output: `ratings_r<r>_<batch>.json`. Use the same model in every round.
4. **Validation.** In every round there is one rating per record, with the ids in order, and every value is from the
   allowed sets.
5. **Duplicates.** Find them by DOI and by normalised title (lower-case, alphanumerics only, first 80 characters).
   Keep the record with the DOI or the better venue; mark the other "Exclude" with the reason "Duplicate of Sxxx".
6. **Combining rounds.**
   - Screen: the majority decision. On a tie, take the more inclusive one (Include > Maybe > Exclude).
   - Each RQ rating: the median of the five ordinal scores (Yes = 3, Partly = 2, Mentions = 1, empty = 0).
   - Relevance: the median of High = 3, Medium = 2, Low = 1.
   - Note: the note from round 1.
7. **Statistics** (from the raw round files; n = records after removing duplicates, k = 5 rounds):
   - Fleiss' κ on Include / Maybe / Exclude, and on binary Include vs not Include.
   - Mean pairwise Cohen's κ over the 10 round pairs.
   - Fleiss' κ per question (Yes / Partly / Mentions / empty as nominal categories), plus Krippendorff's α (ordinal).
   - Pairwise exact agreement (5 × 5 matrix) and the disagreement breakdown over all round pairs.
   - Cochran's Q (df = 4) on binary Include per round; Friedman test per question on the ordinal scores.
   - Interpret κ with the Landis and Koch bands (< 0.20 slight, 0.21–0.40 fair, 0.41–0.60 moderate,
     0.61–0.80 substantial, > 0.80 almost perfect).
8. **Composite score and top 10.**

   ```
   composite = include_count × 10 + avg_relevance × 5 + rq_total + yes_count × 2
   ```

   - include_count: the number of rounds (0–5) that screened the record "Include".
   - avg_relevance: the mean relevance across rounds (High = 3, Medium = 2, Low = 1).
   - rq_total: the sum of the scores over the four questions and five rounds (maximum 60).
   - yes_count: the number of "Yes" ratings over the four questions and five rounds (maximum 20).

   Sort by composite score, descending, and list the top 10.

## 3. What to expect when reproducing

Screening decisions are the most reproducible part. RQ ratings are more subjective, especially at the Yes/Partly
boundary, and shift between model versions. The top 10 shows the same cluster of articles, but exact scores and
positions vary. The ratings are AI suggestions from the abstract only, a starting point for human screening.

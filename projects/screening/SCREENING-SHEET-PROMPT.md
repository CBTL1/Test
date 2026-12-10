# Prompt: literature export → screening tab in PRIOR-WORK-RQ-MAP.xlsx

Use this to add an export of records to the literature workbook as a screening tab. The records can come from any
source: a database export (Scopus, Web of Science, IEEE Xplore, ACM Digital Library), a Google Scholar or reference-
manager export, or a hand-collected list (snowballing, expert suggestions). Several files can be screened together.

## How to use

1. Copy everything below the `---` line.
2. Fill in the three placeholders (source label, search date, rounds).
3. Paste it into a new prompt in the AI tool you are using.
4. Attach or paste your literature export files (CSV, RIS or BibTeX) in the same message.
5. The output is an Excel workbook with the screening tab, summary tab, and (with 5 rounds) a statistics tab.

The questions are the four review questions as of 2026-12-08 (RQ1 fidelity, RQ2 faults, RQ3 time, RQ4 coupling
and reconfigurability). If they change, update the question list in step 2 and the RQ columns in steps 4 and 5.

**Rounds:** set `ROUNDS` below to 1 for a quick screening tab, or to 5 for the reliability statistics in step 6
(inter-round agreement, as on the screening web page). Five rounds cost about five times as much.

**Model:** record the exact model id that rates the records (for example `claude-opus-5-5`). The statistics only
describe that model: a re-run on another model or version will shift individual ratings.

---

Add the attached literature export to my literature workbook as a screening tab.

- **Input files:** the files attached to this message. CSV, RIS or BibTeX; one file or several.
- **Source label:** `<LABEL>` (placeholder): the database name when there is one source (for example "Scopus" or
  "WoS"), or a short name such as "Combined" or "Snowballing" otherwise.
- **Search date:** `<YYYY-MM-DD>` (placeholder). Name the tabs "<label> <date>" and "<label> summary <date>".
- **ROUNDS:** `<1 or 5>` (placeholder). With 5, also do step 6 and add the "Screening statistics <date>" tab.
- **Workbook:** `docs/Literature/PRIOR-WORK-RQ-MAP.xlsx`.
  - Leave every existing tab untouched.
  - Close Excel before you save, and ask me if the file is locked.
- **Tools:** Python with openpyxl. Put scripts and intermediate files in the scratchpad, not in the repo.

## Step 1: read and split the records

Read each file (CSV with `utf-8-sig`). Map its fields to one common record with the keys `title, authors, year,
venue, type, keywords, abstract, doi, link, cited_by, references, source`. Set `source` to the database or list the
file came from. Common field names are below; check them against the actual header, and leave a field empty when the
export does not have it.

| Field | Scopus CSV | Web of Science (tagged) | IEEE Xplore CSV | RIS | BibTeX |
|---|---|---|---|---|---|
| title | Title | TI | Document Title | TI / T1 | title |
| authors | Authors | AU | Authors | AU | author |
| year | Year | PY | Publication Year | PY / Y1 | year |
| venue | Source title | SO | Publication Title | T2 / JO | journal / booktitle |
| type | Document Type | DT | Document Identifier | TY | entry type |
| keywords | Author Keywords | DE | Author Keywords | KW | keywords |
| abstract | Abstract | AB | Abstract | AB | abstract |
| doi | DOI | DI | DOI | DO | doi |
| link | Link | (from DOI) | PDF Link | UR | url |
| cited_by | Cited by | TC | Article Citation Count | — | — |
| references | References | CR / NR | Reference Count | — | — |

Give each record an id `S001`, `S002`, … in file order, file after file. Write JSON batches of at most ~85 records
with the keys `id, title, year, venue, type, keywords, abstract`.

Don't put the reference lists in the batches. They are kept in the source files for backward snowballing.

## Step 2: rate the records (one subagent per batch per round, in parallel)

Use the same batches in every round. For each round r = 1 … ROUNDS, start one **fresh** subagent per batch. A
subagent gets only the instructions below and its batch file: no shared context, no earlier results, no helper
agents, and no rule-based scripts for the rating itself (scripts only for reading the input and checking the
output). Write the output to `ratings_r<r>_<batch>.json`. Use the same model for every round.

Give each subagent the following instructions, with its own input and output paths:

> You are rating bibliographic records for a PhD literature review on virtual commissioning (VC) of production
> machinery. Work only from the title, author keywords and abstract in the input file. Do not search the web and do
> not use outside knowledge about the papers. When the abstract does not cover a question, leave that rating empty.
> When a record has no abstract, rate it from the title and keywords only, and be cautious.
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
> - Secondary studies (reviews, surveys) that meet criteria 1–3: mark them "Include" with screen_reason
>   "Secondary study: harvest references".
> - Exclude:
>   - Digital twins of humans, cities, buildings as buildings, energy grids, vehicles in operation, or product
>     life cycles without a production system.
>   - Pure machine-learning papers where the twin is a surrogate with no physical system in the loop.
>   - Papers where simulation is only a data source for optimisation, with no commissioning or validation
>     question.
>   - Hardware-in-the-loop work in automotive, power electronics or aerospace with no production machine.
>   - Building and HVAC "commissioning" papers.
>   - Editorials, extended abstracts and posters.
>   - Theses, preprints, patents and other grey literature, with screen_reason "Not peer reviewed".
>
> screen_reason: a few words naming the criterion that decided it (for example "Discrete manufacturing VC
> method", "Automotive HiL, no production machine", "Building energy commissioning", "Secondary study: harvest
> references").
>
> WHEN DONE: check with Python that the output has the same number of objects as the input, with the same ids in
> the same order, and that every rating is one of "Yes", "Partly", "Mentions", "". Fix any problem. Report back only
> the number of records rated, the counts of Include, Maybe and Exclude, and the count of "Yes" per question.

## Step 3: quality checks before writing

- **Validation:** in every round there is one rating per record, with the ids in order, and every value is from the
  allowed sets.
- **Combining rounds (only when ROUNDS = 5):** the sheet shows one value per record, combined over the rounds:
  - Screen: the majority decision. On a tie, take the more inclusive one (Include > Maybe > Exclude).
  - Each RQ rating: the median of the five ordinal scores (Yes = 3, Partly = 2, Mentions = 1, empty = 0), written
    back as its label.
  - Relevance: the median of High = 3, Medium = 2, Low = 1.
  - Note: the note from round 1.
- **Duplicates:** find them by DOI and by normalised title (lower-case, alphanumerics only, first 80 characters),
  within and across the input files. Keep the record with the DOI, then the one with an abstract, then the better
  venue. Mark the other "Exclude" with the reason "Duplicate of Sxxx", and list every source that had the record.

## Step 4: the "<label> <date>" tab

Insert the tab after the last existing screening tab, with these columns in order:

`#`, Record ID, Source (every database or list that had the record), Citekey (suggested), Authors (first three, then
"; et al."), Year, Title, Venue, Document type, DOI (hyperlink to `https://doi.org/<doi>`), RQ1 Fidelity, RQ2 Faults,
RQ3 Time saved, RQ4 Coupling and reconfigurability, What it says (AI summary of the abstract), Rating based on
("AI suggestion, abstract", or "AI suggestion, title only" when there is no abstract), Relevance, AI suggested screen,
AI reason, Cited by (when the export has it), References (count only,
when the export has them), Link (the record's link, or the DOI link, as a hyperlink).

When ROUNDS = 5, add two columns after "AI reason": **Round decisions** (the five screens as letters in round
order, for example `I I M I I`) and **Include rounds** (0–5). Label "AI suggested screen" as the majority, and the
four RQ columns as the median over five rounds.

- **Suggested citekey:** `surname-year-firstword`.
  - Use the first author's surname, in ASCII and lower case.
  - The first word is the first title word that has more than two letters and isn't a stop word (a, the, of,
    virtual, commissioning, digital, twin, approach, method, novel, …).
  - Add a, b, … to keep keys unique.
- **Font and header:**
  - Arial throughout, 10 pt in the body.
  - A bold white header row, 45 pt high, with a dark blue fill (`1F3864`).
  - The four RQ headers in a lighter blue (`2F5597`).
- **Layout:**
  - Wrap the text, align it to the top, and give every cell a thin grey border. Centre the short columns.
  - Freeze the panes after the Citekey column, and put an auto-filter on the header row.
- **Conditional fills:**
  - Ratings: Yes green `C6EFCE`, Partly yellow `FFEB9C`, Mentions grey `EDEDED`, No red `FFC7CE`.
  - The screen column: Include green, Maybe yellow, Exclude red.
- **Secondary studies:** write the whole row of every record whose AI reason starts with "Secondary study" in
  blue text (`0070C0`), so the reviews stand out among the Includes.
- **No reviewer columns:** the tab holds the AI screening only. My own review is done separately and is not part
  of this tab.

## Step 5: the "<label> summary <date>" tab

Insert it directly after the new screening tab. Make every count a live formula on the new screening tab (COUNTIF,
SUMPRODUCT, COUNTBLANK), so the counts follow the tab if a value is corrected.

- **Per question:** the counts of Yes, Partly and Mentions, and Yes+Partly among the AI "Include" records.
- **Screening:** the AI's Include, Maybe and Exclude counts.
- **Records:** in total and per source; conference papers, articles, chapters, books, reviews, other types; without
  a DOI; without an abstract; and duplicates (within and across sources).
- **"How to read this" notes**, in merged cells under the tables:
  - The ratings and screens are AI suggestions made from the abstract only, not decisions. My own review is done
    separately.
  - Compare questions on these screening ratings, not on search hits. The question blocks in a search string
    differ in breadth, so hit counts are biased.
  - Secondary studies are screened "Include" and shown in blue text: harvest their reference lists.
  - Records without an abstract were rated from the title only; check them by hand.
  - Declare AI-assisted screening in the Method section.
  - Which must-retrieve papers from SEARCH-PROTOCOL.md these records miss.

## Step 6: reliability statistics (only when ROUNDS = 5)

These statistics measure how consistent the model is with itself across five independent rounds, not whether it is
right. Agreement with my own review is assessed separately, outside this prompt.

Compute them in Python from the raw round files, not from the combined sheet values. Use n = the number of records
after removing duplicates, and k = 5 rounds. Use `statsmodels` (Fleiss' κ, Cochran's Q) and `scipy` (Friedman); if
a package is missing, implement the formula and check it against the package's documented example.

| Statistic | Data | What it shows |
|---|---|---|
| **Fleiss' κ, binary Include** (main) | Include vs not Include, per record and round | Agreement on the decision that sends a record to S3 |
| **Fleiss' κ, screening** | Include / Maybe / Exclude | The same, including the Maybe level where most disagreement sits |
| **Disagreement breakdown** | All round pairs, all records | Share with the same decision, Include vs Maybe, Exclude vs Maybe, and Include vs Exclude (whether disagreements are only between neighbouring levels) |
| **Krippendorff's α (ordinal)**, per question | Scores 0–3 (empty, Mentions, Partly, Yes) | How consistently each question is rated, respecting the order of the scale |
| **Cochran's Q** (df = 4) | Binary Include per round | Whether some rounds include systematically more |
| **Friedman test**, per question | Ordinal scores 0–3 per round | Whether some rounds rate systematically more generously |
| **Per-round totals** | Include, Maybe, Exclude and Yes per question, per round | The size of any difference the two tests find: with several hundred records, small differences become significant |

Interpret κ and α with the Landis and Koch bands (< 0.20 slight, 0.21–0.40 fair, 0.41–0.60 moderate, 0.61–0.80
substantial, > 0.80 almost perfect), and give p-values to three decimals.

Put these cross-checks in the JSON only, not in the tab: the mean pairwise Cohen's κ (screening), the nominal
Fleiss' κ per question, and the 5 × 5 pairwise exact-agreement matrix.

**Composite score and top 10** (a reading order, not a reliability statistic):

```
composite = include_count × 10 + avg_relevance × 5 + rq_total + yes_count × 2
```

- include_count: the number of rounds (0–5) that screened the record "Include".
- avg_relevance: the mean relevance across rounds (High = 3, Medium = 2, Low = 1).
- rq_total: the sum of the scores over the four questions and five rounds (Yes = 3, Partly = 2, Mentions = 1,
  empty = 0; maximum 4 × 5 × 3 = 60).
- yes_count: the number of "Yes" ratings over the four questions and five rounds (maximum 20).

Sort by composite score, descending, and list the top 10 with their scores, Include rounds, rating distribution per
question and the round-1 note.

**Outputs:**
- A tab **"Screening statistics <date>"**, inserted after the summary tab, with one table per statistic in the
  table above, the top 10, and a line stating the model id, the date, the sources and n.
- `docs/Literature/screening-stats-<date>.json` with every number, the cross-checks included, so the web page and the LaTeX figures
  (`screening-agreement-figures.tex`) can be rebuilt from it.
- Keep the round files (`ratings_r<r>_<batch>.json`) in `docs/Literature/screening-rounds-<date>/`, so the
  statistics can be recomputed.

## Step 7: verify and report

- Open the workbook in Excel through COM and run `CalculateFull`. Compare every summary number with counts computed
  in Python, and check that no cell shows a `#` error.
- Then tell me:
  - The record count, in total and per source.
  - The Include, Maybe and Exclude counts.
  - The number of "Yes" ratings per question.
  - The duplicates that were found, and between which sources.
  - The records without an abstract.
  - Which must-retrieve papers are missing from the records.
  - When ROUNDS = 5: Fleiss' κ for binary Include and for screening, the disagreement breakdown, Krippendorff's α
    per question, the Cochran's Q and Friedman results with the per-round totals, and the top 10.
- Do not commit anything, and do not publish anything (the screening web page included). Abstracts from licensed
  databases (Scopus, Web of Science, IEEE Xplore and the like) must not go on a public site.

---

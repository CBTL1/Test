# Prompt: update the screening site from Excel workbooks

Regenerates the screening results page after running the screening prompt in
one or more AI tools. Each tool produces an Excel workbook; this prompt reads
them all, merges the rounds, recomputes the statistics, and rewrites the page.

## How to use

1. Run the **screening prompt** (`SCREENING-SHEET-PROMPT.md`) in each AI tool
   (e.g. Claude, ChatGPT). Each run produces an Excel workbook with the
   screening results.
2. Copy the prompt below (everything between the two `---` lines).
3. Replace the `<PLACEHOLDER>` values with your own paths and tool names.
4. Paste it into a **Claude Code** session opened in the DigitalTwin folder.
5. The prompt will read the workbooks, merge all rounds, update the statistics,
   charts and source list on the site, and push the result to GitHub Pages.

---

Update the screening results page from multiple screening workbooks.

- **Workbooks** (one per AI tool, in order):
  - `<PATH TO WORKBOOK 1>` — tool: `<TOOL NAME 1>` (`<model-id-1>`)
  - `<PATH TO WORKBOOK 2>` — tool: `<TOOL NAME 2>` (`<model-id-2>`)
  (add more lines for more tools)
- **Source CSV:** `<PATH TO THE CSV>` (the same CSV all tools screened)
- **Site HTML:** `C:\Users\CBL\Claude\Test\projects\screening\index.html`
- **Site repo:** `C:\Users\CBL\Claude\Test` (push when done)

## Step 1: read the workbooks

For each workbook, read the screening tab (the one with columns Record ID, RQ1–RQ4,
AI suggested screen, etc.). Extract, for every record and every round:

- `id` (S001–Snnn)
- `rq1`, `rq2`, `rq3`, `rq4` (Yes / Partly / Mentions / empty)
- `screen` (Include / Maybe / Exclude)
- `relevance` (High / Medium / Low)
- `note` (the AI summary)

When the workbook has five rounds (a "Round decisions" column or five separate round
columns), extract each round separately. Label them `<tool>-R1` … `<tool>-R5`.

When the workbook has a single round (ROUNDS=1), treat it as one round labelled
`<tool>-R1`.

## Step 2: merge rounds

Combine all rounds from all tools into a single list. For n records and k total rounds,
this gives an n × k matrix of screening decisions and an n × k × 4 matrix of RQ ratings.

Number the merged rounds sequentially: R1 … Rk.

## Step 3: deduplicate

Find duplicates by DOI and by normalised title (lower-case, alphanumerics only, first
80 characters). Keep the record with the DOI, then the one with an abstract, then the
better venue. Record n_dedup = the count after removing duplicates.

## Step 4: compute statistics

Use Python (NumPy, SciPy, statsmodels where available). Compute over the deduplicated
records and all k rounds:

- **Per-round totals:** Include, Maybe, Exclude counts per round.
- **Aggregate:** majority screen (ties to the more inclusive), unanimous Include,
  unanimous Exclude.
- **Median RQ ratings:** per question, using Yes=3, Partly=2, Mentions=1, empty=0.
- **Composite score** per record:
  ```
  composite = include_count × 10 + avg_relevance × 5 + rq_total + yes_count × 2
  ```
  where include_count is out of k rounds, avg_relevance is the mean (High=3, Med=2,
  Low=1), rq_total is the sum of scores over 4 questions × k rounds, and yes_count
  is the count of "Yes" ratings over 4 questions × k rounds.
- **Fleiss' κ (screening):** Include / Maybe / Exclude.
- **Fleiss' κ (binary Include):** Include vs. not-Include.
- **Pairwise agreement:** percentage of record × round-pair cells with the same screen.
- **Krippendorff's α (ordinal)** per question.
- **Cochran's Q and Friedman test** per question.
- **Cohen's κ (pairwise)** matrix.
- **Top 10** by composite score, with their scores, Include rounds, and rating
  distribution.

Also compute **between-tool agreement**: treating each tool's five rounds as one rater
(majority screen per tool), report Fleiss' κ or Cohen's κ between tools.

## Step 5: update the HTML

Read the current `index.html`. Update these sections in place, keeping the HTML
structure and CSS classes:

1. **Hero subtitle:** update the round count and tool list.
   Example: "Ten-round AI-assisted screening of 539 records … rated independently
   by Claude Opus 5.5 and ChatGPT o3."

2. **Methodology, paragraph 3:** update the sentence about rounds and tools.

3. **Stat cards:** update the six stat-card values (records screened, independent rounds,
   research questions, Fleiss' κ screening, pairwise agreement, κ binary Include).

4. **Agreement note:** update the text under the stat cards with the new κ values and
   the tool names.

5. **Charts (Fleiss' κ bar chart, heatmap, distribution charts):** update the
   JavaScript data arrays that Chart.js reads.

6. **Top 10 table:** replace the ten rows with the new top 10.

7. **"How the Screening Was Run" doc card:**
   - Update the per-round totals list (R1 … Rk).
   - Update the aggregate line.
   - List which tool contributed which rounds.

8. **Source list:** for each record, update the dice-dot column (the per-round dots
   and the majority label), the RQ ratings line, and any data attributes
   (`data-screens`, `data-majority`).

Do **not** change:
- The search string, export settings, source-data or prompt doc cards.
- The "How to Reproduce" or "How This Page Was Generated" doc cards.
- The CSS or the page structure.
- The source-record bibliographic data (authors, title, venue, DOI).

## Step 6: verify

- Open the updated page in a browser and check that:
  - The stat cards show the new numbers.
  - The charts render (no JavaScript errors in the console).
  - The top 10 table has ten rows with the correct composite scores.
  - The source list filter chips (All / Include / Maybe / Exclude / Unanimous /
    Disagreed) work and show correct counts.
  - The per-round dice dots match the round count.
- Compare the stat-card numbers against the Python-computed values.

## Step 7: commit and push

```
cd C:\Users\CBL\Claude\Test
git add projects/screening/index.html
git commit -m "Update screening results with <k> rounds from <tool list>"
git push origin main
```

Then report:
- The total round count and which tool contributed which rounds.
- The new Fleiss' κ values and pairwise agreement.
- The new top 10 (ids, titles, composite scores).
- Any records where tools disagreed on the majority screen.
- The between-tool agreement.

---

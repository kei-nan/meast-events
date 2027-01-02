# Notes for AI assistants working on this repository

## Where the rules are

What the project does and why is written down, spread over several files. Before saying what the project's rule is on
anything, search **all** of them, not just one:

- [docs/DECISIONS.md](docs/DECISIONS.md): questions the owner has settled, one line each with a link. Read it first; do not
  reopen these.
- [docs/DATA_POLICY.md](docs/DATA_POLICY.md): the inclusion rule, every field, review flags, the pipeline.
- [docs/data-fixes.md](docs/data-fixes.md): every data change made by hand, with the owner's rules behind some of them (F1, F2, ...).
- [docs/framing-review.md](docs/framing-review.md): how the Wikipedia summaries are reviewed.
- [DEPLOYMENT.md](DEPLOYMENT.md): hosting, CI, refresh pull requests, event ids and redirects.
- [docs/bias-review/](docs/bias-review/), [docs/SCALING.md](docs/SCALING.md), [docs/SECURITY.md](docs/SECURITY.md),
  [docs/design-contract.md](docs/design-contract.md).
- The header comment of each script in `scripts/` (options and what they are for).

## Answering a policy question

1. Search every file above (for example `grep -rn -i "<word>" --include=*.md .` and the script headers), not only the first hit.
2. Read the paragraph around each line you quote. A sentence about one thing (say, Wikidata classes) is not a rule about another
   (say, duplicate events).
3. Check precedent in the data: how earlier merges or fixes treated the same case (`data/events.json`,
   `data/removed-events.json`, `data/proposed-exclusions.json`).
4. If the files do not settle it, say so and propose a rule with its reasons. Do not fill the gap yourself. A new rule the owner
   accepts goes in DECISIONS.md and, in full, in the doc it belongs to.

## Standing rules

- Wikipedia and Wikidata content is shown as the sources give it. Automated checks only add flags. A value is changed only by a
  documented fix in data-fixes.md.
- Proposed events are never merged into `data/events.json` without the owner's OK, and never without a current framing review.
- Borders are never simplified (see DECISIONS.md).

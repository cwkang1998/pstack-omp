# Fork-local routes

The **poteto-mode** skill reads this file through its fork-local routes trigger. Each route sends work to a skill that this fork adds to upstream pstack. The upstream sync never writes this file.

- The project has `.pstack/docs/GLOSSARY.md` or `.pstack/docs/GLOSSARY-MAP.md` → read it before the first plan, design, explanation, or new name. Use its terms in code, plans, PR text, and replies, and never a word it lists under `_Avoid_`. Put its path in every child brief.
- A task asks why something is built the way it is, or changes a past decision → read the ADRs in `.pstack/docs/adr/`. Read these paths directly, because search tools that skip hidden directories, such as `rg` without `--hidden`, miss `.pstack/`.
- Code adds or renames a domain term, makes a decision that is hard to reverse, surprising without context, and the result of a real tradeoff, or moves away from a decision an ADR records → the **domain-modeling** skill. It updates `.pstack/docs/GLOSSARY.md` when the term settles, offers an ADR in `.pstack/docs/adr/` for a new decision, and replaces an ADR the code has moved away from.
- A **statechart** run wrote one or more output folders, or the reader wants several statecharts in one view → the **statechart-dashboard** skill. Build and open its page as part of the statechart hand-off. The Mermaid block still goes in the reply.
- The operator asks to save, compare, or switch pstack model profiles → the **pstack-profile** skill.

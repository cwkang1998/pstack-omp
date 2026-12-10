---
name: statechart-dashboard
description: "Build one offline Chrome page that shows every TLA+ statechart and Lean 4 proof chart of a run with its verdicts, report, spec, and notes. Use after a statechart run, or to view several statecharts in one browser page."
---

# Statechart dashboard

The page puts each chart next to its verdicts, so the reader can click through states, arrows, and bug paths in one place. It needs no server and no network. To make the charts, follow [the statechart skill](skill://statechart).

## Build the page

```sh
bun <skill dir>/scripts/build.ts --out DIR [--title TEXT] [--repo DIR] [--overview FILE.mmd] [--no-open] [--force] FOLDER...
```

- Give each `--out` folder of the statechart command as a FOLDER. A TLA+ folder holds `report.md`, and `chart.mmd` unless the model is over the chart budget. Such a folder still gets a page with its report. A Lean 4 folder holds `report.md`, `lemmas.mmd`, and `proof.mmd` when the theorem has tactic steps.
- The build reads a FOLDER with `chart.mmd` or a `.tla` spec as TLA+, and one with `lemmas.mmd` or a `.lean` file as Lean 4. It fails on any other folder. One page can mix both kinds.
- Put DIR outside the repo, in the scratch folder next to the models, such as `<scratch>/dashboard`.
- The spec folder is FOLDER when it holds a `.tla` or `.lean` file, and its parent otherwise. The page shows each `.tla`, `.cfg`, and `view.mjs` file in it for TLA+, and each `.lean` and `view.mjs` file for Lean 4.
- `--overview` draws one more Mermaid file at the top of the page, such as a map of how the charts connect.

The command writes `DIR/index.html`, and an SVG next to each `chart.mmd`, `lemmas.mmd`, and `proof.mmd`, then opens the page in Google Chrome. When the page exists and no input changed, it prints `Reused` and only opens it. The inputs are each `report.md`, chart file, `tlc.out`, spec file, `dashboard.json`, source excerpt, and the `--overview` file. So run the same command again whenever you want the page, and after any change to a model, a proof, or its notes. Use `--force` to rebuild anyway, and `--no-open` to skip Chrome. The first build installs Pele from the lockfile, so it needs the network once.

## Lean 4 proofs

A Lean 4 chart opens on the lemma chart, with a button for the proof tree. Click a box to see what it uses and what uses it. The Audit tab replaces the Rules tab and lists the verdict, each doubt path, and each axiom from `report.md`. The page has no TLC tab for a proof. It counts a proof with audit findings as a bad chart, next to the TLA+ charts that break a rule.

## Add notes

Put an optional `dashboard.json` in the spec folder. Each key is optional, and the build fails on an unknown key or a wrong type.

```json
{
  "id": "checkout",
  "title": "Checkout",
  "group": "Payments",
  "summary": "How a cart becomes a paid order.",
  "scope": "One cart and one payment provider.",
  "assumptions": ["The provider answers each call once."],
  "omissions": ["Refunds"],
  "links": ["refunds"],
  "stateNotes": { "Paying": "The provider holds the card details." },
  "arrowNotes": {
    "the payment fails": { "description": "The provider declines the card.", "sources": [0] }
  },
  "sources": [{ "path": "src/pay.ts", "start": 40, "end": 58, "note": "Where a decline is handled." }]
}
```

- `id` names the chart in `links` and in the page address. It defaults to the name of the spec folder.
- `links` lists the ids of other charts on the same page.
- `stateNotes` keys are state labels. For Lean 4, a key is a box label or one line of it, such as the lemma name. `arrowNotes` keys are arrow labels, with or without the trailing `[condition]`.
- A `sources` path is absolute, or relative to `--repo` when you give it, or else relative to the spec folder. The page shows lines `start` to `end`. Each arrow note lists the indexes of its sources.

Notes explain the chart. They never change a verdict, because each rule's status and each Lean 4 verdict come from `report.md` alone. Do not write a note that softens a rule that breaks or an audit finding.

## Check the page

`scripts/verify.mjs` exports `verify(page)` for a Puppeteer page. It opens each chart, and each Lean 4 view, and throws when a state, a box, or an arrow shows a different label than `chart.mmd`, `lemmas.mmd`, or `proof.mmd`, when an arrow does not touch its states, when Fit does not fit, when the inspector does not open, or when a tab is empty.

```js
const { verify } = await import("<skill dir>/scripts/verify.mjs");
await page.goto("file://DIR/index.html");
console.log(await verify(page));
```

## Hand off

Show each chart as a `mermaid` code block in the reply, as the statechart skill says. Then give the path of `DIR/index.html` and the build command, so that the reader can reopen or rebuild the page. The Rebuild tab of the page shows the same command.

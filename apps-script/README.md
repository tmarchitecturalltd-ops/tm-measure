# Deploying the Apps Script

The script lives in `apps-script-COMPLETE.js` and the drawing
generator is built from `packages/measure-core`. Neither is edited
in the Google editor — the editor is a deployment target, not a
source of truth, and anything typed there is lost on the next push.

## One-time setup

```
npx @google/clasp login
```

Then tell clasp which project to push to. The script is bound to
the Jobs spreadsheet, so take the id out of its URL:

```
script.google.com/u/0/home/projects/<THIS BIT>/edit
```

and put it in `.clasp.json` at the repo root:

```json
{ "scriptId": "<THIS BIT>", "rootDir": "apps-script" }
```

`.clasp.json` is ignored by git — it is per-machine, and the id is
not a secret worth committing either way.

## Every time

```
npm run push
```

That rebuilds the bundle from the current source and pushes it.
Then, in the editor, **Deploy → Manage deployments → New version**,
which is the one step clasp cannot do for you without creating a
second deployment and a second URL.

## When clasp will not play

`npm run appsscript` also writes `apps-script-ONE-FILE.js`. Paste
that over `Code.gs` — the whole file, one file, nothing else in the
project. It is the same bytes as the push.

A paste is the fallback and not the normal route: 240 kB of
clipboard fails quietly, and a truncated paste looks like working
code right up to the line it stops at.

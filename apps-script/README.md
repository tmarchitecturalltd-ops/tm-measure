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

## The dashboard's connection

The dashboard needs two things to reach this script: the `/exec`
URL and the admin secret. They used to live only in each person's
browser, so everybody set them up by hand on every machine and
found out which page to do it on by trying them.

Set them once in **Cloudflare Pages → Settings → Environment
variables**, for Production and Preview:

```
NEXT_PUBLIC_TM_ENDPOINT   the /exec URL from Manage deployments
NEXT_PUBLIC_TM_SECRET     the admin secret
```

Anything typed into a page still wins over these, which is how you
point one browser at a test deployment. Clearing the boxes returns
it to the build's settings.

### What this costs

A `NEXT_PUBLIC_` variable is compiled into the JavaScript, so
anyone who can load the site can read the secret out of it. This
is a secret from the internet, not from the site's visitors, and
what keeps the internet out is the Cloudflare Access rule in front
of tm-measure.pages.dev.

That is fine while the site is gated and not fine the day it is
not. If Access is ever removed, the secret has to move to a server
that holds it and makes the call on the browser's behalf.

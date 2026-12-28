# Follow a blocked run through recovery

The checkout task, failing test result and reviewer decisions are fictional.
Flow evaluates the gates, Survey projects the decisions, and Surface validates the
bundles. Console displays the events accepted by a local hub.

## Run the example

Use Node 24 and an empty local hub reserved for examples. From a checkout with
dependencies installed, start this in one terminal.

```sh
npm run build
npx --yes --package @kontourai/console@2.10.0 kontour serve --host 127.0.0.1 --port 3737 --kontour-root "$(mktemp -d)"
```

Open [Operate](http://127.0.0.1:3737/operate). In another terminal run the following from the checkout.

```sh
node --import tsx scripts/golden-demo.ts
```

The script installs Flow 6.0.1, Survey 9.2.1 and Surface 6.3.0 into a temporary directory.
It checks each outcome in Flow’s run file and sends it through the bridge built from this checkout.
It reads the run ID and stage back from the hub after each delivery and stops on a mismatch.
A different local port can be set with `KONTOUR_HUB_URL`.

| Stage | What to look for |
| --- | --- |
| Implement | A missing scoped diff blocks the step. |
| Verify | A sample review lets the workflow reach verification. |
| Return to implement | A fictional failed command sends the run back. |
| Verify again | A fresh implementation review advances the run. |
| Publish | The verification review supersedes the failed record. The resume command reports the publish step. |

Nothing is published. The sample exercises the workflow contracts. It cannot show
that a real diff was correct or a real test suite passed. The pipeline and the hub’s
separate gate records come from different inputs.

The script removes its temporary workspace on exit. Stop the demo hub when done.
Use a fresh demo hub to repeat the exercise so previous event identities cannot
stand in for a new delivery.

## Check the fix against the published bridge

A reviewer needs to know whether a job really resumed. The step name alone
can match even when Console missed the earlier failure. Run this from the
repository root with Node 24, dependencies installed, a clean server and core
checkout, and a Git base you want to compare against.

```sh
node --import tsx scripts/review-recovery.ts origin/main /tmp/console-recovery.html
```

Choose a new output filename each time. This builds the local checkout and
starts two disposable loopback hubs. It sends the same five Flow checkpoints
through the published Console 2.10.0 bridge and the locally built bridge.
Open the resulting offline page to compare the current step, the evaluated
stage’s status and whether the return to implementation was recorded. Expand
the third row to see why matching step names can still disagree.

The Git comparison lists committed paths and line counts between your base
and HEAD. It does not identify the release commit or certify that the changes
were in scope. Keep reports private when filenames are sensitive. A missing
checkpoint stops the comparison. A failed recovery produces a report and a
nonzero exit. The test covers one run with fictional evidence, with no merge,
publication or change to a running operator hub.

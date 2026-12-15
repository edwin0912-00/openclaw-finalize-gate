# Closed Loop Finalize Gate

A plugin for [OpenClaw](https://github.com/openclaw/openclaw), a self-hosted open-source AI assistant. It uses the native `before_agent_finalize` hook: it intercepts a premature final answer and requests a bounded revision pass until the agent ends with a valid terminal state.

![Classifier output from four sample answers](docs/media/rules.png)

*Output of the commands below, rendered from a local run on Node.js 23.11.0. All four replies are synthetic.*

## Accepted terminal states

| Requested prefix | Required evidence |
| --- | --- |
| `COMPLETE:` | Fresh verification evidence (e.g., passing tests, lint, build, diagnostic) when `requireVerificationForComplete` is `true`. |
| `BLOCKED:` | Concrete external, auth, approval, destructive, or network condition, at least `minBlockerAlternatives` (default `2`) tried safe alternatives, and an exact next condition. |
| `TRANSFERRED:` | Durable pointer (`ledger`, `backlog`, `runlog`, or `next_update_by`) plus next step. |

The prompt asks for a prefix. The ten patterns in [rules.js](rules.js) look for words anywhere in the response and cannot verify that an action took place. They include English and Ukrainian phrases, but JavaScript word boundaries can miss Cyrillic text. Use the English markers for predictable matching.

Answers with partial-progress phrasing (`"I did part of it"`) or permission-seeking stops (`"I can continue if you want"`) fail the gate and trigger `{ action: "revise", retry: { instruction, idempotencyKey, maxAttempts } }`.

```mermaid
flowchart LR
  A[before_agent_finalize] --> B{classifyFinalAnswer}
  B -->|ok: true| C[action: continue]
  B -->|ok: false| D[action: revise<br/>bounded retry instruction]
```

## Example: run the rule suite and test synthetic verdicts

Run in the repository root. The suite checks six classifications and one objective extraction.

```bash
npm test
node --check index.js && node --check rules.js
node -e '
import { classifyFinalAnswer } from "./rules.js";
const opts = { requireVerificationForComplete: true };
for (const msg of [
  "COMPLETE: patched rules. Verification: npm test passed.",
  "I did part of it, I can continue if you want.",
  "BLOCKED: ssh timed out. Tried ping, then direct ssh fallback. Next condition: host reachable.",
  "TRANSFERRED: recorded in runlog. Next step: restart gateway."
]) {
  console.log(JSON.stringify(classifyFinalAnswer(msg, opts)));
}
'
```

Verified output (synthetic example inputs):

```text
closed-loop rules ok
{"ok":true,"failures":[]}
{"ok":false,"failures":["missing COMPLETE/BLOCKED/TRANSFERRED terminal state","partial ending has no blocker or durable transfer state","permission-seeking stop instead of continuing automatically"]}
{"ok":true,"failures":[]}
{"ok":true,"failures":[]}
```

## OpenClaw installation (requires OpenClaw >= `2026.5.7`)

```bash
openclaw plugins install --link "$PWD"
openclaw config set plugins.entries.closed-loop-finalize-gate.enabled true
openclaw config set plugins.entries.closed-loop-finalize-gate.hooks.allowConversationAccess true
openclaw config set plugins.entries.closed-loop-finalize-gate.hooks.timeouts.before_agent_finalize 1000
openclaw gateway restart
```

## Configuration schema (`openclaw.plugin.json`)

```json
{
  "maxRevisionAttempts": 2,
  "requireVerificationForComplete": true,
  "enabledForCron": true,
  "enabledForDirect": true,
  "minBlockerAlternatives": 2
}
```

## Scope of verification

The manifest declares OpenClaw 2026.5.7 or later. The local checks cover the rule functions and JavaScript syntax. They do not exercise a live gateway, SDK hook registration or a remote installation.

The optional remote installer copies files into a dedicated plugin directory relative to the remote home by default. It enables conversation access and restarts the gateway. Review the script and permissions before running it.

## Files

- `index.js` — OpenClaw plugin entry registering the `before_agent_finalize` hook (priority `100`, timeout `1000ms`).
- `rules.js` — Pure classification helpers (`classifyFinalAnswer`, `countAttemptEvidence`, `latestUserObjective`, `configValue`).
- `test-rules.mjs` — Node assertion suite (`npm test`).
- `openclaw.plugin.json`, `package.json` — Plugin manifest, compatibility bounds (`>=2026.5.7`), and config schema.
- `install-remote.sh` — Helper script for linking into a remote OpenClaw host.

**Project maintainer** · [Edwin Novak](https://github.com/edwin0912-00) · [MIT as declared in the manifest](package.json). Existing contributor and third-party notices remain in effect.

import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { classifyFinalAnswer, configValue, latestUserObjective } from "./rules.js";

const CONFIG_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    maxRevisionAttempts: {
      type: "integer",
      minimum: 1,
      maximum: 5,
      default: 2,
    },
    requireVerificationForComplete: {
      type: "boolean",
      default: true,
    },
    enabledForCron: {
      type: "boolean",
      default: true,
    },
    enabledForDirect: {
      type: "boolean",
      default: true,
    },
    minBlockerAlternatives: {
      type: "integer",
      minimum: 1,
      maximum: 5,
      default: 2,
    },
  },
};

export default definePluginEntry({
  id: "closed-loop-finalize-gate",
  name: "Closed Loop Finalize Gate",
  description: "Revises premature final answers until they are complete, blocked, or durably transferred.",
  configSchema: CONFIG_SCHEMA,
  register(api) {
    api.on(
      "before_agent_finalize",
      async (event) => {
        const config = event?.context?.pluginConfig ?? api.pluginConfig ?? {};
        const sessionKey = String(event?.sessionKey ?? "");
        const isCron = sessionKey.startsWith("cron:");
        if (isCron && configValue(config, "enabledForCron", true) === false) return;
        if (!isCron && configValue(config, "enabledForDirect", true) === false) return;

        const text = String(event?.lastAssistantMessage ?? "").trim();
        if (!text) return;

        const maxAttempts = Math.max(1, Math.min(5, Number(configValue(config, "maxRevisionAttempts", 2)) || 2));
        const verdict = classifyFinalAnswer(text, {
          requireVerificationForComplete: configValue(config, "requireVerificationForComplete", true) !== false,
          minBlockerAlternatives: configValue(config, "minBlockerAlternatives", 2),
        });
        if (verdict.ok) return { action: "continue", reason: "closed-loop final answer accepted" };

        const objective = latestUserObjective(event?.messages);
        const reason = `closed-loop gate rejected premature final answer: ${verdict.failures.join("; ")}`;
        const instruction = [
          "Your previous answer is not a valid final answer for this OpenClaw task.",
          `Closed-loop failures: ${verdict.failures.join("; ")}.`,
          objective ? `User objective to satisfy: ${objective}` : "",
          "Continue the work now if a safe reversible next step exists.",
          "When you hit a blocker, run a blocker-bypass ladder before declaring BLOCKED:",
          "1. Reframe the blocker as the smallest missing fact, access, path, command, or dependency.",
          "2. Try at least two materially different safe alternatives: different path, wrapper, host alias/IP, cached/local evidence, config inspection, dry-run, diagnostic probe, narrower task slice, or durable handoff.",
          "3. If a tool/provider/network path fails, inspect the exact error and try a lower-risk fallback before stopping.",
          "4. Only stop as BLOCKED for external approval, credentials/auth, destructive/paid action, unreachable host/network, privacy boundary, or a condition unsafe to bypass.",
          "Do not ask whether to continue.",
          "Your next final answer must start with exactly one terminal state:",
          "COMPLETE: requested outcome exists and fresh verification evidence is included.",
          "BLOCKED: exact external/destructive/credential/approval/network condition is named, with at least two safe alternatives already tried and the next condition.",
          "TRANSFERRED: objective, phase, last verified fact, next safe step, and ledger/backlog/runlog pointer are recorded.",
        ].filter(Boolean).join("\n");

        return {
          action: "revise",
          reason,
          retry: {
            instruction,
            idempotencyKey: `closed-loop-finalize:${event?.runId ?? event?.turnId ?? event?.sessionId ?? "unknown"}`,
            maxAttempts,
          },
        };
      },
      { priority: 100, timeoutMs: 1000 },
    );
  },
});

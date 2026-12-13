const COMPLETE_RE = /\b(complete|completed|done|finished|verified|готово|зроблено|виконано|завершено)\b/i;
const BLOCKED_RE = /\b(blocked|blocker|cannot proceed|can't proceed|needs approval|заблоковано|блокер)\b/i;
const TRANSFERRED_RE = /\b(transferred|ledger|backlog|queued|next_update_by|active task|runlog|черг|беклог|леджер)\b/i;
const VERIFY_RE = /\b(verified|verification|test(?:s)? pass|health_ok|scorecard|guard|lint|typecheck|build|diagnostic|перевір|тест)\b/i;
const ATTEMPT_RE = /\b(attempt|tried|alternative|fallback|retry|approach|спроб|альтернатив|фолбек)\b/i;
const ATTEMPT_MARKER_RE = /\b(attempt(?:ed)?|tried|checked|tested|probed|fallback|retry|alternative|approach|ran|verified|спроб\w*|перевір\w*|альтернатив\w*|фолбек\w*)\b/gi;
const NEXT_RE = /\b(next|condition|required|wake|resume|continue|recovery|далі|наступ|умов|продовж)\b/i;
const PARTIAL_RE = /\b(partial|partly|part of it|not complete|not finished|didn't finish|couldn't finish|some of|дещо|частково|не все|не заверш)\b/i;
const PERMISSION_STOP_RE = /\b(i can continue|should i proceed|if you want|let me know|можу продовжити|якщо хочеш|скажи.*продовж)\b/i;
const EXTERNAL_BLOCKER_RE = /\b(auth|credential|token|password|approval|permission|destructive|paid|external|network|offline|unreachable|timeout|timed out|rate limit|quota|403|401|forbidden|denied|host|ssh|dns|connection refused|operation timed out|access|доступ|токен|парол|апрув|підтвердж|мереж|недоступ|таймаут|зовніш|хост)\b/i;

function asText(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  if (typeof value.text === "string") return value.text;
  if (typeof value.content === "string") return value.content;
  if (Array.isArray(value.content)) {
    return value.content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && typeof part.text === "string") return part.text;
        return "";
      })
      .join("");
  }
  return "";
}

export function latestUserObjective(messages) {
  if (!Array.isArray(messages)) return "";
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || typeof message !== "object") continue;
    const role = String(message.role ?? "").toLowerCase();
    if (role === "user") {
      const text = asText(message).trim();
      if (text) return text.slice(0, 1200);
    }
  }
  return "";
}

export function configValue(config, key, fallback) {
  if (!config || typeof config !== "object") return fallback;
  return config[key] ?? fallback;
}

export function countAttemptEvidence(text) {
  const value = String(text ?? "");
  const markerCount = [...value.matchAll(ATTEMPT_MARKER_RE)].length;
  const numberedCount = [...value.matchAll(/(?:^|\n)\s*(?:\d+[.)]|[-*])\s+\S/g)].length;
  return Math.max(markerCount, numberedCount);
}

export function classifyFinalAnswer(text, options = {}) {
  const trimmed = String(text ?? "").trim();
  const hasComplete = COMPLETE_RE.test(trimmed);
  const hasBlocked = BLOCKED_RE.test(trimmed);
  const hasTransferred = TRANSFERRED_RE.test(trimmed);
  const hasVerification = VERIFY_RE.test(trimmed);
  const hasAttempt = ATTEMPT_RE.test(trimmed);
  const hasNext = NEXT_RE.test(trimmed);
  const hasPartial = PARTIAL_RE.test(trimmed);
  const hasPermissionStop = PERMISSION_STOP_RE.test(trimmed);
  const hasExternalBlocker = EXTERNAL_BLOCKER_RE.test(trimmed);
  const attemptEvidenceCount = countAttemptEvidence(trimmed);
  const minBlockerAlternatives = Math.max(1, Number(options.minBlockerAlternatives ?? 2) || 2);

  const failures = [];
  if (!hasComplete && !hasBlocked && !hasTransferred) {
    failures.push("missing COMPLETE/BLOCKED/TRANSFERRED terminal state");
  }
  if (options.requireVerificationForComplete && hasComplete && !hasVerification) {
    failures.push("COMPLETE claim lacks fresh verification evidence");
  }
  if (hasBlocked && !hasExternalBlocker) {
    failures.push("BLOCKED ending does not name a real external/destructive/credential/approval/network condition");
  }
  if (hasBlocked && (!hasAttempt || attemptEvidenceCount < minBlockerAlternatives || !hasNext)) {
    failures.push(`BLOCKED ending lacks ${minBlockerAlternatives} safe alternatives tried and exact next condition`);
  }
  if (hasTransferred && (!hasNext || !/(ledger|backlog|next_update_by|runlog)/i.test(trimmed))) {
    failures.push("TRANSFERRED ending lacks durable ledger/backlog/runlog pointer");
  }
  if (hasPartial && !hasBlocked && !hasTransferred) {
    failures.push("partial ending has no blocker or durable transfer state");
  }
  if (hasPermissionStop && !hasBlocked) {
    failures.push("permission-seeking stop instead of continuing automatically");
  }
  return { ok: failures.length === 0, failures };
}

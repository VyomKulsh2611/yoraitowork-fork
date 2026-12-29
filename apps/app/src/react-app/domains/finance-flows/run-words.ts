/** What a person reads about a run: the engine's own message stays available under Technical details. */

/** The flow's own step name in front of a message ("costs: ENOENT..."), which means nothing to the person running it. */
const STEP_PREFIX = /^[a-z][a-zA-Z0-9_-]*:\s+(?=\S)/;

/**
 * Why a run stopped, in words a person can act on. Only failures with one clear cause are reworded: a file that is not
 * there, and a file another program holds open. Anything else is shown as the engine said it, because a check that
 * failed says which figures disagree.
 */
export function plainRunError(error: string): string {
  const message = error.trim();
  const missing = /ENOENT[^']*'([^']+)'/.exec(message)?.[1];
  if (missing) return `This file or folder was not found: ${missing}. Choose it again, then run.`;
  const locked = /(?:EBUSY|EPERM|EACCES)[^']*'([^']+)'(?:\s*->\s*'([^']+)')?/.exec(message);
  if (locked) return `This file could not be opened or saved: ${locked[2] ?? locked[1]}. If it is open in Excel or another program, close it and run again.`;
  return message.replace(STEP_PREFIX, "");
}

/**
 * A path as a person pastes it. Windows' "Copy as path" puts it in double quotes, and a file whose name starts with a
 * quote does not exist.
 */
export function pastedPath(value: string): string {
  const trimmed = value.trim();
  return /^"[^"]+"$/.test(trimmed) ? trimmed.slice(1, -1).trim() : value;
}

/** The runs that still need someone: a flow's latest run, when it failed. A failure followed by a run that finished is settled. */
export function unsettledFailures<Run extends { flowId: string; finishedAt: string; status?: string }>(runs: readonly Run[]): Run[] {
  const latest = new Map<string, Run>();
  for (const run of runs) {
    const current = latest.get(run.flowId);
    if (!current || run.finishedAt > current.finishedAt) latest.set(run.flowId, run);
  }
  return [...latest.values()].filter((run) => run.status === "failed");
}

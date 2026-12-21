type Env = Record<string, string | undefined>;

/**
 * Small local models (a 3B model on CPU) cannot reliably pick the right tool
 * from OpenCode's full built-in set plus every finance tool: in testing,
 * `qwen2.5:3b` called the finance tool 1 time in 3 with the built-ins on, and
 * every run that finished called it correctly with them off.
 *
 * The profile turns OpenCode's built-in tools off for the main agent so the
 * model only sees the finance tools. It is off by default and applies only to
 * the YoraitoWork build, because turning off shell, file editing and web tools
 * changes what the agent can do. Set YORAITO_SMALL_MODEL_PROFILE=1 to enable.
 */
export const SMALL_MODEL_PROFILE_ENV = "YORAITO_SMALL_MODEL_PROFILE";

export const SMALL_MODEL_DISABLED_BUILTIN_TOOLS = [
  "bash",
  "edit",
  "multiedit",
  "write",
  "patch",
  "read",
  "glob",
  "grep",
  "list",
  "webfetch",
  "websearch",
  "codesearch",
  "task",
  "skill",
  "lsp",
  "todoread",
  "todowrite",
  "question",
] as const;

/**
 * OpenWork's own app tools and the built-in browser tools, which come from OpenWork's plugins rather than the engine's
 * built-ins, so the list above missed them. On the installed 0.1.0-alpha.10 with the profile on, a 4B local model
 * answered "What is our working capital?" with browser_tabs, browser_handoff and a chat search (openwork_query), and
 * told the person to "authenticate via OpenWork Connect", which the YoraitoWork build does not have.
 */
export const SMALL_MODEL_DISABLED_APP_TOOLS = [
  "openwork_context",
  "openwork_query",
  "openwork_execute",
  "openwork_search_capabilities",
  "openwork_execute_capability",
  "openwork_list_skills",
  "openwork_get_skill",
  "openwork_connection_action",
  "browser_tabs",
  "browser_open",
  "browser_observe",
  "browser_act",
  "browser_extract",
  "browser_navigate",
  "browser_handoff",
] as const;

/** Every tool the profile turns off: the engine's built-ins and OpenWork's app and browser tools. */
export const SMALL_MODEL_DISABLED_TOOLS = [...SMALL_MODEL_DISABLED_BUILTIN_TOOLS, ...SMALL_MODEL_DISABLED_APP_TOOLS] as const;

export function smallModelProfileEnabled(env: Env = process.env): boolean {
  return env.OPENWORK_DESKTOP_DISTRIBUTION === "yoraito" && env[SMALL_MODEL_PROFILE_ENV]?.trim() === "1";
}

/** The `tools` map for the main agent, or null when the profile is off. */
export function smallModelProfileTools(env: Env = process.env): Record<string, false> | null {
  if (!smallModelProfileEnabled(env)) return null;
  return Object.fromEntries(SMALL_MODEL_DISABLED_TOOLS.map((name) => [name, false as const]));
}

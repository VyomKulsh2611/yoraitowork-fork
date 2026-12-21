/**
 * The home screen's "Prepare a journal" card. In the YoraitoWork build it opens the journal form instead of filling a
 * chat prompt. Kept apart from session-empty-hero so a check of the title does not load the chat editor (Lexical),
 * whose module order Bun 1.3.14 evaluates differently in tests.
 */
export const JOURNAL_SUGGESTION_TITLE = "Prepare a journal";

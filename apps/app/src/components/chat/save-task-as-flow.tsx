"use client"

import { useEffect, useState } from "react"
import type { UIMessage } from "ai"

import { Button } from "@/components/ui/button"
import { isYoraitoFinanceTool } from "@/components/tools/finance-evidence"
import type { SaveTaskResult } from "@/finance/flows/save-task"
import { plainErrorMessage } from "@/finance/journal/form-model"

/** The last task (everything after the person's last message) used a finance tool that finished. */
export function lastTaskUsedFinanceTools(messages: UIMessage[]): boolean {
  let start = 0
  messages.forEach((message, index) => { if (message.role === "user") start = index + 1 })
  return messages.slice(start).some((message) => message.role === "assistant" && message.parts.some((part) =>
    part.type === "dynamic-tool" && isYoraitoFinanceTool(part) && part.state === "output-available"))
}

/**
 * At the end of a finance task in chat: offer to save it as a flow, so next month it runs from Flows with a new
 * file instead of being asked for again. Shown once per finished task; "Not now" hides it until the next one.
 */
export function SaveTaskAsFlowOffer({ messages, busy, sessionTitle, onSave, onOpenFlows }: {
  messages: UIMessage[]
  /** The assistant is still working, or the session cannot take a change (archived). */
  busy: boolean
  sessionTitle?: string
  onSave: (name: string) => Promise<SaveTaskResult>
  onOpenFlows?: () => void
}) {
  const lastId = messages[messages.length - 1]?.id ?? ""
  const [dismissedFor, setDismissedFor] = useState("")
  const [name, setName] = useState(sessionTitle?.trim() || "Saved task")
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<SaveTaskResult | null>(null)
  const [error, setError] = useState("")

  // A new task gets a fresh offer.
  useEffect(() => { setResult(null); setError("") }, [lastId])
  useEffect(() => { if (sessionTitle?.trim()) setName(sessionTitle.trim()) }, [sessionTitle])

  if (busy || dismissedFor === lastId || !lastTaskUsedFinanceTools(messages)) return null

  const save = async () => {
    setSaving(true); setError("")
    try { setResult(await onSave(name)) }
    catch (nextError) { setError(plainErrorMessage(nextError)) }
    finally { setSaving(false) }
  }

  return (
    <div className="mx-auto mb-2 w-full max-w-3xl rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm" data-save-task-as-flow role="region" aria-label="Save this task as a flow">
      {result?.status === "saved" ? (
        <div className="flex flex-wrap items-center justify-between gap-2" data-save-task-result="saved">
          <span>
            Saved as <span className="font-medium">{result.name}</span> in Flows.
            {result.inputs.length ? ` Next time it asks for: ${result.inputs.join(", ")}.` : " It runs with the same files and settings."}
          </span>
          {onOpenFlows ? <Button size="sm" variant="outline" className="h-7" onClick={onOpenFlows}>Open Flows</Button> : null}
        </div>
      ) : result ? (
        <div className="flex flex-wrap items-center justify-between gap-2" data-save-task-result={result.status}>
          <span className="text-muted-foreground">{result.reason}</span>
          <span className="flex gap-1">
            {result.status === "review" && onOpenFlows ? <Button size="sm" variant="outline" className="h-7" onClick={onOpenFlows}>Open Flows</Button> : null}
            <Button size="sm" variant="ghost" className="h-7" onClick={() => setDismissedFor(lastId)}>Close</Button>
          </span>
        </div>
      ) : (
        <div className="space-y-2">
          <p>Save this task as a flow? Next month you can run it again from Flows with a new file, without asking again.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="save-task-flow-name" className="sr-only">Flow name</label>
            <input
              id="save-task-flow-name"
              className="h-7 min-w-0 flex-1 rounded border border-border bg-background px-2 text-xs"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={saving}
            />
            <Button size="sm" className="h-7" disabled={saving || !name.trim()} onClick={() => void save()}>{saving ? "Saving…" : "Save as flow"}</Button>
            <Button size="sm" variant="ghost" className="h-7" disabled={saving} onClick={() => setDismissedFor(lastId)}>Not now</Button>
          </div>
          {error ? <p className="text-xs text-destructive" role="alert">{error}</p> : null}
        </div>
      )}
    </div>
  )
}

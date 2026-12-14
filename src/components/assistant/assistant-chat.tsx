"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useDict } from "@/i18n/client";
import { postJson } from "@/lib/client-api";

type Answer = { reply: string; links: { label: string; to: string }[] };
type Turn = { role: "user" | "assistant"; text: string; links?: Answer["links"] };

export function AssistantChat() {
  const t = useDict();
  const SUGGESTIONS = [t.help.suggestionStatus, t.help.suggestionPrice, t.help.suggestionCancel];
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(question: string) {
    const text = question.trim();
    if (text.length < 2) return;
    setTurns((current) => [...current, { role: "user", text }]);
    setMessage("");
    setPending(true);
    setError(null);
    const result = await postJson<Answer>("/api/v1/assistant", { message: text });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setTurns((current) => [
      ...current,
      { role: "assistant", text: result.data.reply, links: result.data.links },
    ]);
  }

  return (
    <div className="flex flex-col gap-4">
      {turns.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => void ask(suggestion)}
              className="min-h-11 rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}

      <ol className="flex flex-col gap-3">
        {turns.map((turn, index) => (
          <li
            key={`${turn.role}-${index}`}
            className={`flex flex-col gap-1 rounded-card p-3 ${
              turn.role === "user" ? "ml-8 bg-brand-700 text-white" : "mr-8 bg-surface-2 text-ink"
            }`}
          >
            <span className="text-caption opacity-80">
              {turn.role === "user" ? t.help.you : t.help.helper}
            </span>
            <p className="text-body-sm">{turn.text}</p>
            {turn.links && turn.links.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {turn.links.map((link) => (
                  <Link
                    key={link.to}
                    href={link.to as never}
                    className="inline-flex min-h-11 items-center rounded-control border border-line bg-surface px-2.5 py-1.5 text-caption font-medium text-ink underline"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </li>
        ))}
      </ol>

      <div aria-live="polite" className="sr-only">
        {[...turns].reverse().find((turn) => turn.role === "assistant")?.text ?? ""}
      </div>

      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(message);
        }}
      >
        <label className="flex-1">
          <span className="sr-only">{t.help.inputLabel}</span>
          <input
            value={message}
            maxLength={400}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={t.help.inputPlaceholder}
            className="min-h-12 w-full rounded-control border border-control-line bg-surface px-3 text-body-sm text-ink"
          />
        </label>
        <Button type="submit" size="sm" disabled={pending || message.trim().length < 2}>
          {pending ? t.help.sending : t.help.send}
        </Button>
      </form>

      {error ? (
        <p role="alert" className="text-body-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

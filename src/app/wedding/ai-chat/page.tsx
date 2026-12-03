"use client";

import { ChatCircle } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button, Input } from "@/components/atoms";
import { Card, InlineError } from "@/components/molecules";
import { PageLayout } from "@/components/templates";
import { cn } from "@/lib/cn";

type Message = { role: "user" | "assistant"; content: string };
const SUGGESTIONS = ["How much have we spent vs budget?", "Which payments are still due?", "How many guests have confirmed?", "What tasks are pending this month?"];

export default function WeddingChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null), end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [messages]);
  useEffect(() => () => abort.current?.abort(), []);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const history: Message[] = [...messages, { role: "user", content: question }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput(""); setError(""); setBusy(true);
    const ctl = (abort.current = new AbortController());
    try {
      const res = await fetch("/api/planner/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history.slice(-20) }), signal: ctl.signal });
      if (res.status === 401) { window.location.href = "/login"; return; }
      if (!res.ok || !res.body) throw new Error("The AI is unavailable right now");
      const reader = res.body.getReader(), decoder = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        setMessages((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, content: x.content + chunk } : x)));
      }
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setMessages((m) => (m.at(-1)?.content ? m : m.slice(0, -1))); // drops the empty bubble of a failed request
      setBusy(false);
    }
  }

  return (
    <PageLayout title="AI Chat" icon={ChatCircle} description="Ask questions about your planner data">
      <Card className="min-h-[40vh]">
        <div className="flex flex-col gap-3" aria-live="polite">
          {messages.length === 0 && <div className="flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <Button key={s} variant="ghost" size="sm" onClick={() => send(s)}>{s}</Button>)}</div>}
          {messages.map((m, i) => (
            <div key={i} className={cn("max-w-[90%] break-words border px-3 py-2 [&_li]:ml-4 [&_li]:list-disc [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:px-2 [&_th]:border [&_th]:px-2", m.role === "user" ? "self-end whitespace-pre-wrap border-ink bg-ink text-white" : "self-start border-line")}>
              {m.role === "user" ? m.content : m.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : "Thinking…"}
            </div>
          ))}
          <InlineError error={error} />
          <div ref={end} />
        </div>
      </Card>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <Input aria-label="Message" className="min-w-0 flex-1" value={input} maxLength={4000} placeholder="Ask about your wedding data" onChange={(e) => setInput(e.target.value)} />
        {busy ? <Button variant="ghost" onClick={() => abort.current?.abort()}>Stop</Button> : <Button type="submit" disabled={!input.trim()}>Send</Button>}
      </form>
    </PageLayout>
  );
}

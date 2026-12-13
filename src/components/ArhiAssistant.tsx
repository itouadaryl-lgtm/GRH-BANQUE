/**
 * ArhiAssistant.tsx — Assistant ARHI, copilote documentaire d'AFG Bank Gabon.
 * Conversation plein écran, historique de sessions, streaming, sources citées.
 * Le moteur de réponse tourne intégralement sur le serveur de l'application.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";
import Markdown from "./Markdown";
import { GRH_TOKEN_KEY } from "../services/api.client";

interface Source {
  id: string;
  label: string;
  kind: "document" | "employee" | "agency" | "regulation" | "log";
}

interface ChatMsg {
  id: string;
  role: "user" | "model";
  message: string;
  sentAt: string;
  sources?: Source[];
  suggestions?: string[];
}

interface Session {
  id: string;
  title: string;
  count: number;
  updatedAt: string;
}

interface ArhiAssistantProps {
  currentUser: any;
  documents?: any[];
  employees?: any[];
  agencies?: any[];
  voirToutActive?: boolean;
}

const SUGGESTIONS = [
  {
    icon: Icons.TimerReset,
    title: "Échéances à 30 jours",
    prompt: "Quels documents expirent dans les 30 prochains jours ?",
  },
  {
    icon: Icons.FolderOpen,
    title: "Dossier d'un collaborateur",
    prompt: "Résume le dossier RH de Marie Claire",
  },
  {
    icon: Icons.Building2,
    title: "Répartition par agence",
    prompt: "Combien de documents sont archivés par agence ?",
  },
  {
    icon: Icons.Scale,
    title: "Réglementation COBAC",
    prompt: "Quelle est la durée de conservation des pièces RH ?",
  },
];

function authHeaders(voirTout = false): Record<string, string> {
  const token = localStorage.getItem(GRH_TOKEN_KEY);
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    "X-Voir-Tout": voirTout ? "true" : "false",
  };
}

function relativeTime(iso?: string): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  return new Date(iso).toLocaleDateString("fr-FR");
}

export default function ArhiAssistant({
  currentUser,
  documents = [],
  employees = [],
  agencies = [],
  voirToutActive = false,
}: ArhiAssistantProps) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionId, setSessionId] = useState<string>(() => `sess-${Date.now()}`);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [railOpen, setRailOpen] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const streamRef = useRef<{ timer: ReturnType<typeof setTimeout> | null; text: string }>({
    timer: null,
    text: "",
  });

  const loadSessions = useCallback(async () => {
    try {
      const response = await fetch("/api/chat/sessions", { headers: authHeaders(voirToutActive) });
      const json = await response.json();
      if (json?.success) setSessions(json.data ?? []);
    } catch {
      /* silencieux : l'historique est un confort, pas un blocage */
    }
  }, []);

  useEffect(() => {
    void loadSessions();
    return () => {
      if (streamRef.current.timer) clearTimeout(streamRef.current.timer);
    };
  }, [loadSessions]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, thinking]);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(148, node.scrollHeight)}px`;
  }, [input]);

  const contextCount = useMemo(
    () => ({ documents: documents.length, employees: employees.length, agencies: agencies.length }),
    [documents.length, employees.length, agencies.length]
  );

  const stopStream = () => {
    if (streamRef.current.timer) clearTimeout(streamRef.current.timer);
    streamRef.current.timer = null;
    const full = streamRef.current.text;
    setMessages((prev) => prev.map((m) => (m.id === "streaming" ? { ...m, message: full } : m)));
    setStreaming(false);
  };

  const reveal = (full: string, meta: { sources?: Source[]; suggestions?: string[] }) => {
    streamRef.current.text = full;
    setStreaming(true);
    setMessages((prev) => [
      ...prev,
      {
        id: "streaming",
        role: "model",
        message: "",
        sentAt: new Date().toISOString(),
        sources: meta.sources,
        suggestions: meta.suggestions,
      },
    ]);

    let index = 0;
    const step = () => {
      index = Math.min(full.length, index + 5);
      setMessages((prev) =>
        prev.map((m) => (m.id === "streaming" ? { ...m, message: full.slice(0, index) } : m))
      );
      if (index < full.length) {
        streamRef.current.timer = setTimeout(step, 9);
      } else {
        streamRef.current.timer = null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === "streaming" ? { ...m, id: `m-${Date.now()}-model`, message: full } : m
          )
        );
        setStreaming(false);
        void loadSessions();
      }
    };
    step();
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || streaming || thinking) return;

    const userMessage: ChatMsg = {
      id: `m-${Date.now()}-user`,
      role: "user",
      message: text,
      sentAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setThinking(true);
    setRailOpen(false);

    try {
      const response = await fetch("/api/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(voirToutActive) },
        body: JSON.stringify({ message: text, sessionId }),
      });
      const json = await response.json();
      if (!json?.success || !json?.data?.message) {
        throw new Error(json?.message ?? "Réponse indisponible");
      }
      setThinking(false);
      reveal(json.data.message, {
        sources: json.data.sources ?? [],
        suggestions: json.data.suggestions ?? [],
      });
    } catch (error: any) {
      setThinking(false);
      toast.error(error?.message ?? "ARHI est momentanément indisponible.");
    }
  };

  const startNew = () => {
    stopStream();
    setSessionId(`sess-${Date.now()}`);
    setMessages([]);
    setInput("");
    setRailOpen(false);
  };

  const openSession = async (id: string) => {
    if (id === sessionId) {
      setRailOpen(false);
      return;
    }
    stopStream();
    setLoadingHistory(true);
    setSessionId(id);
    setRailOpen(false);
    try {
      const response = await fetch(`/api/chat/history?sessionId=${encodeURIComponent(id)}`, {
        headers: authHeaders(voirToutActive),
      });
      const json = await response.json();
      if (json?.success) {
        setMessages(
          (json.data ?? []).map((m: any) => ({
            id: m.id,
            role: m.role === "user" ? "user" : "model",
            message: m.message,
            sentAt: m.sentAt,
            sources: m.sources ?? [],
          }))
        );
      }
    } catch {
      toast.error("Historique indisponible.");
    } finally {
      setLoadingHistory(false);
    }
  };

  const removeSession = async (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    try {
      await fetch(`/api/chat/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(voirToutActive),
      });
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (id === sessionId) startNew();
      toast.success("Conversation supprimée.");
    } catch {
      toast.error("Suppression impossible.");
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  const rail = (
    <aside className="flex h-full min-h-0 flex-col border-r hairline" style={{ background: "var(--bg-soft)" }}>
      <div className="p-3">
        <button className="btn btn-gold w-full" onClick={startNew}>
          <Icons.Plus className="h-4 w-4" />
          Nouvelle conversation
        </button>
      </div>
      <div className="px-4 pb-2 pt-1">
        <p className="eyebrow">Historique</p>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto scroll-thin px-2 pb-3">
        {sessions.length === 0 && (
          <p className="faint px-2 py-4 text-[11px] leading-relaxed">
            Vos échanges avec ARHI apparaîtront ici.
          </p>
        )}
        {sessions.map((session) => (
          <button
            key={session.id}
            onClick={() => void openSession(session.id)}
            className={`group flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
              session.id === sessionId ? "bg-[var(--surface-2)]" : "hover:bg-[var(--surface-2)]"
            }`}
          >
            <Icons.MessageSquare
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                session.id === sessionId ? "text-[var(--gold)]" : "text-[var(--faint)]"
              }`}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11.5px] font-medium text-[var(--ink-soft)]">
                {session.title || "Conversation"}
              </span>
              <span className="faint block text-[9.5px]">
                {session.count} message(s) · {relativeTime(session.updatedAt)}
              </span>
            </span>
            <span
              onClick={(event) => void removeSession(session.id, event)}
              className="mt-0.5 hidden h-5 w-5 items-center justify-center rounded-md text-[var(--faint)] hover:text-[var(--danger)] group-hover:flex"
              role="button"
              aria-label="Supprimer la conversation"
            >
              <Icons.Trash2 className="h-3 w-3" />
            </span>
          </button>
        ))}
      </div>
      <div className="border-t p-3 hairline">
        <div className="flex items-center gap-2 rounded-xl px-2 py-1.5" style={{ background: "var(--surface-2)" }}>
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--ok)] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ok)]" />
          </span>
          <div>
            <p className="text-[10.5px] font-medium ink">Moteur ARHI · local</p>
            <p className="faint text-[9px]">Aucun fournisseur externe</p>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="h-[calc(100vh-124px)] min-h-[560px]">
      <div className="card grid h-full min-h-0 overflow-hidden lg:grid-cols-[248px_1fr]">
        <div className="hidden min-h-0 lg:block">{rail}</div>

        {railOpen && (
          <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setRailOpen(false)}>
            <div className="absolute inset-0" style={{ background: "var(--scrim)" }} />
            <div
              className="absolute inset-y-0 left-0 w-[280px]"
              onClick={(event) => event.stopPropagation()}
            >
              {rail}
            </div>
          </div>
        )}

        <section className="flex min-h-0 flex-col">
          {/* En-tête */}
          <header className="flex items-center justify-between gap-3 border-b px-4 py-3 hairline">
            <div className="flex items-center gap-3">
              <button className="btn-icon lg:hidden" onClick={() => setRailOpen(true)} aria-label="Historique">
                <Icons.PanelLeft className="h-4 w-4" />
              </button>
              <div
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border"
                style={{ borderColor: "var(--gold-line)", background: "rgba(201,168,76,0.1)" }}
              >
                <Icons.Sparkles className="h-4 w-4 text-[var(--gold)]" />
              </div>
              <div>
                <h2 className="flex items-center gap-2 text-[13px] font-semibold ink">
                  ARHI
                  <span className="chip chip-gold !h-5 !text-[9px]">Archives RH Intelligent</span>
                </h2>
                <p className="faint text-[10px]">
                  {contextCount.documents} document{contextCount.documents > 1 ? "s" : ""} ·{" "}
                  {contextCount.employees} collaborateur{contextCount.employees > 1 ? "s" : ""} ·{" "}
                  {contextCount.agencies} agence{contextCount.agencies > 1 ? "s" : ""} en contexte
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="chip chip-ok hidden sm:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
                Connecté
              </span>
              <button className="btn btn-soft btn-sm lg:hidden" onClick={startNew}>
                <Icons.Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </header>

          {/* Fil de discussion */}
          <div className="min-h-0 flex-1 overflow-y-auto scroll-thin px-4 py-5">
            {loadingHistory ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="skel h-16 w-full" />
                ))}
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col justify-center">
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-4">
                    <div
                      className="absolute inset-0 rounded-full blur-2xl"
                      style={{ background: "radial-gradient(circle, rgba(201,168,76,0.32), transparent 70%)" }}
                    />
                    <div
                      className="relative flex h-14 w-14 items-center justify-center rounded-2xl border"
                      style={{ borderColor: "var(--gold-line)", background: "var(--bg-soft)" }}
                    >
                      <Icons.Sparkles className="h-6 w-6 text-[var(--gold)]" />
                    </div>
                  </div>
                  <p className="eyebrow">Copilote documentaire</p>
                  <h1 className="font-display mt-2 text-[30px] leading-none ink">
                    Bonjour {currentUser?.firstName ?? ""}, comment puis-je vous aider&nbsp;?
                  </h1>
                  <p className="muted mt-2 max-w-md text-[12px] leading-relaxed">
                    J'interroge le coffre-fort, le registre des collaborateurs et le journal d'audit
                    d'AFG Bank Gabon. Posez votre question en langage naturel.
                  </p>
                </div>

                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion.title}
                      onClick={() => void send(suggestion.prompt)}
                      className="card hoverable flex items-start gap-2.5 p-3 text-left"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border hairline"
                        style={{ background: "var(--surface-2)" }}
                      >
                        <suggestion.icon className="h-3.5 w-3.5 text-[var(--gold)]" />
                      </span>
                      <span>
                        <span className="block text-[11.5px] font-medium ink">{suggestion.title}</span>
                        <span className="faint block text-[10px] leading-snug">{suggestion.prompt}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.map((message) =>
                  message.role === "user" ? (
                    <div key={message.id} className="flex justify-end">
                      <div
                        className="max-w-[85%] rounded-2xl rounded-br-md border px-3.5 py-2.5 hairline"
                        style={{ background: "var(--surface-3)" }}
                      >
                        <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed ink">
                          {message.message}
                        </p>
                        <p className="faint mono mt-1 text-right text-[9px]">
                          {new Date(message.sentAt).toLocaleTimeString("fr-FR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div key={message.id} className="flex gap-3">
                      <div
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                        style={{ borderColor: "var(--gold-line)", background: "rgba(201,168,76,0.1)" }}
                      >
                        <Icons.Sparkles className="h-3.5 w-3.5 text-[var(--gold)]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center gap-2">
                          <span className="text-[11px] font-semibold ink">ARHI</span>
                          <span className="faint mono text-[9px]">
                            {new Date(message.sentAt).toLocaleTimeString("fr-FR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <Markdown content={message.message} />
                        {message.id === "streaming" && <span className="caret" />}

                        {message.sources && message.sources.length > 0 && message.id !== "streaming" && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            <span className="eyebrow mr-1 self-center">Sources</span>
                            {message.sources.map((source) => (
                              <span
                                key={`${source.kind}-${source.id}`}
                                className="chip chip-blue"
                                title={`${source.kind} · ${source.id}`}
                              >
                                {source.kind === "document" ? (
                                  <Icons.FileText className="h-3 w-3" />
                                ) : source.kind === "employee" ? (
                                  <Icons.User className="h-3 w-3" />
                                ) : source.kind === "agency" ? (
                                  <Icons.Building2 className="h-3 w-3" />
                                ) : (
                                  <Icons.Scale className="h-3 w-3" />
                                )}
                                {source.label}
                              </span>
                            ))}
                          </div>
                        )}

                        {message.suggestions && message.suggestions.length > 0 && message.id !== "streaming" && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {message.suggestions.map((suggestion) => (
                              <button
                                key={suggestion}
                                onClick={() => void send(suggestion)}
                                className="btn btn-soft btn-sm !h-7 !text-[10.5px]"
                              >
                                <Icons.ArrowUpRight className="h-3 w-3" />
                                {suggestion}
                              </button>
                            ))}
                          </div>
                        )}

                        {message.id !== "streaming" && (
                          <div className="mt-2 flex items-center gap-1">
                            <button
                              onClick={() => {
                                void navigator.clipboard.writeText(message.message);
                                toast.success("Réponse copiée.");
                              }}
                              className="btn-icon h-7 w-7"
                              aria-label="Copier la réponse"
                              title="Copier"
                            >
                              <Icons.Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => void send(messages[messages.length - 2]?.message ?? "")}
                              className="btn-icon h-7 w-7"
                              aria-label="Régénérer"
                              title="Régénérer"
                            >
                              <Icons.RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                )}

                {thinking && (
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-7 w-7 items-center justify-center rounded-lg border"
                      style={{ borderColor: "var(--gold-line)", background: "rgba(201,168,76,0.1)" }}
                    >
                      <Icons.Sparkles className="h-3.5 w-3.5 animate-pulse text-[var(--gold)]" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 rounded-full bg-[var(--gold)]"
                          style={{ animation: `pulseGold 1s ${i * 0.15}s infinite` }}
                        />
                      ))}
                      <span className="faint ml-1 text-[10.5px]">ARHI consulte les archives…</span>
                    </div>
                  </div>
                )}
                <div ref={endRef} />
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="border-t px-4 py-3 hairline">
            <div
              className="rounded-2xl border p-2 transition-colors focus-within:border-[var(--gold-line)]"
              style={{ background: "var(--surface-2)", borderColor: "var(--line)" }}
            >
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={onKeyDown}
                rows={1}
                placeholder="Interrogez ARHI sur un document, un collaborateur, une échéance…"
                className="max-h-[148px] w-full resize-none bg-transparent px-1.5 py-1 text-[12.5px] leading-relaxed outline-none placeholder:text-[var(--faint)] ink"
              />
              <div className="flex items-center justify-between px-1">
                <p className="faint hidden text-[9.5px] sm:block">
                  Entrée pour envoyer · Maj+Entrée pour un saut de ligne
                </p>
                <div className="flex items-center gap-1.5">
                  {streaming ? (
                    <button className="btn btn-soft btn-sm" onClick={stopStream}>
                      <Icons.Square className="h-3 w-3" />
                      Arrêter
                    </button>
                  ) : (
                    <button
                      className="btn btn-gold btn-sm"
                      onClick={() => void send()}
                      disabled={!input.trim() || thinking}
                    >
                      <Icons.ArrowUp className="h-3.5 w-3.5" />
                      Envoyer
                    </button>
                  )}
                </div>
              </div>
            </div>
            <p className="faint mt-2 text-center text-[9px]">
              ARHI s'appuie sur les données réelles de l'application. Vérifiez toute pièce officielle
              avant décision.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

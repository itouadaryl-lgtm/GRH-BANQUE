/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";
import { getAuthHeaders } from "../services/api.client";
import ArhiMessageContent from "./chat/ArhiMessageContent";

interface ChatMessage {
  id: string;
  role: string;
  message: string;
  sentAt: string;
}

interface ArhiChatProps {
  currentUser: { fullName?: string } | null;
}

const SESSION_ID = "sess-default";

const SUGGESTIONS = [
  {
    icon: "FolderOpen",
    title: "État de la GED",
    prompt: "Quel est l'état actuel de la GED ?",
  },
  {
    icon: "Trash2",
    title: "Corbeille & rétention",
    prompt: "Combien de documents sont en corbeille et quel est le délai de rétention ?",
  },
  {
    icon: "Users",
    title: "Effectifs & départements",
    prompt: "Quelle est la répartition des collaborateurs par département ?",
  },
  {
    icon: "CalendarClock",
    title: "Congés en attente",
    prompt: "Combien de demandes de congés sont en attente ?",
  },
];

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function ArhiChat({ currentUser }: ArhiChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const firstName = currentUser?.fullName?.trim().split(" ")[0] || "";

  useEffect(() => {
    fetch(`/api/chat/history?sessionId=${SESSION_ID}`, { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) setMessages(json.data);
      })
      .catch(() => undefined)
      .finally(() => setIsHistoryLoading(false));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const sendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || isLoading) return;
    setInput("");
    setIsLoading(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `tmp-${Date.now()}`,
        role: "user",
        message: text,
        sentAt: new Date().toISOString(),
      },
    ]);
    try {
      const res = await fetch("/api/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ message: text, sessionId: SESSION_ID }),
      });
      const json = await res.json();
      if (json.success && json.data?.history) {
        setMessages(json.data.history);
      } else {
        throw new Error(json.message || "Réponse ARHI invalide");
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "model",
          message:
            "**Connexion à ARHI interrompue.** " +
            (err instanceof Error ? err.message : "Réessayez dans un instant."),
          sentAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const startNewConversation = async () => {
    if (messages.length && !window.confirm("Démarrer une nouvelle conversation et effacer l'historique affiché ?")) {
      return;
    }
    try {
      await fetch(`/api/chat/history?sessionId=${SESSION_ID}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
    } catch {
      /* l'affichage est réinitialisé de toute façon */
    }
    setMessages([]);
    setInput("");
    toast.success("Nouvelle conversation ARHI ouverte.");
  };

  const copyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Réponse copiée.");
    } catch {
      toast.error("Copie indisponible dans ce navigateur.");
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-7.5rem)] min-h-[540px] animate-slide-up">
      {/* En-tête de l'onglet */}
      <div className="flex items-center justify-between gap-3 pb-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0052CC] to-[#0A84FF] text-white flex items-center justify-center shadow-lg shadow-[#0052CC]/25 shrink-0">
            <Icons.Sparkles className="w-5 h-5" />
            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#00C853] border-2 border-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-[#0052CC] font-bold">
              Assistant IA Bancaire
            </p>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              ARHI{" "}
              <span className="font-light text-slate-400">— Arhi Intelligent Advisor</span>
            </h1>
          </div>
        </div>
        <button
          onClick={() => void startNewConversation()}
          className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 text-[10.5px] font-bold hover:border-[#0052CC]/30 hover:text-[#0052CC] transition-colors cursor-pointer"
        >
          <Icons.Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Nouvelle conversation</span>
        </button>
      </div>

      {/* Surface de conversation */}
      <div className="flex-1 min-h-0 rounded-[28px] border border-slate-200/80 bg-white shadow-[0_24px_70px_-30px_rgba(15,23,42,0.25)] flex flex-col overflow-hidden">
        <div className="shrink-0 px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-white/80 backdrop-blur">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex w-2 h-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#00C853] opacity-60 animate-ping" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#00C853]" />
            </span>
            <span className="text-[10.5px] font-semibold text-slate-600 truncate">
              ARHI est connecté au coffre AFG BANK
            </span>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider text-slate-400">
            <Icons.Cpu className="w-3 h-3" />
            Moteur interne · données réelles
          </span>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6">
            {isHistoryLoading && (
              <div className="flex items-center justify-center gap-2 text-slate-400 py-10">
                <Icons.Loader2 className="w-4 h-4 animate-spin" />
                <span className="text-[11px] font-semibold">Chargement de la conversation…</span>
              </div>
            )}

            {!isHistoryLoading && messages.length === 0 && (
              <div className="pt-2 sm:pt-8">
                <div className="w-14 h-14 rounded-3xl bg-gradient-to-br from-[#0052CC] to-[#0A84FF] text-white flex items-center justify-center shadow-xl shadow-[#0052CC]/25 mx-auto">
                  <Icons.Sparkles className="w-7 h-7" />
                </div>
                <h2 className="text-center text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-5">
                  Bonjour {firstName || "à vous"}, comment puis-je vous aider ?
                </h2>
                <p className="text-center text-[11.5px] text-slate-500 mt-1.5 max-w-md mx-auto">
                  Je réponds sur les documents archivés, les collaborateurs, les congés, la
                  corbeille et vos droits d'accès, à partir des données réelles d'AFG BANK.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6">
                  {SUGGESTIONS.map((suggestion) => {
                    const Icon = (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[
                      suggestion.icon
                    ];
                    return (
                      <button
                        key={suggestion.title}
                        onClick={() => void sendMessage(suggestion.prompt)}
                        className="group text-left flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200/80 bg-white hover:border-[#0052CC]/30 hover:bg-[#0052CC]/[0.03] transition-all cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-100 text-[#0052CC] flex items-center justify-center shrink-0 group-hover:bg-white">
                          {Icon ? <Icon className="w-4 h-4" /> : <Icons.Sparkles className="w-4 h-4" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[11.5px] font-bold text-slate-800">
                            {suggestion.title}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5 leading-snug">
                            {suggestion.prompt}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <div
                  key={m.id}
                  className={`flex gap-3 animate-fade-in ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0052CC] to-[#0A84FF] text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                      <Icons.Sparkles className="w-4 h-4" />
                    </div>
                  )}
                  <div className={`min-w-0 ${isUser ? "max-w-[85%] sm:max-w-[75%]" : "flex-1"}`}>
                    {!isUser && (
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10.5px] font-bold text-slate-800">ARHI</span>
                        <span className="text-[9px] font-mono text-slate-400">
                          {formatTime(m.sentAt)}
                        </span>
                      </div>
                    )}
                    {isUser ? (
                      <div className="rounded-3xl rounded-tr-lg bg-[#F1F4F9] border border-slate-200/60 px-4 py-2.5">
                        <p className="text-[12.5px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                          {m.message}
                        </p>
                        <span className="block text-right text-[8.5px] font-mono text-slate-400 mt-1">
                          {formatTime(m.sentAt)}
                        </span>
                      </div>
                    ) : (
                      <div className="group">
                        <ArhiMessageContent content={m.message} />
                        <button
                          onClick={() => void copyMessage(m.message)}
                          className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-mono uppercase tracking-wider text-slate-300 hover:text-[#0052CC] transition-colors cursor-pointer"
                        >
                          <Icons.Copy className="w-3 h-3" />
                          Copier
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex gap-3 animate-fade-in">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0052CC] to-[#0A84FF] text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                  <Icons.Sparkles className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce [animation-delay:-0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce [animation-delay:-0.1s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-300 animate-bounce" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 ml-1">
                    ARHI consulte le coffre…
                  </span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Composeur */}
        <div className="shrink-0 border-t border-slate-100 bg-white/90 backdrop-blur px-3 sm:px-6 pt-3 pb-3">
          <div className="max-w-3xl mx-auto">
            <div className="rounded-[24px] border border-slate-200 bg-white shadow-[0_8px_30px_-18px_rgba(15,23,42,0.35)] focus-within:border-[#0052CC]/40 focus-within:ring-4 focus-within:ring-[#0052CC]/5 transition-all">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder="Posez votre question à ARHI…"
                className="w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-[12.5px] font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none leading-relaxed max-h-40"
              />
              <div className="flex items-center justify-between gap-2 px-3 pb-2.5">
                <span className="text-[9px] font-mono text-slate-400 hidden sm:inline">
                  Entrée pour envoyer · Maj+Entrée pour un retour à la ligne
                </span>
                <span className="text-[9px] font-mono text-slate-400 sm:hidden">ARHI IA</span>
                <button
                  onClick={() => void sendMessage()}
                  disabled={!input.trim() || isLoading}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0052CC] text-white text-[11px] font-bold hover:bg-[#0A84FF] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-sm shadow-[#0052CC]/20"
                >
                  <Icons.ArrowUp className="w-3.5 h-3.5" />
                  Envoyer
                </button>
              </div>
            </div>
            <p className="text-center text-[9px] text-slate-400 mt-2">
              ARHI peut se tromper. Vérifiez les informations critiques auprès de la DSI.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

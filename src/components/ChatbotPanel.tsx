/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useEffect, useState, useRef } from "react";
import * as Icons from "lucide-react";
import { ChatMessage } from "../types";
import { getAuthHeaders } from "../services/api.client";

const SESSION_ID = "sess-default";

const WELCOME_MESSAGE: ChatMessage = {
  id: "init",
  userId: "system",
  sessionId: SESSION_ID,
  role: "model",
  message:
    "Bonjour ! Je suis **ARHI**, votre assistant connecté au coffre AFG BANK. Interrogez-moi sur les documents archivés, les collaborateurs, les congés, la corbeille ou vos droits d'accès : mes réponses s'appuient sur les données réelles de la plateforme.",
  sentAt: new Date().toISOString(),
};

export default function ChatbotPanel() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) scrollToBottom();
  }, [messages, isOpen]);

  // Charge l'historique réel de la conversation à la première ouverture.
  useEffect(() => {
    if (!isOpen || loaded) return;
    setLoaded(true);
    fetch(`/api/chat/history?sessionId=${SESSION_ID}`, { headers: getAuthHeaders() })
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data) && json.data.length) {
          setMessages(json.data as ChatMessage[]);
        }
      })
      .catch(() => undefined);
  }, [isOpen, loaded]);

  const handleSendMessage = async (textToSend: string) => {
    const text = textToSend.trim();
    if (!text || isLoading) return;

    setMessages((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}-usr`,
        userId: "me",
        sessionId: SESSION_ID,
        role: "user",
        message: text,
        sentAt: new Date().toISOString(),
      },
    ]);
    setInputValue("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ message: text, sessionId: SESSION_ID }),
      });
      const json = await response.json();
      if (!json.success || !json.data?.message) {
        throw new Error(json.message || "Réponse ARHI indisponible");
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}-reply`,
          userId: "arhi",
          sessionId: SESSION_ID,
          role: "model",
          message: json.data.message,
          sentAt: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "erreur inconnue";
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}-error`,
          userId: "arhi",
          sessionId: SESSION_ID,
          role: "model",
          message: `**Connexion à ARHI interrompue.** ${detail}. Réessayez dans un instant.`,
          sentAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearConversation = async () => {
    if (!confirm("Êtes-vous certain de vouloir purger l'historique de discussion avec ARHI ?")) return;
    try {
      await fetch(`/api/chat/history?sessionId=${SESSION_ID}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      });
    } catch {
      /* l'historique local est réinitialisé de toute façon */
    }
    setMessages([
      {
        ...WELCOME_MESSAGE,
        message: "Historique de conversation réinitialisé. Je suis ARHI, de nouveau à votre écoute.",
      },
    ]);
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 font-sans flex flex-col items-end gap-3 pointer-events-none">
      {isOpen && (
        <button
          onClick={handleClearConversation}
          className="pointer-events-auto flex items-center gap-1.5 px-4 py-2 bg-red-50 hover:bg-red-100 text-[#FF3B30] border border-red-200/50 rounded-full text-[10px] font-bold shadow-lg transition-all animate-slide-up cursor-pointer hover:scale-103"
          title="Effacer complètement l'historique"
        >
          <Icons.Trash2 className="w-3.5 h-3.5" />
          <span>Effacer la conversation</span>
        </button>
      )}

      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="pointer-events-auto flex items-center gap-2.5 px-5.5 py-4 bg-gradient-to-r from-[#0052CC] to-[#0A84FF] text-white rounded-full shadow-2xl transition-all duration-300 hover:scale-105 cursor-pointer border border-[#0052CC]/10 relative group"
        >
          <span className="absolute -top-1 -right-1 w-3 h-3 bg-[#00C853] rounded-full border-2 border-white animate-pulse" />
          <Icons.Sparkles className="w-4 h-4 text-white animate-pulse" />
          <span className="text-xs font-black tracking-wider">Accéder à ARHI IA</span>
        </button>
      )}

      {isOpen && (
        <div className="pointer-events-auto bg-white rounded-3xl border border-slate-150 w-96 max-w-[calc(100vw-2rem)] h-[500px] flex flex-col shadow-2xl overflow-hidden animate-slide-up">
          <div className="bg-slate-50 text-slate-800 px-5 py-4 flex items-center justify-between border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 bg-[#0052CC]/10 border border-[#0052CC]/15 rounded-xl flex items-center justify-center font-black text-xs text-[#0052CC] shadow-inner shrink-0">
                AR
              </div>
              <div>
                <h3 className="text-xs font-bold text-slate-800 leading-none">ARHI IA Advisor</h3>
                <span className="text-[9px] text-[#00C853] font-bold flex items-center gap-1 mt-1 font-mono">
                  <span className="w-1.5 h-1.5 bg-[#00C853] rounded-full animate-ping" />
                  Connecté au coffre AFG BANK
                </span>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-slate-800 transition-colors cursor-pointer p-1"
            >
              <Icons.Minimize2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/45 scrollbar-thin">
            {messages.map((m) => {
              const matchesModel = m.role === "model";
              return (
                <div
                  key={m.id}
                  className={`flex ${matchesModel ? "justify-start" : "justify-end"} animate-fade-in`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed shadow-[0_2px_12px_rgba(0,0,0,0.01)] ${
                      matchesModel
                        ? "bg-white text-slate-800 border border-slate-150 font-semibold"
                        : "bg-[#0052CC] text-white font-bold rounded-br-none"
                    }`}
                  >
                    <div className="space-y-1">
                      {m.message.split("\n").map((line, i) => {
                        if (line.startsWith("### ")) {
                          return (
                            <div key={i} className="relative pl-3 border-l-2 border-[#0052CC] mt-3 mb-2">
                              <span className="text-[11px] font-mono font-black text-[#0052CC] uppercase tracking-wider block">
                                {line.replace("### ", "")}
                              </span>
                              <div className="absolute -bottom-0.5 left-0 w-2 h-px bg-gradient-to-r from-[#0052CC] to-transparent" />
                            </div>
                          );
                        }
                        if (line.includes("**")) {
                          const parts = line.split(/(\*\*.*?\*\*)/g);
                          return (
                            <p key={i} className="text-[10px] leading-relaxed">
                              {parts.map((p, j) =>
                                p.startsWith("**") && p.endsWith("**") ? (
                                  <strong
                                    key={j}
                                    className="font-bold text-slate-900 bg-gradient-to-r from-transparent to-blue-50 px-0.5 rounded"
                                  >
                                    {p.slice(2, -2)}
                                  </strong>
                                ) : (
                                  <span key={j} className="text-slate-700">
                                    {p}
                                  </span>
                                )
                              )}
                            </p>
                          );
                        }
                        if (line.trim().startsWith("|")) {
                          const cells = line
                            .split("|")
                            .map((c) => c.trim())
                            .filter((c) => c);
                          const isHeader = line.includes("---");
                          return (
                            <div
                              key={i}
                              className={`flex gap-0.5 mb-1.5 ${isHeader ? "font-black text-slate-800 bg-slate-100/50" : "text-slate-600"} text-[9px]`}
                            >
                              {cells.map((cell, ci) => (
                                <span
                                  key={ci}
                                  className={`flex-1 px-2 py-1 ${isHeader ? "border-b border-slate-300 font-mono uppercase tracking-wider text-[8px]" : ""} truncate`}
                                >
                                  {cell}
                                </span>
                              ))}
                            </div>
                          );
                        }
                        return (
                          <p key={i} className="text-[10px] text-slate-700 leading-relaxed font-medium">
                            {line || "\u00A0"}
                          </p>
                        );
                      })}
                    </div>

                    <span
                      className={`text-[8px] mt-1.5 block text-right font-mono font-bold leading-none ${
                        matchesModel ? "text-slate-400" : "text-white/60"
                      }`}
                    >
                      {new Date(m.sentAt).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-150 rounded-2xl p-3 shadow-[0_2px_6px_rgba(0,0,0,0.015)] max-w-[80%] flex items-center gap-2.5 text-slate-500 font-bold">
                  <Icons.Loader2 className="w-3.5 h-3.5 text-[#0052CC] animate-spin" />
                  <span className="text-[9.5px] font-mono uppercase tracking-wider text-slate-400">
                    Lecture du coffre AFG...
                  </span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="shrink-0 bg-white border-t border-slate-150 p-3.5 text-xs">
            <div className="flex items-center gap-2 p-1.5 bg-slate-50 border border-slate-200/80 rounded-2xl relative focus-within:border-[#0052CC] focus-within:bg-white transition-all text-slate-800">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendMessage(inputValue)}
                placeholder="Ex : Combien de documents en GED ?"
                className="flex-1 bg-transparent px-2.5 py-2 focus:outline-none placeholder:text-slate-400 font-semibold text-slate-800 text-xs leading-none"
              />
              <button
                onClick={() => handleSendMessage(inputValue)}
                disabled={!inputValue.trim() || isLoading}
                className="p-2.5 bg-[#0052CC] text-white rounded-xl hover:bg-[#0066FF] disabled:opacity-40 transition-colors cursor-pointer shadow-sm shadow-[#0052CC]/10"
              >
                <Icons.Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

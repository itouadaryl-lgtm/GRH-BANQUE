/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { getAuthHeaders } from "../services/api.client";

interface ChatMessage {
  id: string;
  role: string;
  message: string;
  sentAt: string;
}

interface ArhiChatProps {
  currentUser: { fullName?: string } | null;
}

export default function ArhiChat({ currentUser }: ArhiChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/chat/history", { headers: getAuthHeaders() })
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) setMessages(json.data);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isLoading) return;
    setInput("");
    setIsLoading(true);
    setMessages((prev) => [
      ...prev,
      { id: `tmp-${Date.now()}`, role: "user", message: text, sentAt: new Date().toISOString() },
    ]);
    try {
      const res = await fetch("/api/chat/message", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ message: text }),
      });
      const json = await res.json();
      if (json.success && json.data?.history) {
        setMessages(json.data.history);
      } else {
        throw new Error(json.message || "Réponse ARHI invalide");
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "model",
          message: "Impossible de joindre ARHI pour le moment. Veuillez réessayer.",
          sentAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-slide-up pb-12 text-xs font-semibold h-[70vh] flex flex-col">
      <div className="pb-4 border-b border-slate-150 shrink-0">
        <p className="text-[#0052CC] text-xs font-mono uppercase tracking-widest mb-1 font-bold">Assistant IA Bancaire</p>
        <h1 className="text-3xl font-light tracking-tight text-slate-900">
          Arhi Intelligent Advisor <span className="text-slate-300">/</span>{" "}
          <span className="italic font-serif text-[#0052CC] font-bold">ARHI</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Interagissez avec l'assistant connecté aux procédures RH d'AFG Bank Gabon.
        </p>
      </div>

      <div className="flex-1 bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm flex flex-col min-h-0">
        <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex items-center gap-2">
          <div className="w-2.5 h-2.5 bg-[#00C853] rounded-full animate-ping" />
          <span className="font-bold text-slate-800">Session ARHI active</span>
        </div>

        <div className="flex-1 p-6 overflow-y-auto bg-[#F8FAFC]/55 space-y-4">
          {messages.length === 0 && (
            <div className="bg-white p-4 rounded-2xl border border-slate-100 max-w-xl text-slate-700 leading-relaxed font-semibold">
              Bonjour {currentUser?.fullName || ""}, je suis ARHI. Posez-moi une question sur les
              archives, la rétention ou les procédures RH.
            </div>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`p-4 rounded-2xl max-w-xl leading-relaxed whitespace-pre-wrap ${
                  m.role === "user"
                    ? "bg-[#0052CC] text-white"
                    : "bg-white border border-slate-100 text-slate-700"
                }`}
              >
                {m.message}
              </div>
            </div>
          ))}
          {isLoading && <p className="text-slate-400 font-mono">ARHI analyse votre demande…</p>}
          <div ref={endRef} />
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void sendMessage();
            }}
            placeholder="Posez une question de conformité RH ou d'archivage..."
            className="flex-1 bg-white p-3.5 border border-slate-200/80 rounded-2xl text-slate-800 text-xs focus:outline-none"
          />
          <button
            onClick={() => void sendMessage()}
            disabled={!input.trim() || isLoading}
            className="px-5 bg-[#0052CC] text-white font-bold rounded-2xl text-xs hover:bg-[#0066FF] disabled:opacity-50 flex items-center gap-2"
          >
            <Icons.Send className="w-4 h-4" />
            Envoyer
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * ChatbotFab.tsx — Bouton flottant d'accès à l'assistant ARHI (bas-droite).
 */
import React from "react";
import * as Icons from "lucide-react";

interface ChatbotFabProps {
  hidden?: boolean;
  onOpen: () => void;
}

export default function ChatbotFab({ hidden = false, onOpen }: ChatbotFabProps) {
  if (hidden) return null;

  return (
    <button
      onClick={onOpen}
      aria-label="Ouvrir l'assistant ARHI"
      className="group fixed bottom-5 right-4 z-40 flex items-center gap-2 rounded-full pl-3 pr-4 py-2.5 transition-transform active:scale-95 lg:bottom-6 lg:right-6"
      style={{
        background: "linear-gradient(180deg, #d9bd6a, #c9a84c 60%, #b6953d)",
        color: "#14100a",
        boxShadow: "0 16px 34px -14px rgba(201,168,76,0.85), inset 0 1px 0 rgba(255,255,255,0.4)",
      }}
    >
      <span className="absolute inset-0 -z-10 rounded-full border border-[var(--gold-line)] animate-ping opacity-30" />
      <span
        className="flex h-8 w-8 items-center justify-center rounded-full"
        style={{ background: "rgba(20,16,10,0.14)" }}
      >
        <Icons.Sparkles className="h-4 w-4" />
      </span>
      <span className="text-[11.5px] font-semibold tracking-wide">ARHI</span>
      <Icons.ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </button>
  );
}

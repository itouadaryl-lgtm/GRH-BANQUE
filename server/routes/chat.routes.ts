// server/routes/chat.routes.ts
// Assistant ARHI — moteur local, historique de conversations, sources citées.

import type { Express } from "express";
import type { Database } from "../store/database.js";
import { checkIsVoirTout, getReqUser } from "../middleware/auth.js";
import { answerArhi } from "../services/arhi.service.js";

interface ChatRecord {
  id: string;
  userId: string;
  sessionId: string;
  role: "user" | "model";
  message: string;
  sentAt: string;
  sources?: unknown;
  suggestions?: unknown;
}

export function registerChatRoutes(app: Express, db: Database): void {
  const records = () => db.chatMessages as unknown as ChatRecord[];

  app.get("/api/chat/sessions", (req, res) => {
    const currentUser = getReqUser(req);
    const mine = records().filter((message) => message.userId === currentUser.id);

    const sessions = new Map<string, ChatRecord[]>();
    mine.forEach((message) => {
      const list = sessions.get(message.sessionId) ?? [];
      list.push(message);
      sessions.set(message.sessionId, list);
    });

    const data = [...sessions.entries()]
      .map(([id, messages]) => {
        const sorted = [...messages].sort(
          (a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime()
        );
        const firstUser = sorted.find((message) => message.role === "user");
        return {
          id,
          title: firstUser ? firstUser.message.slice(0, 68) : "Nouvelle conversation",
          count: sorted.length,
          updatedAt: sorted[sorted.length - 1]?.sentAt ?? new Date().toISOString(),
        };
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 30);

    res.json({ success: true, data });
  });

  app.get("/api/chat/history", (req, res) => {
    const currentUser = getReqUser(req);
    const sessionId = String(req.query.sessionId ?? "sess-default");
    const history = records()
      .filter((message) => message.userId === currentUser.id && message.sessionId === sessionId)
      .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());
    res.json({ success: true, data: history });
  });

  app.delete("/api/chat/sessions/:id", (req, res) => {
    const currentUser = getReqUser(req);
    const { id } = req.params;
    const targets = records().filter(
      (message) => message.userId === currentUser.id && message.sessionId === id
    );
    if (targets.length === 0) {
      return res.status(404).json({ success: false, message: "Conversation introuvable" });
    }
    for (let index = db.chatMessages.length - 1; index >= 0; index -= 1) {
      const message = db.chatMessages[index] as unknown as ChatRecord;
      if (message.userId === currentUser.id && message.sessionId === id) {
        db.chatMessages.splice(index, 1);
      }
    }
    db.scheduleSave();
    res.json({ success: true, message: "Conversation supprimée." });
  });

  app.delete("/api/chat/history/:id", (req, res) => {
    const { id } = req.params;
    const idx = db.chatMessages.findIndex((message) => message.id === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: "Message introuvable" });
    }
    db.chatMessages.splice(idx, 1);
    db.scheduleSave();
    res.json({ success: true, message: "Message de l'historique effacé !" });
  });

  app.post("/api/chat/message", (req, res) => {
    const currentUser = getReqUser(req);
    const { message, sessionId } = req.body ?? {};

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ success: false, message: "Message vide." });
    }

    const currentSessionId = String(sessionId ?? "sess-default");
    const sentAt = new Date().toISOString();

    db.chatMessages.push({
      id: `m-${Date.now()}-usr`,
      userId: currentUser.id,
      sessionId: currentSessionId,
      role: "user",
      message: message.trim(),
      sentAt,
    } as unknown as Record<string, unknown>);

    let answer;
    try {
      answer = answerArhi(db, currentUser, message, checkIsVoirTout(req, currentUser, db));
    } catch (error) {
      console.error("[ARHI] Erreur du moteur :", error);
      answer = {
        text: "Je n'ai pas pu consulter les archives à cet instant. Réessayez dans un moment.",
        sources: [],
        suggestions: ["Quels documents expirent dans 30 jours ?"],
      };
    }

    const assistant = {
      id: `m-${Date.now()}-model`,
      userId: currentUser.id,
      sessionId: currentSessionId,
      role: "model",
      message: answer.text,
      sentAt: new Date().toISOString(),
      sources: answer.sources,
      suggestions: answer.suggestions,
    };
    db.chatMessages.push(assistant as unknown as Record<string, unknown>);
    db.scheduleSave();

    const history = records()
      .filter((item) => item.userId === currentUser.id && item.sessionId === currentSessionId)
      .sort((a, b) => new Date(a.sentAt).getTime() - new Date(b.sentAt).getTime());

    res.json({
      success: true,
      data: {
        sessionId: currentSessionId,
        message: answer.text,
        sources: answer.sources,
        suggestions: answer.suggestions,
        history,
      },
    });
  });
}

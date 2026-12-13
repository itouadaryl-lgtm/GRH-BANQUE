import type { Express } from "express";
import type { Database } from "../store/database.js";
import { checkIsVoirTout, getReqUser, requirePermission } from "../middleware/auth.js";
import { answerArhiQuestion, buildArhiContext } from "../services/arhi.context.js";

export function registerChatRoutes(app: Express, db: Database): void {
  app.delete("/api/chat/history/:id", (req, res) => {
    const { id } = req.params;
    const idx = db.chatMessages.findIndex((m) => m.id === id);
    if (idx !== -1) {
      db.chatMessages.splice(idx, 1);
      db.scheduleSave();
      return res.json({ success: true, message: "Message de l'historique effacé !" });
    }
    res.status(404).json({ success: false, message: "Message introuvable" });
  });

  // Vide la conversation courante de l'utilisateur connecté.
  app.delete("/api/chat/history", requirePermission(db, "CHATBOT_ACCESS"), (req, res) => {
    const currentUser = getReqUser(req);
    const sessionId = String(req.query.sessionId || "sess-default");
    const before = db.chatMessages.length;
    for (let i = db.chatMessages.length - 1; i >= 0; i -= 1) {
      const msg = db.chatMessages[i];
      if (msg.userId === currentUser.id && msg.sessionId === sessionId) {
        db.chatMessages.splice(i, 1);
      }
    }
    if (db.chatMessages.length !== before) db.scheduleSave();
    res.json({ success: true, data: { sessionId, cleared: before - db.chatMessages.length } });
  });

  app.post(
    "/api/chat/message",
    requirePermission(db, "CHATBOT_ACCESS"),
    async (req, res) => {
      const currentUser = getReqUser(req);
      const { message, sessionId } = req.body;

      if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ success: false, message: "Message vide." });
      }

      const currentSessionId = sessionId || "sess-default";
      const context = buildArhiContext(db, currentUser, {
        scopeAll: checkIsVoirTout(req, currentUser, db),
      });

      const userMsg = {
        id: `m-${Date.now()}-usr`,
        userId: currentUser.id,
        sessionId: currentSessionId,
        role: "user",
        message,
        sentAt: new Date().toISOString(),
      };
      db.chatMessages.push(userMsg);

      const respond = (reply: string) => {
        const aiMsg = {
          id: `m-${Date.now()}-ai`,
          userId: currentUser.id,
          sessionId: currentSessionId,
          role: "model",
          message: reply,
          sentAt: new Date().toISOString(),
        };
        db.chatMessages.push(aiMsg);
        db.scheduleSave();
        res.json({
          success: true,
          data: {
            sessionId: currentSessionId,
            message: reply,
            history: db.chatMessages.filter(
              (m) => m.userId === currentUser.id && m.sessionId === currentSessionId
            ),
          },
        });
      };

      // ARHI répond directement depuis le moteur interne et les données de l'application :
      // aucune clé de fournisseur IA externe (Gemini) n'est requise.
      return respond(answerArhiQuestion(context, message));
    }
  );

  app.get("/api/chat/history", requirePermission(db, "CHATBOT_ACCESS"), (req, res) => {
    const currentUser = getReqUser(req);
    const sessionId = req.query.sessionId || "sess-default";
    const history = db.chatMessages.filter(
      (m) => m.userId === currentUser.id && m.sessionId === sessionId
    );
    res.json({ success: true, data: history });
  });

  // Contexte réel exposé pour l'interface (badge d'état, widgets).
  app.get("/api/chat/context", requirePermission(db, "CHATBOT_ACCESS"), (req, res) => {
    const currentUser = getReqUser(req);
    res.json({
      success: true,
      data: buildArhiContext(db, currentUser, {
        scopeAll: checkIsVoirTout(req, currentUser, db),
      }),
    });
  });
}

import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import path from "path";
import fs from "fs";
import os from "os";
import type { Express } from "express";
import { createApp } from "../../server/app.ts";
import type { Database } from "../../server/store/database.ts";

describe("API Conformité — actions du Cabinet DG", () => {
  let app: Express;
  let db: Database;
  let token: string;
  let documentId: string;

  beforeAll(async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "grh-compliance-test-"));
    process.env.DATA_DIR = tmpDir;
    process.env.JWT_SECRET = "test-compliance-secret";
    delete process.env.DATABASE_URL;
    delete process.env.POSTGRES_ENABLED;

    const created = await createApp();
    app = created.app;
    db = created.db;

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ matricule: "aime.mbili@afgbank.ga", password: "123" });
    expect(loginRes.status).toBe(200);
    token = loginRes.body.data.accessToken;
  }, 30000);

  it("GET /api/compliance/cobac-report — calcule les contrôles réels", async () => {
    const res = await request(app)
      .get("/api/compliance/cobac-report")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.checks).toHaveLength(6);
    expect(Array.isArray(res.body.data.agencies)).toBe(true);
    expect(typeof res.body.data.globalScore).toBe("number");
    expect(res.body.data.scopeLabel).toBeTruthy();
  });

  it("POST /api/compliance/cold-archive — archive réellement les pièces anciennes", async () => {
    const upload = await request(app)
      .post("/api/documents")
      .set("Authorization", `Bearer ${token}`)
      .send({ originalFileName: "TEST_ARCHIVE_FROIDE.pdf", employeeId: "u-aime" });
    expect(upload.status).toBe(200);
    documentId = upload.body.data.id;

    // Fixture : la pièce est datée de plus de 5 ans.
    const stored = db.documents.find((doc) => doc.id === documentId);
    expect(stored).toBeTruthy();
    const sixYearsAgo = new Date();
    sixYearsAgo.setFullYear(sixYearsAgo.getFullYear() - 6);
    stored!.uploadDate = sixYearsAgo.toISOString();
    stored!.createdAt = sixYearsAgo.toISOString();

    const preview = await request(app)
      .get("/api/compliance/cold-archive/preview?years=5")
      .set("Authorization", `Bearer ${token}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data.eligibleCount).toBe(1);
    expect(preview.body.data.eligible[0].id).toBe(documentId);

    const run = await request(app)
      .post("/api/compliance/cold-archive")
      .set("Authorization", `Bearer ${token}`)
      .send({ years: 5 });
    expect(run.status).toBe(200);
    expect(run.body.data.archivedCount).toBe(1);

    expect(stored!.coldArchived).toBe(true);
    expect(stored!.storageTier).toBe("COLD");

    const after = await request(app)
      .get("/api/compliance/cold-archive/preview?years=5")
      .set("Authorization", `Bearer ${token}`);
    expect(after.body.data.coldCount).toBe(1);
    expect(after.body.data.eligibleCount).toBe(0);

    const secondRun = await request(app)
      .post("/api/compliance/cold-archive")
      .set("Authorization", `Bearer ${token}`)
      .send({ years: 5 });
    expect(secondRun.status).toBe(400);
  });

  it("GET /api/compliance/identity-audit — audite les identités agents", async () => {
    const res = await request(app)
      .get("/api/compliance/identity-audit")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totals.agents).toBeGreaterThan(0);
    expect(res.body.data.groups[0].agents[0]).toHaveProperty("issues");
    expect(res.body.data.totals.compliant + res.body.data.totals.flagged).toBe(
      res.body.data.totals.agents
    );
  });

  it("POST /api/compliance/ldap-purge — journalise la purge du cache", async () => {
    const purge = await request(app)
      .post("/api/compliance/ldap-purge")
      .set("Authorization", `Bearer ${token}`)
      .send({});
    expect(purge.status).toBe(200);
    expect(purge.body.data.purgedAt).toBeTruthy();

    const status = await request(app)
      .get("/api/compliance/security-status")
      .set("Authorization", `Bearer ${token}`);
    expect(status.status).toBe(200);
    expect(status.body.data.lastLdapPurgeAt).toBe(purge.body.data.purgedAt);

    const log = db.activityLogs.find((entry) => entry.action === "SECURITY_MAINTENANCE");
    expect(log).toBeTruthy();
  });
});

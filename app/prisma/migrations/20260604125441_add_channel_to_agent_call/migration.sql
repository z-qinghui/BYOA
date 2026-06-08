-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AgentCall" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'text',
    "intentType" TEXT NOT NULL DEFAULT 'general',
    "userMessage" TEXT NOT NULL DEFAULT '',
    "agentResponse" TEXT NOT NULL DEFAULT '',
    "responseTime" INTEGER NOT NULL,
    "success" BOOLEAN NOT NULL,
    "error" TEXT,
    "timestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AgentCall_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AgentCall" ("agentId", "agentName", "agentResponse", "error", "id", "intentType", "platform", "responseTime", "sessionId", "success", "timestamp", "userMessage") SELECT "agentId", "agentName", "agentResponse", "error", "id", "intentType", "platform", "responseTime", "sessionId", "success", "timestamp", "userMessage" FROM "AgentCall";
DROP TABLE "AgentCall";
ALTER TABLE "new_AgentCall" RENAME TO "AgentCall";
CREATE INDEX "AgentCall_sessionId_idx" ON "AgentCall"("sessionId");
CREATE INDEX "AgentCall_platform_idx" ON "AgentCall"("platform");
CREATE INDEX "AgentCall_timestamp_idx" ON "AgentCall"("timestamp");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

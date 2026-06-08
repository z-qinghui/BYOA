-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_IntentPattern" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "keywords" TEXT NOT NULL,
    "intentType" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 5,
    "channel" TEXT,
    "isMaster" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_IntentPattern" ("channel", "createdAt", "id", "intentType", "isMaster", "keywords", "name", "priority", "updatedAt") SELECT "channel", "createdAt", "id", "intentType", "isMaster", "keywords", "name", "priority", "updatedAt" FROM "IntentPattern";
DROP TABLE "IntentPattern";
ALTER TABLE "new_IntentPattern" RENAME TO "IntentPattern";
CREATE UNIQUE INDEX "IntentPattern_name_key" ON "IntentPattern"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

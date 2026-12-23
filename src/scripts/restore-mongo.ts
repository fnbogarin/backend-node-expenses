import { readFile } from "node:fs/promises";

import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

interface MongoBackup {
  database: string;
  createdAt: string;
  collections: Record<string, Record<string, unknown>[]>;
}

const defaultMongoUri = process.env.MONGO_URI || "mongodb://localhost:27017/expense-bot";

const dateFields = new Set(["createdAt", "updatedAt"]);

const restoreValue = (key: string, value: unknown): unknown => {
  if (key === "_id" && typeof value === "string" && mongoose.Types.ObjectId.isValid(value)) {
    return new mongoose.Types.ObjectId(value);
  }

  if (dateFields.has(key) && typeof value === "string") {
    return new Date(value);
  }

  return value;
};

const restoreDocument = (document: Record<string, unknown>): Record<string, unknown> => {
  return Object.fromEntries(Object.entries(document).map(([key, value]) => [key, restoreValue(key, value)]));
};

const restoreMongo = async (): Promise<void> => {
  const backupPath = process.argv[2];

  if (!backupPath) {
    throw new Error("Usage: npm run restore:mongo -- ../backups/expense-bot-yyyy-mm-dd.json");
  }

  const mongoUri = process.env.RESTORE_MONGO_URI ?? process.env.BACKUP_MONGO_URI ?? defaultMongoUri;
  const backup = JSON.parse(await readFile(backupPath, "utf8")) as MongoBackup;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  const database = mongoose.connection.db;

  if (!database) {
    throw new Error("MongoDB connection did not expose a database.");
  }

  for (const [collectionName, documents] of Object.entries(backup.collections)) {
    const collection = database.collection(collectionName);
    const restoredDocuments = documents.map(restoreDocument);

    await collection.deleteMany({});

    if (restoredDocuments.length > 0) {
      await collection.insertMany(restoredDocuments);
    }

    console.log(`Restored ${restoredDocuments.length} documents to ${backup.database}.${collectionName}`);
  }
};

restoreMongo()
  .catch((error) => {
    console.error("Failed to restore MongoDB", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    console.log(defaultMongoUri, 'in use')
    await mongoose.disconnect();
  });

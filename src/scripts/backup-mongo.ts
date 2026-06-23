import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config();

interface MongoBackup {
  database: string;
  createdAt: string;
  collections: Record<string, unknown[]>;
}

const defaultMongoUri = "mongodb://localhost:27017/expense-bot";

const getTimestamp = (): string => {
  return new Date().toISOString().replace(/[:.]/g, "-");
};

const backupMongo = async (): Promise<void> => {
  const mongoUri = process.env.BACKUP_MONGO_URI ?? defaultMongoUri;

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });

  const database = mongoose.connection.db;

  if (!database) {
    throw new Error("MongoDB connection did not expose a database.");
  }

  const collections = await database.listCollections().toArray();
  const backup: MongoBackup = {
    database: database.databaseName,
    createdAt: new Date().toISOString(),
    collections: {},
  };

  for (const collection of collections) {
    backup.collections[collection.name] = await database.collection(collection.name).find({}).toArray();
  }

  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.resolve(process.cwd(), "..", "backups");
  const backupPath = path.join(backupDir, `expense-bot-${getTimestamp()}.json`);

  await mkdir(backupDir, { recursive: true });
  await writeFile(backupPath, `${JSON.stringify(backup, null, 2)}\n`, "utf8");

  const documentCount = Object.values(backup.collections).reduce((total, documents) => total + documents.length, 0);

  console.log(`Backed up ${documentCount} documents to ${backupPath}`);
};

backupMongo()
  .catch((error) => {
    console.error("Failed to backup MongoDB", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

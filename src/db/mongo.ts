import mongoose from "mongoose";

import { env } from "../config/env";

export const connectMongo = async (): Promise<void> => {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.mongoUri);
};

export const disconnectMongo = async (): Promise<void> => {
  await mongoose.disconnect();
};

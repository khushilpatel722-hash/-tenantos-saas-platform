import mongoose from "mongoose";
import { env } from "./env.js";

export const masterConnection = mongoose.createConnection(env.mongoUri, {
  dbName: env.masterDbName,
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 10000
});

export async function connectMaster() {
  await masterConnection.asPromise();
  console.log(`Master MongoDB connected: ${env.masterDbName}`);
}

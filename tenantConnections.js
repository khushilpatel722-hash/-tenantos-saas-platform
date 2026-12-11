import mongoose from "mongoose";
import { env } from "../config/env.js";

// Cache one connection per database. The database name comes only from the trusted master registry.
const connectionCache = new Map();

export async function getTenantConnection(databaseName) {
  if (!/^tenant_[a-z0-9_]+$/.test(databaseName)) {
    throw new Error("Invalid tenant database mapping.");
  }

  const cached = connectionCache.get(databaseName);
  if (cached?.readyState === 1) return cached;
  if (cached?.asPromise) return cached.asPromise();

  const connection = mongoose.createConnection(env.mongoUri, {
    dbName: databaseName,
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 10000
  });

  connectionCache.set(databaseName, connection);
  try {
    await connection.asPromise();
    return connection;
  } catch (error) {
    connectionCache.delete(databaseName);
    await connection.close().catch(() => {});
    throw error;
  }
}

export async function closeTenantConnections() {
  await Promise.all([...connectionCache.values()].map((connection) => connection.close()));
  connectionCache.clear();
}

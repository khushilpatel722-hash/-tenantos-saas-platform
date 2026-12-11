import { app } from "./app.js";
import { env } from "./config/env.js";
import { connectMaster } from "./config/mongo.js";
import { closeTenantConnections } from "./services/tenantConnections.js";

await connectMaster();
const server = app.listen(env.port, () => console.log(`TenantOS API listening on ${env.port}`));

async function shutdown() {
  server.close(async () => {
    await closeTenantConnections();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

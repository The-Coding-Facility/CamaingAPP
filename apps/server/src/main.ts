import { APP_NAME } from "@warforge/shared";
import { startServer } from "./start.js";

const srv = await startServer();
console.log(`${APP_NAME} server listening on port ${srv.port}`);
for (const sig of ["SIGINT", "SIGTERM"] as const) process.once(sig, () => void srv.close().then(() => process.exit(0)));

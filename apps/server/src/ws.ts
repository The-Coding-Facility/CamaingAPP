import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import type { Server } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { API_PREFIX, type WsMessage } from "@warforge/shared";
import { userForToken } from "./auth/sessions.js";
import type { Db } from "./db.js";

/** Pushes "campaign-updated" messages to connected users. */
export class Hub {
  private wss = new WebSocketServer({ noServer: true });
  private sockets = new Map<string, Set<WebSocket>>();

  constructor(private readonly db: Db) {}

  attach(server: Server): void {
    server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const url = new URL(req.url ?? "", "http://localhost");
      if (url.pathname !== `${API_PREFIX}/ws`) {
        // Nothing else upgrades: answer instead of leaving the socket hanging.
        socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      const user = userForToken(this.db, url.searchParams.get("token") ?? "");
      if (!user) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => {
        const set = this.sockets.get(user.id) ?? new Set();
        set.add(ws);
        this.sockets.set(user.id, set);
        ws.on("close", () => set.delete(ws));
      });
    });
  }

  notify(userIds: string[], msg: WsMessage): void {
    const data = JSON.stringify(msg);
    for (const id of new Set(userIds)) for (const ws of this.sockets.get(id) ?? []) if (ws.readyState === ws.OPEN) ws.send(data);
  }

  close(): void {
    for (const set of this.sockets.values()) for (const ws of set) ws.terminate();
    this.wss.close();
  }
}

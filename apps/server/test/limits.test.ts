import { connect } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { auth, makeTestApp, register, type TestApp } from "./helpers.js";

let t: TestApp;
let anna: string, brand: string;
beforeEach(async () => {
  t = await makeTestApp();
  anna = (await register(t.app, "anna@example.com")).body.token;
  brand = (await register(t.app, "brand@example.com")).body.token;
});
afterEach(async () => {
  await t.close();
});

const feedback = (token: string, n: number) => t.app.inject({ method: "POST", url: "/api/v1/feedback", headers: auth(token), payload: { kind: "idea", text: `Idea number ${n}` } });
const lookup = (token: string, code: string) => t.app.inject({ method: "GET", url: `/api/v1/campaigns/invite/${code}`, headers: auth(token) });

describe("rate limits (0.10.0)", () => {
  it("takes ten ideas and bugs per user and hour, then answers 429", async () => {
    for (let i = 1; i <= 10; i++) expect((await feedback(anna, i)).statusCode, `message ${i}`).toBe(200);
    const res = await feedback(anna, 11);
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("TOO_MANY_MESSAGES");
    expect((await feedback(brand, 1)).statusCode).toBe(200);
  });

  it("takes thirty invite lookups per user in ten minutes, then answers 429", async () => {
    for (let i = 0; i < 30; i++) expect((await lookup(anna, `ZZZZ-${String(i).padStart(4, "0")}`)).statusCode, `lookup ${i}`).toBe(404);
    const res = await lookup(anna, "ZZZZ-9999");
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("TOO_MANY_LOOKUPS");
    expect((await lookup(brand, "ZZZZ-0000")).statusCode).toBe(404);
  });
});

describe("websocket paths (0.10.0)", () => {
  it("closes an upgrade on any other path with 404", async () => {
    await t.app.listen({ port: 0, host: "127.0.0.1" });
    const port = (t.app.server.address() as { port: number }).port;
    const answer = await new Promise<string>((resolve, reject) => {
      const socket = connect(port, "127.0.0.1", () => {
        socket.write(["GET /somewhere-else HTTP/1.1", "Host: localhost", "Connection: Upgrade", "Upgrade: websocket", "Sec-WebSocket-Version: 13", "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==", "", ""].join("\r\n"));
      });
      let data = "";
      socket.on("data", (d) => (data += String(d)));
      socket.on("close", () => resolve(data));
      socket.on("error", reject);
      setTimeout(() => {
        socket.destroy();
        resolve(`${data}<still open>`);
      }, 2000);
    });
    expect(answer).toMatch(/^HTTP\/1\.1 404/);
    expect(answer).not.toContain("<still open>");
  });
});

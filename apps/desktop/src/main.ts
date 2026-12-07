import { app, BrowserWindow, ipcMain, net, protocol, shell } from "electron";
import { join, normalize, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { APP_NAME } from "@warforge/shared";
import { ensureModesFolder, readModeFolders } from "./modes-folder.js";

// The web app is served from app://warforge/ so fetch, storage and relative paths behave like a website.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const clientDir = normalize(app.isPackaged ? join(process.resourcesPath, "client") : join(__dirname, "../../client/dist"));
const bundledModes = app.isPackaged ? join(process.resourcesPath, "modes") : join(__dirname, "../../../modes");
let modesDir = "";

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 380,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: "#07080b",
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  void win.loadURL("app://warforge/index.html");
}

void app.whenReady().then(() => {
  // Editable copies of the game modes live in Documents\War-Forge\modes (Test mode reads them).
  modesDir = ensureModesFolder(app.getPath("documents"), bundledModes);

  protocol.handle("app", (req) => {
    const path = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, "") || "index.html";
    const file = normalize(join(clientDir, path));
    if (!file.startsWith(clientDir + sep)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });

  ipcMain.on("modes:get", (e) => {
    e.returnValue = readModeFolders(modesDir);
  });
  ipcMain.handle("modes:open", () => shell.openPath(modesDir));

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => app.quit());

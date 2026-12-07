import { contextBridge, ipcRenderer } from "electron";

/** What the web app may use from the Windows app. */
contextBridge.exposeInMainWorld("warforgeDesktop", {
  getModeFiles: (): Record<string, Record<string, string>> => ipcRenderer.sendSync("modes:get"),
  openModesFolder: (): Promise<string> => ipcRenderer.invoke("modes:open"),
});

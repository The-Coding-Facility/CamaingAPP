import type { CapacitorConfig } from "@capacitor/cli";

// Values mirror APP_ID / APP_NAME in packages/shared/src/constants.ts.
const config: CapacitorConfig = {
  appId: "com.thecodingfacility.warforge",
  appName: "War-Forge",
  webDir: "../client/dist",
  server: {
    androidScheme: "https",
    // Allows plain-http servers on the local network during testing; the setup guide recommends HTTPS.
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: "#07080b",
  },
};

export default config;

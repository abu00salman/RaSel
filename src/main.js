import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";
import "./chat.css";
import { Capacitor } from "@capacitor/core";
createApp(App).mount("#app");
if ("serviceWorker" in navigator && !Capacitor.isNativePlatform())
  navigator.serviceWorker.register("/sw.js").catch(() => {});

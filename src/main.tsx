import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import App from "./App";
import { AlertWindow } from "./components/AlertWindow";
import "./styles/index.css";

const ALERT_PREFIX = "alert-";
const label = getCurrentWebviewWindow().label;
const alertCardId = label.startsWith(ALERT_PREFIX) ? label.slice(ALERT_PREFIX.length) : null;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {alertCardId ? <AlertWindow cardId={alertCardId} /> : <App />}
  </React.StrictMode>
);

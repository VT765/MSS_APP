import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import { Providers } from "./app/providers";
import App from "./app/App";
import "./index.css";
import { startTheme } from "./shared/lib/theme";

// light / dark before the first paint
startTheme();

// Installable app + automatic updates when a new version is deployed
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Providers>
        <App />
      </Providers>
    </BrowserRouter>
  </StrictMode>,
);

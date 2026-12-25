import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { AppRoutes } from "./routes/AppRoutes";

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <AppRoutes />
    </StrictMode>,
);

// A local loopback origin is a secure context, as is HTTPS. Do not request
// install permissions or change the existing authentication/data flows.
if (window.isSecureContext && "serviceWorker" in navigator) {
    void navigator.serviceWorker.register("/resonance-sw.js").catch((error: unknown) => {
        console.warn("Resonance app installation is unavailable:", error);
    });
}

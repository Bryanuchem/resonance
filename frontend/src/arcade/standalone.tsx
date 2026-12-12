import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "../components/roomShell.css";
import { ArcadePage } from "../pages/ArcadePage";

createRoot(document.getElementById("root")!).render(
    <StrictMode>
        <main>
            <ArcadePage />
        </main>
    </StrictMode>,
);

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
    // Worktrees may share node_modules, but their optimized module graphs differ.
    cacheDir: ".vite",
    plugins: [react()],
    build: {
        rollupOptions: {
            input: {
                main: "index.html",
                arcade: "standalone.html",
            },
        },
    },
    server: {
        proxy: {
            "/api": process.env.RESONANCE_API_TARGET ?? "http://127.0.0.1:8000",
        },
    },
});

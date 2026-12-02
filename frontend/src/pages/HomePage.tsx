import { ApiStatus } from "../components/ApiStatus";

export function HomePage() {
    return (
        <main>
            <h1>Resonance</h1>
            <p>A local-first music companion.</p>
            <ApiStatus />
        </main>
    );
}

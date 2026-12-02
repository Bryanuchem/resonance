export async function fetchHealth(signal: AbortSignal): Promise<void> {
    const response = await fetch("/api/health", { signal });

    if (!response.ok) {
        throw new Error("The API health check failed.");
    }

    const health: unknown = await response.json();

    if (
        typeof health !== "object" ||
        health === null ||
        !("status" in health) ||
        health.status !== "ok"
    ) {
        throw new Error("The API returned an unexpected health response.");
    }
}

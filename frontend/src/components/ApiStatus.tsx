import { useApiHealth } from "../hooks/useApiHealth";

const statusMessages = {
    checking: "Checking API connection…",
    online: "API connected.",
    offline: "API unavailable. Start the backend and reload.",
};

export function ApiStatus() {
    const health = useApiHealth();

    return <p role="status">{statusMessages[health]}</p>;
}

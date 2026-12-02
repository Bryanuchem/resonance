# Architecture

The React frontend calls the FastAPI backend under `/api`. The Vite development server proxies those requests to the backend. The native and Docker setups use the same application entry points.

## Backend

- `api` owns HTTP routes and dependencies at the request boundary. Its `__init__.py` exposes the aggregate router to `main.py`.
- `schema` defines validated request and response contracts.
- `service` owns feature and domain operations.
- `models` defines persistent entities. `database` owns connection and session setup.
- `core` holds shared application configuration. `constants` holds shared fixed values.
- `utils` is for reusable, domain-neutral helpers.
- Add `workers` when a feature needs background processing.

## Frontend

- `api` owns server requests and response handling.
- `routes` maps URLs to pages. `navigation` owns menus and links between routes.
- `pages` assembles screens. `components` holds reusable UI.
- `hooks` holds reusable React state and effects. `utils` is for pure shared helpers.

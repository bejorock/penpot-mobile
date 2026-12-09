# Boardview for Penpot

Boardview is a read-only viewer for Penpot boards and components. Browse designs or open a board from a link, then zoom, fit it to your screen, or view it fullscreen. You don’t need to open the Penpot editor.

## Install on your phone or laptop

Open your team’s Boardview address. You can use it in the browser or install it for quick access:

| Device | How to install |
| --- | --- |
| iPhone or iPad | In Safari, tap **Share → Add to Home Screen**. Turn on **Open as Web App** if shown, then tap **Add**. |
| Android | In Chrome, choose **Install app** or **Add to Home screen** from the browser menu. |
| Laptop | In Chrome or Edge, select **Install app** in Boardview’s header or use the install icon in the address bar. |

To install from a phone, use an HTTPS address your phone can reach. If your team uses Tailscale, connect to your tailnet first. Private designs aren’t available offline.

## How to use it

Sign in with your Penpot email and password. You’ll only see designs your account can access.

- **Browse:** Choose a project, choose a page, then select a screen or component.
- **Open a board from a URL:** In Penpot, right-click the board and choose **Copy link**. On Boardview’s **Projects** screen, paste the full URL into **Open Penpot link** (just above **All projects**) and tap **Go**. The link must come from the Penpot instance Boardview is connected to.

If you’re already viewing a board, tap **Boardview** in the top-left to return to Projects.

## Run your own copy

Boardview targets Penpot 2.16 and requires password sign-in and PNG export. It doesn’t support SSO-only sign-in.

### Configure `.env`

From the project directory, run `cp .env.example .env` if you don’t already have a `.env` file. Set `PENPOT_ORIGIN` to your Penpot server’s base URL (for example, `https://penpot.example.com`), not a board URL. No database or Penpot credentials are needed in `.env`; users sign in through the app.

Boardview listens on `0.0.0.0:4173` by default. If an older `.env` sets `HOST=127.0.0.1`, change it to `HOST=0.0.0.0` to allow access from other machines when running without Compose. Only set `PENPOT_ASSET_ORIGIN` if Penpot redirects image downloads to a separate storage origin. See [`.env.example`](.env.example) for the full list.

### With Docker Compose

From the project directory, start the service defined in [`compose.yaml`](compose.yaml):

```sh
docker compose up -d
```

Compose uses `ranalubis/penpot-mobile:0.1.0` from Docker Hub instead of building locally. If the repository is private, run `docker login` on the deployment server first.

For local testing, open [http://127.0.0.1:4173](http://127.0.0.1:4173). Compose reads `.env` automatically and publishes the port on all IPv4 interfaces by default. Set `PUBLISH_HOST=127.0.0.1` in `.env` to make it local-only, or `PORT=4180` to use a different port.

After editing `.env`, run `docker compose up -d` again. To stop the service, run `docker compose down`.

### Build locally with Docker (without Compose)

```sh
docker build -t penpot-mobile:local .
docker run --rm --init --env-file .env -p 0.0.0.0:4173:4173 penpot-mobile:local
```

For local testing, open [http://127.0.0.1:4173](http://127.0.0.1:4173) on the Docker host. If the host port is in use, use `-p 0.0.0.0:4180:4173` instead and open port 4180. If you change `PORT` in `.env`, match the last number in the port mapping. The file isn’t copied into the image. After editing it, stop the container and rerun the command.

### Without Docker

Use Node.js 20.19+ (20.x) or 22.12+:

```sh
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173).

### Access from another device

Use the server’s HTTPS hostname, not `0.0.0.0`, to open Boardview from another device. Put it behind an HTTPS reverse proxy, such as Tailscale Serve, and set `SESSION_COOKIE_SECURE=true` in `.env`. Preserve the incoming `Host` header and restrict direct access to port 4173 so users sign in over HTTPS.

## Try the demo without a Penpot account

After running `npm ci` and `npm run build` on your machine, run `npm run demo` and open [http://127.0.0.1:4174](http://127.0.0.1:4174). Sign in as `viewer@example.test` with password `boardview-demo`. The demo uses sample designs and doesn’t connect to Penpot.

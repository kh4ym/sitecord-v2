# SiteCord

Follow a house as it is built: progress, money, requests and people in one place.
A ground-up rebuild of [the first SiteCord](https://github.com/kh4ym/sitecord), focused on being easy to use.

**PostgreSQL, Express, React and Node**, in TypeScript, with a 3D model of each house (three.js).

## Run it

You need Node 24 or newer. Nothing else: development uses an embedded PostgreSQL.

```bash
npm install
npm run dev
```

Open http://localhost:5180 and pick someone under "Look around with sample data".

| Command | What it does |
|---|---|
| `npm test` | API tests on throwaway databases |
| `npm run typecheck` | Type checks every package |
| `npm run build` | Builds the web app |

## Where things are

- `apps/api`: Express API, SQL migrations, live updates
- `apps/web`: React app
- `apps/web/src/stage`: the 3D world behind every page. Pages call `showScene('money')` and the camera flies there
- `packages/shared`: rules and types both sides use, such as who may do what

## Look and motion

One continuous 3D scene sits behind the website and the app: a house that builds itself from your real progress,
building materials, a phone showing your real alerts, and a hard hat for each person. Every model and texture is made in code.
There are light and dark themes. With "reduce motion" on, the scene holds still and cuts between views; without WebGL,
a soft gradient takes its place. Slower devices drop resolution automatically.

## Live updates

A change and its notifications are saved in one transaction, which also sends a PostgreSQL `NOTIFY`.
The API passes it to that person's open apps over server-sent events. Nothing polls, nothing is sent
for a change that failed, and an app that lost its connection catches up when it returns.

## Deploy with Docker

On a server with Docker, such as an Oracle Cloud VM (Intel or ARM):

1. Point your domain at the server, and open ports 80 and 443 in both the Oracle security list and the server's own firewall.
2. Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` and `SITE_ADDRESS`, and set `DEMO_MODE=false` for real use.
3. Start it:

```bash
docker compose up --build --detach --wait
```

That runs PostgreSQL, SiteCord and Caddy, which gets and renews the HTTPS certificate. Data lives in the `db` volume.
Back it up with:

```bash
docker compose exec -T db pg_dump -U sitecord sitecord > backup.sql
```

## Progress

- [x] 1. Accounts, roles, live notifications, navigation, Docker
- [ ] 2. Create a house, with the 3D model updating as you choose
- [ ] 3. Invites by link, inspector directory and booking
- [ ] 4. One inbox for every request
- [ ] 5. Build and Money
- [ ] 6. Offline use, Urdu, landing page, alerts while the app is closed
- [ ] 7. Full role, phone and accessibility testing

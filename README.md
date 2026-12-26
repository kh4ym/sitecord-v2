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

## Without a signal, and with the app closed

- **Offline**: `apps/web/public/sw.js` stores the app itself, and `lib/keep.ts` keeps the pages last seen on that device.
  Updates, costs, requests and replies go through `lib/outbox.ts`: saved on the phone first, sent when there is a connection,
  and safe to send twice. Signing out clears the saved pages. Ticking steps, approving and inviting need a connection.
- **Alerts**: sent with Web Push, encrypted, in each person's language, and never with an amount. The keys are made on first
  use and kept in the database. They need HTTPS, and on an iPhone the app has to be added to the home screen first.

## Languages

English text is the key and `packages/shared/src/urdu.ts` holds the Urdu, so a missing line fails the type check.
History and alerts are saved as sentences with blanks, so two people can read the same event in different languages.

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

## What people do

Four everyday actions, the same on a phone and a computer:

- **Add an update**: photos, a line of text, and tick what got finished
- **Add a cost**: an amount and a photo of the receipt. It counts once the owner approves it
- **Ask something**: a question, a yes or no, or a problem
- **Invite someone**: a link, a WhatsApp message or a QR code, or pick an inspector from the list

Home shows what needs you. Supervisors and inspectors never see money, contractors see only their own costs,
and nobody can both build and inspect the same house. The history of a house can be added to but never changed.
The building steps are reminders in plain words, not engineering advice.

## Progress

- [x] 1. Accounts, roles, live notifications, navigation, Docker
- [x] 2. Create a house, with the 3D model updating as you choose
- [x] 3. Updates with photos, building steps, inspector checks
- [x] 4. Costs with receipts and approval, requests, invites, inspector list
- [x] 5. Working without a signal, Urdu, alerts while the app is closed
- [ ] 6. Final security, accessibility and slow-phone testing, backups, deployment

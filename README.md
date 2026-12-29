# SiteCord

Follow a house as it is built: progress, money, requests and people in one place.
A ground-up rebuild of [the first SiteCord](https://github.com/kh4ym/sitecord), focused on being easy to use.

**PostgreSQL, NestJS with TypeORM, React and Node**, in TypeScript, with a 3D model of each house (three.js).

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
| `bash scripts/test-postgres.sh postgres://…` | The same tests on a real PostgreSQL server |
| `npm run typecheck` | Type checks every package |
| `npm run build` | Builds the API and the web app |

## Where things are

- `apps/api`: the API, made with NestJS and TypeORM (see below)
- `apps/web`: React app
- `apps/web/src/stage`: the 3D world behind every page. Pages call `showScene('money')` and the camera flies there
- `packages/shared`: rules and types both sides use, such as who may do what

## The API

Each folder in `apps/api/src` is one NestJS module: `auth`, `houses`, `work`, `money`, `requests`, `people`,
`photos`, `notifications`, `history` and `live`. Inside each one:

| File | Job |
| --- | --- |
| `*.controller.ts` | The addresses, and who may use them |
| `*.service.ts` | The rules, and saving through TypeORM |
| `*.dto.ts` | What a request may contain |
| `*.entity.ts` | One table, and its links to others |

Every request passes these in order:

1. `SignedInGuard`: who is asking? Nobody means 401, unless the route is marked `@Public()`.
2. `HouseGuard`: does their role in this house allow it? `@Allow('decide')` names what is needed. A route that forgets it stays closed.
3. `DtoPipe`: does what they sent make sense? The web app checks the same rules with Zod, and `test/dto.test.ts` fails if the two disagree.
4. The controller, then the service. A change, its history and its alerts are saved together or not at all.
5. `ApiErrorFilter`: every error answers in the same shape.

Tables are only ever changed by the files in `apps/api/src/db/migrations`. TypeORM's `synchronize` stays off.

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

## Show it to someone before deploying

With a free [ngrok](https://ngrok.com) account set up on your Mac, `bash scripts/share.sh` gives a public link to a preview with
sample accounts and its own data. It works while the command runs.

## Deploy

[DEPLOY.md](DEPLOY.md) goes through it step by step on Oracle Cloud. In short, for any Ubuntu server you can reach over SSH:

```bash
bash scripts/deploy.sh ubuntu@SERVER-IP YOUR-DOMAIN   # the first time
bash scripts/deploy.sh                                # every update
```

That runs PostgreSQL, SiteCord, daily backups and Caddy, which gets and renews the HTTPS certificate. Data lives in the `db` volume.
Sample accounts are off there. To run the containers by hand instead, copy `.env.example` to `.env`, fill it in and use
`docker compose up --build --detach --wait`.

### Backups

The `backup` container saves a full copy every day in `./backups`, photos included. It keeps the last 7 days and one for each of
the last 4 weeks, and shows as unhealthy in `docker compose ps` when the newest copy is more than 26 hours old.

```bash
docker compose exec backup sh /backup.sh now   # make a copy now
bash scripts/restore.sh                        # list the copies
bash scripts/restore.sh sitecord-....dump      # put one back
```

Restoring loads the copy next to the live data and swaps it in only if all of it loads, after saving what was live before.
**These copies are on the same server.** Run `bash scripts/fetch-backup.sh` on your own computer regularly, or losing the server loses both.
The files hold everyone's data, so keep them private.

### Someone forgot their password

With email set up (see [DEPLOY.md](DEPLOY.md)), they use "Forgot your password?" themselves. Without it, after checking who is asking, give them a
temporary password:

```bash
docker compose exec app node apps/api/dist/src/reset-password.js person@example.com
```

## What people do

Four everyday actions, the same on a phone and a computer:

- **Add an update**: photos, a line of text, and tick what got finished
- **Add a cost**: an amount and a photo of the receipt. It counts once the owner approves it. Owners add only what they paid themselves
- **Ask something**: a question, a yes or no, or a problem
- **Invite someone**: a link, a WhatsApp message or a QR code, or pick an inspector from the list

Every account is the same. A role belongs to a house: whoever adds it owns it, and everyone else joins by link. A contractor can
set a house up for a client and hand it over; the new owner then decides the costs the contractor added.

**An owner follows the work; they don't report it.** With a contractor on the house, the owner's Build page becomes Progress, which is
view only, and the server refuses ticks, updates and new steps from them. An owner without a contractor can choose to run the work
themselves, until a contractor joins. Contractors can add steps, but only the owner can remove one.

Mistakes can be put right: a cost until it is approved, an update for a day. History keeps a note that it changed.

Home shows what needs you. Supervisors and inspectors never see money, contractors see only their own costs,
and nobody can both build and inspect the same house. The history of a house can be added to but never changed.
The building steps are reminders in plain words, not engineering advice.

## Progress

- [x] 1. Accounts, roles, live notifications, navigation, Docker
- [x] 2. Create a house, with the 3D model updating as you choose
- [x] 3. Updates with photos, building steps, inspector checks
- [x] 4. Costs with receipts and approval, requests, invites, inspector list
- [x] 5. Working without a signal, Urdu, alerts while the app is closed
- [x] 6. Security, accessibility and slow-phone testing, backups
- [x] 7. Deployment

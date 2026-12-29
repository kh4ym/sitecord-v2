# Putting SiteCord online with Oracle

You do steps 1 to 4 once, about half of it waiting. After that, one command puts every new version online.

## 1. An Oracle account

Sign up at [cloud.oracle.com](https://cloud.oracle.com). It asks for a card to confirm who you are.

- **Home region:** choose carefully. Free servers only exist in your home region, so treat it as permanent. Pick the one closest to the people using the app.

## 2. A key for the server

On your Mac, run this once and press Enter at each question:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519
```

Then copy the public half, which is the part Oracle needs. Never share the file without `.pub`.

```bash
pbcopy < ~/.ssh/id_ed25519.pub
```

## 3. The server

In the Oracle console: **Compute → Instances → Create instance**.

| Setting | Choose |
|---|---|
| Image | Canonical Ubuntu 24.04 |
| Shape | Ampere, VM.Standard.A1.Flex, **2 OCPUs and 4 GB of memory** |
| Networking | Create a new virtual cloud network and a public subnet, and assign a public IPv4 address |
| SSH keys | Paste public key, then paste |

Free accounts get 2 OCPUs and up to 12 GB. 4 GB is plenty here, and it helps: Oracle may take back a free server whose processor,
network and memory use **all** stay under 20% for a week, and a smaller memory is easier to keep above that.

"Out of host capacity" means the free servers are used up for now. Try another availability domain, or try again later. If it keeps
happening, choose **Specialty and previous generation → VM.Standard.E2.1.Micro**, which is also free. It has only 1 GB of memory, so
the setup adds swap space by itself. It suits a few people; move to the larger one later by restoring a backup there.

If the public address can't be switched on while creating the server, add it afterwards: **Networking → the attached VNIC →
IP administration → ⋯ → Edit → Ephemeral public IP**.

When it is running, note its **public IP address**. Then open the web ports: on the instance page, follow the subnet link, then its
**security list → Add ingress rules**. Add one rule with source `0.0.0.0/0`, protocol TCP and destination ports `80,443`.

## 4. An address

HTTPS, installing the app and phone alerts all need a domain name. Add an **A record** pointing to the server's public IP address:

- a domain you own or buy, for example `sitecord.example.com`, or
- a free one from [duckdns.org](https://www.duckdns.org), for example `yourname.duckdns.org`.

To try things out without either, use the server's address with dashes and `.sslip.io`, for example `203-0-113-7.sslip.io`.

Choose one to keep. After a change, everyone has to sign in, install the app and turn on alerts again.

## 5. Go

```bash
bash scripts/deploy.sh ubuntu@SERVER-IP YOUR-DOMAIN
```

This installs Docker, opens the server's own firewall, makes a random database password, builds the app, gets the HTTPS certificate
and starts everything. It takes several minutes the first time. From then on, after committing a change:

```bash
bash scripts/deploy.sh
```

It saves a backup before each update.

## Signing in with Google, and codes by email

Both are off until you fill in their settings on the server. **Never put these values in the repository, or send them to anyone.**

1. **Email.** In a Google account made for SiteCord, turn on 2-Step Verification, then create an *app password* at
   https://myaccount.google.com/apppasswords. Any other email service with SMTP works too.
2. **Google.** At https://console.cloud.google.com, make a project and set up the consent screen as *External*. Under *Clients*, create an
   OAuth client of type *Web application*, with this redirect address: `https://YOUR-DOMAIN/api/auth/google/callback`
3. On the server, in the `sitecord` folder, open the settings with `nano .env` and add:

   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_USER=the address
   SMTP_PASSWORD=the app password, without spaces
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```

4. Start it with the new settings, and send yourself a test:

   ```bash
   docker compose up -d
   docker compose exec app node apps/api/dist/src/check-mail.js you@example.com
   ```

If the test fails, empty `SMTP_HOST` and run `docker compose up -d` again. **Once email is on, every password sign-in needs a code**, so an
account made with an email that doesn't exist can no longer get in, except from a device that is still signed in.

## Looking after it

- **Backups:** the server makes one every day and keeps them itself. Copy the newest to your Mac every week or so:

  ```bash
  bash scripts/fetch-backup.sh
  ```

- **Restoring, or a forgotten password:** sign in to the server with `ssh ubuntu@SERVER-IP`, then `cd sitecord` and follow the [README](README.md#backups).
- **Something wrong?** On the server, in the `sitecord` folder: `docker compose ps` shows what is running, and `docker compose logs --tail 50 app` shows why it isn't.

---
title: "War-Forge — Server Setup Guide"
subtitle: "Hetzner Cloud · Domain · Installer · E-mail · Apps"
---

This guide takes you from nothing to a running War-Forge server that your group can reach at an address like `https://campaign.example.com`. Plan about one hour, most of it waiting for DNS.

Every command in grey boxes is typed on your computer (marked **PC**) or on the server after logging in with SSH (marked **Server**). Replace `campaign.example.com` with your own domain and `SERVER-IP` with the IP address of your server.

# 1. What you need

- A **Hetzner account** (hetzner.com). Payment by card or PayPal.
- A **domain** you control, for example from your registrar (IONOS, Strato, Namecheap, Cloudflare …). A subdomain such as `campaign.example.com` is enough.
- About **€6 per month** for the smallest suitable server. *Checked on 7 December 2026:* the CX23 (2 vCPU, 4 GB RAM, 40 GB disk) is listed at €5.99/month including one IPv4 address, excluding VAT. Hetzner raised prices twice in 2026 and the CX line is sometimes sold out, so check the price in the Hetzner Console before you order.
- An **e-mail account for sending** (for password resets) — see section 5. Optional, but recommended.

# 2. Create the server

**2.1 Create an SSH key (once, on Windows).** Open *PowerShell* and run:

```text
PC>  ssh-keygen -t ed25519 -C "warforge"
```

Press Enter three times (default file, no passphrase — or choose one). Show the public key and copy the whole line:

```text
PC>  type $env:USERPROFILE\.ssh\id_ed25519.pub
```

**2.2 Order the server** in the Hetzner Console (`console.hetzner.com`):

1. *Create project* → name it `War-Forge` → open it → **Add server**.
2. **Location:** Nuremberg, Falkenstein or Helsinki.
3. **Image:** Ubuntu **24.04** or **26.04** (LTS).
4. **Type:** *Shared vCPU · x86 (Intel/AMD)* → **CX23**. If it is sold out, try another location or take **CPX22** (more expensive). Do **not** choose an *Arm64* (CAX) server — the War-Forge package is built for x86.
5. **Networking:** keep *Public IPv4* and *Public IPv6* switched on.
6. **SSH keys:** *Add SSH key* → paste the line from 2.1.
7. **Firewalls (optional):** a Hetzner firewall allowing inbound TCP **22, 80, 443** is fine. The installer also sets up the server's own firewall (UFW) with exactly these ports.
8. Give it a name (`warforge`) → **Create & Buy now**.

After a minute the server shows its **IPv4** and **IPv6** addresses. Note them.

**2.3 First login and system updates:**

```text
PC>      ssh root@SERVER-IP
Server>  apt update && apt upgrade -y
Server>  reboot
```

Answer `yes` to the fingerprint question on the first login. After the reboot wait 30 seconds and log in again with the same `ssh` command.

# 3. Point your domain to the server

At your domain provider, open the **DNS settings** of your domain and add:

| Type | Name (host) | Value | TTL |
|------|-------------|-------|-----|
| A    | `campaign`  | the server's IPv4 address | 300 or default |
| AAAA | `campaign`  | the server's IPv6 address (ends in `::1`) | 300 or default |

(`campaign` becomes `campaign.example.com`. To use the main domain itself, the name is `@`.)

Check it — the answer must show your server's IP. This can take from a few minutes up to a few hours:

```text
PC>  nslookup campaign.example.com
```

You can run the installer before DNS is ready; HTTPS starts working by itself as soon as the domain points to the server.

# 4. Install War-Forge

Log in (`ssh root@SERVER-IP`) and run:

```text
Server>  URL=https://github.com/The-Coding-Facility/CamaingAPP/releases/latest/download
Server>  curl -LO $URL/warforge-server-linux-x64.tar.gz
Server>  tar xzf warforge-server-linux-x64.tar.gz
Server>  sudo ./warforge-server/install.sh
```

The installer asks:

| Question | Example answer |
|----------|----------------|
| Domain for War-Forge | `campaign.example.com` |
| Admin display name | `Game Master` |
| Admin e-mail | `you@example.com` |
| Admin password | at least 8 characters |
| Set up e-mail (SMTP) now? | `N` — do it later with section 5 |

It then installs everything into `/opt/warforge`, stores data in `/var/lib/warforge`, writes the configuration to `/etc/warforge/config.yaml`, starts two services (`warforge` = the game server, `warforge-caddy` = HTTPS) and a daily backup timer, and opens ports 22, 80 and 443 in the firewall.

When it says **"War-Forge … is installed"**, open `https://campaign.example.com` in your browser and log in with the admin account.

> **SSH on another port?** If you moved SSH away from port 22, allow that port before running the installer: `sudo ufw allow 2222/tcp` (with your port number).

**Unattended install** (same result, no questions):

```text
Server>  sudo WF_DOMAIN=campaign.example.com WF_ADMIN_NAME="Game Master" \
           WF_ADMIN_EMAIL=you@example.com WF_ADMIN_PASSWORD='your password' \
           ./warforge-server/install.sh --non-interactive
```

Running the installer again is safe: configuration, data and your edited game files are kept.

# 5. E-mail for password resets

War-Forge sends one kind of e-mail: the link to reset a forgotten password. For that it needs an **SMTP account** — the "outgoing mail server" login that mail programs use. Without it everything else works; you then reset passwords on the server (section 10).

**Important for Hetzner:** new cloud servers cannot send on ports **25** and **465** (anti-spam block). Use port **587** (STARTTLS), which is open.

**Option A — a mailbox at your domain provider.** Most registrars include mailboxes. Create one such as `noreply@example.com` and look up its *SMTP / outgoing server* in the provider's help pages (host name, port 587, user = the full address, the mailbox password).

**Option B — a sending service** (free tiers, checked 7 December 2026 — re-check before you sign up):

| Service | Free tier |
|---------|-----------|
| Brevo   | 300 e-mails per day |
| Mailjet | 6,000 e-mails per month |
| Resend  | 3,000 e-mails per month (100 per day) |

A password-reset mail now and then fits easily into any of them. These services ask you to **verify your domain**: they show a few DNS records (an **SPF** TXT record, one or more **DKIM** records, often a **DMARC** TXT record). Add exactly those records in your domain's DNS settings, wait until the service shows them as verified, then create an SMTP key/password in the service's dashboard. Without SPF/DKIM, mails often land in spam.

**Enter the settings on the server:**

```text
Server>  sudo warforge configure-mail
```

It asks for host, port (`587`), user name, password and sender (for example `War-Forge <noreply@example.com>`), restarts the server and offers to **send a test mail**. If the test mail does not arrive, check the spam folder, then the values, then `sudo warforge logs`.

# 6. Editing game values

All values of the game mode *Crowns and Blades* are plain text files on the server:

```text
/opt/warforge/modes/crowns-and-blades/
   buildings.yaml   terrain.yaml    units.yaml     resources.yaml
   factions.yaml    research.yaml   rules.yaml     weather.yaml   …
```

Values marked `# TEMPORARY` are first guesses that are meant to be tuned. Edit a file, for example:

```text
Server>  sudo nano /opt/warforge/modes/crowns-and-blades/buildings.yaml
Server>  sudo warforge validate-modes
```

(`nano`: save with Ctrl+O, Enter; quit with Ctrl+X.) The server reloads the files about a second after you save. If a file has an error, the server **keeps using the last good version** and `validate-modes` shows the file and line, e.g. `crowns-and-blades/terrain.yaml:42`.

- **New campaigns** use the new values. **Running campaigns** keep the values they were started with, so nobody's game changes in the middle of a war.
- The shipped originals are in `/opt/warforge/modes-default/` — copy a file back from there if you want to start over. Updates never overwrite your edited files.
- In the Windows app, Test mode reads its own editable copy from `Documents\War-Forge\modes`.

# 7. Updates and backups

**Update to a new version** (download the new package, then):

```text
Server>  URL=https://github.com/The-Coding-Facility/CamaingAPP/releases/latest/download
Server>  curl -LO $URL/warforge-server-linux-x64.tar.gz
Server>  sudo warforge update warforge-server-linux-x64.tar.gz
```

The update makes a backup first, keeps configuration, data and game files, and rolls back automatically if the new version does not start.

**Backups** run every day at 03:30 into `/var/lib/warforge/backups/` (the newest 14 are kept). By hand:

```text
Server>  sudo warforge backup
Server>  sudo warforge restore /var/lib/warforge/backups/warforge-20261207-033000.db
```

Keep a copy away from the server from time to time:

```text
PC>  scp "root@SERVER-IP:/var/lib/warforge/backups/*.db" .
```

Hetzner also offers paid automatic server backups and snapshots in the Console. Ubuntu installs security updates automatically; run `apt update && apt upgrade -y` and `reboot` now and then for the rest.

# 8. Installing the apps

All downloads are on the **Releases** page: `github.com/The-Coding-Facility/CamaingAPP/releases`.

**Browser (any device):** open `https://campaign.example.com`. On a phone, *Add to Home screen* gives it its own icon.

**Android:** download `War-Forge-<version>.apk` on the phone and open it. Android asks to allow installs from this source (your browser or file manager) — allow it once, then install. Start War-Forge → *Connect to a server* → enter `campaign.example.com`.

**Windows:** download `War-Forge-Setup-<version>.exe` and run it. The installer is not code-signed, so Windows SmartScreen may warn: click **More info → Run anyway**. Start War-Forge → *Connect to a server* → enter your domain.

**Test mode:** on the start screen, *Test mode (offline)* runs a campaign only on this device — good for trying rules or passing one phone around the table. Nothing is sent to the server.

# 9. Optional: signed Android builds (GitHub secrets)

Without a signing key, GitHub builds a *debug* APK. It works, but each new version may need the old app to be uninstalled first (Test-mode campaigns on that phone are lost; server campaigns are not). With your own key, updates install over the old version.

Create a key once in PowerShell (needs a Java JDK, e.g. *Eclipse Temurin*). Keep the file and the passwords safe — with a lost key, every phone has to reinstall the app:

```text
PC>  keytool -genkeypair -v -keystore warforge-release.jks -alias warforge `
       -keyalg RSA -keysize 4096 -validity 10000
PC>  $bytes = [IO.File]::ReadAllBytes("$PWD\warforge-release.jks")
PC>  [Convert]::ToBase64String($bytes) | Set-Content keystore-base64.txt
```

In GitHub: repository **Settings → Secrets and variables → Actions → New repository secret**, add four secrets:

| Secret | Value |
|--------|-------|
| `ANDROID_KEYSTORE_BASE64` | the content of `keystore-base64.txt` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password you chose |
| `ANDROID_KEY_ALIAS` | `warforge` |
| `ANDROID_KEY_PASSWORD` | the key password (often the same) |

Never commit the `.jks` file or the passwords to the repository. The next release builds a signed APK automatically.

# 10. Troubleshooting

```text
Server>  sudo warforge status       # services running? health check OK?
Server>  sudo warforge logs         # live logs, Ctrl+C to stop
Server>  sudo warforge version
```

| Problem | What to do |
|---------|------------|
| Page does not open | `nslookup` your domain (section 3); `sudo warforge status`; is a Hetzner firewall blocking 80/443? |
| Browser warns about the certificate | DNS does not point to the server yet. Wait; Caddy retries by itself. Details in `sudo warforge logs`. |
| Installer: "Port 80 is already in use" | Another web server runs. Stop it, e.g. `sudo systemctl disable --now nginx apache2`, then run the installer again. |
| App: "not a War-Forge server" / "cannot be reached" | Enter only the domain (`campaign.example.com`), no path. Test the address in the phone's browser first. |
| No reset e-mails | `sudo warforge configure-mail` and send a test mail; use port 587; check spam; add SPF/DKIM records. |
| Forgot the admin password | `sudo warforge reset-password you@example.com` |
| A game file has an error | `sudo warforge validate-modes` shows file and line; the server keeps the last good version meanwhile. |
| Something broke after an update | Restore the backup made just before it: `sudo warforge restore …` (section 7). |

All commands: `warforge --help`.

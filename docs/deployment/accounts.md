# Accounts and signing in

Sign in at `/login` with a username and password; sign out from Settings. There is no sign-up page and no OAuth: accounts are created and changed only with the command-line tool below, on the server.

Signing in is required for every page and action. Only the login page and its assets, the health check (`/api/health`) and what installing the app needs (service worker, manifest, icons, offline page) are reachable without it. Repeated failed logins are slowed and then refused (below). The app is still deployed on the tailnet only ([tailnet-https.md](tailnet-https.md)).

A session lasts 30 days from the last page opened with it, so a device in regular use stays signed in.

## Managing accounts

Run the tool in a one-off `worker` container (it needs the full source and `DATABASE_URL`). Each password is asked for interactively and not echoed; it is never passed as an argument.

```bash
docker compose run --rm worker npx tsx cli/account.ts user:create <username>
docker compose run --rm worker npx tsx cli/account.ts user:set-password <username>
docker compose run --rm worker npx tsx cli/account.ts user:disable <username>
docker compose run --rm worker npx tsx cli/account.ts user:enable <username>
```

In local development, load `.env` explicitly: `npx tsx --env-file=.env cli/account.ts user:create <username>`.

- The **first** `user:create` puts the username and password on the existing user, so everything already in the dashboard belongs to that account. Later ones create new, empty accounts.
- Usernames are matched exactly, including case.
- A disabled account can't sign in. The login page answers a disabled account, a wrong password and an unknown username with the same message.
- `user:set-password`, `user:disable` and `user:enable` sign that account out everywhere: every session it already has is refused at its next request, and goes to the login page. Other accounts are unaffected.
- Signing out from Settings only clears the cookie on that device. If a device or cookie is lost, change the password.
- Signing out and revoking don't remove a device's push registration, so it keeps receiving Reminders (a count only) until it is turned off in Settings.
- If the database can't be reached, signed-in requests are refused and land on the login page; the same session works again once it is back.

## Limits on login attempts

Failed logins are counted two ways:

| Counted by | Limit | What happens |
| --- | --- | --- |
| Address (the `CF-Connecting-IP` header) | 5 failures within 15 minutes | That address must wait before its next attempt: 1 second, doubling with each further failure, at most 5 minutes |
| Username | 20 failures within an hour, from anywhere | That username can't sign in for 15 minutes. A further failure within the hour starts another 15 minutes |

- **A refused attempt looks like a wrong password**: the login page says "Incorrect username or password." even if the password is right. If you are sure of it, stop and wait up to 15 minutes. Attempts made while waiting aren't counted, so they don't extend the wait.
- Only new logins are affected. Devices already signed in stay signed in.
- A successful login clears that username's earlier failures from that address.
- Unknown usernames are counted exactly like real ones, so the limits don't reveal which accounts exist.
- Someone who knows your username can keep it locked by continuing to guess.
- **Requests without a `CF-Connecting-IP` header share one count.** `tailscale serve` doesn't add the header, so on the tailnet every device counts as the same address. The header is only trustworthy when the sole way to the app is through Cloudflare: anyone who can reach it directly can send any value and get around the per-address limit (not the per-username one).
- No more than 4 passwords are checked at once; further attempts wait their turn.
- The counts are kept in the database, so restarting the app doesn't reset them, and the worker deletes old ones hourly. If the database can't be reached, nobody can sign in.

To lift every wait at once (for example after locking yourself out), empty the table on the database server:

```bash
docker exec -i <postgres-container> sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "DELETE FROM \"LoginFailure\";"'
```

## Log out everywhere

This signs out every account at once; to sign out one account, change its password instead.

A session is a cookie encrypted with `AUTH_SECRET`; nothing about it is stored on the server. Changing the secret makes every existing cookie unreadable, which signs out every browser and installed app, for all accounts.

1. Generate a new value: `openssl rand -base64 32` (or `npx auth secret`).
2. Replace `AUTH_SECRET` in the server's `.env`. Replace it; don't keep the old one anywhere (such as `AUTH_SECRET_1`), because Auth.js would still accept it.
3. Recreate the app container: `docker compose up -d app`.

Passwords are unaffected: sign in again with the same one. The app log may show `JWTSessionError: no matching decryption secret` for a browser that still holds an old cookie; that is the old session being rejected.

## Upgrading from Microsoft sign-in

Microsoft sign-in is gone. After deploying:

1. Create your account with `user:create` (above). The dashboard can't be used until you do.
2. A browser that was signed in with Microsoft is no longer signed in. Until you sign in again or clear its cookies, the app log shows `JWTSessionError` for its old cookie.
3. A Microsoft account that was already connected keeps mail syncing with its stored token, which is why `AUTH_MICROSOFT_ENTRA_ID_ID` and `AUTH_MICROSOFT_ENTRA_ID_SECRET` are still needed. It **cannot be connected or reconnected**: if Microsoft rejects the token, mail sync stays paused.
4. The Entra redirect URI (`.../api/auth/callback/microsoft-entra-id`) is no longer used and can be removed from the app registration.

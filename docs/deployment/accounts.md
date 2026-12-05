# Accounts and signing in

Sign in at `/login` with a username and password; sign out from Settings. There is no sign-up page and no OAuth: accounts are created and changed only with the command-line tool below, on the server.

Signing in is not yet required to use the dashboard, so the network boundary ([tailnet-https.md](tailnet-https.md)) is still the access control. Do not expose the app more widely because it has a login page.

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
- `user:set-password`, `user:disable` and `user:enable` change the account's `sessionVersion`, and a session records the version it was signed in under. Sessions are **not yet checked** against it, so a browser that is already signed in stays signed in, whatever the tool prints. To cut it off now, log out everywhere.

## Log out everywhere

A session is a cookie encrypted with `AUTH_SECRET`; nothing about it is stored on the server. Changing the secret makes every existing cookie unreadable, which signs out every browser and installed app, for all accounts.

1. Generate a new value: `openssl rand -base64 32` (or `npx auth secret`).
2. Replace `AUTH_SECRET` in the server's `.env`. Replace it; don't keep the old one anywhere (such as `AUTH_SECRET_1`), because Auth.js would still accept it.
3. Recreate the app container: `docker compose up -d app`.

Passwords are unaffected: sign in again with the same one. The app log may show `JWTSessionError: no matching decryption secret` for a browser that still holds an old cookie; that is the old session being rejected.

## Upgrading from Microsoft sign-in

Microsoft sign-in is gone. After deploying:

1. Create your account with `user:create` (above). Nobody can sign in until you do.
2. A browser that was signed in with Microsoft is no longer signed in. Until you sign in again or clear its cookies, the app log shows `JWTSessionError` for its old cookie.
3. A Microsoft account that was already connected keeps mail syncing with its stored token, which is why `AUTH_MICROSOFT_ENTRA_ID_ID` and `AUTH_MICROSOFT_ENTRA_ID_SECRET` are still needed. It **cannot be connected or reconnected**: if Microsoft rejects the token, mail sync stays paused.
4. The Entra redirect URI (`.../api/auth/callback/microsoft-entra-id`) is no longer used and can be removed from the app registration.

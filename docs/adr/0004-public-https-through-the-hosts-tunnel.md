# The app is served on a public HTTPS address through the host's Cloudflare tunnel

**Supersedes** [ADR-0003](0003-tailnet-only-https-pwa.md).

StudyDesk is deployed on a VM that runs one Cloudflare tunnel for all its apps. The stack publishes no ports: only the app container joins the shared, external `web` network, and the tunnel reaches it there as `http://studydesk:3000` under a public hostname. HTTPS, which installing the app, service workers and Web Push need, comes from Cloudflare. This replaces the tailnet-only exposure through `tailscale serve`.

We chose it because it is how the host serves every app, and it removes the need for a Tailscale client on each device. ADR-0003 rejected public exposure because the app had no login; it now requires a username and password for everything, limits repeated attempts, and stores no third-party tokens or mail.

Consequences:

- **Anyone on the internet can reach the login page.** The login, its attempt limits and keeping the app's dependencies patched are the access control; there is no network boundary behind them.
- **The app trusts `CF-Connecting-IP`** to count login attempts per address. That is sound only while the tunnel is the sole way in. Another container on `web` can call the app directly and send any value, so only the tunnel and apps you trust belong on that network. The per-username limit holds either way.
- Cloudflare terminates TLS, so it can see the traffic, passwords included.
- Devices need no VPN. Pushes still arrive through the push services, as before.
- The database is part of the stack, on an internal network with no route in or out. The worker, which must reach the push services, gets its way out through a network of its own, not `web`.

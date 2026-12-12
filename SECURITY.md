# Security

Angkringan Dash is a static browser game. There is no server, no account and no sign-in; the only things
it stores are its settings, records and the run in progress, in the player's browser.

## Reporting a vulnerability

Please report it privately, through GitHub:
[**Report a vulnerability**](https://github.com/farulivan/angkringan-dash/security/advisories/new)
(under the repository's **Security** tab). Please don't open a public issue for it.

Say what you found, where, and how to reproduce it. I aim to reply within 7 days.

## What happens next

I'll confirm the report and keep you posted while I work on a fix. The fix goes live with its merge to
`main`. Then I publish a security advisory on GitHub that credits you, unless you'd rather not be named.
Please keep the details private until the fix is live.

## What gets fixed

The live game, built from `main` at https://angkringan.farulivan.com: its code, and the headers and
settings it's served with. Cloudflare's own platform is out of scope, and so are load tests and automated
scans against the live site.

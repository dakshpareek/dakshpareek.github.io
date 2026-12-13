---
title: "What We Learned From a Week of Automated Attacks on Our Backend"
date: 2026-12-13
tags: ["security", "waf", "rate-limiting", "ai-agents", "incident", "postgresql"]
draft: false
description: "For a week an automated attacker tested every part of our backend and adapted to each fix within minutes. What it found, what we changed, what held, and what to check now that attackers use AI agents."
summary: "An attacker that changed IP on every request, guessed secrets from our public pages and tested our fixes within minutes. The weak points it found, the fixes we shipped and a checklist for your own system."
---

<!--
Before publishing:
- Confirm the first wave on 7 Dec was not a pentest someone hired.
- Confirm voucher uploads are off in prod (VOUCHER_CUSTOMIZATION_ENABLED) and the extra admin password is on. The post says both.
-->

We are a small team running an online gifting platform. One backend, one admin app (a headless CMS) and a website in front of them.

For one week in December an automated attacker went through every part of our system. API, admin app, uploads, input fields, secrets. Every time we shipped a fix, it tested the fix within minutes and tried something else.

Nobody got customer data and nobody got into the admin app. But it found weak points we didn't know we had. This post is what it tried, what we changed, what held, and what I think every team should check now that attackers run AI agents.

## How the week went

1. **Day 1, midday.** A scanner started sending requests through rotating proxies. API routes, admin routes, upload endpoints, input fields, all at once.
2. **Day 1, evening.** We shipped the first fixes. Within 30 minutes it switched from `curl` to a Chrome user agent. Within a few hours it moved from foreign IPs to German home IPs.
3. **Next two nights.** Password guessing on the admin login, about 2,000 forged admin login tokens, and guessing our secrets with word lists built from our own public pages.
4. **Day 2.** Our own login rate limit locked our staff out of the admin app. We changed the rule within hours, and the same day we added an authenticator code to the admin login.
5. **Day 3, 05:32.** The server stopped responding. Everyone thought it was the attacker. It wasn't. It was one of our own queries.
6. **After that.** The attacker went quiet, and we kept closing the gaps it had shown us.

## What it tried and what we changed

### Admin login

It guessed passwords from hundreds of IPs, mostly one or two tries per IP.

**Fix:** every admin login now needs a code from an authenticator app. After that a guessed password is useless on its own, no matter which IP the guess comes from.

### The admin app answered on every hostname

Our server config had a catch-all server block, which is a very common default. So the admin app and its API answered not only on the admin host but also on the public API host and on our AI connector host. The attacker used the public API host for password guessing and probing.

**Fix:** a list of allowed hostnames at the firewall, logins only on the admin host, any write without a login blocked, and an extra password in front of the admin app.

**Lesson:** each app should answer only on its own hostname.

### Unused entry points

The admin app also had GraphQL switched on. Nothing of ours used it, but GraphQL can log in too, so it was a second door with the same data behind it. The attacker tried it with path tricks.

**Fix:** GraphQL switched off, and a login required on every remaining API route.

**Lesson:** switch off every entry point you don't use.

### Firewall rules compared the raw path

Our first firewall rules matched the path as it arrived. The attacker sent the same path written in different ways:

```
/api/payment%2Dprocess      %2D is "-"
/api/./graphql
//api/graphql
/api/%2563omplete           double encoded
```

All of these reach the same route on the server, but none of them match `/api/payment-process` as plain text.

**Fix:** decode and normalize the path before comparing. In AWS WAF that is the text transformations on the match:

```json
"TextTransformations": [
  { "Priority": 0, "Type": "URL_DECODE" },
  { "Priority": 1, "Type": "NORMALIZE_PATH" },
  { "Priority": 2, "Type": "LOWERCASE" }
]
```

**Lesson:** normalize first, compare second.

### Rate limits per IP

Our app limits sensitive routes per IP, e.g. 5 voucher checks per minute. That held for the attacker's first two cloud servers. Then it moved to a pool of about 130 home IPs, each sending only a few requests. Later it used a new IP for every single request.

```
cloud servers (2 IPs)          → blocked by IP
+ rotating proxy pool (~130)   → each IP stays under the limit
+ Chrome user agent            → past the curl rule
+ German home IPs              → past the country rule
```

**Fix:** we stopped treating the IP as the identity. Limits now count actions (for example failed code checks) and alerts watch those counts.

**Lesson:** in the agentic era an IP address tells you very little about who is sending a request.

### Our own rate limit locked us out

To slow down password guessing, we added a firewall rule that allowed only 60 login attempts every 5 minutes, counted for everyone together. The attacker used up those 60 by itself, so every staff login got a 403 too. A colleague messaged "Is the CMS down?" and for a moment it basically was.

**Fix:** we removed the shared limit, kept the per-IP limit, and blocked logins on every host except the admin host so the attacker's requests didn't count anymore.

**Lesson:** for every protection, ask whether an attacker can trigger it on purpose to lock you out.

### User agent and country rules

Both worked for a few hours. The attacker switched to Chrome and then to German IPs. While writing a user agent rule we also nearly blocked `node`, which turned out to be our own website server calling the backend. That would have broken every checkout.

**Lesson:** cheap filters slow an attacker down. They don't stop one. And check who else sends what you are about to block.

### Bot check

We had a firewall challenge that checks whether the client is a real browser. The attacker used a real, automated browser and passed it. A stronger check is planned.

**Lesson:** "is this a browser?" is not the right question anymore.

### A number without a maximum

The cart accepted any quantity. One request with quantity `1000000` created one million database rows in 84 seconds, because the next step writes one row per unit. Other requests sent `2147483648`, `1e308` and `1.5`.

**Fix:** quantity must be a whole number from 0 to 10.

**Lesson:** every number that comes from a client needs a maximum.

### Bad input and noisy errors

It sent NUL bytes (`\u0000`), huge numbers and SQL injection strings like `' OR 1=1--` and `' AND SLEEP(4)--`. The SQL injection didn't work, because our queries pass values as parameters and never paste them into SQL. But each bad value made Postgres throw, we answered with a 500, and every 500 sent an alert to Slack. The noise was the actual problem.

**Fix:**
- requests with a NUL character get a 400
- IDs are checked to be UUIDs before they reach the database
- Postgres errors caused by bad input (`22P02`, `22021`, `22003`) become a 400 without an alert, and every other database error stays a 500

### Error messages that said too much

Our voucher check answered differently for a code that doesn't exist and for a code that exists but can't be used yet. The attacker checked the same codes again and again.

**Fix:** both cases now get the same "invalid" answer.

**Lesson:** an error message should never tell a guesser that something exists.

### Uploads

Customers can add a photo or video to a voucher. The upload trusted the file type the client claimed, so the attacker uploaded a text file called `image.png` with the content `this is definitely not an image`. We added a check on the first bytes of the file. Within minutes it uploaded a real PNG header followed by `ZZZZ…`, which passed.

**Fix:** uploads now check that the file is real media, check the size and the order state, clean up after themselves, and the feature is off by default until we need it.

**Lesson:** expect every new check to be tested the same day. And if a feature is under attack and few people use it, switching it off for a while is a valid fix.

### Guessing secrets

Two kinds of guessing:
- About 2,000 forged admin login tokens, each signed with a different guess of the signing secret, plus one with `alg: none`.
- Guesses of our webhook secret from a word list built from our public pages: the company name, product words, even a tax number.

Both failed. The secrets are long and random, and the webhook check reads the secret only from a header (the attacker was sending it in the query string).

**Lesson:** attackers build guessing lists from your own website. A secret should be something no page can hint at.

### Trusting the Host header

The attacker sent fake hosts like `localhost`, `internal` and `169.254.169.254` (the cloud metadata address). We also found that one firewall rule skipped its checks when the Host header was our admin host. The client controls that header.

**Fix:** an allowlist of our real hostnames.

**Lesson:** never skip a check because of a header the client sets.

## What our own review found first

While the attack was going on, we asked a second AI agent to review our voucher redemption flow the way an attacker would. It found three problems the attacker hadn't reached:

- Two requests sent at the same moment could redeem one voucher item twice. A classic race condition. Fixed.
- The booking flow trusted some product IDs and limits that the client sent. It now takes them from server records.
- A voucher session kept working after the voucher was cancelled. The session now ends when the voucher is cancelled.

**Lesson:** test every "use once" action with parallel requests, and end sessions when the thing they unlock is cancelled.

## What held

Some defenses did exactly their job the whole week:

- **Encrypted session cookies.** Every forged cookie failed to decrypt.
- **Lookups scoped to the session.** The attacker requested other people's orders with made-up and real-looking IDs. Every request returned only its own data.
- **Random codes.** Our codes have about 3.6 × 10¹⁵ possible values. Hundreds of guesses found nothing.
- **Webhook signatures and parameterized SQL.** Fake payment webhooks and injection strings went nowhere.

## The outage that wasn't the attacker

On day 3 at 05:32 every service on our server stopped in the same second: the backend, the admin app, even the cloud monitoring agents. With an attacker around, everybody assumed it was them.

It was an editor saving a few large gift boxes. One query loaded the box with all its items, categories, websites and translations in a single join. Those lists don't depend on each other, so the join returned every combination:

```
546 items × 34 categories × 2 websites = 37,128 rows   (about 480 MB)
```

for one save. We split it into five small queries that run in parallel, about 600 rows in total. The same save now takes **64 ms instead of 10 seconds**, and memory doesn't move. While watching that fix in production we noticed that just opening the same box in the admin app doubled the admin app's memory, and fixed that the next day too.

**Lesson:** during an attack, check your own system first. Panic makes you look in the wrong place.

## What this means in a world with AI agents

### Attackers are agents now

This attacker was patient and cheap. It used a real browser, a new IP for every request, changed tactics within minutes of each fix, and built its guessing lists from our public pages. Rules that worked against scripts five years ago bought us hours, not days.

### Your AI endpoints are new doors

The attacker sent prompt injection attempts to our AI gift advisor and tried an encoded path trick on our MCP connector. Keep endpoints like these read-only, and decide who is allowed to call them. We followed the same rule when we connected our editors' AI assistant to the admin app: it can only create drafts, a person publishes.

### Defend with agents too, but keep them on a leash

I did most of the investigation with an AI coding agent. It read firewall logs, the database and our monitoring and found patterns in minutes that would have taken me hours. What made that safe:

- **Read-only access.** The agent could read logs, a read-only database replica and metrics. Every firewall change and every data change was done by a person.
- **Secrets it cannot read.** API keys go through a local proxy that adds the key to the request, so the agent never sees them. At one point I asked it to fetch a production token for me and it refused, because the only ways to get it would have printed the secret. That was the right call.
- **A second reviewer.** A second agent reviewed each plan before we built it. It caught alerts that would never have closed and the redemption race condition above.

### Speed decides

We shipped more than 30 security fixes in four days, and some of them were tested by the attacker within minutes of going live. Small, focused commits and a fast deploy mattered more than any single rule.

## What we're still working on

- a stronger check in front of high-risk actions
- admin access limited to known networks
- fewer background jobs running at the same time, and memory limits per service

## A checklist for your own system

**Accounts and admin**
- An authenticator code on every admin login, and no login limit shared by all users.
- The admin app on its own hostname, with unused APIs switched off.
- The admin framework kept up to date.

**Input and actions**
- A maximum on every number from a client, and paths normalized before you compare them.
- Parallel-request tests on every "use once" action.
- Sessions that end when the thing they unlock is cancelled.

**Secrets and uploads**
- Long random secrets that nothing on your public pages can hint at.
- Upload checks on the real content, and the option to switch a feature off while it is under attack.

**AI**
- Read-only AI endpoints, and read-only access for any agent that helps during an incident.

## Conclusion

- Per-IP rules, user agent rules and country rules slow down an AI-driven attacker, but they don't stop one. Limit what can be done, not who does it.
- Every fix gets tested within minutes, so ship small fixes fast and expect to iterate.
- Check whether your own protections can be used against you.
- When something breaks in the middle of an attack, look at your own system first.
- AI agents help a lot on defense, as long as they can read everything and change nothing.

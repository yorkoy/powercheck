# Report relay

The site's **Report or suggest** form lets anyone send a report without a GitHub account. This small relay receives the report and posts it as a public GitHub issue labelled `from-site`. It runs free on Cloudflare Workers.

**What it protects:**
- No account, name or email is ever asked for.
- Email addresses and phone numbers typed by mistake are removed automatically before posting.
- IP addresses are never stored or posted. They're used only for the optional rate limit.
- `@mentions` are neutralised, so a report can't ping GitHub users.
- A hidden "honeypot" field quietly drops most spam bots.
- **Flood protection:** at most 10 site reports per hour and 50 per day reach GitHub, for everyone together. The relay counts them by asking GitHub, so it stores nothing itself. Change the caps with the optional `MAX_PER_HOUR` and `MAX_PER_DAY` variables.

## Setting it up (about 15 minutes, once)

Use the project's pseudonymous identity for every account below.

1. **Create a GitHub token for the relay**
   GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.
   - Repository access: **only** the PowerCheck repository
   - Permissions: **Issues: Read and write** (nothing else)
   - Copy the token. You'll paste it in step 3.

2. **Optional: create the labels** in the repository (Issues → Labels): `from-site`, `type:error`, `type:data`, `type:source`, `type:confirm`, `type:translation`, `type:other`. If they don't exist, reports are still filed, just without labels.

3. **Create the Worker** with a free Cloudflare account, signed up with the project email.
   - Workers & Pages → Create → Create Worker → name it `powercheck-reports` → Deploy.
   - Edit code → replace everything with the contents of `report-relay.js` → Deploy.
   - Settings → Variables and Secrets → add:
     - `GITHUB_REPO` (text): `your-pseudonym/powercheck`
     - `ALLOWED_ORIGIN` (text): the site's address, e.g. `https://your-pseudonym.github.io`
     - `GITHUB_TOKEN` (**secret**): the token from step 1
   - Optional: add a rate limit (see the comment in `wrangler.toml`).

4. **Connect the site:** put the Worker's address (e.g. `https://powercheck-reports.your-name.workers.dev`) in `js/config.js` as `REPORT_ENDPOINT`, then publish.

5. **Test it:** send a report from the site and check that it appears as an issue.

If you prefer the command line: `cd worker`, edit `wrangler.toml`, then `npx wrangler deploy` and `npx wrangler secret put GITHUB_TOKEN`.

## Moderating

Reports are public as soon as they're posted. Maintainers should:
- Edit out anything personal that got through, or delete the issue if needed.
- Close reports that accuse named people, with a pointer to the site's guidance on official channels.
- Lock or delete spam. If spam becomes a problem, lower the caps, or add Cloudflare Turnstile to the form.
- Emergency stop: delete the `GITHUB_TOKEN` secret in Cloudflare. The form then stops posting until you add it back.

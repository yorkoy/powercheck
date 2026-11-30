# Changelog

Changes to the site, and especially to the **scoring method**, are listed here so every score can be traced to the method that produced it. The method version is shown on the site's "How it works" page and on every country page.

Versions follow `MAJOR.MINOR.PATCH`: a new **major** version changes scores substantially (new formula), a **minor** version adds sources or changes weights or thresholds, a **patch** fixes errors without changing the method.

## Unreleased

### Site (no change to the scoring method)
- Link previews: Open Graph and Twitter tags with a 1200×630 preview image (`docs/og-image.png`, source `docs/og-card.html`).
- Structured data (JSON-LD): Organization, WebSite and Dataset (licence CC BY-SA 4.0), without naming any person.
- Static summary in the page for search engines and AI assistants that don't run JavaScript (212 readable words instead of 33), canonical URL, translated page description, `llms.txt`.
- Automated SEO checks added to the tests.

### World map
- The home page opens with a world map coloured by risk level (hover for the score, click to open the country). Built from Natural Earth's public-domain map with `tools/build-map.mjs` (86 KB, Equal Earth projection). Disputed territories are shown neutrally; the list and search remain below.

### Data integrity
- Each CPI and RSF snapshot now records the official file's address, size and SHA-256 fingerprint, shown on the Verification page with instructions to check it. Re-importing the official files on 2026-11-30 produced identical scores.
- The data check refuses snapshots without a fingerprint.

## 1.1.0 (2026-11-30)

### Method
- **"Abuse of public power" now combines two sources:** the average of the World Bank's Control of Corruption and V-Dem's Political Corruption Index. Pages show whether the two sources agree.
- **The power tool uses real data per branch of government:** a position's power (0–10) × V-Dem's corruption index for its branch (executive, public sector, or overall).
- Combined scores are now shared under **CC BY-SA 4.0**, because they include V-Dem data.
- New position: **Student**.

### Site
- Smarter country search: names in English, French and Arabic whatever the site language, Arabic without hamza, common misspellings and abbreviations, with "Did you mean…" suggestions.
- Plain-language summary on each country page ("more corruption risk than X% of countries").
- Section shortcuts on country pages, and a compact menu on phones.
- Source names translated and kept from scrambling in Arabic.
- **Report a case safely** page pointing to verified, protected reporting channels.
- CPI and RSF scores for all countries, imported from the publishers' official files.

### Security
- Content-Security-Policy, no-referrer, anti-framing, sanity checks on live data.
- Report relay: hourly and daily caps, refuses when it can't count, removes personal details, mentions, cross-references, hidden direction characters and injected lines.
- GitHub Actions pinned to verified commits; branch protection; automated tests.

## 1.0.0 (2026-11-29)

- First public version. Country risk from three World Bank governance indicators (Control of Corruption, Rule of Law, Voice and Accountability), same formula for every country.
- Transparency International's CPI and RSF's World Press Freedom Index shown as published.
- All World Bank countries, English, French and Arabic, verification page, report form.

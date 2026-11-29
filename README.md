# PowerCheck

**How well is power checked?** An open-source, non-profit website that shows each country's corruption risk, who holds power over you, and how well that power is checked. It uses only trusted international data, and every number links to its source.

No ads. No tracking. No accounts. No database.

- **Every country:** all 217 countries and territories on the World Bank's list, loaded live.
- **Three languages:** English, French and Arabic (right-to-left), switchable on every page. More can be added.
- **Anyone can report:** a form on the site lets people report mistakes or suggest sources with no account and no technical knowledge. Reports become public GitHub issues (see [`worker/`](worker/README.md)).

## The idea

Think of a small town: the town hall, the police, the court, the hospital, the school, the land office. Now imagine two people in each of those places agree to abuse their power.

- On their own, they can harm **individuals**.
- With **allies** above or around them, they can harm **the whole town**.
- If they cross into **illegal activity**, the harm becomes violence, organized crime or unsafe buildings.
- If they can **hide** what they do, the harm lasts longer and grows unseen.

Corruption, in this project, is **abuse of entrusted public power for private gain**. How much damage it does depends on how much power a position holds and how well that power is checked by courts, the press and the people.

The site measures that at country level, and adds local details (official audits, power chains, complaint channels) where they exist.

## How the score works

The score is calculated live, in your browser, from the World Bank's Worldwide Governance Indicators (CC BY 4.0):

| Factor | World Bank indicator |
|---|---|
| Abuse of public power | Control of Corruption |
| Weak checks and justice | Rule of Law |
| Hidden power (low openness) | Voice and Accountability |

Each estimate (about −2.5 to +2.5) becomes a risk from 0 to 100: `risk = (2.5 − estimate) ÷ 5 × 100`. The overall risk is the average. Full details are on the site's "How it works" page and in [`js/score.js`](js/score.js).

Other trusted scores, such as Transparency International's CPI and RSF's World Press Freedom Index, are **shown exactly as published**. Their licenses don't allow modified versions, so they aren't part of the calculation.

## Rules that keep it fair

- The same formula for every country, with no manual adjustments.
- Missing data shows as "Unknown", never "Low".
- Complaint counts are never used: where people fear complaining, few complaints would look like little corruption.
- Local details never change the score.
- No scores or accusations against individuals or specific institutions, only quoted official findings.
- The system of government (king, president…) is context only. The score judges how power is checked, not the title.

## Run it locally

It's plain HTML, CSS and JavaScript, with no build step and nothing to install.

- **Windows:** `powershell -ExecutionPolicy Bypass -File tools/serve.ps1`, then open http://localhost:8080
- **Any system with Python:** `python -m http.server 8080`
- **Any system with Node:** `npx serve .`

Check the data files: `node tools/check-data.mjs` (the same checks run on the site's Verification page and on every pull request).

## Project layout

```
index.html            the site (single page)
css/style.css         styles
js/app.js             pages and rendering
js/score.js           the scoring formula (start here to understand the method)
js/data.js            loads repository data + live World Bank data
js/i18n.js            language switching
js/validate.js        data checks, shared by the site and the GitHub check
js/config.js          repository address and report relay address
locales/              interface text: en.json, fr.json, ar.json
worker/               the free relay that turns site reports into GitHub issues
data/index.json       list of all data files
data/sources.json     every source, its license, and whether it's used in the score
data/countries.json   extra details for some countries (system of government)
data/positions.json   positions and their power levels (placeholder, open for discussion)
data/snapshots/       yearly scores from sources without an API (CPI, RSF)
data/local/           local details per country (audit bodies, communes, power chains)
tools/                local server and the data-check script
```

## Contributing

You don't need to be a programmer. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Code: [MIT](LICENSE). Written documentation: CC BY 4.0. Each dataset keeps its publisher's license (see `data/sources.json`).

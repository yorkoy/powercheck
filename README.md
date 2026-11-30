# PowerCheck

**How well is power checked?** An open-source, non-profit website that shows each country's corruption risk, who holds power over you, and how well that power is checked. It uses only trusted international data, and every number links to its source.

No ads. No tracking. No accounts. No database.

**🌍 Live site: https://yorkoy.github.io/powercheck/**

[![PowerCheck: the Morocco page, showing a High corruption risk of 61 out of 100, a plain-language summary, and three factors with their sources](docs/screenshot.png)](https://yorkoy.github.io/powercheck/#/country/MAR)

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

The score is calculated live, in your browser, from two trusted sources whose licences allow combining them: the World Bank's [Worldwide Governance Indicators](https://www.worldbank.org/en/publication/worldwide-governance-indicators) (CC BY 4.0) and [V-Dem](https://v-dem.net/data/the-v-dem-dataset/)'s corruption indices (CC BY-SA 4.0, loaded through Our World in Data).

| Factor | Sources |
|---|---|
| Abuse of public power | World Bank: Control of Corruption **+** V-Dem: Political Corruption Index (averaged) |
| Weak checks and justice | World Bank: Rule of Law |
| Hidden power (low openness) | World Bank: Voice and Accountability |

- World Bank estimates (about −2.5 to +2.5) become a risk from 0 to 100: `risk = (2.5 − estimate) ÷ 5 × 100`.
- V-Dem indices (0 clean to 1 corrupt) become a risk with `risk = index × 100`.
- The overall risk is the average of the three factors. The site shows when the two sources disagree.
- The power tool multiplies each position's power (0–10) by V-Dem's corruption index for its branch of government (executive, public sector, or overall).

The current method is **version 1.1.0** (see [CHANGELOG.md](CHANGELOG.md)). Full details are on the site's "How it works" page and in [`js/score.js`](js/score.js), and the formula is covered by automated tests in [`tests/`](tests/).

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

Checks (they also run automatically on every pull request):

- `npm run check` (or `node tools/check-data.mjs`): validates the data files, the same checks as the site's Verification page.
- `npm test` (or `node tests/run.mjs`): tests the formula, the data checks, the search and the report relay. No Node? Open `tests/run.html` through the local server instead.

## Project layout

```
index.html            the site (single page)
css/style.css         styles
js/app.js             pages and rendering
js/score.js           the scoring formula (start here to understand the method)
js/data.js            loads repository data + live World Bank and V-Dem data
js/search.js          country search (all languages, typos, Arabic letter variants)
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
tools/                local server, data check, yearly CPI/RSF import
tests/                automated tests (run in Node or in a browser)
docs/                 screenshot used in this README
```

## Contributing

You don't need to be a programmer. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

- **Code:** [MIT](LICENSE).
- **Written documentation:** CC BY 4.0.
- **Combined scores:** they're built partly from V-Dem data, which is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), so the scores the site calculates are shared under **CC BY-SA 4.0** too. If you reuse them, credit PowerCheck, the World Bank and V-Dem, and share your version under the same licence.
- **Each dataset** keeps its publisher's licence (see `data/sources.json`). Transparency International's CPI and RSF's index are shown as published, with credit, and are not modified.

### Data credits

- World Bank, *Worldwide Governance Indicators* (CC BY 4.0).
- Coppedge et al. 2026. *V-Dem Country-Year Dataset v16*. Varieties of Democracy (V-Dem) Project. https://doi.org/10.23696/vdemds26 (CC BY-SA 4.0), via Our World in Data.
- Transparency International, *Corruption Perceptions Index 2025* (CC BY-ND 4.0), shown as published.
- Reporters Without Borders (RSF), *World Press Freedom Index 2026*, shown as published, credited "Reporters Without Borders / RSF.org".

- World map: [Natural Earth](https://www.naturalearthdata.com/) 1:110m countries (public domain), converted with `tools/build-map.mjs`. Borders don't imply any position.

To cite PowerCheck itself, see [CITATION.cff](CITATION.cff).

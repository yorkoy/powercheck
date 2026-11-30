# Contributing to PowerCheck

Thank you for helping. The site is only as good as its data, and anyone can help keep it accurate.

## No GitHub account? No problem

Use the **Report or suggest** page on the site. It needs no account and no technical knowledge, and your report lands in the same public issue list as everyone else's. Don't include your name or contact details.

## Ways to help

| You want to… | How |
|---|---|
| Improve a translation | Edit `locales/fr.json` or `locales/ar.json` (interface) or the `"fr"`/`"ar"` texts in `data/*.json`. When a native speaker has reviewed a whole language, set `"reviewed": true` in its `meta`. |
| Add a language | Copy `locales/en.json` to `locales/<code>.json`, translate the values (keep every `{placeholder}`), add it to `data/index.json` and to `LANGS` in `js/i18n.js`. |
| Report a wrong number or broken link | Open an issue with the **Report an error** form. Include a link to the source showing the correct information. |
| Suggest a new source | Open an issue with the **Propose a source** form. It checks the source rules for you. |
| Confirm an item | The site's **Verification** page lists items marked "To be confirmed". Check one against its official source and open an issue or pull request with what you found. |
| Add local details for your country | Copy `data/local/MAR.json` as a model, fill it in with sourced facts, and add the file to `data/index.json`. |
| Discuss the method | Use GitHub Discussions for weights, thresholds and position power levels. |

## Source rules

A source is accepted only if:

1. Its methodology is public.
2. It covers many countries with the same method.
3. It's updated regularly.
4. It's run by an independent organization, not a government or party measuring itself.
5. Its license allows reuse. Sources whose license forbids modification ("no derivatives") are shown exactly as published and never used in the score. The data check enforces this.

## Rules for every contribution

- **Every fact or number needs a link to its original source.** Use `https` links.
- **Mark what you haven't confirmed.** Set `"verified": false` until someone has checked the item against the official source. It then appears on the Verification page.
- **No accusations.** Never add a score, rating or claim about a specific person or institution. Local pages may only quote **official findings** (for example, a Court of Accounts report), with the year and a link to the report.
- **Declare conflicts of interest,** for example working for a government, political party, or the organization behind a source.
- **The formula is the same for every country.** Changes to `js/score.js`, the weights or thresholds need a public discussion first.

## Yearly update of CPI and RSF scores

Transparency International publishes the CPI each February, and RSF publishes its index each spring. Neither has a live data connection, so a maintainer imports the official files once a year:

1. Download the official files:
   - CPI: the results spreadsheet linked from `https://www.transparency.org/en/cpi/<year>` (e.g. `CPI2026_Results.xlsx`)
   - RSF: `https://rsf.org/sites/default/files/import_classement/<year>.csv`
2. Run the import (Windows PowerShell, nothing to install):
   ```
   powershell -ExecutionPolicy Bypass -File tools/import-snapshots.ps1 -CpiXlsx CPI2026_Results.xlsx -CpiYear 2026 -RsfCsv 2027.csv -RsfYear 2027
   ```
3. Add the new files to `data/index.json`, replacing last year's. The script records each official file's name, size and **SHA-256 fingerprint** in the snapshot (`checked.file`), and the data check refuses snapshots without one.
4. Spot-check a few countries against the publishers' own pages, run `node tools/check-data.mjs`, and open a pull request.

Anyone can check that a snapshot came from the official file: download the file from `checked.dataUrl` and compare its fingerprint with `checked.file.sha256` (Windows: `Get-FileHash FILE -Algorithm SHA256`; macOS/Linux: `shasum -a 256 FILE`). If the publisher later changes its file, the fingerprints won't match, which is worth reporting.

If a publisher uses a country code that differs from the World Bank's (as the CPI does for Kosovo), add it to `$aliases` in the import script.

## Before you open a pull request

Run the checks (needs Node.js 22 or newer):

```
npm run check
npm test
```

No Node.js? Start the local server and open `http://localhost:8080/tests/run.html` to run the tests in your browser.

Both run automatically on every pull request and must pass before merging. Data or method changes need at least one review. If you change the scoring method, update `METHOD_VERSION` in `js/score.js` and add an entry to `CHANGELOG.md`.

## Staying anonymous

You may contribute under a pseudonym. To keep your email private, turn on **Keep my email addresses private** in your GitHub email settings, and use your `@users.noreply.github.com` address in git.

## Code of conduct

Everyone taking part agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).

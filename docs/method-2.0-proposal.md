# Proposal: PowerCheck method 2.0

**Status:** draft for public discussion · **Current method:** 1.1.0 · **Date:** 2026-11-30

## Why

A reviewer of the awesome-civic-tech list [looked at PowerCheck's method](https://github.com/awelist/awesome-civic-tech/pull/69) and raised two fair concerns:

1. The overall score mixes **corruption** indicators with **broader governance** measures (Rule of Law, Voice and Accountability) at equal weights, and nothing shows that this composite measures *corruption risk* rather than governance in general.
2. It's unclear **how to read the transformed 0–100 scores**, and **uncertainty isn't shown** when sources are combined.

Credible sources and a transparent formula don't, on their own, establish that the result measures what it claims. This proposal tests the current method against independent data and changes it where the evidence says so.

## What the data says (analysis run on 2026-11-30)

173 countries with World Bank, V-Dem and CPI data. Rank correlation (Spearman) of each measure with two outside references:

| Measure | vs Transparency International CPI 2025 | vs firms asked for bribes (World Bank Enterprise Surveys, 166 countries) |
|---|---|---|
| Current overall score (1.1) | 0.926 | 0.614 |
| **Corruption only** (World Bank Control of Corruption + V-Dem, averaged) | **0.948** | **0.633** |
| World Bank Control of Corruption alone | 0.959 | — |
| V-Dem Political Corruption Index alone | 0.912 | — |
| Rule of Law alone | 0.923 | — |
| Voice and Accountability alone | **0.769** | — |

What this means:

- **Voice and Accountability tracks corruption much less closely** than the corruption measures do. Including it pulls the score towards "how democratic" rather than "how corrupt". A corruption-only score agrees better with both outside references.
- **45 of 173 countries would change level** if the headline used corruption measures only, so the choice matters.
- **Uncertainty is large.** When the range between the two sources is widened by the World Bank's 90% margin of error, it **crosses a level threshold for 116 of 173 countries**. In 44 countries the two sources differ by 18 points or more. Showing a single level without a range overstates how precise the result is.

Caveats, stated openly:

- The CPI and the World Bank indicator **share some underlying expert sources**, so their agreement is partly built in. It's a consistency check, not independent proof.
- The Enterprise Surveys measure **firms' bribery experience**, a narrower thing, and some surveys are old (2007–2025, median 2024). A moderate correlation (about 0.6) is expected and still informative.
- Correlation with other indices shows **agreement, not validity**. Independent expert review is still needed.

## Proposed changes

### 1. Headline score = corruption only
- **Corruption risk** = average of World Bank Control of Corruption (as risk) and V-Dem Political Corruption Index (as risk).
- **Rule of Law** ("How strong are the checks") and **Voice and Accountability** ("How open is power") stay on each page as **separate context indicators**, no longer mixed into the headline number.

### 2. Show uncertainty everywhere
- Each country gets a **likely range**, combining the World Bank's 90% margin of error with V-Dem's own uncertainty bounds.
- When the range crosses a threshold, the level says so: **"High (could be Moderate)"**.
- Rank is shown as a range too: "riskier than about 58–72% of countries".

### 3. Clearer meaning of the numbers
- Lead with the **comparison** ("riskier than X% of countries"), which is how the score is actually built, and keep the 0–100 number as secondary.
- Explain on every page that 0–100 is a **rescaled estimate** (50 = world average), not a probability or a percentage of corrupt officials.
- Label the index **experimental**, as the reviewer suggested, until independent validation exists.

### 4. Better V-Dem data
- Store V-Dem as a **small yearly snapshot** (like the CPI and RSF data), imported by a public script from Our World in Data, including **low/high bounds**.
- Add V-Dem's **judicial** and **legislative** corruption indices, so judges and members of parliament use their own data in the power tool (closes issue #8).

### 5. A public Validation page
- Publish the comparisons above, updated every year, plus a **sensitivity test**: how many countries change level under different reasonable weightings.
- Results are shown whether they're good or bad.

## Process

1. Publish this proposal as a **GitHub Discussion** for at least two weeks.
2. Ask two or three **independent researchers** to review it (outreach message 3).
3. Implement in a pull request with tests; method version **2.0.0**; changelog entry explaining every change.
4. Then, and only then, consider resubmitting to lists like awesome-civic-tech, pointing to how each concern was addressed.

## Open questions for discussion

- Should the four levels become **three** wider ones, given how often ranges cross thresholds?
- Should the headline weight the two corruption sources **equally**, or by their precision (narrower uncertainty counts more)?
- Is there a better **experience-based** reference than Enterprise Surveys with broad coverage (for example Afrobarometer, Arab Barometer, Global Corruption Barometer)?

# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Use GitHub's private reporting instead:
**Security** tab → **Report a vulnerability**.

Examples of what to report:
- a way to run code or inject content into the site (for example through data or translation files)
- a way to abuse the report relay (`worker/`) or make it reveal or post something it shouldn't
- anything that could identify visitors, reporters, contributors or maintainers
- a data source being spoofed or manipulated in a way the site doesn't catch

We'll acknowledge reports as soon as we can and credit you if you wish.

## How the project protects people

- **Visitors:** no accounts, cookies, analytics or tracking. The page may only load its own files and talk to the data sources and the report relay (Content-Security-Policy), and never sends the page address to other sites (no-referrer).
- **Reporters:** the report form asks for nothing personal. The relay removes email addresses and phone numbers, never stores IP addresses, and posts reports publicly so their handling is visible. Corruption cases are not collected; the site points to organisations able to protect people.
- **Data integrity:** every number links to its source; data files are checked automatically on every change; impossible values from live sources are ignored; scores use one public formula for every country.
- **Code:** no third-party scripts or libraries in the site; GitHub Actions pinned to exact commits with read-only permissions.

## Out of scope

The data published by third parties (World Bank, V-Dem, Transparency International, RSF): please report errors in those to the publisher, and tell us through the site's report form so we can follow up.

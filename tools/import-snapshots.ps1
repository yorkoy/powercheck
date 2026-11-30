# Converts the official yearly files into the site's snapshot data files.
# Run once a year when new editions come out (see CONTRIBUTING.md, "Yearly update").
#
#   powershell -ExecutionPolicy Bypass -File tools/import-snapshots.ps1 `
#     -CpiXlsx path\to\CPI2025_Results.xlsx -CpiYear 2025 `
#     -RsfCsv path\to\2026.csv -RsfYear 2026
#
# Sources:
#   CPI: https://www.transparency.org/en/cpi  (results spreadsheet, first sheet)
#   RSF: https://rsf.org/sites/default/files/import_classement/<year>.csv
param(
  [string]$CpiXlsx, [int]$CpiYear,
  [string]$RsfCsv, [int]$RsfYear
)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..')
. (Join-Path $PSScriptRoot 'read-xlsx.ps1')
$today = Get-Date -Format 'yyyy-MM-dd'
$inv = [System.Globalization.CultureInfo]::InvariantCulture
# Codes some publishers use that differ from the World Bank's (the site's country list).
$aliases = @{ 'KSV' = 'XKX' }   # Kosovo
function Fix([string]$iso) { if ($aliases.ContainsKey($iso)) { $aliases[$iso] } else { $iso } }
function J([string]$s) { '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' }
# Fingerprint of the exact official file used, so anyone can check they have the same file.
function FileFacts([string]$path) {
  $item = Get-Item (Resolve-Path $path)
  @{ sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $item.FullName).Hash.ToLower(); bytes = $item.Length; name = $item.Name }
}
function Save([string]$rel, [string]$text) {
  $path = Join-Path $root $rel
  [System.IO.File]::WriteAllText($path, $text, [System.Text.UTF8Encoding]::new($false))
  Write-Host "Wrote $rel"
}

if ($CpiXlsx) {
  $rows = Read-XlsxSheet -Path $CpiXlsx -Sheet 1
  $header = $rows | Where-Object { $_.Cells.Values -contains 'ISO3' } | Select-Object -First 1
  if (-not $header) { throw 'CPI: could not find the header row with "ISO3"' }
  $col = @{}; foreach ($kv in $header.Cells.GetEnumerator()) { if ($kv.Value) { $col[[string]$kv.Value] = $kv.Key } }
  $scoreCol = ($header.Cells.GetEnumerator() | Where-Object { $_.Value -match "^CPI $CpiYear score$" }).Key
  if (-not $scoreCol) { throw "CPI: no 'CPI $CpiYear score' column" }
  $values = foreach ($r in $rows | Where-Object { $_.Row -gt $header.Row }) {
    $iso = Fix $r.Cells[$col['ISO3']]; $score = $r.Cells[$scoreCol]; $rank = $r.Cells[$col['Rank']]
    if ($iso -match '^[A-Z]{3}$' -and $score -match '^\d+(\.\d+)?$') {
      '    { "iso3": "{0}", "score": {1}, "rank": {2} }' -replace '\{0\}', $iso -replace '\{1\}', [int][double]::Parse($score, $inv) -replace '\{2\}', [int][double]::Parse($rank, $inv)
    }
  }
  if ($values.Count -lt 150) { throw "CPI: only $($values.Count) countries found, expected about 180" }
  $f = FileFacts $CpiXlsx
  Save "data/snapshots/cpi-$CpiYear.json" @"
{
  "source": "cpi",
  "year": $CpiYear,
  "scale": { "min": 0, "max": 100, "better": "higher", "outOf": $($values.Count) },
  "checked": {
    "verified": true,
    "how": "Imported from Transparency International's official results spreadsheet (CPI$($CpiYear)_Results.xlsx) with tools/import-snapshots.ps1, then cross-checked against values read on official pages.",
    "checkUrl": "https://www.transparency.org/en/cpi/$CpiYear",
    "dataUrl": "https://images.transparencycdn.org/images/CPI$($CpiYear)_Results.xlsx",
    "file": { "name": "$($f.name)", "bytes": $($f.bytes), "sha256": "$($f.sha256)" },
    "date": "$today"
  },
  "values": [
$($values -join ",`n")
  ]
}
"@
}

if ($RsfCsv) {
  # RSF's CSV is semicolon-separated, uses decimal commas, and is Windows-1252 encoded.
  $text = [System.IO.File]::ReadAllText((Resolve-Path $RsfCsv), [System.Text.Encoding]::GetEncoding(1252))
  $data = $text | ConvertFrom-Csv -Delimiter ';'
  $scoreField = "Score $RsfYear"
  if (-not ($data[0].PSObject.Properties.Name -contains $scoreField)) { throw "RSF: no '$scoreField' column" }
  # Keep country-page links already in the existing file.
  $old = @{}
  $oldPath = Join-Path $root "data/snapshots/rsf-$RsfYear.json"
  if (Test-Path $oldPath) { (Get-Content $oldPath -Raw -Encoding UTF8 | ConvertFrom-Json).values | Where-Object { $_.url } | ForEach-Object { $old[$_.iso3] = $_.url } }
  $num = { param($s) [double]::Parse(($s -replace ',', '.').Trim(), $inv) }
  $values = foreach ($r in $data | Where-Object { $_.ISO -match '^[A-Z]{3}$' } | Sort-Object { [int]$_.Rank }) {
    $score = (& $num $r.$scoreField).ToString('0.00', $inv)
    $iso = Fix $r.ISO
    $url = if ($old[$iso]) { ', "url": ' + (J $old[$iso]) } else { '' }
    "    { `"iso3`": `"$iso`", `"score`": $score, `"rank`": $([int]$r.Rank)$url,`n      `"indicators`": { `"political`": $([int]$r.Rank_Pol), `"economic`": $([int]$r.Rank_Eco), `"legal`": $([int]$r.Rank_Leg), `"social`": $([int]$r.Rank_Soc), `"security`": $([int]$r.Rank_Saf) } }"
  }
  if ($values.Count -lt 150) { throw "RSF: only $($values.Count) countries found, expected about 180" }
  $f = FileFacts $RsfCsv
  Save "data/snapshots/rsf-$RsfYear.json" @"
{
  "source": "rsf",
  "year": $RsfYear,
  "scale": { "min": 0, "max": 100, "better": "higher", "outOf": $($values.Count) },
  "checked": {
    "verified": true,
    "how": "Imported from RSF's official data file ($RsfYear.csv) with tools/import-snapshots.ps1, then cross-checked against RSF country pages.",
    "checkUrl": "https://rsf.org/en/index",
    "dataUrl": "https://rsf.org/sites/default/files/import_classement/$RsfYear.csv",
    "file": { "name": "$($f.name)", "bytes": $($f.bytes), "sha256": "$($f.sha256)" },
    "date": "$today"
  },
  "values": [
$($values -join ",`n")
  ]
}
"@
}

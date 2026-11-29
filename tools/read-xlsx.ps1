# Reads one sheet of an .xlsx file into rows of cell text (no Excel needed).
# Usage: . tools/read-xlsx.ps1; $rows = Read-XlsxSheet -Path file.xlsx -Sheet 1
function Read-XlsxSheet {
  param([Parameter(Mandatory)][string]$Path, [int]$Sheet = 1)
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path $Path))
  try {
    $readEntry = {
      param($name)
      $e = $zip.GetEntry($name); if (-not $e) { return $null }
      $r = [System.IO.StreamReader]::new($e.Open(), [System.Text.Encoding]::UTF8)
      try { [xml]$r.ReadToEnd() } finally { $r.Close() }
    }
    $shared = @()
    $ss = & $readEntry 'xl/sharedStrings.xml'
    if ($ss) { $shared = @($ss.sst.si | ForEach-Object { if ($_.t -is [string]) { $_.t } elseif ($_.t) { $_.t.'#text' } else { ($_.r | ForEach-Object { if ($_.t -is [string]) { $_.t } else { $_.t.'#text' } }) -join '' } }) }
    $doc = & $readEntry "xl/worksheets/sheet$Sheet.xml"
    foreach ($row in $doc.worksheet.sheetData.row) {
      $cells = @{}
      foreach ($c in $row.c) {
        $col = ($c.r -replace '\d', '')
        $v = $c.v
        if ($c.t -eq 's') { $v = $shared[[int]$v] }
        elseif ($c.t -eq 'inlineStr') { $v = $c.is.t }
        $cells[$col] = $v
      }
      [pscustomobject]@{ Row = [int]$row.r; Cells = $cells }
    }
  } finally { $zip.Dispose() }
}

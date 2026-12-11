# Rapportsjablonen v1.2 R3 / A2: page of every Heading 1 in Microsoft Word, to compare with the PDF bookmarks (pagination
# parity between the .docx and the PDF converted from it).
#   powershell -File scripts/report-v12-pagination.ps1 <file.docx>
param([Parameter(Mandatory = $true)][string]$Path)
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open((Resolve-Path $Path).Path, $false, $true, $false)
  $doc.Repaginate()
  $rows = @()
  foreach ($paragraph in $doc.Paragraphs) {
    if ($paragraph.OutlineLevel -eq 1) { $rows += [pscustomobject]@{ heading = $paragraph.Range.Text.Trim(); page = $paragraph.Range.Information(3) } }
  }
  [pscustomobject]@{ pages = $doc.ComputeStatistics(2); compatibilityMode = $doc.CompatibilityMode; headings = $rows } | ConvertTo-Json -Depth 4
  $doc.Close(0)
} finally { $word.Quit() }

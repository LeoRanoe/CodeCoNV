# Rapportsjablonen v1.2 A1 / A16: opens every generated .docx in Microsoft Word and every .pdf in Adobe Acrobat (COM,
# read-only, no dialogs) and records whether it opened without error, the page count, and the Word content controls.
#   powershell -File scripts/report-v12-office-check.ps1 <folder>
param([Parameter(Mandatory = $true)][string]$Folder)
$ErrorActionPreference = "Stop"
$results = @()
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$wordVersion = $word.Version
try {
  foreach ($file in Get-ChildItem -Path $Folder -Filter *.docx) {
    $row = [ordered]@{ file = $file.Name; app = "Microsoft Word $wordVersion"; opened = $false; pages = 0; contentControls = @(); error = "" }
    try {
      $doc = $word.Documents.Open($file.FullName, $false, $true, $false)
      $row.opened = $true
      $row.pages = $doc.ComputeStatistics(2)
      foreach ($cc in $doc.ContentControls) { $row.contentControls += "$($cc.Title)|$($cc.Tag)" }
      $row.tocs = $doc.TablesOfContents.Count
      $doc.Close(0)
    } catch { $row.error = $_.Exception.Message }
    $results += [pscustomobject]$row
  }
} finally { $word.Quit() }
try {
  $acro = New-Object -ComObject AcroExch.PDDoc
  foreach ($file in Get-ChildItem -Path $Folder -Filter *.pdf) {
    $row = [ordered]@{ file = $file.Name; app = "Adobe Acrobat"; opened = $false; pages = 0; error = "" }
    try {
      $pd = New-Object -ComObject AcroExch.PDDoc
      if ($pd.Open($file.FullName)) { $row.opened = $true; $row.pages = $pd.GetNumPages(); $pd.Close() | Out-Null } else { $row.error = "Acrobat could not open the file" }
    } catch { $row.error = $_.Exception.Message }
    $results += [pscustomobject]$row
  }
} catch { $results += [pscustomobject]@{ file = "*"; app = "Adobe Acrobat"; opened = $false; error = "Acrobat COM not available: $($_.Exception.Message)" } }
$results | ConvertTo-Json -Depth 4 | Out-File -Encoding utf8 (Join-Path $Folder "office-check.json")
$results | Format-Table file, app, opened, pages, error -AutoSize | Out-String -Width 220

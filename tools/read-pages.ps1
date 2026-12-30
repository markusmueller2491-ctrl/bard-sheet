# Reads pages of a PDF with the PDF renderer and text recognition built into Windows 10 and 11.
# Writes one JSON file per page: the page size and every recognised line with the position of its words.
param([string]$Pdf, [int]$First, [int]$Last, [string]$Out, [int]$Width = 2600, [switch]$KeepImages)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$asAction = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Wait-Result($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
function Wait-Action($op) { $asAction.Invoke($null, @($op)).Wait() }

$file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Pdf)) ([Windows.Storage.StorageFile])
$doc = Wait-Result ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]::new('en-US'))
if (-not $ocr) { throw 'English text recognition is not installed. Add English under Settings > Time & language.' }
for ($n = $First; $n -le [Math]::Min($Last, $doc.PageCount); $n++) {
  $page = $doc.GetPage($n - 1)
  $opt = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime]::new()
  $opt.DestinationWidth = $Width
  $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  Wait-Action ($page.RenderToStreamAsync($stream, $opt))
  $dec = Wait-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp = Wait-Result ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Wait-Result ($ocr.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
  $lines = foreach ($l in $res.Lines) { , @(foreach ($w in $l.Words) { $r = $w.BoundingRect; , @([int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height, $w.Text) }) }
  $json = @{ page = $n; width = $bmp.PixelWidth; height = $bmp.PixelHeight; lines = @($lines) } | ConvertTo-Json -Depth 6 -Compress
  [IO.File]::WriteAllText((Join-Path $Out ("{0:d4}.json" -f $n)), $json, [Text.UTF8Encoding]::new($false))
  if ($KeepImages) {
    $s = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream.GetInputStreamAt(0))
    $f = [IO.File]::Create((Join-Path $Out ("{0:d4}.png" -f $n))); $s.CopyTo($f); $f.Close()
  }
  $bmp.Dispose(); $stream.Dispose(); $page.Dispose()
}

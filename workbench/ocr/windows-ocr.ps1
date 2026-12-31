# SPDX-License-Identifier: MIT
# Windows PowerShell 5.1; Input is a server-created temporary file.
$Path = $env:WORKBENCH_OCR_INPUT
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$ops = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1
}
$toTask = $ops | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$toAction = $ops | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-WinOperation($Operation, [Type]$Type) {
    $task = $toTask.MakeGenericMethod($Type).Invoke($null, @($Operation))
    return $task.GetAwaiter().GetResult()
}
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new('en-US'))
if (-not $engine) { throw 'Install the Windows English OCR language pack.' }
function Read-OrderPage($Stream) {
    $decoder = Wait-WinOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($Stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    if ($decoder.PixelWidth -gt 4096 -or $decoder.PixelHeight -gt 4096 -or
        [long]$decoder.PixelWidth * $decoder.PixelHeight -gt 12000000) { throw 'Image too large.' }
    $bitmap = Wait-WinOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    try {
        $result = Wait-WinOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        # WinRT may return one line per table cell. Regroup by vertical midpoint.
        $words = @(foreach ($line in $result.Lines) {
            foreach ($word in $line.Words) {
                $r = $word.BoundingRect
                [PSCustomObject]@{ X = $r.X; Y = $r.Y + $r.Height / 2; H = $r.Height; Text = $word.Text }
            }
        })
        if ($words.Count -gt 4000) { throw 'Page contains too much text.' }
        $row = [System.Collections.Generic.List[object]]::new()
        foreach ($word in ($words | Sort-Object Y)) {
            if ($row.Count -gt 0 -and $word.Y - $row[0].Y -gt [Math]::Max(6.0, $row[0].H * 0.65)) {
                [Console]::WriteLine((($row | Sort-Object X).Text -join ' '))
                $row.Clear()
            }
            $row.Add($word)
        }
        if ($row.Count -gt 0) { [Console]::WriteLine((($row | Sort-Object X).Text -join ' ')) }
    } finally { $bitmap.Dispose() }
}
$source = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream([IO.File]::OpenRead($Path))
if ([IO.Path]::GetExtension($Path) -eq '.pdf') {
    $null = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
    $doc = Wait-WinOperation ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($source)) ([Windows.Data.Pdf.PdfDocument])
    if ($doc.PageCount -lt 1 -or $doc.PageCount -gt 3) { throw 'PDF must have 1 to 3 pages.' }
    for ($i=0; $i -lt $doc.PageCount; $i++) {
        $page = $doc.GetPage($i)
        $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
        try {
            $options = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
            $scale = 1800.0 / [Math]::Max($page.Size.Width, $page.Size.Height)
            $options.DestinationWidth = [uint32]($page.Size.Width * $scale)
            $options.DestinationHeight = [uint32]($page.Size.Height * $scale)
            if (!$options.DestinationWidth -or !$options.DestinationHeight) { throw 'Invalid page dimensions.' }
            $op = $page.RenderToStreamAsync($stream, $options)
            $null = $toAction.Invoke($null,@($op)).GetAwaiter().GetResult()
            $stream.Seek(0)
            Read-OrderPage $stream
        } finally { $stream.Dispose(); $page.Dispose() }
    }
} else {
    $stream = $source
    try { Read-OrderPage $stream } finally { $stream.Dispose() }
}

# Windows icon at multiple pixel densities using the vector mark in web/index.html.
param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$sizes = 16,20,24,32,40,48,64,96,128,256
$writer = [IO.BinaryWriter]::new([IO.File]::Create($Path))
$tile = [Drawing.Drawing2D.GraphicsPath]::new()
$fill = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#988AFA'))
$ink = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#181624'),3)
try {
    $tile.AddArc(0,0,24,24,180,90)
    $tile.AddArc(16,0,24,24,270,90)
    $tile.AddArc(16,16,24,24,0,90)
    $tile.AddArc(0,16,24,24,90,90)
    $tile.CloseFigure()
    $xy = 10,27,10,13,18,13,10,27,30,27,30,13,22,13,30,27
    $points = [Drawing.PointF[]]::new($xy.Length/2)
    for ($i=0;$i -lt $points.Count;$i++) {
        $points[$i] = [Drawing.PointF]::new($xy[$i*2],$xy[$i*2+1])
    }
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]$sizes.Count)
    $offset = 6 + 16*$sizes.Count
    $frames = [Collections.Generic.List[byte[]]]::new()
    foreach ($size in $sizes) {
        $bmp = [Drawing.Bitmap]::new($size,$size)
        $g = [Drawing.Graphics]::FromImage($bmp)
        $stream = [IO.MemoryStream]::new()
        try {
            $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
            $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
            $g.ScaleTransform($size/40,$size/40)
            $g.FillPath($fill,$tile)
            $g.DrawLines($ink,$points)
            $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
            $frames.Add($stream.ToArray())
            $writer.Write([byte]($size % 256))
            $writer.Write([byte]($size % 256))
            $writer.Write([uint16]0)
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$stream.Length)
            $writer.Write([uint32]$offset)
            $offset += $stream.Length
        } finally {
            $g.Dispose()
            $bmp.Dispose()
            $stream.Dispose()
        }
    }
    foreach ($bytes in $frames) { $writer.Write($bytes) }
} finally {
    $ink.Dispose()
    $fill.Dispose()
    $tile.Dispose()
    $writer.Dispose()
}

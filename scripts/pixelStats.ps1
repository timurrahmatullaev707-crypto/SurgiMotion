param(
  [string]$Path = "scripts/coord-check/visual-held.png"
)

Add-Type -AssemblyName System.Drawing
$full = (Resolve-Path $Path).Path
$src = [System.Drawing.Bitmap]::FromFile($full)
$w = $src.Width
$h = $src.Height
$rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
$bmp = $src.Clone($rect, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$src.Dispose()

$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$stride = $data.Stride
$bytes = New-Object byte[] ($stride * $h)
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
$bmp.UnlockBits($data)

$step = 3
$total = 0; $warm = 0; $blue = 0; $bright = 0; $dark = 0
$sumR = 0.0; $sumG = 0.0; $sumB = 0.0
$warmMinX = $w; $warmMaxX = 0; $warmMinY = $h; $warmMaxY = 0

for ($y = 0; $y -lt $h; $y += $step) {
  $row = $y * $stride
  for ($x = 0; $x -lt $w; $x += $step) {
    $i = $row + $x * 3
    $b = [int]$bytes[$i]; $g = [int]$bytes[$i + 1]; $r = [int]$bytes[$i + 2]
    $total++
    $sumR += $r; $sumG += $g; $sumB += $b
    $lum = 0.2126 * $r + 0.7152 * $g + 0.0722 * $b
    if ($lum -gt 90) { $bright++ }
    if ($lum -lt 18) { $dark++ }
    if ($b -gt 55 -and $b -gt ($r + 18) -and $b -ge ($g - 6)) { $blue++ }
    if ($r -gt 70 -and $r -gt ($b + 22) -and $r -ge ($g - 6) -and $g -gt ($b + 6)) {
      $warm++
      if ($x -lt $warmMinX) { $warmMinX = $x }
      if ($x -gt $warmMaxX) { $warmMaxX = $x }
      if ($y -lt $warmMinY) { $warmMinY = $y }
      if ($y -gt $warmMaxY) { $warmMaxY = $y }
    }
  }
}

function Region-Stats([int]$x0, [int]$y0, [int]$x1, [int]$y1) {
  $n = 0; $r0 = 0.0; $g0 = 0.0; $b0 = 0.0; $sat = 0.0; $hi = 0
  for ($y = $y0; $y -lt $y1; $y += 3) {
    $row = $y * $stride
    for ($x = $x0; $x -lt $x1; $x += 3) {
      $i = $row + $x * 3
      $b = [int]$bytes[$i]; $g = [int]$bytes[$i + 1]; $r = [int]$bytes[$i + 2]
      $r0 += $r; $g0 += $g; $b0 += $b
      $mx = [Math]::Max($r, [Math]::Max($g, $b))
      $mn = [Math]::Min($r, [Math]::Min($g, $b))
      if ($mx -gt 0) { $sat += ($mx - $mn) / $mx }
      if ($mx -gt 110) { $hi++ }
      $n++
    }
  }
  return @{ r = ($r0 / $n); g = ($g0 / $n); b = ($b0 / $n); sat = (100.0 * $sat / $n); hi = (100.0 * $hi / $n) }
}

"file=$Path size=${w}x${h}"
"meanRGB={0:N1},{1:N1},{2:N1}" -f ($sumR / $total), ($sumG / $total), ($sumB / $total)
"pct warm={0:N2} blue={1:N2} bright={2:N2} dark={3:N2}" -f (100.0 * $warm / $total), (100.0 * $blue / $total), (100.0 * $bright / $total), (100.0 * $dark / $total)
if ($warm -gt 0) {
  "warm bbox px x=$warmMinX..$warmMaxX y=$warmMinY..$warmMaxY ({0:N1}% x {1:N1}%)" -f (100.0 * ($warmMaxX - $warmMinX) / $w), (100.0 * ($warmMaxY - $warmMinY) / $h)
}

$mx0 = [int]($w * 0.58); $mx1 = [int]($w * 0.82); $my0 = [int]($h * 0.15); $my1 = [int]($h * 0.50)
$mon = Region-Stats $mx0 $my0 $mx1 $my1
"monitor mean=({0:N0},{1:N0},{2:N0}) sat={3:N1}% hi={4:N1}%" -f $mon.r, $mon.g, $mon.b, $mon.sat, $mon.hi

$fx0 = [int]($w * 0.38); $fx1 = [int]($w * 0.62); $fy0 = [int]($h * 0.35); $fy1 = [int]($h * 0.62)
$fld = Region-Stats $fx0 $fy0 $fx1 $fy1
"field   mean=({0:N0},{1:N0},{2:N0}) sat={3:N1}% hi={4:N1}%" -f $fld.r, $fld.g, $fld.b, $fld.sat, $fld.hi

$bmp.Dispose()

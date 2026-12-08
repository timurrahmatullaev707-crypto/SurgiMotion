param(
  [string]$Path = "scripts/coord-check/visual-final.png"
)

Add-Type -AssemblyName System.Drawing
$code = @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class ImgScan {
  public static string Scan(string path) {
    using (var src = new Bitmap(path)) {
      int w = src.Width, h = src.Height;
      using (var bmp = new Bitmap(w, h, PixelFormat.Format24bppRgb)) {
        using (var g = Graphics.FromImage(bmp)) g.DrawImageUnscaled(src, 0, 0);
        var data = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
        int stride = data.Stride;
        var buf = new byte[stride * h];
        Marshal.Copy(data.Scan0, buf, 0, buf.Length);
        bmp.UnlockBits(data);
        long blue = 0, skin = 0;
        double bx = 0, by = 0, sx = 0, sy = 0;
        int bminx = w, bmaxx = 0, bminy = h, bmaxy = 0;
        for (int y = 0; y < h; y += 3) {
          int row = y * stride;
          for (int x = 0; x < w; x += 3) {
            int i = row + x * 3;
            int b = buf[i], g2 = buf[i + 1], r = buf[i + 2];
            int lum = (int)(0.2126 * r + 0.7152 * g2 + 0.0722 * b);
            if (lum > 24 && b > 70 && b > r + 22 && b > g2 + 6) {
              blue++; bx += x; by += y;
              if (x < bminx) bminx = x;
              if (x > bmaxx) bmaxx = x;
              if (y < bminy) bminy = y;
              if (y > bmaxy) bmaxy = y;
            }
            if (r > 80 && r > b + 25 && r > g2 + 8 && g2 > b + 4) { skin++; sx += x; sy += y; }
          }
        }
        return string.Format(
          "blue={0} centroid=({1:F1}%,{2:F1}%) bbox=({3:F1}%,{4:F1}%)-({5:F1}%,{6:F1}%) skin={7} centroid=({8:F1}%,{9:F1}%)",
          blue, 100.0 * bx / Math.Max(1, blue) / w, 100.0 * by / Math.Max(1, blue) / h,
          100.0 * bminx / w, 100.0 * bminy / h, 100.0 * bmaxx / w, 100.0 * bmaxy / h,
          skin, 100.0 * sx / Math.Max(1, skin) / w, 100.0 * sy / Math.Max(1, skin) / h);
      }
    }
  }
}
"@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
[ImgScan]::Scan((Resolve-Path $Path).Path)

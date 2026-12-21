# -*- coding: utf-8 -*-
"""从 icon_master.jpg 生成桌面端、Android、PWA 全套图标与启动图"""
import io
import os
import zipfile

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

MASTER = "/root/icon_master.jpg"
OUT = "/root/icon_build"
os.makedirs(OUT, exist_ok=True)

src = Image.open(MASTER).convert("RGB")
# 统一到 1024 方形
side = min(src.width, src.height)
src = src.crop(((src.width - side) // 2, (src.height - side) // 2,
                (src.width + side) // 2, (src.height + side) // 2)).resize((1024, 1024), Image.LANCZOS)
# 轻微增强饱和度与对比度，小尺寸更醒目
src = ImageEnhance.Color(src).enhance(1.12)
src = ImageEnhance.Contrast(src).enhance(1.04)
src.save(os.path.join(OUT, "master_1024.png"))


def rounded_icon(size, radius_ratio=0.2, zoom=1.0):
    """带透明圆角的方形图标（超采样抗锯齿）"""
    ss = 4
    big = int(size * ss)
    canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    # 按 zoom 裁剪中心区域
    img = src
    if zoom != 1.0:
        s = int(1024 / zoom)
        off = (1024 - s) // 2
        img = src.crop((off, off, off + s, off + s))
    img = img.resize((big, big), Image.LANCZOS).convert("RGBA")
    canvas.paste(img, (0, 0))
    mask = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(mask)
    r = int(big * radius_ratio)
    d.rounded_rectangle([0, 0, big - 1, big - 1], radius=r, fill=255)
    canvas.putalpha(mask)
    return canvas.resize((size, size), Image.LANCZOS)


def circle_icon(size, zoom=1.0):
    ss = 4
    big = int(size * ss)
    canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    img = src
    if zoom != 1.0:
        s = int(1024 / zoom)
        off = (1024 - s) // 2
        img = src.crop((off, off, off + s, off + s))
    img = img.resize((big, big), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, big - 1, big - 1], fill=255)
    canvas.paste(img, (0, 0), mask)
    return canvas.resize((size, size), Image.LANCZOS)


def adaptive_foreground(size):
    """Android 自适应图标前景：透明底 + 奶油色圆章 + 圆形插画"""
    ss = 4
    big = int(size * ss)
    canvas = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(canvas)
    cx = cy = big / 2
    # 外层奶油圆 + 细橙边
    r_outer = big * 0.33
    d.ellipse([cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer], fill=(255, 246, 234, 255))
    r_ring = big * 0.325
    d.ellipse([cx - r_ring, cy - r_ring, cx + r_ring, cy + r_ring], outline=(226, 88, 43, 255), width=max(2, int(big * 0.012)))
    # 内部圆形插画
    r_in = big * 0.295
    dia = int(r_in * 2)
    inner = circle_icon(dia, zoom=1.08).resize((dia, dia), Image.LANCZOS)
    canvas.alpha_composite(inner, (int(cx - r_in), int(cy - r_in)))
    return canvas.resize((size, size), Image.LANCZOS)


def maskable(size=512):
    # 中心裁剪 84%，无透明，适配 maskable 安全区
    s = int(1024 * 0.84)
    off = (1024 - s) // 2
    img = src.crop((off, off, off + s, off + s)).resize((size, size), Image.LANCZOS)
    return img


# 1) Windows 多尺寸 ICO
ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
ico_base = rounded_icon(1024, 0.2)
ico_path = os.path.join(OUT, "icon.ico")
ico_base.save(ico_path, format="ICO", sizes=ico_sizes)
print("ico:", os.path.getsize(ico_path), "sizes:", Image.open(ico_path).info.get("sizes"))

# 2) 网页 / PWA 图标
rounded_icon(192, 0.2).save(os.path.join(OUT, "icon-192.png"))
rounded_icon(512, 0.2).save(os.path.join(OUT, "icon-512.png"))
maskable(512).save(os.path.join(OUT, "icon-maskable-512.png"))
# favicon: 64x64 圆角图嵌入 SVG
buf = io.BytesIO()
rounded_icon(64, 0.2).save(buf, format="PNG")
import base64
b64 = base64.b64encode(buf.getvalue()).decode()
with open(os.path.join(OUT, "favicon.svg"), "w", encoding="utf-8") as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            '<image width="64" height="64" href="data:image/png;base64,' + b64 + '"/></svg>\n')

# 3) Android 启动图标（与 APK 现有尺寸一一对应）
mipmaps = {
    "mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192,
}
fg_sizes = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
for dpi, sz in mipmaps.items():
    d = os.path.join(OUT, "mipmap-" + dpi)
    os.makedirs(d, exist_ok=True)
    rounded_icon(sz, 0.2, zoom=1.05).save(os.path.join(d, "ic_launcher.png"))
    circle_icon(sz, zoom=1.08).save(os.path.join(d, "ic_launcher_round.png"))
for dpi, sz in fg_sizes.items():
    d = os.path.join(OUT, "mipmap-" + dpi)
    adaptive_foreground(sz).save(os.path.join(d, "ic_launcher_foreground.png"))

# 4) Android 启动页 splash（从原 APK 读取尺寸，保持尺寸一致）
apk_src = "/root/归档_旧版_1.5.2/百家小灶-Android.apk"
if not os.path.exists(apk_src):
    apk_src = "/root/安装包/百家小灶-Android.apk"
splash_sizes = {}
with zipfile.ZipFile(apk_src) as z:
    for n in z.namelist():
        if "splash" in n.lower() and n.endswith(".png"):
            im = Image.open(io.BytesIO(z.read(n)))
            splash_sizes[n] = im.size

def make_splash(w, h):
    bg = Image.new("RGB", (w, h), (250, 244, 234))
    dia = int(min(w, h) * 0.34)
    icon = rounded_icon(dia, 0.24)
    # 轻微阴影
    shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    r = dia * 0.24
    x0 = (w - dia) // 2
    y0 = (h - dia) // 2
    sd.rounded_rectangle([x0 + 6, y0 + 8, x0 + dia + 6, y0 + dia + 8], radius=int(r), fill=(160, 100, 60, 60))
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    bg = bg.convert("RGBA")
    bg.alpha_composite(shadow)
    bg.alpha_composite(icon, (x0, y0))
    return bg.convert("RGB")

for n, (w, h) in splash_sizes.items():
    p = os.path.join(OUT, n)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    make_splash(w, h).save(p)

print("done. mipmaps:", sorted(mipmaps), "| splash count:", len(splash_sizes))

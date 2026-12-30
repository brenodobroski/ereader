from pathlib import Path
from PIL import Image, ImageDraw

CANDIDATES = [
    Path("public/icon-512.png"),
    Path("assets/icon-only.png"),
]

src_path = next((p for p in CANDIDATES if p.exists()), None)
if src_path is None:
    raise FileNotFoundError(
        "Nenhuma imagem de icone encontrada. Verifique se existe public/icon-512.png ou assets/icon-only.png."
    )
    
BG_HEX = "#FFFFFF"
BG_RGBA = (255, 255, 255, 255)
RES_DIR = Path("android/app/src/main/res")
RESAMPLE = getattr(Image, "Resampling", Image).LANCZOS

src = Image.open(src_path).convert("RGBA")


def fit_on_canvas(img: Image.Image, canvas_size: int, content_ratio: float, bg_color: tuple[int, int, int, int]) -> Image.Image:
    canvas = Image.new("RGBA", (canvas_size, canvas_size), bg_color)
    target = max(1, int(round(canvas_size * content_ratio)))
    copy = img.copy()
    copy.thumbnail((target, target), RESAMPLE)
    x = (canvas_size - copy.width) // 2
    y = (canvas_size - copy.height) // 2
    canvas.paste(copy, (x, y), copy)
    return canvas


legacy_sizes = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

adaptive_sizes = {
    "mdpi": 108,
    "hdpi": 162,
    "xhdpi": 216,
    "xxhdpi": 324,
    "xxxhdpi": 432,
}

# Remove .webp conflitantes do template padrao para evitar erro de recurso duplicado
for density in legacy_sizes:
    folder = RES_DIR / f"mipmap-{density}"
    if folder.exists():
        for stem in ("ic_launcher", "ic_launcher_round", "ic_launcher_foreground"):
            webp = folder / f"{stem}.webp"
            if webp.exists():
                webp.unlink()

# Gera icones legados (quadrado e redondo)
for density, size in legacy_sizes.items():
    out = RES_DIR / f"mipmap-{density}"
    out.mkdir(parents=True, exist_ok=True)

    square = fit_on_canvas(src, size, 0.96, BG_RGBA)
    square.convert("RGB").save(out / "ic_launcher.png", "PNG")

    round_base = fit_on_canvas(src, size, 0.92, BG_RGBA)
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    round_img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    round_img.paste(round_base, (0, 0), mask)
    round_img.save(out / "ic_launcher_round.png", "PNG")

# Gera camada frontal do icone adaptativo (66% = zona segura do Android)
for density, size in adaptive_sizes.items():
    out = RES_DIR / f"mipmap-{density}"
    out.mkdir(parents=True, exist_ok=True)
    fg = fit_on_canvas(src, size, 0.66, (0, 0, 0, 0))
    fg.save(out / "ic_launcher_foreground.png", "PNG")

# Cor de fundo exclusiva (evita conflito com colors.xml ou ic_launcher_background.xml existentes)
values_dir = RES_DIR / "values"
values_dir.mkdir(parents=True, exist_ok=True)
(values_dir / "estante_icon_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    "<resources>\n"
    f'    <color name="estante_icon_background">{BG_HEX}</color>\n'
    "</resources>\n",
    encoding="utf-8",
)

# Sobrescreve os XMLs adaptativos (Android 8+) para apontar para o novo icone
anydpi_dir = RES_DIR / "mipmap-anydpi-v26"
anydpi_dir.mkdir(parents=True, exist_ok=True)
adaptive_xml = (
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
    '    <background android:drawable="@color/estante_icon_background" />\n'
    '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
    "</adaptive-icon>\n"
)
(anydpi_dir / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
(anydpi_dir / "ic_launcher_round.xml").write_text(adaptive_xml, encoding="utf-8")

print(f"Icones Android gerados com sucesso a partir de: {src_path}")
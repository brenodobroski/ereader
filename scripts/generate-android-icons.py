import re
from pathlib import Path
from PIL import Image, ImageDraw

BG_HEX = "#F8F2EA"
BG_RGBA = (248, 242, 234, 255)
INK_HEX = "#0A0A0A"
WHITE_HEX = "#FFFFFF"
STROKE_WIDTH = 14

LOWER_FILL_PATH = (
    "M 84,256 C 54,263 54,298 84,305 L 234,372 L 449,295 "
    "C 424,285 427,255 447,246 L 234,323 Z"
)
LOWER_DIV_PATH = "M 234,323 C 204,330 204,365 234,372"

UPPER_FILL_PATH = (
    "M 84,207 C 54,214 54,249 84,256 L 234,323 L 447,246 "
    "C 424,236 427,206 452,197 L 234,274 Z"
)
UPPER_DIV_PATH = "M 234,274 C 204,281 204,316 234,323"

COVER_PATH = "M 84,207 L 296,140 L 452,197 L 234,274 Z"

RES_DIR = Path("android/app/src/main/res")
MANIFEST_PATH = Path("android/app/src/main/AndroidManifest.xml")
RESAMPLE = getattr(Image, "Resampling", Image).LANCZOS


def hex_to_rgba(color_hex: str) -> tuple[int, int, int, int]:
    h = color_hex.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def build_vector_paths() -> str:
    sw = str(STROKE_WIDTH)
    return "\n".join(
        [
            # Livro inferior
            f'        <path android:fillColor="{WHITE_HEX}" android:strokeColor="{INK_HEX}" '
            f'android:strokeWidth="{sw}" android:strokeLineCap="round" '
            f'android:strokeLineJoin="round" android:pathData="{LOWER_FILL_PATH}" />',
            f'        <path android:strokeColor="{INK_HEX}" '
            f'android:strokeWidth="{sw}" android:strokeLineCap="round" '
            f'android:strokeLineJoin="round" android:pathData="{LOWER_DIV_PATH}" />',
            # Livro superior
            f'        <path android:fillColor="{WHITE_HEX}" android:strokeColor="{INK_HEX}" '
            f'android:strokeWidth="{sw}" android:strokeLineCap="round" '
            f'android:strokeLineJoin="round" android:pathData="{UPPER_FILL_PATH}" />',
            f'        <path android:strokeColor="{INK_HEX}" '
            f'android:strokeWidth="{sw}" android:strokeLineCap="round" '
            f'android:strokeLineJoin="round" android:pathData="{UPPER_DIV_PATH}" />',
            # Capa superior
            f'        <path android:fillColor="{INK_HEX}" android:strokeColor="{INK_HEX}" '
            f'android:strokeWidth="{sw}" android:strokeLineCap="round" '
            f'android:strokeLineJoin="round" android:pathData="{COVER_PATH}" />',
        ]
    )


def write_vector_drawable(path: Path, size_dp: int, scale: float) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
        f'    android:width="{size_dp}dp"\n'
        f'    android:height="{size_dp}dp"\n'
        '    android:viewportWidth="512"\n'
        '    android:viewportHeight="512">\n'
        '    <group\n'
        '        android:pivotX="256"\n'
        '        android:pivotY="256"\n'
        f'        android:scaleX="{scale:.2f}"\n'
        f'        android:scaleY="{scale:.2f}">\n'
        f"{build_vector_paths()}\n"
        "    </group>\n"
        "</vector>\n"
    )
    path.write_text(xml, encoding="utf-8")


def cubic_points(
    p0: tuple[float, float],
    p1: tuple[float, float],
    p2: tuple[float, float],
    p3: tuple[float, float],
    steps: int = 40,
) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = (
            (mt**3) * p0[0]
            + 3 * (mt**2) * t * p1[0]
            + 3 * mt * (t**2) * p2[0]
            + (t**3) * p3[0]
        )
        y = (
            (mt**3) * p0[1]
            + 3 * (mt**2) * t * p1[1]
            + 3 * mt * (t**2) * p2[1]
            + (t**3) * p3[1]
        )
        pts.append((x, y))
    return pts


def stamp_circles(
    draw: ImageDraw.ImageDraw,
    pts: list[tuple[float, float]],
    radius: float,
    color: tuple[int, int, int, int],
) -> None:
    for x, y in pts:
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)


def stroke_closed_round(
    draw: ImageDraw.ImageDraw,
    pts: list[tuple[float, float]],
    corners: list[tuple[float, float]],
    width: int,
    color: tuple[int, int, int, int],
) -> None:
    draw.line(pts + [pts[0]], fill=color, width=width, joint="curve")
    stamp_circles(draw, corners, width / 2.0, color)


def render_books_master(canvas_size: int = 2048) -> Image.Image:
    s = canvas_size / 512.0
    img = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    ink = hex_to_rgba(INK_HEX)
    white = hex_to_rgba(WHITE_HEX)
    sw = max(2, int(round(STROKE_WIDTH * s)))

    def sc(pt: tuple[float, float]) -> tuple[float, float]:
        return (pt[0] * s, pt[1] * s)

    # Livro inferior
    lower_pts = (
        cubic_points(sc((84, 256)), sc((54, 263)), sc((54, 298)), sc((84, 305)))
        + [sc((234, 372)), sc((449, 295))]
        + cubic_points(sc((449, 295)), sc((424, 285)), sc((427, 255)), sc((447, 246)))[
            1:
        ]
        + [sc((234, 323))]
    )
    lower_corners = [
        sc((84, 256)),
        sc((84, 305)),
        sc((234, 372)),
        sc((449, 295)),
        sc((447, 246)),
        sc((234, 323)),
    ]
    draw.polygon(lower_pts, fill=white)
    stroke_closed_round(draw, lower_pts, lower_corners, sw, ink)

    lower_div = cubic_points(
        sc((234, 323)), sc((204, 330)), sc((204, 365)), sc((234, 372))
    )
    draw.line(lower_div, fill=ink, width=sw, joint="curve")
    stamp_circles(draw, [lower_div[0], lower_div[-1]], sw / 2.0, ink)

    # Livro superior
    upper_pts = (
        cubic_points(sc((84, 207)), sc((54, 214)), sc((54, 249)), sc((84, 256)))
        + [sc((234, 323)), sc((447, 246))]
        + cubic_points(sc((447, 246)), sc((424, 236)), sc((427, 206)), sc((452, 197)))[
            1:
        ]
        + [sc((234, 274))]
    )
    upper_corners = [
        sc((84, 207)),
        sc((84, 256)),
        sc((234, 323)),
        sc((447, 246)),
        sc((452, 197)),
        sc((234, 274)),
    ]
    draw.polygon(upper_pts, fill=white)
    stroke_closed_round(draw, upper_pts, upper_corners, sw, ink)

    upper_div = cubic_points(
        sc((234, 274)), sc((204, 281)), sc((204, 316)), sc((234, 323))
    )
    draw.line(upper_div, fill=ink, width=sw, joint="curve")
    stamp_circles(draw, [upper_div[0], upper_div[-1]], sw / 2.0, ink)

    # Capa superior
    cover_pts = [sc((84, 207)), sc((296, 140)), sc((452, 197)), sc((234, 274))]
    draw.polygon(cover_pts, fill=ink)
    stroke_closed_round(draw, cover_pts, cover_pts, sw, ink)

    return img


def fit_on_canvas(
    img: Image.Image,
    canvas_size: int,
    content_ratio: float,
    bg_color: tuple[int, int, int, int],
) -> Image.Image:
    canvas = Image.new("RGBA", (canvas_size, canvas_size), bg_color)
    target = max(1, int(round(canvas_size * content_ratio)))
    copy = img.copy()
    copy.thumbnail((target, target), RESAMPLE)
    x = (canvas_size - copy.width) // 2
    y = (canvas_size - copy.height) // 2
    canvas.paste(copy, (x, y), copy)
    return canvas


def update_styles_xml(res_dir: Path) -> None:
    pattern = re.compile(
        r'<style\s+name="AppTheme\.NoActionBarLaunch"[^>]*>.*?</style>',
        re.DOTALL,
    )
    updated = False
    for styles_file in sorted(res_dir.glob("values*/styles.xml")):
        content = styles_file.read_text(encoding="utf-8")
        match = pattern.search(content)
        if not match:
            continue

        block = match.group(0)
        if "Theme.SplashScreen" in block:
            replacement = (
                '<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">\n'
                '        <item name="windowSplashScreenBackground">@color/estante_bg</item>\n'
                '        <item name="windowSplashScreenAnimatedIcon">@drawable/estante_splash_icon</item>\n'
                '        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>\n'
                '        <item name="android:background">@drawable/splash</item>\n'
                '    </style>'
            )
        else:
            tag_match = re.match(
                r'<style\s+name="AppTheme\.NoActionBarLaunch"[^>]*>',
                block,
            )
            opening_tag = (
                tag_match.group(0)
                if tag_match
                else '<style name="AppTheme.NoActionBarLaunch">'
            )
            replacement = (
                f"{opening_tag}\n"
                '        <item name="android:background">@drawable/splash</item>\n'
                '        <item name="android:windowBackground">@color/estante_bg</item>\n'
                '    </style>'
            )

        new_content = pattern.sub(replacement, content, count=1)
        styles_file.write_text(new_content, encoding="utf-8")
        print(f"Splash theme atualizado em: {styles_file}")
        updated = True

    if not updated:
        print("Aviso: AppTheme.NoActionBarLaunch nao encontrado em values*/styles.xml")


def main() -> None:
    master = render_books_master(2048)

    # 1. Cor de fundo oficial (#F8F2EA)
    values_dir = RES_DIR / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    old_bg = values_dir / "estante_icon_background.xml"
    if old_bg.exists():
        old_bg.unlink()
    (values_dir / "estante_brand_colors.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'    <color name="estante_bg">{BG_HEX}</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )

    # 2. Vetores nativos (icone adaptativo e splash Android 12+)
    drawable_dir = RES_DIR / "drawable"
    write_vector_drawable(drawable_dir / "estante_icon_fg.xml", 108, 0.72)
    write_vector_drawable(drawable_dir / "estante_splash_icon.xml", 288, 0.60)

    # 3. Remove .webp e XMLs adaptativos concorrentes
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

    for density in legacy_sizes:
        folder = RES_DIR / f"mipmap-{density}"
        if folder.exists():
            for stem in ("ic_launcher", "ic_launcher_round", "ic_launcher_foreground"):
                webp = folder / f"{stem}.webp"
                if webp.exists():
                    webp.unlink()

    for folder in RES_DIR.glob("mipmap-anydpi*"):
        if folder.is_dir() and folder.name != "mipmap-anydpi-v26":
            for xml_name in ("ic_launcher.xml", "ic_launcher_round.xml"):
                xml_file = folder / xml_name
                if xml_file.exists():
                    print(f"Removendo XML conflitante: {xml_file}")
                    xml_file.unlink()

    # 4. Gera icones PNG legados e fallback (fundo bege uniforme, sem quadrado branco)
    for density, size in legacy_sizes.items():
        out = RES_DIR / f"mipmap-{density}"
        out.mkdir(parents=True, exist_ok=True)

        square = fit_on_canvas(master, size, 0.86, BG_RGBA)
        square.convert("RGB").save(out / "ic_launcher.png", "PNG")

        round_base = fit_on_canvas(master, size, 0.80, BG_RGBA)
        mask = Image.new("L", (size, size), 0)
        draw = ImageDraw.Draw(mask)
        draw.ellipse((0, 0, size - 1, size - 1), fill=255)
        round_img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        round_img.paste(round_base, (0, 0), mask)
        round_img.save(out / "ic_launcher_round.png", "PNG")

    for density, size in adaptive_sizes.items():
        out = RES_DIR / f"mipmap-{density}"
        out.mkdir(parents=True, exist_ok=True)
        fg = fit_on_canvas(master, size, 0.72, (0, 0, 0, 0))
        fg.save(out / "ic_launcher_foreground.png", "PNG")

    # 5. Sobrescreve mipmap-anydpi-v26 apontando para o novo vetor nativo
    anydpi_dir = RES_DIR / "mipmap-anydpi-v26"
    anydpi_dir.mkdir(parents=True, exist_ok=True)
    adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/estante_bg" />\n'
        '    <foreground android:drawable="@drawable/estante_icon_fg" />\n'
        "</adaptive-icon>\n"
    )
    (anydpi_dir / "ic_launcher.xml").write_text(adaptive_xml, encoding="utf-8")
    (anydpi_dir / "ic_launcher_round.xml").write_text(adaptive_xml, encoding="utf-8")

    # 6. Gera imagens de splash limpas em #F8F2EA
    for webp in RES_DIR.glob("drawable*/splash.webp"):
        webp.unlink()

    splash_files = list(RES_DIR.glob("drawable*/splash.png"))
    if not splash_files:
        drawable_dir.mkdir(parents=True, exist_ok=True)
        splash_files = [drawable_dir / "splash.png"]

    for splash_path in splash_files:
        if splash_path.exists():
            with Image.open(splash_path) as existing:
                w, h = existing.size
        else:
            w, h = 1080, 1920

        bg = Image.new("RGBA", (w, h), BG_RGBA)
        logo_size = max(96, int(round(min(w, h) * 0.34)))
        logo = master.copy()
        logo.thumbnail((logo_size, logo_size), RESAMPLE)
        bg.paste(logo, ((w - logo.width) // 2, (h - logo.height) // 2), logo)
        bg.convert("RGB").save(splash_path, "PNG")

    print(f"Splashes atualizados: {len(splash_files)} arquivo(s)")

    # 7. Configura tema nativo de abertura
    update_styles_xml(RES_DIR)

    # 8. Diagnostico do AndroidManifest.xml
    if MANIFEST_PATH.exists():
        manifest_text = MANIFEST_PATH.read_text(encoding="utf-8", errors="ignore")
        icon_match = re.search(r'android:icon="([^"]+)"', manifest_text)
        round_match = re.search(r'android:roundIcon="([^"]+)"', manifest_text)
        print(
            f"AndroidManifest icon={icon_match.group(1) if icon_match else 'N/A'} | "
            f"roundIcon={round_match.group(1) if round_match else 'N/A'}"
        )

    print("Icones vetoriais (dois livros empilhados) gerados com sucesso!")


if __name__ == "__main__":
    main()
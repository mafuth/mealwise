from pathlib import Path
from PIL import Image

source = Path(r"C:\Users\mafaa\.codex\generated_images\01a226de-a107-78f3-8ef5-d9c354dfa774\exec-1ff0174b-806e-432a-bb44-788e4b888506.png")
static = Path(__file__).resolve().parents[1] / "static"
image = Image.open(source).convert("RGBA")
w, h = image.size

# The generated sheet is a 2x2 grid with transparent gutters.
tiles = {
    "favicon-light.png": (0, 0, w // 2, h // 2),
    "favicon-dark.png": (w // 2, 0, w, h // 2),
    "logo-light.png": (0, h // 2, w // 2, h),
    "logo-dark.png": (w // 2, h // 2, w, h),
}

for filename, bounds in tiles.items():
    tile = image.crop(bounds)
    alpha = tile.getchannel("A")
    bbox = alpha.getbbox()
    if bbox:
        tile = tile.crop(bbox)
    tile.save(static / filename, optimize=True)

# Keep a 512px square transparent app icon, centered with ample safe area.
icon = Image.open(static / "favicon-light.png").convert("RGBA")
icon.thumbnail((384, 384), Image.Resampling.LANCZOS)
canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
canvas.alpha_composite(icon, ((512 - icon.width) // 2, (512 - icon.height) // 2))
canvas.save(static / "favicon.png", optimize=True)

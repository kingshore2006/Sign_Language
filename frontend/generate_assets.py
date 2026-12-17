from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).parent / "public" / "images"
letters = "ABCDEFGHIKLMNOPQRSTUVWX Y".replace(" ", "")

cards = root / "letter-cards"
cards.mkdir(parents=True, exist_ok=True)
try:
    font = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 82)
except Exception:
    font = ImageFont.load_default()

for letter in letters:
    image = Image.new("RGB", (300, 300), (15, 20, 48))
    draw = ImageDraw.Draw(image)
    draw.ellipse((30, 30, 270, 270), fill=(45, 38, 100), outline=(139, 92, 246), width=8)
    draw.ellipse((70, 70, 230, 230), fill=(38, 55, 92), outline=(56, 189, 248), width=5)
    box = draw.textbbox((0, 0), letter, font=font)
    draw.text(((300 - (box[2] - box[0])) / 2, (300 - (box[3] - box[1])) / 2 - 8), letter, font=font, fill=(255, 255, 255))
    image.save(cards / f"{letter}.jpg", quality=90)

how = root / "how-it-works"
how.mkdir(parents=True, exist_ok=True)
for number, label in enumerate(("Upload", "Recognize", "Speak"), 1):
    image = Image.new("RGB", (600, 400), (10, 15, 42))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((60, 60, 540, 340), radius=40, fill=(32, 36, 78), outline=(139, 92, 246), width=8)
    draw.ellipse((235, 120, 365, 250), fill=(56, 189, 248), outline=(167, 139, 250), width=6)
    draw.text((300, 300), f"{number:02}  {label}", anchor="mm", font=font, fill=(255, 255, 255))
    image.save(how / f"{number}.jpg", quality=90)

empty = root / "empty-states"
empty.mkdir(parents=True, exist_ok=True)
svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160"><defs><linearGradient id="g" x1="0" x2="1"><stop stop-color="#8b5cf6"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><rect x="30" y="25" width="180" height="110" rx="24" fill="#111a45" stroke="url(#g)"/><circle cx="120" cy="78" r="32" fill="url(#g)" opacity=".45"/><path d="M120 50v56M92 78h56" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".8"/></svg>'
for name in ("history", "analytics", "predictions"):
    (empty / f"{name}.svg").write_text(svg, encoding="utf-8")

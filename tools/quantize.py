# Reduce a lossless PNG screenshot to a 64-colour palette PNG: the dashboard is flat colour and text, so the
# palette keeps every glyph sharp at about a third of a JPEG's bytes.  python3 -I tools/quantize.py in.png out.png
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
im.quantize(colors=int(sys.argv[3]) if len(sys.argv) > 3 else 64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(sys.argv[2], optimize=True)

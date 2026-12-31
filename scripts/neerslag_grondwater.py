"""Werkt neerslag/grondwater.json bij met de peilmetingen van put 7-0541b (DOV)."""
import json, math, re, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

BRON = "https://www.dov.vlaanderen.be/data/filter/2006-007262.xml"
DOEL = Path(__file__).resolve().parent.parent / "neerslag" / "grondwater.json"

with urllib.request.urlopen(BRON, timeout=60) as r:
    xml = ET.fromstring(r.read())

rijen = []
for p in xml.iter("peilmeting"):
    datum, peil = p.findtext("datum", "").strip(), p.findtext("peil_mtaw", "").strip()
    if p.findtext("filterstatus", "").strip() == "werking" or not peil or not re.fullmatch(r"\d{4}-\d\d-\d\d", datum):
        continue
    if math.isfinite(float(peil)):
        rijen.append([datum, float(peil)])
rijen.sort(key=lambda x: x[0])

oud = json.loads(DOEL.read_text())
if len(rijen) < len(oud) * 0.9:
    raise SystemExit(f"Onverwacht weinig metingen: {len(rijen)}, eerder {len(oud)}. Niets gewijzigd.")
if rijen != oud:
    DOEL.write_text(json.dumps(rijen, separators=(",", ":")))
print(f"{len(rijen)} metingen, laatste {rijen[-1]}, {'gewijzigd' if rijen != oud else 'ongewijzigd'}")

"""Werkt de peilmetingen in neerslag/ bij: put 7-0541b (Metsteren) en put 632/21/2 (Binderveld), van DOV."""
import json, math, re, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

MAP = Path(__file__).resolve().parent.parent / "neerslag"
PUTTEN = {"grondwater.json": "2006-007262", "grondwater-binderveld.json": "2003-005274"}


def werk_bij(bestand, filter_id):
    doel = MAP / bestand
    with urllib.request.urlopen(f"https://www.dov.vlaanderen.be/data/filter/{filter_id}.xml", timeout=60) as r:
        xml = ET.fromstring(r.read())
    rijen = []
    for p in xml.iter("peilmeting"):
        datum, peil = p.findtext("datum", "").strip(), p.findtext("peil_mtaw", "").strip()
        if p.findtext("filterstatus", "").strip() == "werking" or not peil or not re.fullmatch(r"\d{4}-\d\d-\d\d", datum):
            continue
        if math.isfinite(float(peil)):
            rijen.append([datum, float(peil)])
    rijen.sort(key=lambda x: x[0])
    oud = json.loads(doel.read_text())
    if len(rijen) < len(oud) * 0.9:
        raise ValueError(f"onverwacht weinig metingen: {len(rijen)}, eerder {len(oud)}. Niets gewijzigd.")
    if rijen != oud:
        doel.write_text(json.dumps(rijen, separators=(",", ":")))
    print(f"{bestand}: {len(rijen)} metingen, laatste {rijen[-1]}, {'gewijzigd' if rijen != oud else 'ongewijzigd'}")


fouten = []
for bestand, filter_id in PUTTEN.items():
    try:
        werk_bij(bestand, filter_id)
    except Exception as e:  # de andere put moet wel doorgaan
        fouten.append(f"{bestand}: {e}")
if fouten:
    raise SystemExit("\n".join(fouten))

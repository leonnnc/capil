"""Genera _preview.html con datos de muestra para capturas locales."""
import json
import os
from datetime import datetime, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M")


now = datetime(2026, 12, 18, 8, 30)
wash_offsets = [2, 5, 8, 11, 13, 16, 20, 23, 27, 31]
types = ["Completo", "Co-wash", "Completo", "Post-tratamiento", "Completo"]
entries = []
for i, off in enumerate(wash_offsets):
    d = now - timedelta(days=off, hours=i % 3)
    entries.append({
        "id": f"w{i}",
        "kind": "lavado",
        "at": iso(d),
        "washType": types[i % len(types)],
        "waterTemp": "Tibia" if i % 4 else "Fría",
        "scalp": 4 if i % 3 else 3,
        "shedding": 1 if i % 4 else 2,
        "products": "Shampoo sin sulfatos, Mascarilla de keratina",
        "notes": "Sensación ligera después del secado." if i % 3 == 0 else "",
    })
for i, off in enumerate([3, 10, 17, 24]):
    d = now - timedelta(days=off)
    entries.append({
        "id": f"t{i}",
        "kind": "tratamiento",
        "at": iso(d.replace(hour=19)),
        "treatType": ["Hidratación", "Nutrición", "Reconstrucción", "Hidratación"][i],
        "notes": "",
        "products": "",
    })

state = {
    "version": 1,
    "profile": {
        "name": "Camila",
        "intervalDays": 3,
        "treatment": "Hidratación profunda",
        "startDate": "2026-11-02",
        "weeks": 8,
        "sessionsPerWeek": 1,
    },
    "entries": entries,
}

with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as fh:
    html = fh.read()

seed = (
    "<script>try{localStorage.setItem('capil.state.v1',"
    + json.dumps(json.dumps(state))
    + ");}catch(e){}</script>\n"
)
extra = """
<script>
window.addEventListener('load', () => {
  if (location.search.indexOf('modal') >= 0) {
    setTimeout(() => document.querySelector('[data-open-wash]').click(), 300);
  }
});
</script>
"""
html = html.replace('<script src="app.js"></script>', seed + extra + '<script src="app.js"></script>')

with open(os.path.join(ROOT, "_preview.html"), "w", encoding="utf-8") as fh:
    fh.write(html)
print("preview listo")

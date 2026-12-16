"""Ülke sınırlarını (public/data/countries.geojson) Natural Earth 1:50m verisinden üretir.

Kullanım (bir kez, veri güncellenmek istendiğinde):
  curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
  python3 scripts/build-countries.py ne_50m_admin_0_countries.geojson public/data/countries.geojson

Dosyayı hafif tutmak için: yalnızca ISO kodu ("c") saklanır, koordinatlar 2 ondalığa (~1 km) yuvarlanır,
çizgiler Douglas-Peucker ile hafifçe sadeleştirilir, çok küçük adacıklar atılır.
Natural Earth kamu malıdır (public domain).
"""

import json
import math
import sys

TOLERANCE = 0.02  # derece (~2 km): 50m verisinin görünür ayrıntısı korunur
MIN_RING_AREA = 0.0004  # derece² (~5 km²): daha küçük adacıklar atılır (ülkenin tek parçası değilse)
# Kodu olmayan bölgeler: Somaliland Somali'ye katılır; diğerleri (K. Kıbrıs, Siachen) önceki dosyadaki gibi atlanır.
EXTRA = {"Somaliland": "SO"}


def perp(p, a, b):
    (x, y), (x1, y1), (x2, y2) = p, a, b
    dx, dy = x2 - x1, y2 - y1
    if dx == 0 and dy == 0:
        return math.hypot(x - x1, y - y1)
    t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))


def dp(points, tol):
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        s, e = stack.pop()
        best, idx = 0.0, -1
        for i in range(s + 1, e):
            d = perp(points[i], points[s], points[e])
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(s, idx), (idx, e)]
    return [p for p, k in zip(points, keep) if k]


def area(ring):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:]))) / 2


def clean_ring(ring):
    r = dp(ring, TOLERANCE)
    out = []
    for x, y in r:
        p = [round(x, 2), round(y, 2)]
        if not out or out[-1] != p:
            out.append(p)
    if out[0] != out[-1]:
        out.append(out[0])
    return out if len(out) >= 4 else None


def main(src, dst):
    data = json.load(open(src, encoding="utf-8"))
    polys_by_code = {}
    for f in data["features"]:
        p = f["properties"]
        code = p["ISO_A2_EH"] if p["ISO_A2_EH"] != "-99" else EXTRA.get(p["NAME"])
        if not code:
            continue
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        polys_by_code.setdefault(code, []).extend(polys)

    features = []
    for code, polys in sorted(polys_by_code.items()):
        biggest = max(area(poly[0]) for poly in polys)
        out = []
        for poly in polys:
            if area(poly[0]) < MIN_RING_AREA and area(poly[0]) < biggest:
                continue
            rings = [r for r in (clean_ring(r) for r in poly) if r]
            if rings and rings[0]:
                out.append(rings)
        features.append(
            {"type": "Feature", "properties": {"c": code}, "geometry": {"type": "MultiPolygon", "coordinates": out}}
        )
    with open(dst, "w", encoding="utf-8") as fh:
        json.dump({"type": "FeatureCollection", "features": features}, fh, separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

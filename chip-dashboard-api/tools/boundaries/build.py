#!/usr/bin/env python3
"""Build the district-boundary fixtures served by /api/v1/states/{state}/boundaries.

Source: DataMeet India, Census 2011 districts
  https://github.com/datameet/maps/tree/master/Districts/Census_2011
  Licence: Creative Commons Attribution 2.5 India (credit "DataMeet India community").

Usage (stdlib only, no GIS tools needed):
  python3 -I build.py <dir containing 2011_Dist.shp/.dbf> <output dir>

Writes one <state>.json per state: districts with simplified polygon rings in
lon/lat (WGS84), names mapped to the names the dashboard's data uses.
"""
import json
import os
import struct
import sys

STATES = {"Rajasthan": "rajasthan", "Karnataka": "karnataka", "Maharashtra": "maharashtra"}

# Census 2011 spelling -> name used by the dashboard fixtures. Districts not
# listed keep their census name (the map shows them as "no data" if the
# dashboard has no figures for them).
ALIASES = {
    "rajasthan": {
        "Jhunjhunun": "Jhunjhunu",
        "Ganganagar": "Ganganagar",
        "Dhaulpur": "Dholpur",
        "Chittaurgarh": "Chittorgarh",
        "Jalor": "Jalore",
    },
    "karnataka": {
        "Bangalore": "Bengaluru Urban",
        "Bangalore Rural": "Bengaluru Rural",
        "Ramanagara": "Ramanagara",
        "Tumkur": "Tumakuru",
        "Mysore": "Mysuru",
        "Belgaum": "Belagavi",
        "Bijapur": "Vijayapura",
        "Gulbarga": "Kalaburagi",
        "Bellary": "Ballari",
        "Bagalkot": "Bagalkote",
        "Chikmagalur": "Chikkamagaluru",
        "Shimoga": "Shivamogga",
        "Chamrajnagar": "Chamarajanagar",
        "Dakshina Kannada": "Dakshina Kannada",
        "Uttara Kannada": "Uttara Kannada",
        "Chikkaballapura": "Chikkaballapura",
    },
    "maharashtra": {
        "Mumbai": "Mumbai",
        "Mumbai Suburban": "Mumbai",
        "Gondiya": "Gondia",
        "Garhchiroli": "Gadchiroli",
        "Bid": "Beed",
        "Buldana": "Buldhana",
        "Ahmadnagar": "Ahmednagar",
        "Raigarh": "Raigad",
    },
}

TOLERANCE = 0.006  # degrees (~650 m): invisible at dashboard map sizes
DECIMALS = 3


def read_dbf(path):
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack("<I", data[4:8])[0]
    header_len, rec_len = struct.unpack("<HH", data[8:12])
    fields, off = [], 32
    while data[off] != 0x0D:
        name = data[off : off + 11].split(b"\0")[0].decode("ascii")
        length = data[off + 16]
        fields.append((name, length))
        off += 32
    rows = []
    for i in range(n):
        rec = data[header_len + i * rec_len : header_len + (i + 1) * rec_len]
        pos, row = 1, {}
        for name, length in fields:
            row[name] = rec[pos : pos + length].decode("latin-1").strip()
            pos += length
        rows.append(row)
    return rows


def read_shp(path):
    """Yield the list of rings (lists of (x, y)) for each record."""
    with open(path, "rb") as f:
        data = f.read()
    off = 100
    while off < len(data):
        _, content_words = struct.unpack(">ii", data[off : off + 8])
        content = data[off + 8 : off + 8 + content_words * 2]
        off += 8 + content_words * 2
        shape_type = struct.unpack("<i", content[:4])[0]
        if shape_type == 0:
            yield []
            continue
        if shape_type not in (5, 15, 25):
            raise SystemExit(f"unsupported shape type {shape_type}")
        num_parts, num_points = struct.unpack("<ii", content[36:44])
        parts = list(struct.unpack(f"<{num_parts}i", content[44 : 44 + 4 * num_parts]))
        pts_off = 44 + 4 * num_parts
        pts = struct.unpack(f"<{2 * num_points}d", content[pts_off : pts_off + 16 * num_points])
        xy = list(zip(pts[0::2], pts[1::2]))
        parts.append(num_points)
        yield [xy[parts[i] : parts[i + 1]] for i in range(num_parts)]


def simplify(points, tol):
    """Douglas-Peucker on an open polyline."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = points[a], points[b]
        dx, dy = x2 - x1, y2 - y1
        den = (dx * dx + dy * dy) ** 0.5
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            x0, y0 = points[i]
            d = abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / den if den else ((x0 - x1) ** 2 + (y0 - y1) ** 2) ** 0.5
            if d > best:
                best, idx = d, i
        if best > tol and idx > 0:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(points, keep) if k]


def simplify_ring(ring):
    # Split the closed ring at its farthest point so DP has two anchors.
    if len(ring) < 8:
        return ring
    x0, y0 = ring[0]
    far = max(range(len(ring)), key=lambda i: (ring[i][0] - x0) ** 2 + (ring[i][1] - y0) ** 2)
    out = simplify(ring[: far + 1], TOLERANCE)[:-1] + simplify(ring[far:], TOLERANCE)
    return out if len(out) >= 4 else []


def area(ring):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]))) / 2


def main(src, out_dir):
    rows = read_dbf(os.path.join(src, "2011_Dist.dbf"))
    shapes = list(read_shp(os.path.join(src, "2011_Dist.shp")))
    assert len(rows) == len(shapes), (len(rows), len(shapes))
    os.makedirs(out_dir, exist_ok=True)
    for st_name, key in STATES.items():
        merged = {}
        for row, rings in zip(rows, shapes):
            if row["ST_NM"] != st_name:
                continue
            census = row["DISTRICT"]
            name = ALIASES[key].get(census, census)
            for ring in rings:
                s = simplify_ring(ring)
                if not s or area(s) < 1e-4:  # drop slivers/tiny islands
                    continue
                merged.setdefault(name, {"name": name, "census": [], "rings": []})
                merged[name]["rings"].append([[round(x, DECIMALS), round(y, DECIMALS)] for x, y in s])
            if name in merged and census not in merged[name]["census"]:
                merged[name]["census"].append(census)
        out = {
            "state": st_name,
            "vintage": "Census 2011",
            "attribution": "District boundaries © DataMeet India community (Census 2011), CC BY 2.5 India",
            "license": "https://creativecommons.org/licenses/by/2.5/in/",
            "source": "https://github.com/datameet/maps",
            "districts": sorted(merged.values(), key=lambda d: d["name"]),
        }
        path = os.path.join(out_dir, f"{key}.json")
        with open(path, "w") as f:
            json.dump(out, f, separators=(",", ":"))
        pts = sum(len(r) for d in merged.values() for r in d["rings"])
        print(f"{key}: {len(merged)} districts, {pts} points, {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

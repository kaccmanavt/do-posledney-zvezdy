from __future__ import annotations

import argparse
import calendar
import csv
import json
import math
import urllib.request
from datetime import datetime
from pathlib import Path


ROOT = Path(__file__).resolve().parent
SOURCES = {2019: 665, 2020: 679, 2021: 663, 2022: 662, 2023: 661, 2024: 926, 2025: 1190}
CATALOG = "https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv"
RADIUS = 35
FIELD = {"raMin": 4.1, "raMax": 7.1, "decMin": -22.5, "decMax": 22.5}
PLACES = [
    {"key": "tokyo", "name": "Токио", "region": "Япония", "lat": 35.6762, "lon": 139.6503},
    {"key": "flagstaff", "name": "Флагстафф", "region": "Аризона, США", "lat": 35.1983, "lon": -111.6513},
    {"key": "phoenix", "name": "Финикс", "region": "Аризона, США", "lat": 33.4484, "lon": -112.0740},
    {"key": "new-york", "name": "Нью-Йорк", "region": "США", "lat": 40.7128, "lon": -74.0060},
    {"key": "berlin", "name": "Берлин", "region": "Германия", "lat": 52.5200, "lon": 13.4050},
    {"key": "prague", "name": "Прага", "region": "Чехия", "lat": 50.0755, "lon": 14.4378},
]
FAMILIAR_STARS = {
    27989: "Бетельгейзе",
    25336: "Беллатрикс",
    24436: "Ригель",
    27366: "Саиф",
    26727: "Альнитак",
    26311: "Альнилам",
    25930: "Минтака",
    26207: "Мейсса",
}


def fetch(path, url):
    if not path.exists():
        request = urllib.request.Request(url, headers={"User-Agent": "Orion-atlas/1.0"})
        with urllib.request.urlopen(request, timeout=60) as response:
            path.write_bytes(response.read())


def distance(lat, lon, centre):
    a, b = map(math.radians, (lat, centre["lat"]))
    dlon = math.radians(lon - centre["lon"])
    arc = math.sin((b - a) / 2) ** 2 + math.cos(a) * math.cos(b) * math.sin(dlon / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, arc)))


def solar_altitude(utc, lat, lon):
    """Approximate solar elevation following NOAA's General Solar Position Calculations."""
    time = utc.hour + utc.minute / 60 + utc.second / 3600
    day = utc.timetuple().tm_yday
    gamma = math.tau / (365 + calendar.isleap(utc.year)) * (day - 1 + (time - 12) / 24)
    sin, cos = math.sin, math.cos
    equation = 229.18 * (
        0.000075 + 0.001868 * cos(gamma) - 0.032077 * sin(gamma)
        - 0.014615 * cos(2 * gamma) - 0.040849 * sin(2 * gamma)
    )
    declination = (
        0.006918 - 0.399912 * cos(gamma) + 0.070257 * sin(gamma)
        - 0.006758 * cos(2 * gamma) + 0.000907 * sin(2 * gamma)
        - 0.002697 * cos(3 * gamma) + 0.00148 * sin(3 * gamma)
    )
    solar_minutes = (60 * time + equation + 4 * lon) % 1440
    hour_angle = math.radians(solar_minutes / 4 - 180)
    latitude = math.radians(lat)
    cos_zenith = sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(hour_angle)
    return math.degrees(math.asin(max(-1, min(1, cos_zenith))))


def extract_nights(cache):
    records = {}
    for year, source_id in SOURCES.items():
        path = cache / f"{year}.csv"
        fetch(path, f"https://globeatnight.org/documents/{source_id}/GaN{year}.csv")
        with path.open(encoding="utf-8-sig", newline="") as file:
            for row in csv.DictReader(file):
                if (row["ObsType"], row["Constellation"], row["CloudCover"].strip().lower()) != ("GAN", "Orion", "clear"):
                    continue
                try:
                    local = datetime.fromisoformat(f"{row['LocalDate']}T{row['LocalTime']}")
                    utc = datetime.fromisoformat(f"{row['UTDate']}T{row['UTTime']}")
                    magnitude = int(row["LimitingMag"])
                    lat, lon = float(row["Latitude"]), float(row["Longitude"])
                except (TypeError, ValueError):
                    continue
                if local.year not in SOURCES or local.month > 3 or not 1 <= magnitude <= 7:
                    continue
                if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                    continue
                nearest = min(PLACES, key=lambda city: distance(lat, lon, city))
                if distance(lat, lon, nearest) > RADIUS or solar_altitude(utc, lat, lon) > -18:
                    continue
                if row["ID"]:
                    records.setdefault(row["ID"], [
                        row["ID"], nearest["key"], local.date().isoformat(),
                        local.strftime("%H:%M"), magnitude,
                    ])
    return sorted(records.values(), key=lambda row: (row[2], row[3], int(row[0])))


def extract_stars(cache):
    path = cache / "hygdata_v41.csv"
    fetch(path, CATALOG)
    result = []
    with path.open(encoding="utf-8-sig", newline="") as file:
        for row in csv.DictReader(file):
            try:
                ra, dec, mag = (float(row[key]) for key in ("ra", "dec", "mag"))
                hip = int(row["hip"]) if row["hip"] else None
                color = float(row["ci"]) if row["ci"] else None
            except (TypeError, ValueError):
                continue
            if FIELD["raMin"] <= ra <= FIELD["raMax"] and FIELD["decMin"] <= dec <= FIELD["decMax"] and mag <= 7:
                result.append([hip, ra, dec, mag, color, FAMILIAR_STARS.get(hip, "")])
    return sorted(result, key=lambda row: -row[3])


def output(records, stars):
    (ROOT / "assets").mkdir(exist_ok=True)
    (ROOT / "data").mkdir(exist_ok=True)
    night_data = {"years": list(SOURCES), "radius": RADIUS, "places": PLACES, "records": records}
    star_data = {"field": FIELD, "stars": stars}
    for path, variable, data, credit in (
        ("observations.js", "NIGHT_DATA", night_data, "Globe at Night (NSF NOIRLab), CC BY 4.0; filtered by this project."),
        ("orion.js", "ORION_DATA", star_data, "Derived from HYG v4.1 by David Nash / Astronomy Nexus; CC BY-SA 4.0."),
    ):
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        (ROOT / "assets" / path).write_text(f"/* {credit} */\nwindow.{variable} = {payload};\n", encoding="utf-8")
    for path, header, rows in (
        ("observations.csv", ["gan_id", "area", "local_date", "local_time", "limiting_magnitude"], records),
        ("orion.csv", ["hip", "right_ascension_hours", "declination_degrees", "visual_magnitude", "b_v", "name_ru"], stars),
    ):
        with (ROOT / "data" / path).open("w", encoding="utf-8-sig", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(header)
            writer.writerows(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build filtered observations and the star field.")
    parser.add_argument("--cache", type=Path, default=ROOT / ".cache", help="Directory for downloaded catalogs.")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    observations = extract_nights(args.cache)
    catalog = extract_stars(args.cache)
    if not observations or not set(FAMILIAR_STARS).issubset({star[0] for star in catalog}):
        raise SystemExit("The observation or star catalog was incomplete.")
    output(observations, catalog)
    print(f"{len(observations)} observations, {len(catalog)} catalog stars")

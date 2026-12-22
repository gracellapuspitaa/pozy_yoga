"""Install the JSON v1 payload of a Colab bundle into public/poses."""
import argparse
import json
import math
import re
import shutil
import tempfile
from pathlib import Path
from zipfile import ZipFile

from jsonschema import Draft7Validator

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r"[a-z]+(?:-[a-z]+)*")


def validate_bundle(archive, folder):
    if archive.testzip() is not None:
        raise ValueError("ZIP rusak.")
    index_path = f"{folder}/index.json"
    if index_path not in archive.namelist():
        raise ValueError(f"{index_path} tidak tersedia. Periksa laporan kesiapan di ZIP.")
    index = json.loads(archive.read(index_path))
    if not isinstance(index, list) or not index:
        raise ValueError("Katalog kosong atau formatnya salah.")
    schema = json.loads((ROOT / "scripts/asana-v1.schema.json").read_text())
    validator = Draft7Validator(schema)
    payload = {"index.json": archive.read(index_path)}
    for item in index:
        slug = item["id"]
        if not isinstance(slug, str) or not SLUG.fullmatch(slug) or f"{slug}.json" in payload:
            raise ValueError("ID pose invalid atau duplikat.")
        name = f"{slug}.json"
        raw = archive.read(f"{folder}/{name}")
        pose = json.loads(raw)
        validator.validate(pose)
        if (slug, item["name"], item["stageCount"]) != (pose["asanaId"], pose["name"], len(pose["steps"])):
            raise ValueError(f"Katalog dan data pose berbeda pada {slug}.")
        for number, step in enumerate(pose["steps"], 1):
            if step["datasetStep"] != number or len({f["id"] for f in step["features"]}) != len(step["features"]):
                raise ValueError(f"Urutan tahap atau ID fitur tidak valid pada {slug}.")
            for vector in step["templates"]:
                if len(vector) != len(step["features"]) or any(
                    not math.isfinite(value) or (feature["type"] == "angleDegrees" and value > 180)
                    for feature, value in zip(step["features"], vector)
                ):
                    raise ValueError(f"Template tidak valid pada {slug}, tahap {number}.")
        payload[name] = raw
    return payload


def install(payload):
    public = ROOT / "public"
    target = public / "poses"
    with tempfile.TemporaryDirectory(prefix=".pose-import-", dir=ROOT) as temporary:
        temp = Path(temporary)
        staged = temp / "new"
        staged.mkdir()
        for name, raw in payload.items():
            (staged / name).write_bytes(raw)
        backup = temp / "previous"
        if target.exists():
            target.rename(backup)
        try:
            staged.rename(target)
        except OSError:
            if backup.exists():
                shutil.move(backup, target)
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path)
    parser.add_argument("--review", action="store_true", help="Impor poses-tinjau untuk uji lokal.")
    options = parser.parse_args()
    with ZipFile(options.bundle) as archive:
        payload = validate_bundle(archive, "poses-tinjau" if options.review else "poses")
    install(payload)
    print(f"{len(payload) - 1} pose JSON v1 terpasang.")


if __name__ == "__main__":
    main()

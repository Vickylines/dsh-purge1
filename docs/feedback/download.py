"""Build or verify the single-page download with Python and Node.js."""
from argparse import ArgumentParser
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

folder = Path(__file__).resolve().parent
target = folder / "Feedback.zip"
parser = ArgumentParser(description=__doc__)
parser.add_argument("--check", action="store_true", help="check an existing download")
args = parser.parse_args()
with TemporaryDirectory() as temp:
    output = Path(temp) / "feedback.html"
    run(["node", str(folder / "bundle.mjs"), str(output)], check=True)
    content = output.read_bytes()

if not args.check:
    with ZipFile(target, "w") as download:
        item = ZipInfo("feedback.html", (2026, 12, 29, 0, 0, 0))
        download.writestr(item, content, compress_type=ZIP_DEFLATED, compresslevel=9)

with ZipFile(target) as download:
    if download.namelist() != ["feedback.html"] or download.read("feedback.html") != content:
        raise SystemExit("Rebuild Feedback.zip with python download.py")
print("Feedback.zip matches the local page")

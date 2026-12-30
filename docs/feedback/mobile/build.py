"""Build a local Android WebView fixture around the same single-file page."""
from argparse import ArgumentParser
from os import environ
from pathlib import Path
from shutil import which
from subprocess import run
from tempfile import TemporaryDirectory
from secrets import token_urlsafe
from zipfile import ZipFile

root = Path(__file__).resolve().parent
cli = ArgumentParser(description=__doc__)
cli.add_argument("output", type=Path, help="output APK for a disposable emulator")
cli.add_argument("--platform", default="36")
cli.add_argument("--tools", default="35.0.0")
args = cli.parse_args()
sdk = Path(environ["ANDROID_HOME"])
tools = sdk / "build-tools" / args.tools
api = sdk / "platforms" / ("android-" + args.platform) / "android.jar"


def build(work):
    def execute(tool, *options):
        program = which(tool, path=str(tools)) or which(tool)
        if program is None:
            raise SystemExit("Required command: " + tool)
        run([program, *map(str, options)], cwd=work, check=True)

    for name in ("assets", "classes", "dex"):
        (work / name).mkdir()
    execute("node", root.parent / "bundle.mjs", "assets/feedback.html")
    execute("javac", "--release", 8, "-encoding", "UTF-8", "-classpath", api,
            "-d", "classes", root / "Trial.java")
    execute("aapt2", "link", "-I", api, "--manifest", root / "AndroidManifest.xml",
            "-A", "assets", "-o", "unsigned.apk")
    execute("d8", "--min-api", 28, "--lib", api, "--output", "dex",
            *sorted((work / "classes").rglob("*.class")))
    with ZipFile(work / "unsigned.apk", "a") as archive:
        archive.write(work / "dex/classes.dex", "classes.dex")
    execute("zipalign", "-f", 4, "unsigned.apk", "aligned.apk")
    password = token_urlsafe(24)
    execute("keytool", "-genkeypair", "-keystore", "test.p12", "-alias", "fixture",
            "-storepass", password, "-keypass", password, "-dname", "CN=Local WebView fixture",
            "-keyalg", "RSA", "-keysize", 2048, "-validity", 7)
    execute("apksigner", "sign", "--ks", "test.p12", "--ks-key-alias", "fixture",
            "--ks-pass", "pass:" + password, "--out", args.output.resolve(), "aligned.apk")
    execute("apksigner", "verify", args.output.resolve())


with TemporaryDirectory() as temp:
    build(Path(temp))

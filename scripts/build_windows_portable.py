"""Build the AERIUM Windows x64 portable ZIP from pinned distribution inputs."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT=Path(__file__).resolve().parents[1]
PYTHON_SHA="76f238f606250c87c6beac75dccd35ee99070a13490555936abb6cb64ecce3d0"
LLAMA_SHA="b43d389cee2c8226da4265bbc4a2d613dcfd72168bf6b30c9c774db169171d4e"
MODEL_SHA="2e8040ceae7815abe0dcb3540b9995eaa1fa0d2ca9e797d0a635ae4433c68c2d"
AI_FILES={"llama-server.exe","llama-server-impl.dll","llama-common.dll","llama.dll","mtmd.dll",
          "ggml.dll","ggml-base.dll","ggml-rpc.dll","libomp.dll","LICENSE-LLVM-OpenMP"}
REDIST_FILES=("msvcp140.dll","vcruntime140.dll","vcruntime140_1.dll")
SKIP=shutil.ignore_patterns("node_modules","__pycache__",".pio",".env",".env.*","*.pyc")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


def verify(path, expected):
    if digest(path)!=expected:
        raise ValueError(f"{path.name} differs from the pinned SHA-256")


def stage_bundle(args, folder):
    verify(args.python_zip,PYTHON_SHA)
    verify(args.llama_zip,LLAMA_SHA)
    verify(args.weights,MODEL_SHA)
    runtime=folder/"runtime"
    with ZipFile(args.python_zip) as archive:
        archive.extractall(runtime)
    (runtime/"python313._pth").write_text("python313.zip\n.\nLib/site-packages\n../app\nimport site\n",encoding="ascii")
    subprocess.run([sys.executable,"-m","pip","install","--disable-pip-version-check","--no-index",
        "--only-binary=:all:","--require-hashes","--platform","win_amd64","--abi","cp313",
        "--python-version","313","--implementation","cp","--no-compile",
        "--find-links",str(args.wheelhouse),"--target",str(runtime/"Lib/site-packages"),
        "-r",str(ROOT/"requirements.lock")],check=True)
    app=folder/"app"
    app.mkdir()
    for name in ("web","services","firmware","docs","scripts","extensions","apps"):
        shutil.copytree(ROOT/name,app/name,ignore=SKIP)
    for name in ("LICENSE","README.md","THIRD_PARTY.md","requirements.lock",".env.example","run.py"):
        shutil.copy2(ROOT/name,app/name)
    shutil.copy2(ROOT/"docs/windows-portable.md",folder/"START HERE.md")
    ai=folder/"ai"
    ai.mkdir()
    with ZipFile(args.llama_zip) as archive:
        chosen={name for name in archive.namelist() if name in AI_FILES or name.startswith("ggml-cpu-") and name.endswith(".dll")}
        assert AI_FILES <= chosen
        for name in chosen:
            archive.extract(name,ai)
    for name in REDIST_FILES:
        shutil.copy2(args.redist_dlls/(name+"_amd64"),ai/name)
    shutil.copy2(args.llama_license,ai/"LICENSE-llama.cpp.txt")
    shutil.copy2(args.model_license,ai/"LICENSE-SmolLM2.txt")
    shutil.copy2(args.weights,ai/"aerium-local.gguf")
    subprocess.run([str(args.go),"build","-trimpath","-ldflags=-s -w -H=windowsgui","-o",
                    str(folder/"AERIUM.exe"),str(ROOT/"apps/portable/launcher_windows.go")],
                   env={**os.environ,"GOOS":"windows","GOARCH":"amd64","CGO_ENABLED":"0"},check=True)
    if (folder/"AERIUM.exe").read_bytes()[:2]!=b"MZ":
        raise ValueError("Windows launcher is missing the PE signature")


def write_archive(folder,destination):
    with ZipFile(destination,"w",ZIP_DEFLATED,compresslevel=5) as archive:
        for path in sorted(folder.rglob("*")):
            relative=path.relative_to(folder)
            if path.is_file() and relative.parts[0]!="data" and "__pycache__" not in relative.parts and path.suffix not in {".pyc",".log"}:
                archive.write(path,"AERIUM/"+relative.as_posix())
    with ZipFile(destination) as archive:
        if archive.testzip() is not None:
            raise ValueError("Archive CRC validation failed")
        print(f"Verified {len(archive.namelist())} archive members")
    print(f"SHA-256 {digest(destination)}")


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    for name in ("python-zip","llama-zip","weights","wheelhouse","redist-dlls","llama-license","model-license","go","output"):
        cli.add_argument("--"+name,type=lambda s:Path(s).resolve(),required=True)
    cli.add_argument("--stage",type=lambda s:Path(s).resolve(),help="Keep a launchable staging directory at this new path")
    parsed=cli.parse_args()
    with tempfile.TemporaryDirectory(prefix="aerium-win-stage-") as temp:
        folder=parsed.stage or Path(temp)/"bundle"
        folder.mkdir(parents=True)
        stage_bundle(parsed,folder)
        write_archive(folder,parsed.output)

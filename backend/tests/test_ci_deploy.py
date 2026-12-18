"""The forced command of the CI deploy key hands release.sh one image of this repository."""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "deploy/demo/ci-deploy.sh"
REPOSITORY = "ghcr.io/viacheslavdanilov/layerwise-demo"
DIGEST = "a" * 64


@pytest.fixture
def server(tmp_path: Path) -> Path:
    """A copy of the script beside a stub release.sh that records its arguments."""
    shutil.copy(SCRIPT, tmp_path / "ci-deploy.sh")
    stub = tmp_path / "release.sh"
    stub.write_text(
        '#!/usr/bin/env bash\nprintf \'%s\\n\' "$#" "$@" > "$(dirname "$0")/called"\n'
    )
    stub.chmod(0o755)
    return tmp_path


def run(
    server: Path, command: str | None, *args: str
) -> subprocess.CompletedProcess[str]:
    env = {k: v for k, v in os.environ.items() if k != "SSH_ORIGINAL_COMMAND"}
    if command is not None:
        env["SSH_ORIGINAL_COMMAND"] = command
    return subprocess.run(
        ["bash", str(server / "ci-deploy.sh"), *args],
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )


def test_releases_an_image_of_this_repository_by_digest(server: Path):
    image = f"{REPOSITORY}@sha256:{DIGEST}"
    result = run(server, image)
    assert result.returncode == 0, result.stderr
    assert (server / "called").read_text().splitlines() == ["1", image]


@pytest.mark.parametrize(
    "command",
    [
        None,
        "",
        f"{REPOSITORY}:latest",
        f"{REPOSITORY}:main@sha256:{DIGEST}",
        f"ghcr.io/someone/layerwise-demo@sha256:{DIGEST}",
        f"ghcr.io/viacheslavdanilov/other@sha256:{DIGEST}",
        f"docker.io/viacheslavdanilov/layerwise-demo@sha256:{DIGEST}",
        f"ghcr.io/viacheslavdanilov/layerwise-demo/extra@sha256:{DIGEST}",
        f"ghcrXio/viacheslavdanilov/layerwise-demo@sha256:{DIGEST}",
        f"{REPOSITORY}@sha256:{'A' * 64}",
        f"{REPOSITORY}@sha256:{DIGEST[:-1]}",
        f"{REPOSITORY}@sha256:{DIGEST}0",
        f"{REPOSITORY}@sha256:{DIGEST} --extra",
        f"{REPOSITORY}@sha256:{DIGEST}\n",
        f"{REPOSITORY}@sha256:{DIGEST}\nrm -rf /",
        f"{REPOSITORY}@sha256:{DIGEST};id",
        f"{REPOSITORY}@sha256:{DIGEST}\r",
        f" {REPOSITORY}@sha256:{DIGEST}",
        "-",
        "bash",
    ],
)
def test_refuses_anything_else_and_runs_nothing(server: Path, command: str | None):
    result = run(server, command)
    assert result.returncode == 2
    assert "sha256" in result.stderr
    assert not (server / "called").exists()


def test_refuses_an_argument_even_with_a_good_command(server: Path):
    result = run(server, f"{REPOSITORY}@sha256:{DIGEST}", "--extra")
    assert result.returncode == 2
    assert not (server / "called").exists()


def test_a_locale_sent_by_the_client_does_not_widen_the_digest(
    server: Path, monkeypatch
):
    monkeypatch.setenv("LC_ALL", "en_US.UTF-8")
    result = run(server, f"{REPOSITORY}@sha256:{'f' * 63}\u00e9")
    assert result.returncode == 2
    assert not (server / "called").exists()

#!/usr/bin/env python3
"""Zero-config Google Colab / local launcher for H_gph CGP Studio.

Usage right after cloning:
    !rm -rf /content/H_gph-CGP-Studio
    !git clone https://github.com/primetechsecuritysolution-glitch/H_gph-CGP-Studio.git /content/H_gph-CGP-Studio
    %run /content/H_gph-CGP-Studio/scripts/colab_launcher.py
"""

from __future__ import annotations

import json
import os
import re
import signal
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def load_gemini_key() -> str:
    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if env_key:
        return env_key
    try:
        from google.colab import userdata  # type: ignore

        secret = (userdata.get("GEMINI_API_KEY") or "").strip()
        if secret:
            return secret
    except Exception:
        pass
    dot_env = ROOT_DIR / ".env"
    if dot_env.exists():
        try:
            for line in dot_env.read_text(encoding="utf-8").splitlines():
                match = re.match(r'^\s*GEMINI_API_KEY\s*=\s*(.+?)\s*$', line)
                if match:
                    raw = match.group(1).strip().strip('"').strip("'")
                    if raw and raw != "MY_GEMINI_API_KEY":
                        return raw
        except Exception:
            pass
    return ""


def write_env_file(api_key: str, port: int) -> None:
    lines = [f"PORT={port}", "NODE_ENV=production"]
    if api_key:
        lines.append(f"GEMINI_API_KEY={json.dumps(api_key)}")
    (ROOT_DIR / ".env").write_text("\n".join(lines) + "\n", encoding="utf-8")


def stop_existing_server() -> None:
    pid_file = Path("/tmp/hgph-server.pid")
    if pid_file.exists():
        try:
            old_pid = int(pid_file.read_text(encoding="utf-8").strip())
            os.kill(old_pid, signal.SIGTERM)
            time.sleep(0.5)
        except Exception:
            pass
        try:
            pid_file.unlink()
        except Exception:
            pass
    try:
        subprocess.run(["pkill", "-f", "node server.ts"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(0.3)
    except Exception:
        pass


def main() -> None:
    required_bootstrap = ROOT_DIR / "scripts" / "colab-bootstrap.sh"
    required_server = ROOT_DIR / "server.ts"
    if not required_bootstrap.exists() or not required_server.exists():
        raise FileNotFoundError(
            f"Incomplete repository in {ROOT_DIR}. Ensure all repository files are pushed before launching."
        )

    os.chdir(ROOT_DIR)
    port = int(os.environ.get("PORT", "3000"))
    api_key = load_gemini_key()

    env = os.environ.copy()
    env["PORT"] = str(port)
    env["NODE_ENV"] = "production"
    if api_key:
        env["GEMINI_API_KEY"] = api_key

    write_env_file(api_key, port)
    print(
        f"[H_gph CGP Studio] Repo: {ROOT_DIR} | GEMINI_API_KEY configured: {bool(api_key)}"
    )

    subprocess.run(
        ["bash", str(required_bootstrap), "--build-only"],
        check=True,
        env=env,
    )

    stop_existing_server()

    log_path = Path("/tmp/hgph-server.log")
    log_handle = log_path.open("a", encoding="utf-8")
    proc = subprocess.Popen(
        ["node", "server.ts"],
        cwd=str(ROOT_DIR),
        env=env,
        stdout=log_handle,
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    Path("/tmp/hgph-server.pid").write_text(str(proc.pid), encoding="utf-8")

    health_url = f"http://127.0.0.1:{port}/api/health"
    healthy = False
    for _ in range(40):
        if proc.poll() is not None:
            break
        try:
            with urllib.request.urlopen(health_url, timeout=1.5) as resp:
                if resp.status == 200:
                    print("Server Health:", resp.read().decode("utf-8"))
                    healthy = True
                    break
        except Exception:
            time.sleep(0.5)

    if not healthy:
        tail = log_path.read_text(encoding="utf-8", errors="replace")[-1500:]
        raise RuntimeError(
            f"H_gph CGP Studio failed to respond on port {port}.\n{tail}"
        )

    try:
        from google.colab import output  # type: ignore

        proxy_url = output.eval_js(f"google.colab.kernel.proxyPort({port})")
        print(f"Live Colab App URL: {proxy_url}")
        output.serve_kernel_port_as_iframe(port, height=820)
    except ImportError:
        print(f"Local Server URL: http://127.0.0.1:{port} (PID {proc.pid})")


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as exc:
        print(f"Bootstrap failed with exit code {exc.returncode}", file=sys.stderr)
        sys.exit(exc.returncode)

import os
import json
import html
import sqlite3
import subprocess
import shutil
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

DB = os.getenv("CLOUDWEAVE_DB", "cloudweave.db")
DATA_DIR = Path(DB).parent / "deployments"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def connect():
    db = sqlite3.connect(DB)
    db.row_factory = sqlite3.Row
    return db


def initialize():
    with connect() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS deployments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                environment TEXT NOT NULL,
                provider TEXT NOT NULL,
                service TEXT NOT NULL,
                pipeline TEXT NOT NULL,
                hypervisor TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Pending configuration',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        columns = {row["name"] for row in db.execute("PRAGMA table_info(deployments)")}
        migrations = {
            "application_name": "TEXT NOT NULL DEFAULT 'CloudWeave Application'",
            "targets": "TEXT NOT NULL DEFAULT '[]'",
            "port": "INTEGER",
            "url": "TEXT",
            "container_id": "TEXT",
            "deployment_error": "TEXT"
        }
        for name, definition in migrations.items():
            if name not in columns:
                db.execute(f"ALTER TABLE deployments ADD COLUMN {name} {definition}")

        db.execute("""
            CREATE TABLE IF NOT EXISTS firewall_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                port INTEGER NOT NULL,
                protocol TEXT NOT NULL,
                source_ip TEXT NOT NULL,
                action TEXT NOT NULL DEFAULT 'ALLOW'
            )
        """)


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize()
    yield


app = FastAPI(
    title="CloudWeave API",
    description="Hybrid Cloud Deployment and Orchestration Platform",
    version="2.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class DeploymentRequest(BaseModel):
    application_name: str = Field(min_length=1, max_length=60)
    targets: list[str] = Field(default_factory=list)
    environment: str
    provider: str
    service: str
    pipeline: str = "Jenkins"
    hypervisor: str = "VirtualBox"


class DeploymentUpdate(BaseModel):
    application_name: str = Field(min_length=1, max_length=60)


class FirewallRule(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    port: int = Field(ge=1, le=65535)
    protocol: str
    source_ip: str
    action: str = "ALLOW"


def update_deployment(deployment_id, **values):
    if not values:
        return
    assignments = ", ".join(f"{key}=?" for key in values)
    with connect() as db:
        db.execute(
            f"UPDATE deployments SET {assignments} WHERE id=?",
            (*values.values(), deployment_id)
        )


def get_deployment(deployment_id):
    with connect() as db:
        row = db.execute(
            "SELECT * FROM deployments WHERE id=?", (deployment_id,)
        ).fetchone()
        return dict(row) if row else None


def run_docker(args, timeout=180):
    result = subprocess.run(
        ["docker", *args],
        capture_output=True,
        text=True,
        timeout=timeout
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip() or "Docker command failed")
    return result.stdout.strip()


def deploy_private(deployment_id, application_name):
    container_name = f"cloudweave-app-{deployment_id}"
    app_dir = DATA_DIR / str(deployment_id)
    app_dir.mkdir(parents=True, exist_ok=True)

    safe_name = html.escape(application_name)
    page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{safe_name} | CloudWeave</title>
<style>
*{{box-sizing:border-box}}body{{margin:0;min-height:100vh;display:grid;
place-items:center;background:#0b1220;color:#e8eefc;font-family:Arial,sans-serif}}
main{{max-width:650px;padding:48px;text-align:center;background:#142238;
border:1px solid #29405f;border-radius:18px}}
h1{{font-size:36px}}p{{color:#a9bad2;line-height:1.7}}
span{{color:#6ee7b7;font-weight:bold}}
</style></head>
<body><main><p>CLOUDWEAVE APPLICATION</p>
<h1>{safe_name}</h1>
<p>Your application is running in a private Docker container
on the CloudWeave VirtualBox infrastructure.</p>
<p><span>DEPLOYMENT ACTIVE</span></p>
<p>Deployment ID: {deployment_id}</p>
</main></body></html>"""

    (app_dir / "index.html").write_text(page, encoding="utf-8")

    run_docker([
        "run", "-d",
        "--name", container_name,
        "--restart", "unless-stopped",
        "--network", "cloudweave_default",
        "nginx:alpine"
    ])

    try:
        run_docker([
            "cp",
            f"/app/data/deployments/{deployment_id}/index.html",
            f"{container_name}:/usr/share/nginx/html/index.html"
        ])
    except Exception:
        subprocess.run(
            ["docker", "rm", "-f", container_name],
            capture_output=True
        )
        raise

    inspect = json.loads(run_docker(["inspect", container_name]))[0]
    return {
        "port": 8090,
        "url": f"http://localhost:8090/app/{deployment_id}/",
        "container_id": inspect["Id"][:12]
    }

@app.get("/")
def home():
    return {"project": "CloudWeave", "status": "running"}


@app.get("/health")
def health():
    return {"status": "healthy", "backend": "FastAPI"}


@app.post("/api/deployments", status_code=201)
def create_deployment(item: DeploymentRequest):
    if item.environment not in ["Public", "Private", "Hybrid"]:
        raise HTTPException(400, "Invalid deployment environment")
    if item.pipeline != "Jenkins":
        raise HTTPException(400, "Only Jenkins is supported")

    targets = item.targets or (
        ["Public", "Private"] if item.environment == "Hybrid"
        else [item.environment]
    )

    if item.environment == "Hybrid" and set(targets) != {"Public", "Private"}:
        raise HTTPException(400, "Hybrid requires both Public and Private targets")
    if item.environment != "Hybrid" and targets != [item.environment]:
        raise HTTPException(400, "Targets must match the selected environment")

    if "Public" in targets and item.provider != "AWS":
        raise HTTPException(400, "The current public-cloud demo supports AWS simulation only")

    if "Private" in targets and item.hypervisor != "VirtualBox":
        raise HTTPException(400, "Private deployment currently supports VirtualBox only")

    if not item.application_name.strip():
        raise HTTPException(400, "Application name is required")

    with connect() as db:
        cursor = db.execute("""
            INSERT INTO deployments
            (application_name, targets, environment, provider, service,
             pipeline, hypervisor, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            item.application_name.strip(),
            json.dumps(targets),
            item.environment,
            "AWS (simulation)" if targets == ["Public"] else
            "AWS (simulation) + VirtualBox" if item.environment == "Hybrid" else
            "VirtualBox",
            item.service,
            item.pipeline,
            item.hypervisor,
            "Deploying"
        ))
        deployment_id = cursor.lastrowid

    try:
        result = {}
        if "Private" in targets:
            result = deploy_private(deployment_id, item.application_name.strip())

        if item.environment == "Public":
            status = "AWS simulation complete — no cloud resources created"
        elif item.environment == "Hybrid":
            status = "Private deployed; AWS public target simulated"
        else:
            status = "Deployed on VirtualBox"

        update_deployment(
            deployment_id,
            status=status,
            port=result.get("port"),
            url=result.get("url"),
            container_id=result.get("container_id")
        )
    except Exception as exc:
        update_deployment(
            deployment_id,
            status="Failed",
            deployment_error=str(exc)
        )
        raise HTTPException(500, f"Deployment failed: {exc}")

    return get_deployment(deployment_id)


@app.get("/api/deployments")
def list_deployments():
    with connect() as db:
        rows = db.execute(
            "SELECT * FROM deployments ORDER BY id DESC"
        ).fetchall()
        return [dict(row) for row in rows]


@app.put("/api/deployments/{deployment_id}")
def edit_deployment(deployment_id: int, item: DeploymentUpdate):
    if not get_deployment(deployment_id):
        raise HTTPException(404, "Deployment not found")
    update_deployment(deployment_id, application_name=item.application_name.strip())
    return get_deployment(deployment_id)


@app.delete("/api/deployments/{deployment_id}")
def remove_deployment(deployment_id: int):
    deployment = get_deployment(deployment_id)
    if not deployment:
        raise HTTPException(404, "Deployment not found")

    container_id = deployment.get("container_id")
    if container_id:
        try:
            run_docker(["rm", "-f", container_id])
        except RuntimeError as exc:
            raise HTTPException(500, f"Container cleanup failed: {exc}")

    app_dir = DATA_DIR / str(deployment_id)
    if app_dir.exists():
        shutil.rmtree(app_dir)

    with connect() as db:
        db.execute("DELETE FROM deployments WHERE id=?", (deployment_id,))

    return {"message": "Deployment deleted", "id": deployment_id}


@app.get("/api/firewall-rules")
def list_firewall_rules():
    with connect() as db:
        rows = db.execute(
            "SELECT * FROM firewall_rules ORDER BY id DESC"
        ).fetchall()
        return [dict(row) for row in rows]


@app.post("/api/firewall-rules", status_code=201)
def create_firewall_rule(item: FirewallRule):
    if item.protocol not in ["TCP", "UDP", "ICMP"]:
        raise HTTPException(400, "Protocol must be TCP, UDP or ICMP")
    if item.action not in ["ALLOW", "DENY"]:
        raise HTTPException(400, "Action must be ALLOW or DENY")

    with connect() as db:
        cursor = db.execute("""
            INSERT INTO firewall_rules
            (name, port, protocol, source_ip, action)
            VALUES (?, ?, ?, ?, ?)
        """, (item.name, item.port, item.protocol, item.source_ip, item.action))
        row = db.execute(
            "SELECT * FROM firewall_rules WHERE id=?",
            (cursor.lastrowid,)
        ).fetchone()
        return dict(row)


@app.put("/api/firewall-rules/{rule_id}")
def update_firewall_rule(rule_id: int, item: FirewallRule):
    if item.protocol not in ["TCP", "UDP", "ICMP"]:
        raise HTTPException(400, "Invalid protocol")
    if item.action not in ["ALLOW", "DENY"]:
        raise HTTPException(400, "Invalid action")

    with connect() as db:
        cursor = db.execute("""
            UPDATE firewall_rules
            SET name=?, port=?, protocol=?, source_ip=?, action=?
            WHERE id=?
        """, (
            item.name, item.port, item.protocol,
            item.source_ip, item.action, rule_id
        ))
        if cursor.rowcount == 0:
            raise HTTPException(404, "Firewall rule not found")
        row = db.execute(
            "SELECT * FROM firewall_rules WHERE id=?", (rule_id,)
        ).fetchone()
        return dict(row)


@app.delete("/api/firewall-rules/{rule_id}")
def delete_firewall_rule(rule_id: int):
    with connect() as db:
        cursor = db.execute(
            "DELETE FROM firewall_rules WHERE id=?", (rule_id,)
        )
        if cursor.rowcount == 0:
            raise HTTPException(404, "Firewall rule not found")
        return {"message": "Firewall rule deleted", "id": rule_id}

import os
import sqlite3
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

DB = os.getenv("CLOUDWEAVE_DB", "cloudweave.db")
os.makedirs(os.path.dirname(DB) or ".", exist_ok=True)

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
    version="1.0.0",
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
    environment: str
    provider: str
    service: str
    pipeline: str
    hypervisor: str = "VirtualBox"

class FirewallRule(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    port: int = Field(ge=1, le=65535)
    protocol: str
    source_ip: str
    action: str = "ALLOW"

@app.get("/")
def home():
    return {
        "project": "CloudWeave",
        "status": "running"
    }

@app.get("/health")
def health():
    return {"status": "healthy", "backend": "FastAPI"}

@app.post("/api/deployments", status_code=201)
def create_deployment(item: DeploymentRequest):
    if item.environment not in ["Public", "Private", "Hybrid"]:
        raise HTTPException(400, "Invalid deployment environment")

    if item.pipeline not in ["Jenkins", "Azure Pipelines"]:
        raise HTTPException(400, "Unsupported CI/CD pipeline")

    with connect() as db:
        cursor = db.execute("""
            INSERT INTO deployments
            (environment, provider, service, pipeline, hypervisor)
            VALUES (?, ?, ?, ?, ?)
        """, (item.environment, item.provider, item.service,
              item.pipeline, item.hypervisor))
        result = db.execute(
            "SELECT * FROM deployments WHERE id = ?", (cursor.lastrowid,)
        ).fetchone()
        return dict(result)

@app.get("/api/deployments")
def list_deployments():
    with connect() as db:
        rows = db.execute(
            "SELECT * FROM deployments ORDER BY id DESC"
        ).fetchall()
        return [dict(row) for row in rows]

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
        """, (item.name, item.port, item.protocol,
              item.source_ip, item.action))
        result = db.execute(
            "SELECT * FROM firewall_rules WHERE id = ?",
            (cursor.lastrowid,)
        ).fetchone()
        return dict(result)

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
        """, (item.name, item.port, item.protocol,
              item.source_ip, item.action, rule_id))

        if cursor.rowcount == 0:
            raise HTTPException(404, "Firewall rule not found")

        result = db.execute(
            "SELECT * FROM firewall_rules WHERE id=?", (rule_id,)
        ).fetchone()
        return dict(result)

@app.delete("/api/firewall-rules/{rule_id}")
def delete_firewall_rule(rule_id: int):
    with connect() as db:
        cursor = db.execute(
            "DELETE FROM firewall_rules WHERE id=?", (rule_id,)
        )
        if cursor.rowcount == 0:
            raise HTTPException(404, "Firewall rule not found")
        return {"message": "Firewall rule deleted", "id": rule_id}

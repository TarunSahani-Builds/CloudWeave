from fastapi import FastAPI

app = FastAPI(
    title="CloudWeave",
    description="Hybrid Cloud Deployment and Orchestration Platform",
    version="1.0.0"
)

@app.get("/")
def home():
    return {
        "project": "CloudWeave",
        "message": "Hybrid Cloud Management Platform",
        "status": "running"
    }

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "backend": "FastAPI"
    }

from dataclasses import asdict
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from triage import inspect

ROOT = Path(__file__).resolve().parent
SAMPLES = {
    "suspicious": "suspicious.eml",
    "legitimate": "legitimate.eml",
    "ordinary": "ordinary.eml",
}

app = FastAPI()


@app.get("/api/samples/{sample}")
def analyze_sample(sample: str):
    filename = SAMPLES.get(sample)
    if filename is None:
        raise HTTPException(status_code=404, detail="Unknown sample")
    findings = inspect((ROOT / "fixtures" / filename).read_bytes())
    return {"findings": [asdict(item) for item in findings]}


app.mount("/", StaticFiles(directory=ROOT / "dist", html=True), name="frontend")

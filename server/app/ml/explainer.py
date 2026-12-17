"""Deterministic risk explanations and optional LLM investigator case-brief formatting."""

from typing import Any

import httpx

from app.core.config import settings


def format_deterministic_case_brief(
    tx_doc: dict[str, Any],
    pred_doc: dict[str, Any],
) -> str:
    """Build a structured, deterministic case summary strictly from ML scores and drivers."""
    decision = str(pred_doc.get("decision", "review")).upper()
    fraud_prob = float(pred_doc.get("fraudProbability", 0.0)) * 100.0
    anomaly_score = float(pred_doc.get("anomalyScore", 0.0)) * 100.0
    amount = float(tx_doc.get("amount", 0.0))
    currency = tx_doc.get("currency", "INR")
    channel = tx_doc.get("channel", "unknown")
    category = tx_doc.get("merchantCategory", "unknown")
    country = tx_doc.get("country", "??")
    home_country = tx_doc.get("homeCountry", "??")

    drivers = pred_doc.get("topDrivers") or []
    driver_parts = [
        f"{d['feature']}={d['value']} ({d['contribution']:+.2f})"
        for d in drivers[:3]
    ]
    reasons = pred_doc.get("anomalyReasons") or []

    lines = [
        f"Policy Decision: {decision} (Calibrated Fraud Risk: {fraud_prob:.1f}%, Anomaly Score: {anomaly_score:.1f}%).",
        f"Transaction: {amount:.2f} {currency} via {channel} in {category} ({country} vs home {home_country}).",
    ]
    if driver_parts:
        lines.append("Top Model Drivers: " + "; ".join(driver_parts) + ".")
    if reasons:
        lines.append("Anomaly Flags: " + "; ".join(reasons) + ".")
    return " ".join(lines)


async def generate_llm_case_brief(
    tx_doc: dict[str, Any],
    pred_doc: dict[str, Any],
) -> dict[str, Any]:
    """Summarize ML evidence into a concise investigator brief using an optional LLM.

    The LLM receives ONLY pre-computed scores, drivers, and transaction metadata; it never
    computes or overrides fraud probabilities or decisions.
    """
    deterministic_brief = format_deterministic_case_brief(tx_doc, pred_doc)
    if not settings.llm_api_key:
        return {"brief": deterministic_brief, "source": "deterministic_template"}

    prompt = (
        "You are assisting a financial fraud investigator. Summarize the pre-computed ML risk "
        "evidence below into 2-3 concise, factual sentences for a case log. Do not invent any "
        "numbers or change the decision.\n\n"
        f"Evidence:\n{deterministic_brief}"
    )

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                f"{settings.llm_base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.llm_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.llm_model,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.2,
                    "max_tokens": 180,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = data["choices"][0]["message"]["content"].strip()
            if text:
                return {"brief": text, "source": f"llm:{settings.llm_model}"}
    except Exception:
        pass

    return {"brief": deterministic_brief, "source": "deterministic_fallback"}

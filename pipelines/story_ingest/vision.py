"""Bounded Ollama adapter and evidence validation. No implicit model download."""
from __future__ import annotations
import base64
import json
import math
import urllib.request
import urllib.error

SCHEMA = {
    "type": "object", "properties": {
        "scene": {"type": "string"},
        "actions": {"type": "array", "items": {"type": "object", "properties": {"description": {"type": "string"}, "evidence": {"type": "string"}}, "required": ["description", "evidence"]}},
        "characters": {"type": "array", "items": {"type": "object", "properties": {"id": {"type": "string"}, "name": {"type": ["string", "null"]}, "appearance": {"type": "string"}, "bbox": {"type": "array", "items": {"type": "number"}, "minItems": 4, "maxItems": 4}, "name_evidence": {"type": ["string", "null"]}}, "required": ["id", "name", "appearance", "bbox", "name_evidence"]}},
        "uncertainties": {"type": "array", "items": {"type": "string"}},
    }, "required": ["scene", "actions", "characters", "uncertainties"],
}
SUMMARY_SCHEMA = {"type": "object", "properties": {"summary": {"type": "string"}, "facts": {"type": "array", "items": {"type": "object", "properties": {"description": {"type": "string"}, "evidence_ids": {"type": "array", "items": {"type": "string"}}}, "required": ["description", "evidence_ids"]}}, "uncertainties": {"type": "array", "items": {"type": "string"}}}, "required": ["summary", "facts", "uncertainties"]}


class BackendUnavailable(RuntimeError):
    pass


class Ollama:
    def __init__(self, config):
        self.config = config
        self.base = config["url"].rstrip("/")
        self.identity = None

    def request(self, route, body=None, timeout=None):
        req = urllib.request.Request(self.base + route, data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout or self.config.get("timeout", 240)) as response:
                payload = response.read(8 * 1024 * 1024 + 1)
                if len(payload) > 8 * 1024 * 1024:
                    raise ValueError("Backend response exceeds byte limit")
                return json.loads(payload)
        except urllib.error.HTTPError as exc:
            try: detail = str(json.loads(exc.read(2048)).get("error", "request rejected"))[:250]
            except (ValueError, OSError): detail = "request rejected"
            raise BackendUnavailable("Model API HTTP %s: %s" % (exc.code, detail)) from exc
        except (OSError, ValueError) as exc:
            raise BackendUnavailable("Model API request failed: %s" % str(exc)[:180]) from exc

    def verify(self):
        tags = self.request("/api/tags", timeout=15)
        model = next((item for item in tags.get("models", []) if item.get("name") == self.config["model"]), None)
        if not model:
            raise BackendUnavailable("Configured model is not installed; automatic pulls are disabled")
        show = self.request("/api/show", {"model": self.config["model"]}, timeout=15)
        if "vision" not in show.get("capabilities", []):
            raise BackendUnavailable("Configured model does not advertise vision capability")
        self.identity = {"name": model["name"], "digest": model["digest"], "capabilities": show["capabilities"]}
        return self.identity

    def generate(self, prompt, schema, image=None, predict=None, temperature=0):
        if not self.identity:
            self.verify()
        body = {"model": self.config["model"], "prompt": prompt, "format": schema, "stream": False, "think": False,
                "keep_alive": self.config.get("keep_alive", "3m"),
                "options": {"temperature": temperature, "seed": 7, "num_ctx": self.config.get("context", 8192), "num_predict": predict or self.config.get("predict", 650), "num_thread": self.config.get("threads", 8)}}
        if image is not None:
            body["images"] = [base64.b64encode(image).decode("ascii")]
        result = self.request("/api/generate", body)
        if not result.get("done"):
            raise ValueError("Backend did not finish generation")
        if result.get("done_reason") == "length":
            raise ValueError("Structured generation reached its token limit")
        try:
            parsed = json.loads(result.get("response", ""))
        except ValueError as exc:
            raise ValueError("Backend returned incomplete/non-JSON structured output") from exc
        return parsed, {"model": self.identity, "eval_count": result.get("eval_count"), "total_duration_ns": result.get("total_duration"), "prompt_version": "comic-evidence-v1"}


def validate_observation(value):
    if not isinstance(value, dict) or not isinstance(value.get("scene"), str) or len(value["scene"]) > 4000:
        raise ValueError("Invalid visual scene")
    for field in ("actions", "characters", "uncertainties"):
        if not isinstance(value.get(field), list) or len(value[field]) > 30:
            raise ValueError("Invalid visual list: " + field)
    if any(not isinstance(x, str) for x in value["uncertainties"]):
        raise ValueError("Invalid uncertainty record")
    for action in value["actions"]:
        if not isinstance(action, dict) or not all(isinstance(action.get(x), str) for x in ("description", "evidence")):
            raise ValueError("Invalid action evidence")
    ids = set()
    for actor in value["characters"]:
        if not isinstance(actor, dict) or not isinstance(actor.get("id"), str) or not actor["id"] or actor["id"] in ids:
            raise ValueError("Missing or duplicate local character ID")
        ids.add(actor["id"])
        if not isinstance(actor.get("appearance"), str):
            raise ValueError("Invalid character appearance")
        box = actor.get("bbox")
        if not isinstance(box, list) or len(box) != 4 or any(isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or not 0 <= x <= 1000 for x in box) or box[0] >= box[2] or box[1] >= box[3]:
            raise ValueError("Character box is not normalized xyxy")
        if actor.get("name") is not None and (not isinstance(actor["name"], str) or not isinstance(actor.get("name_evidence"), str) or not actor["name_evidence"].strip()):
            raise ValueError("Named character has no explicit visible name evidence")
    return value


def repair_observation(value):
    """Drop claims that cannot be supported instead of losing the whole region. Never adds anything."""
    if not isinstance(value, dict) or not isinstance(value.get("characters"), list):
        return value
    kept, ids, repairs = [], set(), 0
    for actor in value["characters"]:
        box = actor.get("bbox") if isinstance(actor, dict) else None
        usable = (isinstance(box, list) and len(box) == 4 and all(not isinstance(x, bool) and isinstance(x, (int, float)) and 0 <= x <= 1000 for x in box)
                  and box[0] < box[2] and box[1] < box[3] and isinstance(actor.get("id"), str) and bool(actor["id"]) and actor["id"] not in ids
                  and isinstance(actor.get("appearance"), str))
        if not usable or len(kept) >= 12:
            repairs += 1
            continue
        if actor.get("name") is not None and not (isinstance(actor.get("name_evidence"), str) and actor["name_evidence"].strip()):
            actor = {**actor, "name": None, "name_evidence": None}
            repairs += 1
        ids.add(actor["id"])
        kept.append(actor)
    return {**value, "characters": kept, "repairs": repairs} if repairs else value


def repair_summary(value, allowed_ids):
    """Keep only references that exist; a fact left with none is dropped."""
    if not isinstance(value, dict) or not isinstance(value.get("facts"), list):
        return value
    facts = []
    for fact in value["facts"]:
        refs = fact.get("evidence_ids") if isinstance(fact, dict) else None
        known = [ref for ref in refs if isinstance(ref, str) and ref in allowed_ids] if isinstance(refs, list) else []
        if known:
            facts.append({**fact, "evidence_ids": known})
    return {**value, "facts": facts}


def validate_summary(value, allowed_ids):
    if not isinstance(value, dict) or not isinstance(value.get("summary"), str) or not isinstance(value.get("facts"), list) or not isinstance(value.get("uncertainties"), list):
        raise ValueError("Invalid chapter synthesis")
    if len(value["summary"].split()) > 220:
        raise ValueError("Chapter summary exceeds concise-summary word budget")
    for fact in value["facts"]:
        refs = fact.get("evidence_ids") if isinstance(fact, dict) else None
        if not isinstance(fact, dict) or not isinstance(fact.get("description"), str) or not isinstance(refs, list) or not refs or any(not isinstance(ref, str) or ref not in allowed_ids for ref in refs):
            raise ValueError("Chapter fact has missing or invented evidence references")
    if any(not isinstance(x, str) for x in value["uncertainties"]):
        raise ValueError("Invalid chapter uncertainty")
    return value

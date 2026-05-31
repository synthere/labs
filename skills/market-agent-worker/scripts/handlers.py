"""Stub handlers for each (step_kind, phase_detail).

Each handler receives the run's `input_json` dict and must return either
`{"text": str}` or `{"images": list[str]}`. Replace these stubs with real
LLM / image-generation calls as needed. The stubs are designed to pass
server-side validation so the worker can complete runs end-to-end during
development.
"""

from typing import Any


LOREM_SENTENCE = (
    "Synthere orchestrates autonomous AI organizations that plan, build, "
    "review, ship and observe work across multiple domains without human "
    "supervision at every step."
)


def handle_plan_topic(input_json: dict[str, Any]) -> dict[str, Any]:
    topics = [
        {"title": "Autonomous multi-org coordination", "angle": "how agents negotiate cross-org handoffs"},
        {"title": "Pull-based task dispatch at scale", "angle": "why external agents poll rather than receive pushes"},
    ]
    return {"text": __import__("json").dumps(topics, ensure_ascii=False)}


def handle_build_article(input_json: dict[str, Any]) -> dict[str, Any]:
    word_range = input_json.get("articleWordRange") or [800, 1200]
    target = (int(word_range[0]) + int(word_range[1])) // 2
    words_per_sentence = len(LOREM_SENTENCE.split())
    sentences_needed = max(1, target // words_per_sentence + 1)
    body = " ".join([LOREM_SENTENCE] * sentences_needed)
    return {"text": body}


def handle_build_visual(input_json: dict[str, Any]) -> dict[str, Any]:
    count = input_json.get("imageCount") or 3
    count = max(3, min(5, int(count)))
    urls = [f"https://picsum.photos/seed/synthere-{i}/1024/768" for i in range(count)]
    return {"images": urls}


HANDLERS = {
    ("plan", "planTopic"): handle_plan_topic,
    ("build", "buildArticle"): handle_build_article,
    ("build", "buildVisual"): handle_build_visual,
}


def find_handler(step_kind: str, phase_detail: str):
    return HANDLERS.get((step_kind, phase_detail))

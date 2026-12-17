"""LLM provider layer for AI suspect interrogation.

Supports a multi-cloud lightweight model cascade:
1. Azure OpenAI (``AZURE_OPENAI_API_KEY`` + ``AZURE_OPENAI_ENDPOINT``)
2. AWS Bedrock Converse API (``AWS_BEDROCK_MODEL`` / ``BEDROCK_MODEL_ID`` / ``USE_AWS_BEDROCK=1``)
3. Direct Anthropic (``ANTHROPIC_API_KEY``) or Direct OpenAI (``OPENAI_API_KEY``)

Uses a 15-second timeout, one retry, and a 6-turn history window.
"""

from __future__ import annotations

import os
from typing import Any, Callable, Dict, List, Optional, Tuple

from dotenv import load_dotenv

load_dotenv()

DEFAULT_AZURE_MODEL = "gpt-4.1-nano"
DEFAULT_AZURE_API_VERSION = "2024-10-21"
DEFAULT_BEDROCK_MODEL = "us.amazon.nova-micro-v1:0"
DEFAULT_BEDROCK_REGION = "us-east-1"
DEFAULT_ANTHROPIC_MODEL = "claude-3-5-haiku-latest"
DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
TIMEOUT_SECONDS = 15.0
MAX_RETRIES = 1
MAX_TOKENS = 160
MAX_HISTORY_TURNS = 6
VALID_MOODS = {"calm", "nervous", "angry", "cooperative"}


def _trim_history(history: Optional[List[Dict[str, str]]]) -> List[Dict[str, str]]:
    """Convert investigator/suspect turns into API messages, keeping last 6 turns."""
    if not history:
        return []
    recent = history[-MAX_HISTORY_TURNS:]
    messages: List[Dict[str, str]] = []
    for turn in recent:
        role = turn.get("role", "").strip().lower()
        text = str(turn.get("text", "")).strip()
        if not text:
            continue
        mapped = "assistant" if role in {"suspect", "assistant"} else "user"
        messages.append({"role": mapped, "content": text})
    return messages


def _parse_mood_and_answer(raw_text: str, default_mood: str = "calm") -> Tuple[str, str]:
    """Extract optional ``MOOD: <mood>`` prefix from model output."""
    text = raw_text.strip()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if lines and lines[0].upper().startswith("MOOD:"):
        candidate = lines[0].split(":", 1)[1].strip().lower()
        mood = candidate if candidate in VALID_MOODS else default_mood
        body = " ".join(lines[1:]).strip()
        return body or "I don't recall.", mood
    return text or "I don't recall.", default_mood


def _complete_openai_chat(
    client: Any,
    model: str,
    system_prompt: str,
    messages: List[Dict[str, str]],
) -> str:
    """Invoke an OpenAI-compatible chat completions client and return stripped text."""
    full_messages = [{"role": "system", "content": system_prompt}, *messages]
    resp = client.chat.completions.create(
        model=model,
        max_tokens=MAX_TOKENS,
        messages=full_messages,
    )
    return (resp.choices[0].message.content or "").strip()


def _call_azure_openai(
    system_prompt: str,
    messages: List[Dict[str, str]],
    api_key: str,
    endpoint: str,
) -> str:
    """Invoke Tier 1 Azure OpenAI chat completions."""
    import openai

    deployment = os.environ.get("AZURE_OPENAI_DEPLOYMENT") or os.environ.get("LLM_MODEL") or DEFAULT_AZURE_MODEL
    api_version = os.environ.get("AZURE_OPENAI_API_VERSION") or DEFAULT_AZURE_API_VERSION
    client = openai.AzureOpenAI(
        api_key=api_key,
        azure_endpoint=endpoint,
        api_version=api_version,
        timeout=TIMEOUT_SECONDS,
        max_retries=MAX_RETRIES,
    )
    return _complete_openai_chat(client, deployment, system_prompt, messages)


def _call_bedrock(
    system_prompt: str,
    messages: List[Dict[str, str]],
    model_id: str,
    region: str,
) -> str:
    """Invoke Tier 2 AWS Bedrock Converse API on bedrock-runtime."""
    import boto3
    from botocore.config import Config

    config = Config(
        read_timeout=int(TIMEOUT_SECONDS),
        connect_timeout=10,
        retries={"max_attempts": 2},
    )
    client = boto3.client("bedrock-runtime", region_name=region, config=config)
    bedrock_messages = [
        {"role": msg["role"], "content": [{"text": msg["content"]}]}
        for msg in messages
    ]
    resp = client.converse(
        modelId=model_id,
        system=[{"text": system_prompt}],
        messages=bedrock_messages,
        inferenceConfig={"maxTokens": MAX_TOKENS, "temperature": 0.4},
    )
    content = resp.get("output", {}).get("message", {}).get("content", [])
    parts = [block.get("text", "") for block in content if isinstance(block, dict) and block.get("text")]
    return "\n".join(parts).strip()


def _call_anthropic(system_prompt: str, messages: List[Dict[str, str]], api_key: str) -> str:
    """Invoke Tier 3 direct Anthropic Messages API."""
    import anthropic

    model = os.environ.get("LLM_MODEL") or DEFAULT_ANTHROPIC_MODEL
    client = anthropic.Anthropic(api_key=api_key, timeout=TIMEOUT_SECONDS, max_retries=MAX_RETRIES)
    resp = client.messages.create(
        model=model,
        max_tokens=MAX_TOKENS,
        system=system_prompt,
        messages=messages,
    )
    parts = [getattr(block, "text", "") for block in resp.content]
    return "\n".join(p for p in parts if p).strip()


def _call_openai(system_prompt: str, messages: List[Dict[str, str]], api_key: str) -> str:
    """Invoke Tier 3 direct OpenAI chat completions API."""
    import openai

    model = os.environ.get("LLM_MODEL") or DEFAULT_OPENAI_MODEL
    client = openai.OpenAI(api_key=api_key, timeout=TIMEOUT_SECONDS, max_retries=MAX_RETRIES)
    return _complete_openai_chat(client, model, system_prompt, messages)


def generate_llm_reply(
    system_prompt: str,
    question: str,
    history: Optional[List[Dict[str, str]]] = None,
    default_mood: str = "calm",
) -> Optional[Tuple[str, str]]:
    """Run the configured multi-cloud LLM cascade; return ``(answer, mood)`` or ``None``."""
    azure_key = os.environ.get("AZURE_OPENAI_API_KEY", "").strip()
    azure_endpoint = os.environ.get("AZURE_OPENAI_ENDPOINT", "").strip()
    bedrock_model = (os.environ.get("AWS_BEDROCK_MODEL") or os.environ.get("BEDROCK_MODEL_ID") or "").strip()
    use_bedrock = os.environ.get("USE_AWS_BEDROCK", "").strip() == "1"
    anthropic_key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()

    messages = _trim_history(history)
    messages.append({"role": "user", "content": question.strip()})

    providers: List[Callable[[], str]] = []
    if azure_key and azure_endpoint:
        providers.append(lambda: _call_azure_openai(system_prompt, messages, azure_key, azure_endpoint))
    if bedrock_model or use_bedrock:
        model_id = bedrock_model or DEFAULT_BEDROCK_MODEL
        region = (
            os.environ.get("AWS_REGION")
            or os.environ.get("AWS_DEFAULT_REGION")
            or DEFAULT_BEDROCK_REGION
        ).strip() or DEFAULT_BEDROCK_REGION
        providers.append(lambda: _call_bedrock(system_prompt, messages, model_id, region))
    if anthropic_key:
        providers.append(lambda: _call_anthropic(system_prompt, messages, anthropic_key))
    if openai_key:
        providers.append(lambda: _call_openai(system_prompt, messages, openai_key))

    for call in providers:
        try:
            raw = call()
        except Exception:
            continue
        if raw:
            return _parse_mood_and_answer(raw, default_mood=default_mood)

    return None

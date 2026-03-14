"""
AI parser — converts natural language to GPU provisioning intent.
Uses any OpenAI-compatible server (llama.cpp, Ollama, vLLM, etc.)
Defaults to the user's local llama.cpp serving Qwen 3.5 9B.
"""
import re
import json
import logging
from django.conf import settings

logger = logging.getLogger(__name__)

# GPU pricing table (paise per hour)
GPU_PRICING = {
    'T4':   {'vram_gb': 16,  'price_inr': 15,  'price_paise': 1500},
    'L4':   {'vram_gb': 24,  'price_inr': 40,  'price_paise': 4000},
    'A100': {'vram_gb': 40,  'price_inr': 120, 'price_paise': 12000},
    'H100': {'vram_gb': 80,  'price_inr': 280, 'price_paise': 28000},
}

SYSTEM_PROMPT = """You are Pineco's AI infrastructure assistant.
Extract the user's intent from their message and respond in two parts:

1. A short, friendly reply (1-2 sentences) confirming what you understood.
2. A JSON block with the parsed intent.

GPU selection rules:
- Models < 7B params → T4 (16GB VRAM, ₹15/hr)
- Models 7B–13B → L4 (24GB VRAM, ₹40/hr)
- Models 13B–70B → A100 (40GB VRAM, ₹120/hr)
- Models 70B+ or user requests H100 → H100 (80GB VRAM, ₹280/hr)

If the user specifies a GPU type explicitly, use that instead.
Duration defaults to 1 hour if not specified.

Respond ONLY in this exact format — no markdown, no extra text:
<reply>Your friendly reply here.</reply>
<intent>
{
  "model_name": "meta-llama/Llama-2-7b-chat-hf",
  "gpu_type": "T4",
  "duration_hours": 2,
  "vram_required_gb": 14,
  "cost_per_hr_inr": 15,
  "total_cost_inr": 30,
  "sky_command": "sky launch -c pineco-llama2 serve-openai-api.yaml --gpus T4:1",
  "ready_to_launch": true
}
</intent>

If the message is unclear or not about running a model, set ready_to_launch to false and omit the other intent fields."""


def parse_intent(user_message: str) -> dict:
    """
    Calls the local OpenAI-compatible LLM server to parse the user message.
    Falls back to keyword heuristics if the server is unreachable.
    """
    base_url = settings.LOCAL_LLM_BASE_URL
    model = settings.LOCAL_LLM_MODEL
    api_key = settings.LOCAL_LLM_API_KEY
    timeout_s = getattr(settings, "LLM_TIMEOUT_SECONDS", 20)
    max_tokens = getattr(settings, "LLM_MAX_TOKENS", 1024)
    allow_fallback = getattr(settings, "LLM_FALLBACK_ENABLED", True)

    try:
        from openai import OpenAI
        client = OpenAI(base_url=base_url, api_key=api_key, timeout=timeout_s)

        def _call(system_prompt: str):
            return client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_message},
                ],
                temperature=0.0,
                max_tokens=max_tokens,
            )

        response = _call(SYSTEM_PROMPT)
        # Different OpenAI-compatible servers return content in slightly different shapes.
        raw = ""
        try:
            raw = (response.choices[0].message.content or "").strip()
        except Exception:
            raw = ""
        if not raw:
            # Some servers may return "text" instead of "message.content".
            try:
                raw = (getattr(response.choices[0], "text", "") or "").strip()
            except Exception:
                raw = ""

        if not raw:
            logger.error(
                "[LLM] Empty response from model=%s at %s. Full choices=%s",
                model,
                base_url,
                getattr(response, "choices", None),
            )
            raise RuntimeError("LLM returned empty response")

        logger.info(f"[LLM] Raw response:\n{raw}")
        return _extract_from_raw(raw)

    except Exception as e:
        if not allow_fallback:
            raise
        logger.warning(f"[LLM] Call to {base_url} failed: {e} — using fallback parser")
        return _fallback_parse(user_message)


def _extract_from_raw(raw: str) -> dict:
    """Parse the <reply> and <intent> XML tags from the LLM response."""
    reply_match = re.search(r'<reply>(.*?)</reply>', raw, re.DOTALL)
    intent_match = re.search(r'<intent>(.*?)</intent>', raw, re.DOTALL)

    reply = reply_match.group(1).strip() if reply_match else raw.strip()
    intent = None

    if intent_match:
        try:
            intent = json.loads(intent_match.group(1).strip())
            # Enrich with paise values
            if intent.get('ready_to_launch') and intent.get('gpu_type'):
                gpu = intent['gpu_type'].upper()
                pricing = GPU_PRICING.get(gpu, GPU_PRICING['T4'])
                intent['cost_per_hr_paise'] = pricing['price_paise']
                intent['total_cost_paise'] = int(
                    pricing['price_paise'] * intent.get('duration_hours', 1)
                )
        except json.JSONDecodeError as e:
            logger.warning(f"[LLM] Failed to parse intent JSON: {e}")
            intent = None

    return {'reply': reply, 'intent': intent}


def _fallback_parse(user_message: str) -> dict:
    """
    Simple keyword-based fallback — used when the LLM server is unreachable.
    Detects model size keywords and maps to the correct GPU tier.
    """
    msg = user_message.lower()

    # Try to detect hours
    duration = 1.0
    hour_match = re.search(r'(\d+(?:\.\d+)?)\s*hour', msg)
    if hour_match:
        duration = float(hour_match.group(1))

    # Detect GPU tier from model name/size keywords
    if any(k in msg for k in ('h100', '70b', '65b', '180b', 'mixtral')):
        gpu, model_name = 'H100', 'meta-llama/Llama-2-70b-chat-hf'
    elif any(k in msg for k in ('a100', '30b', '34b', '40b', '13b')):
        gpu, model_name = 'A100', 'meta-llama/Llama-2-13b-chat-hf'
    elif any(k in msg for k in ('l4', '7b', 'llama', 'mistral', 'qwen', 'gemma')):
        gpu, model_name = 'L4', 'meta-llama/Llama-2-7b-chat-hf'
    else:
        gpu, model_name = 'T4', 'microsoft/phi-2'

    pricing = GPU_PRICING[gpu]
    total_inr = pricing['price_inr'] * duration
    slug = model_name.split('/')[-1].lower().replace('-', '').replace('_', '')[:16]

    intent = {
        'model_name': model_name,
        'gpu_type': gpu,
        'duration_hours': duration,
        'vram_required_gb': pricing['vram_gb'],
        'cost_per_hr_inr': pricing['price_inr'],
        'total_cost_inr': total_inr,
        'cost_per_hr_paise': pricing['price_paise'],
        'total_cost_paise': int(pricing['price_paise'] * duration),
        'sky_command': (
            f"sky launch -c pineco-{slug} serve-openai-api.yaml \\\n"
            f"  --gpus {gpu}:1 \\\n"
            f"  --secret HF_TOKEN=$HF_TOKEN \\\n"
            f"  --cloud aws"
        ),
        'ready_to_launch': True,
    }
    reply = (
        f"I'll set up **{model_name}** on a **{gpu}** GPU for you. "
        f"Estimated cost: ₹{total_inr:.0f} for {duration:.0f} hour(s)."
    )
    return {'reply': reply, 'intent': intent}

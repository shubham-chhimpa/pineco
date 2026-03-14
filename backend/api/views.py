"""
Pineco API views — all endpoints as plain Django JsonResponse views.
Auth: simple token stored in DB, sent as Bearer header.
"""
import json
import random
import string
import hashlib
import logging
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from django.utils import timezone as dj_timezone

from .models import User, Wallet, Transaction, Instance, ChatMessage
from .gemini_parser import parse_intent, GPU_PRICING
from .skypilot_mock import launch_instance, provision_async
from . import pinelabs
from django.conf import settings

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────
#  Helpers
# ─────────────────────────────────────────────

def _get_demo_user() -> User:
    """Return (or create) the single demo user for the hackathon."""
    user, _ = User.objects.get_or_create(
        email='demo@pineco.ai',
        defaults={'name': 'Demo User'}
    )
    # Ensure wallet exists
    Wallet.objects.get_or_create(user=user)
    return user


def _json_body(request) -> dict:
    try:
        return json.loads(request.body)
    except Exception:
        return {}


def _cors(response):
    response['Access-Control-Allow-Origin'] = '*'
    response['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
    response['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    return response


def _ok(data: dict, status: int = 200):
    return _cors(JsonResponse(data, status=status))


def _err(msg: str, status: int = 400):
    return _cors(JsonResponse({'error': msg}, status=status))


def _instance_to_dict(inst: Instance) -> dict:
    return {
        'id': str(inst.id),
        'model_name': inst.model_name,
        'gpu_type': inst.gpu_type,
        'cluster_name': inst.cluster_name,
        'mock_ip': inst.mock_ip,
        'endpoint_url': inst.endpoint_url,
        'cost_per_hr_inr': inst.cost_per_hr_inr,
        'cost_per_hr_paise': inst.cost_per_hr_paise,
        'duration_hours': inst.duration_hours,
        'total_cost_paise': inst.total_cost_paise,
        'total_cost_inr': round(inst.total_cost_paise / 100, 2),
        'status': inst.status,
        'sky_command': inst.sky_command,
        'launched_at': inst.launched_at.isoformat(),
        'stopped_at': inst.stopped_at.isoformat() if inst.stopped_at else None,
    }


def _tx_to_dict(tx: Transaction) -> dict:
    return {
        'id': str(tx.id),
        'type': tx.type,
        'amount_paise': tx.amount_paise,
        'amount_inr': tx.amount_inr,
        'description': tx.description,
        'status': tx.status,
        'pinelabs_ref': tx.pinelabs_ref,
        'created_at': tx.created_at.isoformat(),
    }


# ─────────────────────────────────────────────
#  OPTIONS preflight
# ─────────────────────────────────────────────

@csrf_exempt
def options_handler(request, *args, **kwargs):
    return _cors(JsonResponse({}))


# ─────────────────────────────────────────────
#  Auth helpers
# ─────────────────────────────────────────────

DEMO_EMAIL    = 'demo@pineco.ai'
DEMO_PASSWORD = 'pineco123'
DEMO_NAME     = 'Demo User'


def _make_token(user: User) -> str:
    """Deterministic token from user id — good enough for hackathon."""
    return hashlib.sha256(f"pineco-{user.id}-secret".encode()).hexdigest()[:40]


def _get_user_from_request(request) -> 'User | None':
    """Resolve the authenticated user from Bearer token."""
    auth = request.headers.get('Authorization', '')
    if not auth.startswith('Bearer '):
        return None
    token = auth[7:]
    # Find demo user and check token
    try:
        user = User.objects.get(email=DEMO_EMAIL)
        if _make_token(user) == token:
            return user
    except User.DoesNotExist:
        pass
    return None


def _get_demo_user() -> User:
    """Return (or create) the demo user + wallet."""
    user, _ = User.objects.get_or_create(
        email=DEMO_EMAIL,
        defaults={'name': DEMO_NAME}
    )
    Wallet.objects.get_or_create(user=user)
    return user


# ─────────────────────────────────────────────
#  Auth endpoints
# ─────────────────────────────────────────────

@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def auth_login(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    body = _json_body(request)
    email    = body.get('email', '').strip().lower()
    password = body.get('password', '').strip()

    if email != DEMO_EMAIL or password != DEMO_PASSWORD:
        return _err('Invalid email or password', status=401)

    user = _get_demo_user()
    token = _make_token(user)
    return _ok({
        'token': token,
        'user': {'id': str(user.id), 'name': user.name, 'email': user.email},
    })


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def auth_logout(request):
    if request.method == 'OPTIONS':
        return options_handler(request)
    return _ok({'status': 'logged_out'})


@csrf_exempt
@require_http_methods(['GET', 'OPTIONS'])
def auth_me(request):
    if request.method == 'OPTIONS':
        return options_handler(request)
    user = _get_user_from_request(request)
    if not user:
        return _err('Unauthorized', status=401)
    wallet = user.wallet
    return _ok({'id': str(user.id), 'name': user.name, 'email': user.email,
                'balance_inr': wallet.balance_inr})


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def auth_seed(request):
    """
    Seeds the demo account with realistic dummy data.
    Idempotent — skips if data already exists.
    """
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    wallet = user.wallet

    # Only seed if wallet is empty and no instances exist
    if wallet.balance_paise > 0 or user.instances.exists():
        return _ok({'status': 'already_seeded',
                    'balance_inr': wallet.balance_inr,
                    'instances': user.instances.count()})

    # ── Seed wallet: ₹1,000 top-up history ──
    topups = [
        (50000, 'Wallet top-up ₹500 via PineLabs UPI', 'PL-DEMO-A1B2'),
        (50000, 'Wallet top-up ₹500 via PineLabs UPI', 'PL-DEMO-C3D4'),
    ]
    for paise, desc, ref in topups:
        Transaction.objects.create(
            wallet=wallet, type=Transaction.Type.TOPUP,
            amount_paise=paise, description=desc,
            pinelabs_ref=ref, status=Transaction.Status.SUCCESS,
        )
    wallet.balance_paise = 100000  # ₹1000
    wallet.save()

    # ── Seed instances ──
    seed_instances = [
        {
            'model_name': 'meta-llama/Llama-2-7b-chat-hf',
            'gpu_type': 'L4',
            'cluster_name': 'pineco-llama27b-demo',
            'mock_ip': '34.142.88.21',
            'cost_per_hr_paise': 4000,
            'duration_hours': 2.0,
            'status': Instance.Status.RUNNING,
            'sky_command': 'sky launch -c pineco-llama27b-demo serve-openai-api.yaml \\\n  --gpus L4:1 \\\n  --secret HF_TOKEN=$HF_TOKEN \\\n  --cloud aws',
        },
        {
            'model_name': 'mistralai/Mistral-7B-Instruct-v0.2',
            'gpu_type': 'L4',
            'cluster_name': 'pineco-mistral7b-demo',
            'mock_ip': '35.190.44.77',
            'cost_per_hr_paise': 4000,
            'duration_hours': 1.0,
            'status': Instance.Status.STOPPED,
            'sky_command': 'sky launch -c pineco-mistral7b-demo serve-openai-api.yaml \\\n  --gpus L4:1 \\\n  --secret HF_TOKEN=$HF_TOKEN \\\n  --cloud aws',
        },
        {
            'model_name': 'microsoft/phi-2',
            'gpu_type': 'T4',
            'cluster_name': 'pineco-phi2-demo',
            'mock_ip': '34.100.22.55',
            'cost_per_hr_paise': 1500,
            'duration_hours': 3.0,
            'status': Instance.Status.STOPPED,
            'sky_command': 'sky launch -c pineco-phi2-demo serve-openai-api.yaml \\\n  --gpus T4:1 \\\n  --secret HF_TOKEN=$HF_TOKEN \\\n  --cloud aws',
        },
    ]

    for s in seed_instances:
        cost = int(s['cost_per_hr_paise'] * s['duration_hours'])
        tx = Transaction.objects.create(
            wallet=wallet,
            type=Transaction.Type.DEDUCTION,
            amount_paise=cost,
            description=f"Launched {s['model_name'].split('/')[-1]} on {s['gpu_type']}",
            status=Transaction.Status.SUCCESS,
        )
        wallet.balance_paise -= cost
        inst = Instance.objects.create(
            user=user,
            model_name=s['model_name'],
            gpu_type=s['gpu_type'],
            cluster_name=s['cluster_name'],
            mock_ip=s['mock_ip'],
            endpoint_url=f"http://{s['mock_ip']}:8000/v1",
            cost_per_hr_paise=s['cost_per_hr_paise'],
            duration_hours=s['duration_hours'],
            status=s['status'],
            sky_command=s['sky_command'],
            transaction=tx,
        )
        if s['status'] == Instance.Status.STOPPED:
            inst.stopped_at = dj_timezone.now()
            inst.save()

    wallet.save()

    # Seed a couple of chat messages
    ChatMessage.objects.create(
        user=user, role=ChatMessage.Role.USER,
        content='Run Llama 2 7B for 2 hours'
    )
    ChatMessage.objects.create(
        user=user, role=ChatMessage.Role.ASSISTANT,
        content="I'll set up Llama 2 7B on an L4 GPU for you. Estimated cost: ₹80 for 2 hours.",
        parsed_intent={
            'model_name': 'meta-llama/Llama-2-7b-chat-hf',
            'gpu_type': 'L4', 'duration_hours': 2,
            'vram_required_gb': 24, 'cost_per_hr_inr': 40,
            'total_cost_inr': 80, 'cost_per_hr_paise': 4000,
            'total_cost_paise': 8000,
            'sky_command': 'sky launch -c pineco-llama27b serve-openai-api.yaml --gpus L4:1',
            'ready_to_launch': True,
        }
    )

    wallet.refresh_from_db()
    return _ok({
        'status': 'seeded',
        'balance_inr': wallet.balance_inr,
        'instances_created': len(seed_instances),
    })


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def chat_send(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    body = _json_body(request)
    message = body.get('message', '').strip()

    if not message:
        return _err('message is required')

    # Save user message
    ChatMessage.objects.create(user=user, role=ChatMessage.Role.USER, content=message)

    # Call Gemini (or fallback)
    parsed = parse_intent(message)
    reply = parsed['reply']
    intent = parsed.get('intent')

    # Save assistant message
    ChatMessage.objects.create(
        user=user,
        role=ChatMessage.Role.ASSISTANT,
        content=reply,
        parsed_intent=intent,
    )

    return _ok({'reply': reply, 'intent': intent})


@csrf_exempt
@require_http_methods(['GET', 'OPTIONS'])
def chat_history(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    messages = ChatMessage.objects.filter(user=user).order_by('created_at')[:50]
    return _ok({
        'messages': [
            {
                'id': str(m.id),
                'role': m.role,
                'content': m.content,
                'parsed_intent': m.parsed_intent,
                'created_at': m.created_at.isoformat(),
            }
            for m in messages
        ]
    })


# ─────────────────────────────────────────────
#  Instances
# ─────────────────────────────────────────────

@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def instance_launch(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    wallet = user.wallet
    body = _json_body(request)

    model_name = body.get('model_name', '').strip()
    gpu_type = body.get('gpu_type', 'T4').upper()
    duration_hours = float(body.get('duration_hours', 1))

    if not model_name:
        return _err('model_name is required')

    if gpu_type not in GPU_PRICING:
        return _err(f"Invalid gpu_type. Must be one of: {', '.join(GPU_PRICING.keys())}")

    pricing = GPU_PRICING[gpu_type]
    total_cost_paise = int(pricing['price_paise'] * duration_hours)

    # Check wallet balance
    if wallet.balance_paise < total_cost_paise:
        return _err(
            f"Insufficient balance. Need ₹{total_cost_paise/100:.0f}, "
            f"have ₹{wallet.balance_paise/100:.0f}.",
            status=402
        )

    # Build cluster name and sky command
    slug = model_name.split('/')[-1].lower().replace('-', '').replace('_', '')[:16]
    import random, string
    suffix = ''.join(random.choices(string.ascii_lowercase, k=4))
    cluster_name = f"pineco-{slug}-{suffix}"

    sky_command = (
        f"sky launch -c {cluster_name} serve-openai-api.yaml \\\n"
        f"  --gpus {gpu_type}:1 \\\n"
        f"  --secret HF_TOKEN=$HF_TOKEN \\\n"
        f"  --cloud aws"
    )

    # Get mock IP
    result = launch_instance(model_name, gpu_type, duration_hours, cluster_name, sky_command)
    mock_ip = result['mock_ip']
    endpoint_url = result['endpoint_url']

    # Deduct wallet
    tx = Transaction.objects.create(
        wallet=wallet,
        type=Transaction.Type.DEDUCTION,
        amount_paise=total_cost_paise,
        description=f"Launched {model_name.split('/')[-1]} on {gpu_type} for {duration_hours}h",
        status=Transaction.Status.SUCCESS,
    )
    wallet.balance_paise -= total_cost_paise
    wallet.save()

    # Create instance
    instance = Instance.objects.create(
        user=user,
        model_name=model_name,
        gpu_type=gpu_type,
        cluster_name=cluster_name,
        mock_ip=mock_ip,
        endpoint_url=endpoint_url,
        cost_per_hr_paise=pricing['price_paise'],
        duration_hours=duration_hours,
        status=Instance.Status.PROVISIONING,
        sky_command=sky_command,
        transaction=tx,
    )

    # Provision async (2-3s delay then RUNNING)
    provision_async(str(instance.id))

    return _ok(_instance_to_dict(instance), status=201)


@csrf_exempt
@require_http_methods(['GET', 'OPTIONS'])
def instance_list(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    instances = Instance.objects.filter(user=user).order_by('-launched_at')
    return _ok({'instances': [_instance_to_dict(i) for i in instances]})


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def instance_stop(request, instance_id):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    try:
        instance = Instance.objects.get(id=instance_id, user=user)
    except Instance.DoesNotExist:
        return _err('Instance not found', status=404)

    if instance.status == Instance.Status.STOPPED:
        return _err('Instance is already stopped')

    instance.status = Instance.Status.STOPPED
    instance.stopped_at = dj_timezone.now()
    instance.save()

    # Calculate actual runtime and refund unused balance
    elapsed_hours = (instance.stopped_at - instance.launched_at).total_seconds() / 3600
    elapsed_hours = min(elapsed_hours, instance.duration_hours)
    actual_cost_paise = int(instance.cost_per_hr_paise * elapsed_hours)
    estimated_cost_paise = instance.total_cost_paise
    refund_paise = max(0, estimated_cost_paise - actual_cost_paise)

    if refund_paise > 0:
        wallet = user.wallet
        wallet.balance_paise += refund_paise
        wallet.save()
        Transaction.objects.create(
            wallet=wallet,
            type=Transaction.Type.TOPUP,
            amount_paise=refund_paise,
            description=f"Refund: stopped {instance.model_name.split('/')[-1]} early ({elapsed_hours:.2f}h used)",
            status=Transaction.Status.SUCCESS,
        )
        logger.info(f"Refunded ₹{refund_paise/100:.2f} for early stop of {instance.cluster_name}")

    return _ok({
        **_instance_to_dict(instance),
        'actual_cost_paise': actual_cost_paise,
        'refund_paise': refund_paise,
        'elapsed_hours': round(elapsed_hours, 4),
    })


# ─────────────────────────────────────────────
#  Wallet
# ─────────────────────────────────────────────

@csrf_exempt
@require_http_methods(['GET', 'OPTIONS'])
def wallet_detail(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    wallet = user.wallet
    transactions = wallet.transactions.order_by('-created_at')[:20]
    return _ok({
        'balance_inr': wallet.balance_inr,
        'balance_paise': wallet.balance_paise,
        'transactions': [_tx_to_dict(t) for t in transactions],
    })


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def wallet_topup_initiate(request):
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    wallet = user.wallet
    body = _json_body(request)
    amount_inr = int(body.get('amount_inr', 0))

    if amount_inr <= 0:
        return _err('amount_inr must be positive')

    amount_paise = amount_inr * 100

    # Create pending transaction
    tx = Transaction.objects.create(
        wallet=wallet,
        type=Transaction.Type.TOPUP,
        amount_paise=amount_paise,
        description=f"Wallet top-up ₹{amount_inr}",
        status=Transaction.Status.PENDING,
    )

    # Plural must be able to reach this callback URL. In Docker/local dev,
    # request.build_absolute_uri() often produces an internal hostname (e.g. http://backend:8000)
    # which Plural cannot call. Set PUBLIC_BASE_URL to your ngrok / deployed URL.
    base = (getattr(settings, 'PUBLIC_BASE_URL', '') or '').rstrip('/')
    if base:
        callback_url = f"{base}/api/wallet/topup/callback/"
    else:
        callback_url = request.build_absolute_uri('/api/wallet/topup/callback/')
    result = pinelabs.initiate_payment(amount_paise, str(tx.id), callback_url)

    # Store PineLabs ref
    if result.get('pinelabs_ref'):
        tx.pinelabs_ref = result['pinelabs_ref']
        tx.save()

    # Demo/UAT mode: immediately credit wallet without waiting for callback/webhook.
    # This makes the UI balance update instantly.
    if getattr(settings, 'AUTO_CREDIT_TOPUP', False) and tx.status != Transaction.Status.SUCCESS:
        tx.status = Transaction.Status.SUCCESS
        tx.save()
        wallet.balance_paise += tx.amount_paise
        wallet.save()

    return _ok({
        'payment_url': result.get('payment_url', ''),
        'qr_code_base64': result.get('qr_code_base64', ''),
        'transaction_id': str(tx.id),
        'is_mock': result.get('is_mock', False),
    })


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def wallet_topup_callback(request):
    """Plural callback/webhook — verifies and credits wallet."""
    if request.method == 'OPTIONS':
        return options_handler(request)

    payload_bytes = request.body
    body = _json_body(request)
    # Plural sends a signature we verify using client_secret.
    # Depending on your Plural config this may arrive as a header or a field.
    received_sig = (
        request.headers.get('X-Plural-Signature')
        or body.get('signature', '')
    )

    if not pinelabs.verify_callback_signature(payload_bytes, received_sig):
        return _err('Invalid signature', status=403)

    # Minimal callback per docs: { "order_id": "...", "status": "AUTHORIZED", "signature": "..." }
    order_id = body.get('order_id', '')
    payment_status = body.get('status', '').upper()
    payment_id = body.get('payment_id', '')

    tx = None
    if order_id:
        tx = Transaction.objects.filter(pinelabs_ref=order_id).first()
    # Some integrations might send payment_id instead of order_id in follow-up callbacks/webhooks.
    if not tx and payment_id:
        tx = Transaction.objects.filter(pinelabs_ref=payment_id).first()
    if not tx:
        return _err('Transaction not found', status=404)

    if tx.status == Transaction.Status.SUCCESS:
        # Idempotent
        return _ok({'status': 'ok', 'note': 'already_credited'})

    # Treat AUTHORIZED / CAPTURED as success (adjust if your flow differs).
    if payment_status in ('SUCCESS', 'AUTHORIZED', 'CAPTURED'):
        tx.status = Transaction.Status.SUCCESS
        # Keep order_id in pinelabs_ref for consistent correlation. If you want to store
        # payment_id too, add a new DB field; don't overwrite the order_id.
        tx.save()

        wallet = tx.wallet
        wallet.balance_paise += tx.amount_paise
        wallet.save()
        logger.info(f"[PineLabs] Wallet credited ₹{tx.amount_inr} for user {wallet.user.email}")
    else:
        tx.status = Transaction.Status.FAILED
        tx.save()
        logger.warning(f"[PineLabs] Payment failed for transaction {tx.id}")

    return _ok({'status': 'ok'})


@csrf_exempt
@require_http_methods(['POST', 'OPTIONS'])
def wallet_topup_simulate(request):
    """Demo-only: directly credits wallet without PineLabs."""
    if request.method == 'OPTIONS':
        return options_handler(request)

    user = _get_demo_user()
    wallet = user.wallet
    body = _json_body(request)
    amount_inr = int(body.get('amount_inr', 500))

    if amount_inr <= 0:
        return _err('amount_inr must be positive')

    amount_paise = amount_inr * 100
    tx = Transaction.objects.create(
        wallet=wallet,
        type=Transaction.Type.TOPUP,
        amount_paise=amount_paise,
        description=f"[SIMULATED] Wallet top-up ₹{amount_inr} via PineLabs",
        pinelabs_ref=f"SIM-{str(wallet.id)[:8].upper()}",
        status=Transaction.Status.SUCCESS,
    )
    wallet.balance_paise += amount_paise
    wallet.save()

    return _ok({
        'balance_inr': wallet.balance_inr,
        'balance_paise': wallet.balance_paise,
        'transaction': _tx_to_dict(tx),
    })

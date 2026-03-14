"""
Plural (Pine Labs) UPI integration.
Real UAT / production API calls using OAuth2 client credentials.
"""
import hashlib
import hmac
import logging
import uuid
from datetime import datetime, timezone

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

PLURAL_BASE = settings.PLURAL_BASE_URL


def _get_token() -> str:
    """
    Get OAuth2 token from Plural.
    In production you should cache and reuse until expiry.
    """
    logger.info("[Plural] Requesting auth token")
    resp = requests.post(
        f"{PLURAL_BASE}/api/auth/v1/token",
        json={
            "client_id": settings.PLURAL_CLIENT_ID,
            "client_secret": settings.PLURAL_CLIENT_SECRET,
            "grant_type": "client_credentials",
        },
        timeout=10,
    )
    logger.info("[Plural] Auth token response status=%s", resp.status_code)
    resp.raise_for_status()
    data = resp.json() or {}
    logger.debug("[Plural] Auth token response body=%s", data)
    return data["access_token"]


def _create_order(amount_paise: int, merchant_ref: str, callback_url: str) -> str:
    """
    Create a Plural order and return order_id.
    merchant_ref should be your internal transaction id.
    """
    token = _get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Request-ID": str(uuid.uuid4()),
        "Request-Timestamp": datetime.now(timezone.utc).isoformat(),
    }
    payload = {
        "merchant_order_reference": merchant_ref,
        "order_amount": {"value": amount_paise, "currency": "INR"},
        "pre_auth": False,
        "allowed_payment_methods": ["UPI"],
        "callback_url": callback_url,
        "failure_callback_url": callback_url,
        "purchase_details": {
            "customer": {
                "email_id": "demo@pineco.ai",
                "first_name": "Demo",
                "mobile_number": "9876543210",
                "country_code": "91",
            }
        },
    }
    logger.info(
        "[Plural] Creating order: amount_paise=%s, merchant_ref=%s, callback_url=%s",
        amount_paise,
        merchant_ref,
        callback_url,
    )
    resp = requests.post(
        f"{PLURAL_BASE}/api/pay/v1/orders",
        headers=headers,
        json=payload,
        timeout=10,
    )
    logger.info("[Plural] Create order response status=%s", resp.status_code)
    data = resp.json() or {}
    logger.debug("[Plural] Create order response body=%s", data)
    resp.raise_for_status()
    # Plural wraps objects under "data": { ... } per docs.
    order_obj = data.get("data") or data
    order_id = order_obj.get("order_id")
    if not order_id:
        logger.error(f"Plural create order response missing order_id: {data}")
        raise RuntimeError("Plural create order did not return order_id")
    return order_id


def _initiate_upi_qr(order_id: str, amount_paise: int, merchant_ref: str) -> dict:
    """
    Initiate UPI payment for this order.
    Uses UPI Intent / QR flow so we can render a QR / deeplink.
    """
    token = _get_token()
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Request-ID": str(uuid.uuid4()),
        "Request-Timestamp": datetime.now(timezone.utc).isoformat(),
    }
    payload = {
        "payments": [
            {
                "merchant_payment_reference": merchant_ref,
                "payment_method": "UPI",
                "payment_amount": {
                    "value": amount_paise,  # amount in paise
                    "currency": "INR",
                },
                "payment_option": {
                    "upi_details": {
                        "txn_mode": "INTENT",
                        "upi_qr": True,
                    }
                },
            }
        ]
    }
    logger.info(
        "[Plural] Creating UPI QR payment: order_id=%s, amount_paise=%s, merchant_payment_reference=%s",
        order_id,
        amount_paise,
        merchant_ref,
    )
    resp = requests.post(
        f"{PLURAL_BASE}/api/pay/v1/orders/{order_id}/payments",
        headers=headers,
        json=payload,
        timeout=10,
    )
    data = resp.json() if resp.content else {}
    logger.info("[Plural] UPI QR response status=%s", resp.status_code)
    logger.debug("[Plural] UPI QR response body=%s", data)

    if not resp.ok:
        logger.error(
            "Plural UPI QR create failed: status=%s, body=%s",
            resp.status_code,
            data,
        )
        raise RuntimeError(f"Plural UPI QR error {resp.status_code}: {data}")

    # For UPI Intent with QR, Plural returns { \"data\": { ..., \"image_url\": \"https://...\" } }
    payment_obj = data.get("data") or data
    return {
        "payment_id": payment_obj.get("payments", [{}])[0].get("id", ""),
        "deeplink_url": payment_obj.get("challenge_url", ""),
        "qr_code": payment_obj.get("image_url", ""),
    }


def initiate_payment(amount_paise: int, transaction_id: str, callback_url: str) -> dict:
    """
    Public entry used by views:
    - Creates Plural order with merchant_order_reference == transaction_id
    - Initiates UPI Intent/QR
    - Returns payment_url / qr_code_base64 so frontend can render.
    """
    if not settings.PLURAL_CLIENT_ID or not settings.PLURAL_CLIENT_SECRET:
        logger.error("Plural credentials not set — cannot initiate real payment")
        raise RuntimeError("Plural credentials not configured")

    order_id = _create_order(amount_paise, str(transaction_id), callback_url)
    upi = _initiate_upi_qr(order_id, amount_paise, str(transaction_id))

    payment_url = upi.get("deeplink_url", "")
    qr_code = upi.get("qr_code", "")

    return {
        "payment_url": payment_url,
        "qr_code_base64": qr_code,
        "transaction_id": str(transaction_id),
        # store Plural order_id against our Transaction so callbacks can find it
        "pinelabs_ref": order_id,
    }


def verify_callback_signature(payload_bytes: bytes, received_sig: str) -> bool:
    """
    Verify HMAC-SHA256 signature from Plural callback.
    Plural docs: compute HMAC over raw JSON payload using client_secret.
    """
    secret = settings.PLURAL_CLIENT_SECRET
    if not secret:
        logger.warning("PLURAL_CLIENT_SECRET not set — skipping signature verification")
        return True
    expected = hmac.new(secret.encode(), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, received_sig)

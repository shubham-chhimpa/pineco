"""
PineLabs payment integration.
Real API calls when credentials are set, simulate mode for demo.
"""
import hashlib
import hmac
import json
import logging
import requests
from django.conf import settings

logger = logging.getLogger(__name__)

PINELABS_API_URL = "https://api.pinelabs.com/v1/payments"


def initiate_payment(amount_paise: int, transaction_id: str, callback_url: str) -> dict:
    """
    Create a payment order with PineLabs.
    Returns dict with payment_url, qr_code_base64 (if available), transaction_id.
    Falls back to simulate mode if credentials missing.
    """
    api_key = settings.PINELABS_API_KEY
    mid = settings.PINELABS_MID

    if not api_key or not mid:
        logger.warning("PineLabs credentials not set — returning mock payment data")
        return _mock_payment_response(amount_paise, transaction_id)

    payload = {
        "merchant_id": mid,
        "amount": amount_paise,
        "currency": "INR",
        "payment_modes": ["UPI"],
        "callback_url": callback_url,
        "merchant_ref": str(transaction_id),
    }

    try:
        resp = requests.post(
            PINELABS_API_URL,
            json=payload,
            headers={"Authorization": f"Bearer {api_key}"},
            timeout=10,
        )
        resp.raise_for_status()
        data = resp.json()
        return {
            "payment_url": data.get("payment_url", ""),
            "qr_code_base64": data.get("qr_code", ""),
            "transaction_id": str(transaction_id),
            "pinelabs_ref": data.get("payment_id", ""),
        }
    except Exception as e:
        logger.error(f"PineLabs API call failed: {e}")
        return _mock_payment_response(amount_paise, transaction_id)


def _mock_payment_response(amount_paise: int, transaction_id: str) -> dict:
    """Returns a mock UPI QR / payment URL for demo purposes."""
    amount_inr = amount_paise // 100
    # Mock UPI deep link
    upi_url = f"upi://pay?pa=pineco@paytm&pn=Pineco&am={amount_inr}&cu=INR&tn=PinecoWallet-{str(transaction_id)[:8]}"
    # A minimal SVG QR placeholder (in prod we'd generate a real QR)
    svg_placeholder = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">'
        '<rect width="200" height="200" fill="#fff"/>'
        '<text x="50%" y="50%" text-anchor="middle" fill="#333" font-size="12">'
        f'UPI QR ₹{amount_inr}</text></svg>'
    )
    import base64
    qr_b64 = base64.b64encode(svg_placeholder.encode()).decode()

    return {
        "payment_url": upi_url,
        "qr_code_base64": f"data:image/svg+xml;base64,{qr_b64}",
        "transaction_id": str(transaction_id),
        "pinelabs_ref": f"MOCK-{str(transaction_id)[:8].upper()}",
        "is_mock": True,
    }


def verify_callback_signature(payload_bytes: bytes, received_sig: str) -> bool:
    """Verify HMAC-SHA256 signature from PineLabs callback."""
    secret = settings.PINELABS_SECRET
    if not secret:
        logger.warning("PINELABS_SECRET not set — skipping signature verification")
        return True
    expected = hmac.new(secret.encode(), payload_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, received_sig)

"""
Mock SkyPilot provisioner — simulates GPU instance provisioning.
In production this would call the real SkyPilot SDK.
"""
import time
import random
import logging
import threading
from django.conf import settings

logger = logging.getLogger(__name__)


def _random_ip():
    return f"{random.randint(34, 35)}.{random.randint(100, 200)}.{random.randint(1, 255)}.{random.randint(1, 255)}"


def _provision_instance(instance_id: str):
    """
    Background thread: sleeps 2-3s then sets instance to RUNNING.
    Also makes a mock LocalStack EC2 call to demonstrate AWS wiring.
    """
    from api.models import Instance
    time.sleep(random.uniform(2, 3))

    try:
        instance = Instance.objects.get(id=instance_id)
        instance.status = Instance.Status.RUNNING
        instance.save()
        logger.info(f"[SkyPilot Mock] Instance {instance.cluster_name} is now RUNNING at {instance.mock_ip}")

        # LocalStack mock EC2 call
        _mock_localstack_call(instance)
    except Exception as e:
        logger.error(f"[SkyPilot Mock] Provision failed for {instance_id}: {e}")
        try:
            inst = Instance.objects.get(id=instance_id)
            inst.status = Instance.Status.FAILED
            inst.save()
        except Exception:
            pass


def _mock_localstack_call(instance):
    """Attempts a describe-instances call to LocalStack to demonstrate AWS integration."""
    try:
        import boto3
        ec2 = boto3.client(
            'ec2',
            endpoint_url=settings.AWS_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_DEFAULT_REGION,
        )
        response = ec2.describe_instances()
        logger.info(f"[LocalStack] EC2 describe-instances returned {len(response.get('Reservations', []))} reservations")
    except Exception as e:
        logger.warning(f"[LocalStack] EC2 call skipped (not running?): {e}")


def launch_instance(model_name: str, gpu_type: str, duration_hours: float, cluster_name: str, sky_command: str) -> dict:
    """
    Starts provisioning in background thread.
    Returns mock IP and endpoint immediately.
    """
    from api.models import Instance

    mock_ip = _random_ip()
    endpoint_url = f"http://{mock_ip}:8000/v1"

    logger.info(f"\n{'='*60}")
    logger.info(f"[SkyPilot Mock] Executing command:")
    logger.info(f"\n{sky_command}")
    logger.info(f"{'='*60}\n")

    return {
        'mock_ip': mock_ip,
        'endpoint_url': endpoint_url,
    }


def provision_async(instance_id: str):
    """Launch the background provisioning thread."""
    t = threading.Thread(target=_provision_instance, args=(instance_id,), daemon=True)
    t.start()
    return t

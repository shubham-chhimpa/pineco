import uuid
from django.db import models


class User(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.email


class Wallet(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='wallet')
    balance_paise = models.IntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def balance_inr(self):
        return round(self.balance_paise / 100, 2)

    def __str__(self):
        return f"{self.user.email} — ₹{self.balance_inr}"


class Transaction(models.Model):
    class Type(models.TextChoices):
        TOPUP = 'TOPUP', 'Top-up'
        DEDUCTION = 'DEDUCTION', 'Deduction'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        SUCCESS = 'SUCCESS', 'Success'
        FAILED = 'FAILED', 'Failed'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    wallet = models.ForeignKey(Wallet, on_delete=models.CASCADE, related_name='transactions')
    type = models.CharField(max_length=10, choices=Type.choices)
    amount_paise = models.IntegerField()
    description = models.CharField(max_length=512)
    pinelabs_ref = models.CharField(max_length=255, blank=True, null=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def amount_inr(self):
        return round(self.amount_paise / 100, 2)

    def __str__(self):
        return f"{self.type} ₹{self.amount_inr} — {self.status}"


class Instance(models.Model):
    class GpuType(models.TextChoices):
        T4 = 'T4', 'T4'
        L4 = 'L4', 'L4'
        A100 = 'A100', 'A100'
        H100 = 'H100', 'H100'

    class Status(models.TextChoices):
        PROVISIONING = 'PROVISIONING', 'Provisioning'
        RUNNING = 'RUNNING', 'Running'
        STOPPED = 'STOPPED', 'Stopped'
        FAILED = 'FAILED', 'Failed'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='instances')
    model_name = models.CharField(max_length=512)
    gpu_type = models.CharField(max_length=10, choices=GpuType.choices)
    cluster_name = models.CharField(max_length=255)
    mock_ip = models.CharField(max_length=50)
    endpoint_url = models.CharField(max_length=512)
    cost_per_hr_paise = models.IntegerField()
    duration_hours = models.FloatField(default=1.0)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PROVISIONING)
    sky_command = models.TextField()
    launched_at = models.DateTimeField(auto_now_add=True)
    stopped_at = models.DateTimeField(null=True, blank=True)
    transaction = models.OneToOneField(
        Transaction, on_delete=models.SET_NULL, null=True, blank=True, related_name='instance'
    )

    @property
    def cost_per_hr_inr(self):
        return round(self.cost_per_hr_paise / 100, 2)

    @property
    def total_cost_paise(self):
        return int(self.cost_per_hr_paise * self.duration_hours)

    def __str__(self):
        return f"{self.cluster_name} — {self.status}"


class ChatMessage(models.Model):
    class Role(models.TextChoices):
        USER = 'USER', 'User'
        ASSISTANT = 'ASSISTANT', 'Assistant'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='chat_messages')
    role = models.CharField(max_length=10, choices=Role.choices)
    content = models.TextField()
    parsed_intent = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"[{self.role}] {self.content[:60]}"

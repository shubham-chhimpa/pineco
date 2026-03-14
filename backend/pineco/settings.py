import os
import dj_database_url
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.environ.get('SECRET_KEY', 'pineco-dev-secret-key')
DEBUG = os.environ.get('DEBUG', 'True') == 'True'

ALLOWED_HOSTS = ['*']

INSTALLED_APPS = [
    'django.contrib.contenttypes',
    'django.contrib.staticfiles',
    'api',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'pineco.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
            ],
        },
    },
]

WSGI_APPLICATION = 'pineco.wsgi.application'

DATABASES = {
    'default': dj_database_url.config(
        default=os.environ.get('DATABASE_URL', 'postgres://pineco:pineco@localhost:5432/pineco'),
        conn_max_age=600,
    )
}

STATIC_URL = '/static/'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# CORS for local dev
CORS_ALLOW_ALL_ORIGINS = True

# Append slash
APPEND_SLASH = False

# Local LLM (llama.cpp / any OpenAI-compatible server)
LOCAL_LLM_BASE_URL = os.environ.get('LOCAL_LLM_BASE_URL', 'http://host.docker.internal:8080/v1')
LOCAL_LLM_MODEL = os.environ.get('LOCAL_LLM_MODEL', 'qwen-3.5-9b')
LOCAL_LLM_API_KEY = os.environ.get('LOCAL_LLM_API_KEY', 'not-needed')
LLM_TIMEOUT_SECONDS = int(os.environ.get('LLM_TIMEOUT_SECONDS', '20'))
LLM_MAX_TOKENS = int(os.environ.get('LLM_MAX_TOKENS', '1024'))
LLM_FALLBACK_ENABLED = os.environ.get('LLM_FALLBACK_ENABLED', 'True') == 'True'

# HuggingFace
HF_TOKEN = os.environ.get('HF_TOKEN', '')

# PineLabs / Plural (UPI)
PLURAL_BASE_URL = os.environ.get('PLURAL_BASE_URL', 'https://pluraluat.v2.pinepg.in')
PLURAL_CLIENT_ID = os.environ.get('PLURAL_CLIENT_ID', '')
PLURAL_CLIENT_SECRET = os.environ.get('PLURAL_CLIENT_SECRET', '')

# Public URL used in payment callbacks/webhooks (must be reachable by Plural)
PUBLIC_BASE_URL = os.environ.get('PUBLIC_BASE_URL', '')

# Dev/UAT helper: credit wallet immediately after initiating payment.
# Use only for demos; keep False for real payment reconciliation.
AUTO_CREDIT_TOPUP = os.environ.get('AUTO_CREDIT_TOPUP', 'False') == 'True'

# AWS / LocalStack
AWS_ENDPOINT_URL = os.environ.get('AWS_ENDPOINT_URL', 'http://localhost:4566')
AWS_ACCESS_KEY_ID = os.environ.get('AWS_ACCESS_KEY_ID', 'test')
AWS_SECRET_ACCESS_KEY = os.environ.get('AWS_SECRET_ACCESS_KEY', 'test')
AWS_DEFAULT_REGION = os.environ.get('AWS_DEFAULT_REGION', 'ap-south-1')

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'root': {'handlers': ['console'], 'level': 'INFO'},
}

from django.urls import path
from . import views

urlpatterns = [
    # Auth
    path('auth/login/',  views.auth_login,  name='auth-login'),
    path('auth/logout/', views.auth_logout, name='auth-logout'),
    path('auth/me/',     views.auth_me,     name='auth-me'),
    path('auth/seed/',   views.auth_seed,   name='auth-seed'),

    # Chat
    path('chat/',         views.chat_send,    name='chat-send'),
    path('chat/history/', views.chat_history, name='chat-history'),

    # Instances
    path('instances/',              views.instance_list,   name='instance-list'),
    path('instances/launch/',       views.instance_launch, name='instance-launch'),
    path('instances/<uuid:instance_id>/stop/', views.instance_stop, name='instance-stop'),

    # Wallet
    path('wallet/',                  views.wallet_detail,           name='wallet-detail'),
    path('wallet/topup/initiate/',   views.wallet_topup_initiate,   name='topup-initiate'),
    path('wallet/topup/callback/',   views.wallet_topup_callback,   name='topup-callback'),
    path('wallet/topup/simulate/',   views.wallet_topup_simulate,   name='topup-simulate'),
]

<?php

return [

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY', env('RESEND_KEY')),
    ],

    'gotenberg' => [
        'url' => rtrim((string) env('GOTENBERG_URL', 'http://127.0.0.1:3005'), '/'),
        'timeout' => (int) env('GOTENBERG_TIMEOUT', 30),
        'health_timeout' => (int) env('GOTENBERG_HEALTH_TIMEOUT', 3),
    ],

    'caddy' => [
        'ask_secret' => env('CADDY_ASK_SECRET'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];

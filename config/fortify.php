<?php

use Laravel\Fortify\Features;

/*
| Laravel Fortify (ADR-0007): admin password sign-in, two-factor sign-in and password reset.
| Suppliers and customers sign in with Google (ADR-0004, ADR-0006), so registration is off.
| Fortify's own routes are not registered (FortifyServiceProvider); the ones the app uses are
| listed in routes/web.php with the app's rate limits.
*/
return [
    'guard' => 'web',
    'passwords' => 'users',
    'username' => 'email',
    'email' => 'email',
    'lowercase_usernames' => true,
    'home' => '/',
    'prefix' => '',
    'domain' => null,
    'middleware' => ['web'],
    'limiters' => [
        'login' => 'login',
        'two-factor' => 'two-factor',
    ],
    'views' => false,
    'features' => [
        Features::resetPasswords(),
        Features::twoFactorAuthentication(['confirm' => true, 'confirmPassword' => false]),
    ],
];

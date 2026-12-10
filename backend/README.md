# STEPCONE backend (PHP)

## Layout

```
stepcone_backend/
  config/      settings and connections only
    database.php   sc_conf(), sc_pdo(), sc_db(), sc_mysqli()      (values come from admin_api/config.php)
    mail.php       sc_smtp(), sc_load_phpmailer()
    cors.php       sc_json_headers()                               (headers every JSON endpoint sends)
  utils/       shared helpers, no endpoints
    bootstrap.php  one include: config + Response + passwords
    response.php   Response::success() / error() / input() / requireMethod()
    passwords.php  bcrypt helpers, reset-link state, audit log
    coordinators.php  coordinator table + coordinator token
  api/         the endpoints written in the new style (see "Moved" below)
  admin_api/   admin sign-in, content editor, site switch (unchanged)
  *.php        the older endpoints, still at their original addresses (see "Not moved yet")
```

`config/` and `utils/` have an `.htaccess` that refuses direct web access (Apache). They contain only functions.

## The reply format

Every converted endpoint answers `{ "status": "success" | "error", "message": "...", ...extra }` through `Response`.
That is the format the website already reads, so converting an endpoint changes nothing for the frontend.
The HTTP code stays 200 for ordinary errors (the website reads `status`).

## Writing a new endpoint

```php
<?php
require_once dirname(__DIR__) . '/utils/bootstrap.php';
// require dirname(__DIR__) . '/admin_guard.php';   // add this line for admin-only endpoints
sc_json_headers('POST');
Response::requireMethod('POST');
$in = Response::input();
...
Response::success('Done', ['thing' => 1]);
```

Put the file in `api/`, then add a stub at the old-style address so the URL stays `stepcone_backend/<name>.php`:

```php
<?php
require __DIR__ . "/api/<name>.php";
```

## Moved to api/ (stub at the old address)

`reset_password`, `change_password`, `get_mail_password`, `sc_reset_password`, `sc_coordinators`, `coord_login`, `coord_registrations`

## Compatibility files (do not delete)

`db_conn.php`, `pw_common.php`, `coord_common.php` only include the new files, so older endpoints keep working unchanged.

## Not moved yet (deliberately)

Sign-in, sign-up, OTP, profile, the admin/treasurer lists and everything that touches payments
(`paymentgateway.php`, `g_reg_gateway.php`, the four success/failure pages). The payment callback addresses are
registered with the payment gateway and printed in emails, so they must never move. Move these one group at a time,
after the event, running `local_test/test_payments.py` before and after each group.

## Known follow-ups

- CORS is `*` (as before). The website and backend share one address, so it could be restricted to that address.
- Several older endpoints still set their own headers and build their own replies; convert them with the steps above.

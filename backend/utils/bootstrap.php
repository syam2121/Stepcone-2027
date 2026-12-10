<?php
// One include for a typical endpoint: settings and database, the shared reply format and the password helpers.
//   require_once dirname(__DIR__) . '/utils/bootstrap.php';
// (It sends no headers itself; call sc_json_headers() when the endpoint is ready to answer.)
require_once dirname(__DIR__) . '/config/database.php';
require_once dirname(__DIR__) . '/config/cors.php';
require_once __DIR__ . '/response.php';
require_once __DIR__ . '/passwords.php';

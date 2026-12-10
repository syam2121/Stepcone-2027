<?php
// Response headers shared by the JSON endpoints.

/**
 * Standard headers for a JSON endpoint. Same values the endpoints used to set one by one
 * (the website and the backend are on the same address, so browsers do not need CORS in normal use).
 * Also answers the browser's OPTIONS pre-check.
 */
function sc_json_headers(string $methods = 'POST', string $headers = 'Content-Type'): void
{
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: ' . $methods);
    header('Access-Control-Allow-Headers: ' . $headers);
    header('Content-Type: application/json');
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
    ini_set('display_errors', '0');
}

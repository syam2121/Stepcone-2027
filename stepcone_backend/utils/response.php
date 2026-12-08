<?php
// One reply format for every endpoint:  { "status": "success" | "error", "message": "...", ...extra fields }
// This is the format the website already reads, so converting an endpoint to Response changes nothing for the frontend.

class Response
{
    /** Send a reply and stop. HTTP code stays 200 unless told otherwise (the website reads "status", not the HTTP code). */
    public static function send(string $status, string $message, array $extra = [], int $httpCode = 200): void
    {
        http_response_code($httpCode);
        echo json_encode(array_merge(['status' => $status, 'message' => $message], $extra));
        exit;
    }

    public static function success(string $message = 'ok', array $extra = []): void
    {
        self::send('success', $message, $extra);
    }

    public static function error(string $message, array $extra = [], int $httpCode = 200): void
    {
        self::send('error', $message, $extra, $httpCode);
    }

    /** Only the given method is allowed; anything else gets an error reply. */
    public static function requireMethod(string $method = 'POST'): void
    {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
            self::error('Invalid request method.');
        }
    }

    /** The JSON request body as an array (empty array if missing or not JSON). */
    public static function input(): array
    {
        $d = json_decode((string) file_get_contents('php://input'), true);
        return is_array($d) ? $d : [];
    }
}

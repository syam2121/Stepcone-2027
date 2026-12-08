<?php
// A coordinator's own event: the paid registrations, one row per team member. Only that event, never any other.
require_once dirname(__DIR__) . '/utils/bootstrap.php';
require_once dirname(__DIR__) . '/utils/coordinators.php';
sc_json_headers('GET, POST', 'Content-Type, X-Coord-Token');

$who = sc_coord_require();       // stops here without a valid coordinator token

try {
    $db = sc_db();
    $st = $db->prepare("
        SELECT e.*,
               COALESCE(g.branch, n.branch) AS Branch,
               COALESCE(g.term, n.term) AS Term,
               n.clg_name AS College
        FROM events e
        LEFT JOIN gmrit g ON e.email = g.email AND e.Affiliated = '1'
        LEFT JOIN non_gmrit n ON e.email = n.email AND e.Affiliated = '0'
        WHERE e.Eventname = :ev AND e.TransStatus = 'success'
    ");
    $st->execute([':ev' => $who['event']]);
    Response::success('ok', ['event' => $who['event'], 'rows' => $st->fetchAll(PDO::FETCH_ASSOC)]);
} catch (Throwable $e) {
    error_log('[coord registrations] ' . $e->getMessage());
    Response::error('Could not load the registrations.');
}

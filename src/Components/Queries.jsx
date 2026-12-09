import { useState, useEffect } from "react";
import './Queries.css';
import axios from "axios";
import { showToast } from "../toast.js";

const AdminPage = () => {
    const [storedQueries, setStoredQueries] = useState([]);
    const [replies, setReplies] = useState({});
    const [filter, setFilter] = useState("all"); // all | pending | resolved
    const [busyId, setBusyId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = async (payload = {}) => {
        setError("");
        try {
            const response = await axios.post("/stepcone/stepcone_backend/sc_queries_admin.php", payload);
            const list = response.data?.allQueriesData;
            setStoredQueries(Array.isArray(list) ? list : []);
            if (payload.reply && response.data?.message) {
                showToast(response.data.message, response.data.message.includes('Failed') ? 'error' : 'success');
            }
        } catch (e) {
            setError(e?.response?.status === 401 ? "Please sign in again." : "Could not load the queries. Try again in a moment.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleReply = async (q) => {
        const text = (replies[q.id] || "").trim();
        if (!text) {
            showToast("Please enter a reply first.", "warning");
            return;
        }
        setBusyId(q.id);
        await load({ id: q.id, raisedQuery: q.query, email: q.email, username: q.username, reply: text });
        setReplies((r) => ({ ...r, [q.id]: "" }));
        setBusyId(null);
    };

    const shownQueries = storedQueries.filter((q) => {
        if (filter === "pending") return String(q.status) === "0";
        if (filter === "resolved") return String(q.status) !== "0";
        return true;
    });

    return (
        <div className="queries-main bg-dark">
            <div className="container-fluid d-flex flex-column justify-content-start rounded-5 queries-container">
                <a href="#/" onClick={(e) => { e.preventDefault(); window.history.back(); }} className="btn btn-outline-light btn-sm mb-3 align-self-start">← Back to dashboard</a>
                <h2 className="text-center queries-db-hdng mb-3 border-bottom border-warning">Help Desk Queries</h2>

                <div className="d-flex justify-content-center gap-2 mb-3 flex-wrap">
                    {[
                        ["all", `All (${storedQueries.length})`],
                        ["pending", `Pending (${storedQueries.filter((q) => String(q.status) === "0").length})`],
                        ["resolved", `Resolved (${storedQueries.filter((q) => String(q.status) !== "0").length})`],
                    ].map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            className={`btn btn-sm ${filter === key ? "btn-warning text-dark fw-semibold" : "btn-outline-light"}`}
                            onClick={() => setFilter(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className="queries-table-wrapper">
                    <table className="table queries-table-list table-bordered table-striped">
                        <thead className="table-dark">
                            <tr>
                                <th>S.No</th>
                                <th>Name</th>
                                <th>Email</th>
                                <th>Mobile</th>
                                <th>Query</th>
                                <th>Reply</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        {shownQueries.length > 0 && (
                            <tbody className="table-dark">
                                {shownQueries.map((query, index) => (
                                    <tr key={query.id}>
                                        <td>{index + 1}</td>
                                        <td>{query.username}</td>
                                        <td>{query.email}</td>
                                        <td>{query.mobile}</td>
                                        <td className="overflow-auto w-25">{query.query}</td>
                                        <td>
                                            <textarea
                                                className="form-control q-reply-txtarea bg-secondary text-light"
                                                required
                                                value={replies[query.id] || ""}
                                                onChange={(e) => setReplies((r) => ({ ...r, [query.id]: e.target.value }))}
                                                rows="3"
                                                placeholder="Type your reply..."
                                            />
                                        </td>
                                        <td>
                                            <span className={`badge ${String(query.status) === "0" ? "bg-warning text-dark" : "bg-success"}`}>
                                                {String(query.status) === "0" ? "Pending" : "Resolved"}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="d-flex gap-2">
                                                <button
                                                    className="btn btn-primary btn-sm send-query-reply-btn p-1"
                                                    onClick={() => handleReply(query)}
                                                    disabled={busyId === query.id}
                                                >
                                                    {busyId === query.id ? "Sending..." : "Send Reply"}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        )}
                    </table>
                </div>
                {(loading || error || shownQueries.length === 0) && (
                    <div className="text-center mt-5">{loading ? "Loading…" : error || "No queries to display"}</div>
                )}
            </div>
        </div>
    );
};

export default AdminPage;

import React, { useState, useEffect } from "react";
import './Queries.css';
import axios from "axios";
import { APP_BASE } from '../../utils/paths.js';
import { notify } from '../../utils/notify.js';

const AdminPage = () => {
    const [storedQueries, setStoredQueries] = useState([]);
    const [replies, setReplies] = useState({});   // reply text per query row
    const [busyId, setBusyId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [showDone, setShowDone] = useState(false); // answered questions are kept; hidden unless asked for

    // payload is empty to just list the queries, or holds a reply to email
    const load = async (payload = {}) => {
        setError("");
        try {
            const response = await axios.post("/stepcone/stepcone_backend/sc_queries_admin.php", payload);
            const list = response.data?.allQueriesData;
            setStoredQueries(Array.isArray(list) ? list : []);
            if (typeof response.data?.replySent === 'boolean') {
                notify(response.data.replySent ? 'Reply sent and the question is marked done.' : 'The email could not be sent. The question is still pending.');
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
        if (!text) { notify("Please enter a reply"); return; }
        setBusyId(q.id);
        await load({ id: q.id, raisedQuery: q.query, email: q.email, username: q.username, reply: text });
        setReplies((r) => ({ ...r, [q.id]: "" }));
        setBusyId(null);
    };

    return (

        <div className="queries-main bg-dark">
            <div className="container-fluid d-flex flex-column justify-content-start rounded-5 queries-container">
                <a href={APP_BASE} onClick={(e) => { e.preventDefault(); window.history.back(); }} className="btn btn-outline-light btn-sm mb-3 align-self-start">← Back to dashboard</a>
                <h2 className="text-center queries-db-hdng mb-4 border-bottom border-warning">Queries Here</h2>
                <label className="d-flex align-items-center gap-2 mb-3 text-light align-self-end">
                    <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
                    Show answered questions ({storedQueries.filter((q) => q.status != "0").length})
                </label>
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
                        {
                            storedQueries.filter((q) => showDone || q.status == "0").length > 0 && (
                                <tbody className="table-dark">
                                    {storedQueries.filter((q) => showDone || q.status == "0").map((query, index) => (
                                        <tr key={query.id}>
                                            <td>{index + 1}</td>
                                            <td>{query.username}</td>
                                            <td>{query.email}</td>
                                            <td>{query.mobile}</td>
                                            <td className="overflow-auto w-25">{query.query}</td>
                                            <td>
                                                {query.status != "0" && query.reply && (
                                                    <div className="small text-success mb-2">Answered: {query.reply}</div>
                                                )}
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
                                                <span
                                                    className={`badge ${query.status == "0"
                                                        ? "bg-warning text-dark"
                                                        : "bg-success"
                                                        }`}
                                                >
                                                    {query.status == "0" ? "Pending" : "Done"}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="d-flex gap-2">
                                                    <button
                                                        className="btn btn-primary btn-sm send-query-reply-btn p-1"
                                                        onClick={() => handleReply(query)}
                                                        disabled={busyId === query.id}
                                                    >
                                                        Send Reply
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            )
                        }
                    </table>
                </div>
                {
                    (loading || error || storedQueries.filter((q) => showDone || q.status == "0").length === 0) && (
                        <div className="text-center mt-5">{loading ? "Loading…" : error || (showDone ? "No queries to display" : "No open questions")}</div>
                    )
                }
            </div>
        </div>

    );
};

export default AdminPage;
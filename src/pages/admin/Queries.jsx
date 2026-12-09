import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { notify } from '../../utils/notify.js';
import { exportExcelSheet, exportPrintablePdf } from '../../utils/exportTools.js';
import './Spoc.css';

// Help-desk queries manager for Admin and Treasurer (unified light UI matching StepconeAdmin & SPOC portals).
const Queries = () => {
    const [storedQueries, setStoredQueries] = useState([]);
    const [replies, setReplies] = useState({});
    const [busyId, setBusyId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [statusTab, setStatusTab] = useState('pending'); // 'pending' | 'done' | 'all'
    const [qSearch, setQSearch] = useState('');
    const [pdfBusy, setPdfBusy] = useState(false);

    const load = useCallback(async (payload = {}) => {
        setError('');
        try {
            const response = await axios.post('/stepcone/stepcone_backend/sc_queries_admin.php', payload);
            const list = response.data?.allQueriesData;
            setStoredQueries(Array.isArray(list) ? list : []);
            if (typeof response.data?.replySent === 'boolean') {
                notify(response.data.replySent
                    ? 'Reply emailed and query marked done.'
                    : 'Reply recorded, but email could not be sent (check mail settings).',
                response.data.replySent ? 'ok' : 'error');
            }
        } catch (e) {
            setError(e?.response?.status === 401 ? 'Please sign in again.' : 'Could not load queries.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);

    const handleReply = async (queryRow) => {
        const text = (replies[queryRow.id] || '').trim();
        if (!text) { notify('Please enter a reply first.', 'error'); return; }
        setBusyId(queryRow.id);
        await load({
            id: queryRow.id,
            raisedQuery: queryRow.query,
            email: queryRow.email,
            username: queryRow.username,
            reply: text,
        });
        setReplies((r) => ({ ...r, [queryRow.id]: '' }));
        setBusyId(null);
    };

    const pendingCount = useMemo(() => storedQueries.filter((q) => String(q.status) === '0').length, [storedQueries]);
    const doneCount = useMemo(() => storedQueries.filter((q) => String(q.status) !== '0').length, [storedQueries]);

    const filtered = useMemo(() => {
        const needle = qSearch.trim().toLowerCase();
        return storedQueries.filter((item) => {
            const isPending = String(item.status) === '0';
            if (statusTab === 'pending' && !isPending) return false;
            if (statusTab === 'done' && isPending) return false;
            if (!needle) return true;
            return [item.username, item.email, item.mobile, item.query, item.reply]
                .some((v) => String(v || '').toLowerCase().includes(needle));
        });
    }, [storedQueries, statusTab, qSearch]);

    const exportExcel = () => {
        exportExcelSheet({
            title: 'STEPCONE Help Desk Queries',
            columns: ['S.No', 'Name', 'Email', 'Mobile', 'Query', 'Reply', 'Status'],
            rows: filtered.map((q, i) => [
                i + 1, q.username, q.email, q.mobile, q.query, q.reply || '', String(q.status) === '0' ? 'Pending' : 'Done',
            ]),
            sheetName: 'Help Desk Queries',
            filename: 'STEPCONE_HelpDesk_Queries.xlsx',
        });
    };

    const exportPdf = () => {
        exportPrintablePdf({
            title: 'Help Desk Queries',
            metaLines: [`Showing ${filtered.length} query row(s)`],
            columns: ['S.No', 'Name', 'Email', 'Mobile', 'Query', 'Reply', 'Status'],
            rows: filtered.map((q, i) => [
                i + 1, q.username, q.email, q.mobile, q.query, q.reply || '', String(q.status) === '0' ? 'Pending' : 'Done',
            ]),
            onBusy: setPdfBusy,
        });
    };

    return (
        <main className="cd-page">
            {pdfBusy && (
                <div className="sc-pdf-loader-bg" role="status" aria-live="polite">
                    <div className="sc-pdf-loader-card">
                        <div className="sc-ring-3d" />
                        <strong>Generating PDF report…</strong>
                    </div>
                </div>
            )}

            <div className="cd-wide">
                <header className="cd-head">
                    <div>
                        <p className="cd-eyebrow">Admin Help Desk</p>
                        <h1>Student &amp; Visitor Queries</h1>
                        <p className="cd-sub">
                            {pendingCount} pending · {doneCount} answered · Replies are emailed to the participant automatically.
                        </p>
                    </div>
                    <div className="cd-actions">
                        <button type="button" className="cd-btn cd-btn--ghost" onClick={() => load()}>Refresh</button>
                        <Link className="cd-btn cd-btn--ghost" to="/B90sc86-2025-adm-g19M98R">← Back to dashboard</Link>
                    </div>
                </header>

                <nav className="cd-tabs" aria-label="Filter queries by status">
                    <button type="button" className={`cd-tab ${statusTab === 'pending' ? 'is-active' : ''}`} onClick={() => setStatusTab('pending')}>
                        Pending ({pendingCount})
                    </button>
                    <button type="button" className={`cd-tab ${statusTab === 'done' ? 'is-active' : ''}`} onClick={() => setStatusTab('done')}>
                        Answered ({doneCount})
                    </button>
                    <button type="button" className={`cd-tab ${statusTab === 'all' ? 'is-active' : ''}`} onClick={() => setStatusTab('all')}>
                        All ({storedQueries.length})
                    </button>
                </nav>

                <div className="cd-toolbar">
                    <input id="queries-search" name="querySearch" type="search" placeholder="Search name, email, mobile, question…"
                        value={qSearch} onChange={(e) => setQSearch(e.target.value)} aria-label="Search queries" />
                    <button type="button" className="cd-btn cd-btn--green cd-toolbar-btn" onClick={exportExcel} disabled={!filtered.length}>Download Excel</button>
                    <button type="button" className="cd-btn cd-toolbar-btn" onClick={exportPdf} disabled={!filtered.length}>Download PDF</button>
                </div>

                {error && <p className="cd-error" role="alert">{error}</p>}

                <div className="cd-table-wrap">
                    <table className="cd-table">
                        <thead>
                            <tr><th>S.No</th><th>Name</th><th>Contact</th><th>Question</th><th>Reply</th><th>Status</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan="7" className="cd-empty">Loading queries…</td></tr>
                            ) : filtered.length === 0 ? (
                                <tr><td colSpan="7" className="cd-empty">No queries in this view.</td></tr>
                            ) : filtered.map((q, idx) => {
                                const isPending = String(q.status) === '0';
                                return (
                                    <tr key={q.id}>
                                        <td>{idx + 1}</td>
                                        <td><strong>{q.username}</strong></td>
                                        <td>
                                            <div>{q.email}</div>
                                            <div style={{ fontSize: '.78rem', color: '#637089' }}>{q.mobile}</div>
                                        </td>
                                        <td className="cd-wrap">{q.query}</td>
                                        <td className="cd-wrap" style={{ minWidth: 240 }}>
                                            {!isPending && q.reply && (
                                                <div style={{ fontSize: '.8rem', color: '#0c6b49', marginBottom: 6 }}>
                                                    <strong>Answered:</strong> {q.reply}
                                                </div>
                                            )}
                                            <textarea
                                                id={`q-reply-${q.id}`}
                                                rows="2"
                                                placeholder="Type your reply…"
                                                value={replies[q.id] || ''}
                                                onChange={(e) => setReplies((r) => ({ ...r, [q.id]: e.target.value }))}
                                            />
                                        </td>
                                        <td>
                                            <span className={`cd-badge ${isPending ? 'cd-badge--pending' : 'cd-badge--approved'}`}>
                                                {isPending ? 'Pending' : 'Done'}
                                            </span>
                                        </td>
                                        <td>
                                            <button type="button" className="cd-btn" style={{ padding: '7px 14px' }}
                                                onClick={() => handleReply(q)} disabled={busyId === q.id}>
                                                {busyId === q.id ? 'Sending…' : 'Send Reply'}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </main>
    );
};

export default Queries;

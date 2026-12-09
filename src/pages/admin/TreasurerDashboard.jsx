import React, { useEffect, useState } from 'react';
import './TreasurerDashboard.css';
import { Link, useNavigate } from "react-router-dom";
import axios from 'axios';



import StepconeLogo from '/Assets/STEPCONE[1].webp';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import { FontAwesomeIcon, faListCheck } from '../../components/FaIcon.jsx';
import * as XLSX from 'xlsx'; // Ensure xlsx is imported if not already, or use existing logic if present but hidden in imports
import { notify } from '../../utils/notify.js';
import { resetStudentPassword } from '../../utils/adminTools.js';
import { adminLogout } from '../../utils/adminAuth.js';
import { BASE } from '../../utils/paths.js';

// Chart.js from the CDN, pinned, loaded once when the dashboard first draws a chart.
let chartJsPromise = null;
const loadChartJs = () => {
    if (window.Chart) return Promise.resolve(window.Chart);
    if (!chartJsPromise) {
        chartJsPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js';
            s.async = true;
            s.onload = () => resolve(window.Chart);
            s.onerror = () => { chartJsPromise = null; reject(new Error('Chart.js failed to load')); };
            document.head.appendChild(s);
        });
    }
    return chartJsPromise;
};

const TreasurerDashboard = () => {
    const navigate = useNavigate();
    const [eventsData, setEventsData] = useState({ events: [] });
    useEffect(() => {
        let alive = true;
        fetch('/stepcone/stepcone_backend/content_public.php?name=events')
            .then((r) => (r.status === 200 ? r.json() : Promise.reject()))
            .catch(() => fetch(`${BASE}Assets/events.json`).then((r) => r.json()))
            .then((d) => { if (alive && d?.events) setEventsData(d); })
            .catch(() => {});
        return () => { alive = false; };
    }, []);

    const centralEvents = (eventsData?.events || [])
        .filter(eventCategory => eventCategory?.eventType === "central") // Match eventType
        .flatMap(eventCategory =>
            (eventCategory?.departments || []).flatMap(department => department?.events || [])
        );
    const signatureEvents = (eventsData?.events || [])
        .filter(eventCategory => eventCategory?.eventType === "signature") // Match eventType
        .flatMap(eventCategory =>
            (eventCategory?.departments || []).flatMap(department => department?.events || [])
        );
    const frontlineEvents = (eventsData?.events || [])
        .filter(eventCategory => eventCategory?.eventType === "frontline") // Match eventType
        .flatMap(eventCategory =>
            (eventCategory?.departments || []).flatMap(department => department?.events || [])
        );
    const workshops = (eventsData?.events || [])
        .filter(eventCategory => eventCategory?.eventType === "workshops") // Match eventType
        .flatMap(eventCategory =>
            (eventCategory?.departments || []).flatMap(department => department?.events || [])
        );
    const onsiteEvents = (eventsData?.events || [])
        .filter(eventCategory => eventCategory?.eventType === "onsite") // Match eventType
        .flatMap(eventCategory =>
            (eventCategory?.departments || []).flatMap(department => department?.events || [])
        );

    // const [eventCount, setEventCount] = useState(0);
    const [eventFetchedData, setEventFetchedData] = useState([]);
    const [bulkData, setBulkData] = useState([]);
    const [showBulk, setShowBulk] = useState(false);
    const [currEvent, setCurrEvent] = useState('-----------');
    const [studCount, setStudCount] = useState(1);
    const [teamsCount, setTeamsCount] = useState(0);
    const [teamsCountArr, setTeamsCountArr] = useState([]);
    const [deptEventData, setDeptEventData] = useState([]);
    const [showDeptCount, setShowDeptCount] = useState(false);
    const [loading, setLoading] = useState(false);

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 100;

    // Department View State
    const [selectedDept, setSelectedDept] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState(null);

    // Financial & Transaction Stats State
    const [showFinancials, setShowFinancials] = useState(false);
    const [financialData, setFinancialData] = useState([]);
    const [grandTotal, setGrandTotal] = useState(0);
    const [showTransactions, setShowTransactions] = useState(false);
    const [pendingTransactions, setPendingTransactions] = useState([]);
    const [txnSearch, setTxnSearch] = useState('');
    const [allEventsList, setAllEventsList] = useState([]); // Store raw data for processing

    // Package Stats
    const [showExtPackages, setShowExtPackages] = useState(false);
    const [packageStats, setPackageStats] = useState([]);

    // Non-Registered Analysis Stats
    const [showNonReg, setShowNonReg] = useState(false);
    const [nonRegStats, setNonRegStats] = useState({ branch: {}, term: {} });
    const [selectedNonRegEvent, setSelectedNonRegEvent] = useState('Global');
    const [selectedNonRegDept, setSelectedNonRegDept] = useState('');
    const [selectedNonRegYear, setSelectedNonRegYear] = useState('');
    const [nonRegList, setNonRegList] = useState([]);
    const [chartInstanceSearch, setChartInstanceSearch] = useState(null); // Just a ref placeholder or use refs if needed


    // Charts Effect
    useEffect(() => {
        if (!showNonReg || !nonRegStats.branch || !document.getElementById('branchChart')) return;

        let branchChart = null;
        let termChart = null;

        const renderCharts = () => {
            const ctxB = document.getElementById('branchChart').getContext('2d');
            const ctxT = document.getElementById('termChart').getContext('2d');

            // Destroy existing if needed (Chart.js usually needs cleanup or reuse canvas)
            // Simpler: Check if Chart instance exists on canvas? 
            // Chart.js 2.x/3.x: window.Chart instances.
            // Best way: Destroy previous instances.
            if (window.myBranchChart) window.myBranchChart.destroy();
            if (window.myTermChart) window.myTermChart.destroy();

            window.myBranchChart = new window.Chart(ctxB, {
                type: 'pie',
                data: {
                    labels: Object.keys(nonRegStats.branch),
                    datasets: [{
                        data: Object.values(nonRegStats.branch),
                        backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40', '#E7E9ED', '#76A346']
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });

            window.myTermChart = new window.Chart(ctxT, {
                type: 'pie',
                data: {
                    labels: Object.keys(nonRegStats.term),
                    datasets: [{
                        data: Object.values(nonRegStats.term),
                        backgroundColor: ['#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF', '#FF9F40']
                    }]
                },
                options: { responsive: true, maintainAspectRatio: false }
            });
        };

        // Chart.js is only needed here, so it loads on demand instead of on every page
        let cancelled = false;
        loadChartJs().then(() => {
            if (!cancelled) setTimeout(renderCharts, 100); // small delay so the canvas is rendered
        }).catch(() => console.error('Chart.js failed to load'));

        return () => {
            cancelled = true;
            if (window.myBranchChart) window.myBranchChart.destroy();
            if (window.myTermChart) window.myTermChart.destroy();
        }
    }, [nonRegStats, showNonReg]);

    const handlePageChange = (pageNumber) => {
        setCurrentPage(pageNumber);
    };

    // Calculate total pages helper
    const getTotalPages = (dataLength) => Math.ceil(dataLength / itemsPerPage);

    // Pagination Controls Component
    const PaginationControls = ({ totalItems }) => {
        const totalPages = getTotalPages(totalItems);
        if (totalPages <= 1) return null;

        return (
            <div className="d-flex justify-content-center gap-2 my-3">
                <button
                    className="btn btn-primary"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                >
                    Previous
                </button>
                <span className="align-self-center">
                    Page {currentPage} of {totalPages}
                </span>
                <button
                    className="btn btn-primary"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                >
                    Next
                </button>
            </div>
        );
    };

    const handleBulkClick = async () => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setCurrEvent("Bulk Registrations");
        setShowDeptCount(false); // Hide department count view
        setLoading(true);
        try {
            const response = await axios.get('/stepcone/stepcone_backend/sc_admin_bulk_fetch.php');
            setBulkData(Array.isArray(response.data) ? response.data : []);
            setShowBulk(true);
            setEventFetchedData([]); // Clear other data
        } catch (error) {
            console.error("Error fetching bulk data:", error);
            notify("Error fetching bulk data. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    // Function to download Bulk Excel
    const handleBulkExcelDownload = () => {
        if (bulkData.length === 0) {
            notify("No bulk registration data to download.");
            return;
        }
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(bulkData.map(item => ({
            "Transaction ID": item.txnid,
            "Date": item.date,
            "College": item.college,
            "Faculty Name": item.faculty,
            "Faculty Mobile": JSON.stringify(item.mobile), // Ensure field existence or use fallback
            "Amount Paid": item.amount_paid,
            "Student Count": item.count,
            "Student Emails": Array.isArray(item.students) ? item.students.join(", ") : ""
        })));
        XLSX.utils.book_append_sheet(wb, ws, "Bulk Registrations");
        XLSX.writeFile(wb, "Bulk_Registrations.xlsx");
    };

    const handleEventClick = async (item) => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setShowBulk(false); // Hide bulk view
        setShowDeptCount(false);
        // Reset pagination and department view when switching events
        setCurrentPage(1);
        setSelectedDept(null);
        setSelectedCategory(null);
        if (item == 'allevents') {
            setLoading(true);
            try {
                const eventNameData = {
                    "event": item
                }
                setCurrEvent(item.name || item);
                const response = await axios.post(
                    '/stepcone/stepcone_backend/sc_treasurer.php',
                    eventNameData
                );

                setEventFetchedData(response.data?.EventData || []);
            } catch (error) {
                console.error("Error fetching all events:", error);
                setEventFetchedData([]);
                notify("Error loading data. Please try again.");
            } finally {
                setLoading(false);
            }
        }

        else {

            try {
                setLoading(true);
                // Check if the item has a name (it's an event) or it's a label
                const eventName = item.name || item;
                setCurrEvent(eventName);

                if (eventName !== "Internal" && eventName !== "External" && eventName !== "six" && eventName !== "four") {
                    // setEventCount(0);
                    const eventNameData = {
                        "event": item.name
                    }
                    const response = await axios.post(
                        '/stepcone/stepcone_backend/sc_treasurer.php',
                        eventNameData
                    );

                    setEventFetchedData(response.data?.EventData || []);
                    // console.log(response.data);
                    // const fetchedData = ;
                    // console.log(fetchedData[0]);
                    // console.log(response.data.EventData);
                    // setEventFetchedData(response.data.EventData);
                }
                else {
                    const studGet = {
                        "participant": item
                    }
                    const response = await axios.post(
                        '/stepcone/stepcone_backend/sc_treasurer_students.php',
                        studGet
                    );

                    setEventFetchedData(response.data?.EventData || []);
                    console.log(response.data);

                }

            }
            catch (error) {
                console.error("Error in handleEventClick:", error);
                setEventFetchedData([]);
                notify("No data found, Try again");
            } finally {
                setLoading(false);
            }
        }

    };


    useEffect(() => {
        if (currEvent !== "Internal" && currEvent !== "External" && currEvent !== "six" && currEvent !== "four") {
            try {
                const uniqueTeamIds = [...new Set(eventFetchedData.map(team => team.teamId))];
                setTeamsCountArr(uniqueTeamIds);
                setTeamsCount(uniqueTeamIds.length);
            } catch (error) {
                console.error("Error updating teams count:", error);
            }
        }
    }, [eventFetchedData, currEvent]);


    useEffect(() => {
        // the default item to be fetched on page load
        const defaultEvent = { name: "allevents" };
        handleEventClick(defaultEvent);
    }, []); // T

    const handleDeptEventCount = async () => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setShowDeptCount(true);
        setShowFinancials(false);
        setShowTransactions(false);
        setShowExtPackages(false);
        setShowNonReg(false);
        setCurrEvent('Departmental Event Count');
        setLoading(true);
        try {
            const eventNameData = {
                "event": "allevents"
            }
            const response = await axios.post(
                '/stepcone/stepcone_backend/sc_treasurer.php',
                eventNameData
            );

            const allEvents = response.data?.EventData || [];

            // Group by department and event
            const deptEventMap = {};

            if (eventsData && eventsData.events) {
                eventsData.events.forEach(eventCategory => {
                    if (eventCategory.departments) {
                        eventCategory.departments.forEach(department => {
                            const deptName = department.dept;
                            if (department.events) {
                                department.events.forEach(event => {
                                    const eventName = event.name;
                                    const key = `${deptName}_${eventName}`;

                                    if (!deptEventMap[key]) {
                                        deptEventMap[key] = {
                                            department: deptName,
                                            eventName: eventName,
                                            totalParticipants: 0,
                                            totalTeams: 0,
                                            internalCount: 0,
                                            externalCount: 0,
                                            participants: []
                                        };
                                    }

                                    // Count participants for this event
                                    const eventParticipants = Array.isArray(allEvents) ? allEvents.filter(p => p && p.Eventname === eventName) : [];
                                    const uniqueTeams = [...new Set(eventParticipants.map(p => p.teamId).filter(Boolean))];

                                    deptEventMap[key].totalParticipants = eventParticipants.length;
                                    deptEventMap[key].totalTeams = uniqueTeams.length;
                                    deptEventMap[key].internalCount = eventParticipants.filter(p => p.Affiliated == 1 || p.Affiliated === "1").length;
                                    deptEventMap[key].externalCount = eventParticipants.filter(p => p.Affiliated == 0 || p.Affiliated === "0").length;
                                    deptEventMap[key].participants = eventParticipants;
                                });
                            }
                        });
                    }
                });
            }

            setDeptEventData(Object.values(deptEventMap));
        } catch (error) {
            console.error("Error fetching departmental event data:", error);
            notify("Error fetching departmental event data");
        } finally {
            setLoading(false);
        }
    };

    const handleFinancialsClick = async () => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setShowDeptCount(false);
        setShowTransactions(false);
        setShowFinancials(true);
        setShowBulk(false);
        setShowExtPackages(false);
        setShowNonReg(false);
        setCurrEvent('Financial Statistics');
        setLoading(true);

        try {
            // Fetch all successful transactions
            const response = await axios.post('/stepcone/stepcone_backend/sc_treasurer.php', { "event": "allevents" });
            const allTxns = response.data?.EventData || [];

            // Fetch package stats for Grand Total
            const pkgResponse = await axios.get('/stepcone/stepcone_backend/sc_treasurer_package_stats.php');
            const pkgStats = pkgResponse.data?.data || [];
            const pkgTotal = pkgStats.reduce((acc, curr) => acc + curr.totalAmt, 0);

            // Process financials
            processFinancialData(allTxns);

            // Add package total to grand total explicitly here as processFinancialData resets it
            setGrandTotal(prev => prev + pkgTotal);

        } catch (error) {
            console.error("Error fetching financials:", error);
        } finally {
            setLoading(false);
        }
    };

    const processFinancialData = (transactions) => {
        const stats = [];
        let totalGenerated = 0;

        // Map events from JSON to stats object
        eventsData?.events?.forEach(cat => {
            cat.departments?.forEach(dept => {
                dept.events?.forEach(ev => {
                    const evName = ev.name; // Logic to normalize if needed? Matches sc_treasurer usually.

                    // Filter transactions for this event
                    // Note: Eventname in DB usually matches JSON name
                    const evTxns = transactions.filter(t => t.Eventname === evName);

                    // Calculate Actuals
                    // Internal: Affiliated == 1
                    const internalTxns = evTxns.filter(t => t.Affiliated == 1 || t.Affiliated === "1");
                    const externalTxns = evTxns.filter(t => t.Affiliated == 0 || t.Affiliated === "0");

                    const internalCount = internalTxns.length;
                    const externalCount = externalTxns.length;

                    // Amount calculation: Sum of 'amount' column
                    const internalAmt = internalTxns.reduce((sum, t) => sum + Number(t.amount || 0), 0);
                    const externalAmt = externalTxns.reduce((sum, t) => sum + Number(t.amount || 0), 0);

                    const totalAmt = internalAmt + externalAmt;
                    totalGenerated += totalAmt;

                    // Targets
                    const targetInternal = ev.internalTeamsTarget || 0;
                    const targetExternal = ev.externalTeamsTarget || 0;
                    const fee = (Number(ev.registrationFee) || 0); // Assuming flat fee per team/person?
                    // NOTE: Fee might be per team or per person. JSON says 'Fee'.
                    // If teamSize > 1, 'Fee' usually per team.
                    // But 'internalTxns' are individual students?
                    // DB likely records 1 row per student.
                    // Warning: If 1 payment covers N students (team), does DB have 1 row or N rows?
                    // User said "use the transaction id the success amount should only count".
                    // If multiple students have SAME transaction Id, we should count distinct TransId for Amount?
                    // Or does 'amount' column store 0 for other team members?
                    // Let's assume unique TransId sums give total revenue.

                    const uniqueInternalTxns = [...new Set(internalTxns.map(t => t.TransId).filter(Boolean))];
                    const uniqueExternalTxns = [...new Set(externalTxns.map(t => t.TransId).filter(Boolean))];

                    // Recalculate amounts based on unique transactions to avoid double counting if duplicate rows exist for same payment
                    // Actually, if DB has 1 row per STUDENT, and 1 payment covers 4 students:
                    // Usually 1 row has amount, others 0? Or all have same amount?
                    // Safer: Sum distinct TransId amounts.
                    // Complexity: We need to look up amount for each unique TransId. 
                    const getAmountForTxns = (txns) => {
                        const txnMap = new Map();
                        txns.forEach(t => {
                            if (t.TransId && !txnMap.has(t.TransId)) {
                                txnMap.set(t.TransId, Number(t.amount || t.paid_amount || 0));
                            }
                        });
                        let sum = 0;
                        txnMap.forEach(v => sum += v);
                        return sum;
                    };

                    const reCalcInternalAmt = getAmountForTxns(internalTxns);
                    const reCalcExternalAmt = getAmountForTxns(externalTxns);
                    const reCalcTotal = reCalcInternalAmt + reCalcExternalAmt;

                    stats.push({
                        dept: dept.dept,
                        eventName: evName,
                        fee: fee,
                        targetInternalCount: targetInternal,
                        targetExternalCount: targetExternal,
                        estInternalAmt: targetInternal * fee, // Assuming target is counted in same unit as Fee (teams usually)
                        estExternalAmt: targetExternal * fee,
                        actualInternalCount: internalCount, // Participants
                        actualExternalCount: externalCount,
                        actualInternalAmt: reCalcInternalAmt,
                        actualExternalAmt: reCalcExternalAmt,
                        totalAmt: reCalcTotal
                    });
                });
            });
        });

        // Add 500/700 Packages logic
        const pkg500Txns = transactions.filter(t => Number(t.paid_amount) === 500 && t.TransStatus === 'success');
        const pkg700Txns = transactions.filter(t => Number(t.paid_amount) >= 700 && t.TransStatus === 'success');

        const pkgStats = [
            {
                name: "Package 500",
                count: pkg500Txns.length,
                totalAmt: pkg500Txns.reduce((sum, t) => sum + Number(t.paid_amount || 0), 0)
            },
            {
                name: "Package 700",
                count: pkg700Txns.length,
                totalAmt: pkg700Txns.reduce((sum, t) => sum + Number(t.paid_amount || 0), 0)
            }
        ];

        // Also add package amounts to Grand Total if they are distinct from events
        // Assuming packages are separate registrations from 'events' -> Yes usually separate.
        // Wait, if packages are in 'events' table with eventName 'four' or 'six' or separate?
        // Code earlier filters by 'paid_amount' for stats.
        // Let's assume they are part of "Total Generated" if they are in 'transactions' list.
        // If 'transactions' = "allevents", and packages are in there, then:
        // do we add them to 'totalGenerated'?
        // The previous loop only sums 'eventsData' items. So packages were skipped in 'grandTotal'.
        // Let's add them now.

        const pkgTotal = pkgStats.reduce((acc, curr) => acc + curr.totalAmt, 0);

        setPackageStats(pkgStats);
        setFinancialData(stats);
        setGrandTotal(stats.reduce((acc, curr) => acc + curr.totalAmt, 0) + pkgTotal);
    };

    const handleExtPackagesClick = async () => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setShowDeptCount(false);
        setShowTransactions(false);
        setShowFinancials(false);
        setShowBulk(false);
        setShowExtPackages(true);
        setShowNonReg(false);
        setCurrEvent('External Packages Summary');
        setLoading(true);
        try {
            const response = await axios.get('/stepcone/stepcone_backend/sc_treasurer_package_stats.php');
            if (response.data?.status === 'success') {
                setPackageStats(Array.isArray(response.data.data) ? response.data.data : []);
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const handleNonRegClick = () => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setShowDeptCount(false);
        setShowTransactions(false);
        setShowFinancials(false);
        setShowBulk(false);
        setShowExtPackages(false);
        setShowNonReg(true);
        setCurrEvent('Non-Registered Analysis');
    };


    const handleTransactionsClick = async () => {
        setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false);
        setShowDeptCount(false);
        setShowFinancials(false);
        setShowBulk(false);
        setShowExtPackages(false);
        setShowNonReg(false);
        setShowTransactions(true);
        setCurrEvent('Manage Transactions');
        fetchPendingTransactions();
    };

    const fetchPendingTransactions = async () => {
        setLoading(true);
        try {
            const response = await axios.get('/stepcone/stepcone_backend/sc_treasurer_fetch_pending.php');
            setPendingTransactions(response.data?.data || []);
        } catch (error) {
            console.error("Error fetching pending txns:", error);
        } finally {
            setLoading(false);
        }
    };

    const updateTxnStatus = async (transId) => {
        if (!window.confirm("Are you sure you want to mark this transaction as SUCCESS?")) return;
        try {
            const response = await axios.post('/stepcone/stepcone_backend/sc_treasurer_update_status.php', { TransId: transId });
            if (response.data.status === 'success') {
                notify("Transaction updated successfully!");
                fetchPendingTransactions(); // Refresh
            } else {
                notify("Failed: " + response.data.message);
            }
        } catch (error) {
            console.error("Update failed:", error);
            notify("Update failed. Check console.");
        }
    };



    const fetchNonRegStats = async (eventName) => {
        if (!eventName) return;
        setLoading(true);
        try {
            const response = await axios.post('/stepcone/stepcone_backend/sc_treasurer_non_registered_stats.php', { event: eventName });
            if (response.data?.status === 'success') {
                const data = response.data.data;
                // Process data for charts
                const branchMap = {};
                const termMap = {};

                data.forEach(item => {
                    const b = item.branch || 'Unknown';
                    const t = item.term || 'Unknown';
                    const c = Number(item.count);

                    branchMap[b] = (branchMap[b] || 0) + c;
                    termMap[t] = (termMap[t] || 0) + c;
                });

                setNonRegStats({ branch: branchMap, term: termMap });
            }
        } catch (error) {
            console.error(error);
            notify("Error fetching stats");
        } finally {
            setLoading(false);
        }
    };

    const handleNonRegExcelDownload = async () => {
        if (!selectedNonRegEvent) {
            notify("Select an event first");
            return;
        }
        try {
            // Fetch list with current filters
            const response = await axios.post('/stepcone/stepcone_backend/sc_treasurer_non_registered_list.php', {
                event: selectedNonRegEvent,
                branch: selectedNonRegDept,
                term: selectedNonRegYear
            });
            if (response.data?.status === 'success') {
                const list = response.data.data;
                if (list.length === 0) {
                    notify("No data to download");
                    return;
                }

                const filename = `NonRegistred_${selectedNonRegEvent}_${selectedNonRegDept || 'All'}_${selectedNonRegYear || 'All'}.xlsx`;

                const ws = XLSX.utils.json_to_sheet(list);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Non-Registered");
                XLSX.writeFile(wb, filename);
            }
        } catch (error) {
            console.error(error);
        }
    };

    // Auto-fetch list when filters change
    useEffect(() => {
        if (showNonReg && selectedNonRegEvent) {
            const fetchList = async () => {
                try {
                    const response = await axios.post('/stepcone/stepcone_backend/sc_treasurer_non_registered_list.php', {
                        event: selectedNonRegEvent,
                        branch: selectedNonRegDept,
                        term: selectedNonRegYear
                    });
                    if (response.data?.status === 'success') {
                        setNonRegList(response.data.data || []);
                    }
                } catch (error) {
                    console.error("Error fetching non-reg list:", error);
                }
            };
            fetchList();
        }
    }, [showNonReg, selectedNonRegEvent, selectedNonRegDept, selectedNonRegYear]);

    const handlePdfDownload = () => {
        const pdfContainer = document.getElementById("adm-table-div");

        if (!pdfContainer) {
            notify("No data available to print");
            return;
        }

        const printWindow = window.open("", "", "height=600,width=800");

        printWindow.document.write(`
            <html>
                <head>
                    <title>Print Data</title>
                    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
                    <style>
                        body {
                            font-family: "Mulish", sans-serif;
                            padding: 20px;
                        }
                        .header {
                            text-align: center;
                            margin-bottom: 20px;
                        }
                        table {
                            width: 100%;
                            border-collapse: collapse;
                        }
                        th, td {
                            border: 1px solid #ddd;
                            padding: 8px;
                            text-align: left;
                        }
                        th {
                            background-color: #4CAF50 !important;
                            color: white !important;
                            -webkit-print-color-adjust: exact;
                        }
                        tr:nth-child(even) {
                            background-color: #f2f2f2 !important;
                            -webkit-print-color-adjust: exact;
                        }
                    </style>
                </head>
                <body>
                    <div class="header">
                        <h1>GMR INSTITUTE OF TECHNOLOGY</h1>
                        <h2>STEPCONE 2027</h2>
                    </div>
                    ${pdfContainer.innerHTML}
                    <footer style="text-align: center; margin-top: 20px; font-size: 12px; color: #666;">
                        Generated on ${new Date().toLocaleString()}
                    </footer>
                </body>
            </html>
        `);

        printWindow.document.close();
        printWindow.focus();

        // Wait for resources to load before printing
        setTimeout(() => {
            printWindow.print();
        }, 1000);
    };

    const handleExcelDownload = () => {
        if ((!eventFetchedData || eventFetchedData.length === 0) && currEvent !== 'Financial Statistics') {
            notify("No data available to export");
            return;
        }

        let dataToExport = [];
        let fileName = `${currEvent}_${new Date().toISOString().split('T')[0]}.csv`;

        // Helper function to escape CSV values
        const escapeCSV = (value) => {
            if (value === null || value === undefined) return 'N/A';
            const stringValue = String(value);
            if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
                return `"${stringValue.replace(/"/g, '""')}"`;
            }
            return stringValue;
        };

        // Determine which data structure to export based on current view
        if (currEvent === "Financial Statistics") {
            dataToExport = financialData.map((row, index) => [
                index + 1,
                row.dept,
                row.eventName,
                row.fee,
                row.estInternalAmt,
                row.estExternalAmt,
                row.actualInternalAmt,
                row.actualExternalAmt,
                row.actualInternalCount,
                row.actualExternalCount,
                row.totalAmt
            ]);
            const headers = ["S.No", "Dept", "Event Name", "Fee", "Est. Internal", "Est. External", "Act. Internal", "Act. External", "Int Participants", "Ext Participants", "Total Collected"];
            fileName = `Financial_Statistics_${new Date().toISOString().split('T')[0]}.csv`;

            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += "Financial Statistics\n";
            csvContent += `Generated on: ${new Date().toLocaleString()}\n`;
            csvContent += `Total Generated Amount: ${grandTotal}\n\n`;
            csvContent += headers.map(escapeCSV).join(',') + '\n';
            dataToExport.forEach(row => {
                csvContent += row.map(escapeCSV).join(',') + '\n';
            });

            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
            return;
        } else if (currEvent === "Internal" || currEvent === "External") {
            // Internal/External participants
            dataToExport = eventFetchedData.map((stud, index) => [
                index + 1,
                stud.username || stud.name || 'N/A',
                stud.stepcone_id || 'N/A',
                stud.clg_name || 'N/A',
                stud.email || 'N/A',
                stud.mobile || 'N/A',
                (stud.term || stud.Term) ? `term-${stud.term || stud.Term}` : 'N/A',
                stud.branch || stud.Branch || 'N/A',
                stud.gender || stud.Gender || 'N/A',
                stud.accomodation == 1 ? "Registered" : "not Registered",
                stud.paid_amount || 'N/A',
                stud.TransStatus || 'N/A',
                stud.TransId || 'N/A',
                stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                    new Date(stud.live_timestamp).getHours() + 5,
                    new Date(stud.live_timestamp).getMinutes() + 30
                )).toLocaleString() : 'N/A'
            ]);
            const headers = ["S.No", "Student Name", "Stepcone Id", "College Name", "Email", "Mobile", "Term", "Department", "Gender", "Accomodation", "Amount Paid", "Trans. Status", "Trans. Id", "Time Stamp"];
            fileName = `${currEvent}_Participants_${new Date().toISOString().split('T')[0]}.csv`;

            // Create CSV content
            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += `${currEvent}\n`;
            csvContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
            csvContent += headers.map(escapeCSV).join(',') + '\n';
            dataToExport.forEach(row => {
                csvContent += row.map(escapeCSV).join(',') + '\n';
            });

            // Download CSV
            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
            return;
        } else if (currEvent === "six") {
            // ₹700 package students
            const filteredData = eventFetchedData.filter(stud => stud.paid_amount >= 700);
            dataToExport = filteredData.map((stud, index) => [
                index + 1,
                stud.username || 'N/A',
                stud.stepcone_id || 'N/A',
                stud.clg_name || 'N/A',
                stud.email || 'N/A',
                stud.mobile || 'N/A',
                (stud.term || stud.Term) ? `term-${stud.term || stud.Term}` : 'N/A',
                stud.branch || stud.Branch || 'N/A',
                stud.gender || stud.Gender || 'N/A',
                stud.accomodation == 1 ? "Registered" : "not Registered",
                stud.paid_amount || 'N/A',
                stud.TransStatus || 'N/A',
                stud.TransId || 'N/A',
                stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                    new Date(stud.live_timestamp).getHours() + 5,
                    new Date(stud.live_timestamp).getMinutes() + 30
                )).toLocaleString() : 'N/A'
            ]);
            const headers = ["S.No", "Student Name", "Stepcone Id", "College Name", "Email", "Mobile", "Term", "Department", "Gender", "Accomodation", "Amount Paid", "Trans. Status", "Trans. Id", "Time Stamp"];
            fileName = `700_Package_Students_${new Date().toISOString().split('T')[0]}.csv`;

            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += "₹700 Package Students\n";
            csvContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
            csvContent += headers.map(escapeCSV).join(',') + '\n';
            dataToExport.forEach(row => {
                csvContent += row.map(escapeCSV).join(',') + '\n';
            });

            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
            return;
        } else if (currEvent === "four") {
            // ₹500 package students
            const filteredData = eventFetchedData.filter(stud => stud.paid_amount == 500);
            dataToExport = filteredData.map((stud, index) => [
                index + 1,
                stud.username || 'N/A',
                stud.stepcone_id || 'N/A',
                stud.clg_name || 'N/A',
                stud.email || 'N/A',
                stud.mobile || 'N/A',
                (stud.term || stud.Term) ? `term-${stud.term || stud.Term}` : 'N/A',
                stud.branch || stud.Branch || 'N/A',
                stud.gender || stud.Gender || 'N/A',
                stud.accomodation == 1 ? "Registered" : "not Registered",
                stud.paid_amount || 'N/A',
                stud.TransStatus || 'N/A',
                stud.TransId || 'N/A',
                stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                    new Date(stud.live_timestamp).getHours() + 5,
                    new Date(stud.live_timestamp).getMinutes() + 30
                )).toLocaleString() : 'N/A'
            ]);
            const headers = ["S.No", "Student Name", "Stepcone Id", "College Name", "Email", "Mobile", "Term", "Department", "Gender", "Accomodation", "Amount Paid", "Trans. Status", "Trans. Id", "Time Stamp"];
            fileName = `500_Package_Students_${new Date().toISOString().split('T')[0]}.csv`;

            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += "₹500 Package Students\n";
            csvContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
            csvContent += headers.map(escapeCSV).join(',') + '\n';
            dataToExport.forEach(row => {
                csvContent += row.map(escapeCSV).join(',') + '\n';
            });

            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
            return;
        } else if (currEvent === "Departmental Event Count") {
            // Departmental event count
            dataToExport = deptEventData.map((dept, index) => [
                index + 1,
                dept.department || 'N/A',
                dept.eventName || 'N/A',
                dept.teamCount || 0
            ]);
            const headers = ["S.No", "Department", "Event Name", "Team Count"];
            fileName = `Departmental_Event_Count_${new Date().toISOString().split('T')[0]}.csv`;

            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += "Departmental Event Count\n";
            csvContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
            csvContent += headers.map(escapeCSV).join(',') + '\n';
            dataToExport.forEach(row => {
                csvContent += row.map(escapeCSV).join(',') + '\n';
            });

            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
            return;
        } else {
            // Event registration data
            dataToExport = eventFetchedData.map((stud, index) => [
                index + 1,
                stud.teamId || 'N/A',
                stud.Teamname || 'N/A',
                stud.Eventname || 'N/A',
                stud.name || 'N/A',
                stud.email || 'N/A',
                stud.mobile || 'N/A',
                (stud.term || stud.Term) ? `term-${stud.term || stud.Term}` : 'N/A',
                stud.branch || stud.Branch || 'N/A',
                stud.gender || stud.Gender || 'N/A',
                stud.amount || 'N/A',
                stud.TransStatus || 'N/A',
                stud.TransId || 'N/A',
                stud.Affiliated == 1 ? "Internal" : "External",
                stud.teammembers || stud.team_members || stud.participants || 'N/A',
                stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                    new Date(stud.live_timestamp).getHours() + 5,
                    new Date(stud.live_timestamp).getMinutes() + 30
                )).toLocaleString() : 'N/A'
            ]);
            const headers = ["S.No", "Team Id", "Team Name", "Event Name", "Name", "Student Email", "Mobile", "Term", "Department", "Gender", "Amount", "Payment Status", "Trans Id", "Participant", "Team Members", "Time Stamp"];
            fileName = `${currEvent.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.csv`;

            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += `${currEvent}\n`;
            csvContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
            csvContent += headers.map(escapeCSV).join(',') + '\n';
            dataToExport.forEach(row => {
                csvContent += row.map(escapeCSV).join(',') + '\n';
            });

            const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            link.click();
            return;
        }
    };

    const downloadEventExcel = (eventName, data) => {
        if (!data || data.length === 0) {
            notify("No data available to export");
            return;
        }

        const escapeCSV = (value) => {
            if (value === null || value === undefined) return 'N/A';
            const stringValue = String(value);
            if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
                return `"${stringValue.replace(/"/g, '""')}"`;
            }
            return stringValue;
        };

        const dataToExport = data.map((stud, index) => [
            index + 1,
            stud.teamId || 'N/A',
            stud.Teamname || 'N/A',
            stud.Eventname || 'N/A',
            stud.name || 'N/A',
            stud.email || 'N/A',
            stud.mobile || 'N/A',
            (stud.term || stud.Term) ? `term-${stud.term || stud.Term}` : 'N/A',
            stud.branch || stud.Branch || 'N/A',
            stud.gender || stud.Gender || 'N/A',
            stud.amount || 'N/A',
            stud.TransStatus || 'N/A',
            stud.TransId || 'N/A',
            stud.Affiliated == 1 ? "Internal" : "External",
            stud.teammembers || stud.team_members || stud.participants || 'N/A',
            stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                new Date(stud.live_timestamp).getHours() + 5,
                new Date(stud.live_timestamp).getMinutes() + 30
            )).toLocaleString() : 'N/A'
        ]);

        const headers = ["S.No", "Team Id", "Team Name", "Event Name", "Name", "Student Email", "Mobile", "Term", "Department", "Gender", "Amount", "Payment Status", "Trans Id", "Participant", "Team Members", "Time Stamp"];
        const fileName = `${eventName.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.csv`;

        let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
        csvContent += "STEPCONE 2027\n";
        csvContent += `${eventName}\n`;
        csvContent += `Generated on: ${new Date().toLocaleString()}\n\n`;
        csvContent += headers.map(escapeCSV).join(',') + '\n';
        dataToExport.forEach(row => {
            csvContent += row.map(escapeCSV).join(',') + '\n';
        });

        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = fileName;
        link.click();
    };

    const [navOpen, setNavOpen] = useState(false);
    const [navFilter, setNavFilter] = useState("");
    const q = navFilter.trim().toLowerCase();
    const pick = (fn) => () => { fn(); setNavOpen(false); };
    const matches = (name) => !q || String(name).toLowerCase().includes(q);
    const eventGroup = (title, items) => {
        const shown = items.filter((e) => matches(e.name));
        if (!shown.length) return null;
        return (
            <details className="adm-group" key={title} open={!!q || undefined}>
                <summary>{title}<span>{shown.length}</span></summary>
                {shown.map((event) => (
                    <button key={event.name} type="button"
                        className={`adm-nav-item${currEvent === event.name ? ' is-active' : ''}`}
                        onClick={pick(() => handleEventClick(event))}>{event.name}</button>
                ))}
            </details>
        );
    };
    const DEPTS = ["CSE/IT/AIML/AI&DS", "ECE", "EEE", "MECH", "CIVIL"];

    return (
        <div className='sc-adm-main adm-shell'>
            <header className='adm-top'>
                <button type="button" className="adm-burger" aria-label="Open menu" onClick={() => setNavOpen((o) => !o)}>
                    <span /><span /><span />
                </button>
                <img src={StepconeLogo} height='32' alt="Stepcone Logo" />
                <strong>STEPCONE TREASURER</strong>
                <span className="adm-top-gap" />
                <Link className="adm-top-link" to='/B90sc86-2025-adm-g19M98R'>Admin</Link>
                <Link className="adm-top-link" to='/B90sc86-2025-adm-g19M98R/settings'>Settings</Link>
                <Link className="adm-top-link" to='/B90sc86-2025-adm-g19M98R/spocs'>SPOCs</Link>
                <Link className="adm-top-link" to='/treasurer-dashboard/stepcone-queries'>Queries</Link>
                <button type="button" className="adm-top-link" onClick={() => { adminLogout(); navigate('/admin', { replace: true }); }}>Sign out</button>
            </header>

            <div className="adm-body">
                <aside className={`sc-index adm-side${navOpen ? ' is-open' : ''}`}>
                    <input className="adm-search" type="search" placeholder="Search events…" value={navFilter}
                        onChange={(e) => setNavFilter(e.target.value)} aria-label="Search events" />

                    <p className="adm-label">Registrations</p>
                    <div className="adm-chips">
                        {[
                            ["Internal", () => handleEventClick("Internal")],
                            ["External", () => handleEventClick("External")],
                            ["Bulk Reg", handleBulkClick],
                            ["Financials", handleFinancialsClick],
                            ["Ext Packages", handleExtPackagesClick],
                            ["Non-Reg", handleNonRegClick],
                            ["Transactions", handleTransactionsClick],
                            ["₹700", () => handleEventClick("six")],
                            ["₹500", () => handleEventClick("four")],
                        ].map(([label, fn]) => (
                            <button key={label} type="button" className="adm-chip" onClick={pick(fn)}>{label}</button>
                        ))}
                    </div>

                    <p className="adm-label">Overview</p>
                    <button type="button" className="adm-nav-item" onClick={pick(() => { setShowDeptCount(false); handleEventClick("allevents"); })}>All events data</button>
                    <button type="button" className="adm-nav-item" onClick={pick(handleDeptEventCount)}>Departmental event count</button>

                    <p className="adm-label">Events</p>
                    {eventGroup('Central', centralEvents)}
                    <details className="adm-group" open={!!q || undefined}>
                        <summary>Departments<span>{DEPTS.length}</span></summary>
                        {DEPTS.filter(matches).map((dept) => (
                            <button key={dept} type="button" className={`adm-nav-item${selectedDept === dept ? ' is-active' : ''}`}
                                onClick={pick(() => {
                                    setShowFinancials(false); setShowTransactions(false); setShowExtPackages(false); setShowNonReg(false); setShowBulk(false); setShowDeptCount(false);
                                    setSelectedDept(dept);
                                    setSelectedCategory(null);
                                    setCurrEvent(`${dept} Events`);
                                    setEventFetchedData([]);
                                })}>{dept}</button>
                        ))}
                    </details>
                    {eventGroup('Flagship', signatureEvents)}
                    {eventGroup('Technical', frontlineEvents)}
                    {eventGroup('Non-tech', onsiteEvents)}
                    {eventGroup('Workshops', workshops)}
                </aside>
                {navOpen && <button type="button" className="adm-scrim" aria-label="Close menu" onClick={() => setNavOpen(false)} />}

                <main className="adm-content">
                    {!currEvent && !loading && (
                        <div className="adm-empty">
                            <h2>Welcome</h2>
                            <p>Pick a list from the menu: internal or external students, bulk registrations, an event, or a department.</p>
                        </div>
                    )}
                    {/* Loading Indicator */}
                    {
                        loading && (
                            <div className="adm-panel d-flex justify-content-center align-items-center" style={{ minHeight: "400px" }}>
                                <h2 className="text-primary">Loading data, please wait...</h2>
                            </div>
                        )
                    }


                    {/* Table Content */}

                    {/* Financials View */}
                    {
                        !loading && showFinancials && (
                            <div className="adm-panel adm-dark text-light">
                                <h1 className='text-warning text-center mb-4'>Financial Statistics</h1>
                                <div className="d-flex justify-content-between align-items-center mb-3">
                                    <h3 className="text-start m-0">Total Generated Amount: ₹{grandTotal.toLocaleString()}</h3>
                                    <button className="btn btn-success" onClick={handleExcelDownload}>
                                        Download Excel
                                    </button>
                                </div>
                                <div className="table-responsive" style={{ maxHeight: '700px', overflowY: 'auto' }}>
                                    <table className="table table-bordered table-dark text-light table-hover">
                                        <thead>
                                            <tr>
                                                <th>Dept</th>
                                                <th>Event Name</th>
                                                <th>Fee</th>
                                                <th>Est. Internal (Target ₹)</th>
                                                <th>Est. External (Target ₹)</th>
                                                <th>Act. Internal (Collected ₹)</th>
                                                <th>Act. External (Collected ₹)</th>
                                                <th>Participants (Int/Ext)</th>
                                                <th>Total Collected</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {financialData.map((row, idx) => (
                                                <tr key={idx}>
                                                    <td>{row.dept}</td>
                                                    <td>{row.eventName}</td>
                                                    <td>{row.fee}</td>
                                                    <td>{row.estInternalAmt.toLocaleString()}</td>
                                                    <td>{row.estExternalAmt.toLocaleString()}</td>
                                                    <td>{row.actualInternalAmt.toLocaleString()}</td>
                                                    <td>{row.actualExternalAmt.toLocaleString()}</td>
                                                    <td>{row.actualInternalCount} / {row.actualExternalCount}</td>
                                                    <td className="text-success fw-bold">{row.totalAmt.toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )
                    }

                    {/* External Packages View */}
                    {
                        !loading && showExtPackages && (
                            <div className="adm-panel adm-dark text-light">
                                <h1 className='text-warning text-center mb-4'>External Packages Summary</h1>
                                <div className="row justify-content-center">
                                    {packageStats.map((pkg, idx) => (
                                        <div key={idx} className="col-md-4 mb-4">
                                            <div className="card bg-dark text-white border-warning shadow">
                                                <div className="card-body text-center">
                                                    <h3 className="card-title text-warning">{pkg.name}</h3>
                                                    <hr className="border-light" />
                                                    <h4>Total Generated: <span className="text-success">₹{pkg.totalAmt.toLocaleString()}</span></h4>
                                                    <h5>Total Students: {pkg.count}</h5>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    <div className="col-12 text-center mt-4">
                                        <h3 className="text-white">Total Package Revenue: ₹{packageStats.reduce((a, c) => a + c.totalAmt, 0).toLocaleString()}</h3>
                                        <button className="btn btn-info mt-3" onClick={() => {
                                            handleTransactionsClick();
                                            // We need a way to auto-filter for externals when coming from here?
                                            // For now user can just click filter in that view.
                                            // Or we can set a state.
                                            setTimeout(() => setTxnSearch('ExternalFilter'), 500); // Hacky trigger? Better to use separate state.
                                        }}>Check Pending Externals</button>
                                    </div>
                                </div>
                            </div>
                        )
                    }

                    {/* Transactions View */}
                    {
                        !loading && showTransactions && (
                            <div className="adm-panel adm-dark text-light">
                                <h1 className='text-warning text-center mb-4'>Manage Transactions</h1>
                                <div className="d-flex mb-3 justify-content-center gap-2">
                                    <input
                                        type="text"
                                        className="form-control w-50"
                                        placeholder="Search by Trans ID, Email, or Name"
                                        value={txnSearch}
                                        onChange={(e) => setTxnSearch(e.target.value)}
                                    />
                                    <button
                                        className={`btn ${txnSearch === 'ExternalFilter' ? 'btn-warning' : 'btn-outline-warning'}`}
                                        onClick={() => setTxnSearch(txnSearch === 'ExternalFilter' ? '' : 'ExternalFilter')}
                                    >
                                        {txnSearch === 'ExternalFilter' ? 'Show All' : 'Show Pending Externals'}
                                    </button>
                                </div>
                                <div className="table-responsive" style={{ maxHeight: '600px', overflowY: 'auto' }}>
                                    <table className="table table-striped table-dark">
                                        <thead>
                                            <tr>
                                                <th>Date</th>
                                                <th>Event/Pkg</th>
                                                <th>Name</th>
                                                <th>Trans ID</th>
                                                <th>Amount</th>
                                                <th>Status</th>
                                                <th>Type</th>
                                                <th>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pendingTransactions.filter(t => {
                                                if (txnSearch === 'ExternalFilter') {
                                                    // Filter for External lines: Affiliated == 0 or '0'
                                                    return (t.Affiliated == 0 || t.Affiliated === '0');
                                                }
                                                return txnSearch === '' ||
                                                    (t.TransId && t.TransId.toLowerCase().includes(txnSearch.toLowerCase())) ||
                                                    (t.email && t.email.toLowerCase().includes(txnSearch.toLowerCase())) ||
                                                    (t.name && t.name.toLowerCase().includes(txnSearch.toLowerCase())) ||
                                                    (t.username && t.username.toLowerCase().includes(txnSearch.toLowerCase()))
                                            }).map((t, i) => (
                                                <tr key={i}>
                                                    <td>{t.live_timestamp}</td>
                                                    <td>{t.Eventname || 'Package'}</td>
                                                    <td>{t.username || t.name}</td>
                                                    <td>{t.TransId}</td>
                                                    <td>{t.amount || t.paid_amount}</td>
                                                    <td className="text-warning">{t.TransStatus || "Pending"}</td>
                                                    <td>{t.Affiliated == 1 ? "Internal" : "External"}</td>
                                                    <td>
                                                        <button className="btn btn-success btn-sm" onClick={() => updateTxnStatus(t.TransId)}>
                                                            Mark Success
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )
                    }

                    {/* Non-Registered Analysis View */}
                    {
                        !loading && showNonReg && (
                            <div className="adm-panel adm-dark text-light">
                                <h1 className='text-warning text-center mb-4'>Non-Registered Analysis</h1>
                                <div className="row justify-content-center mb-4">
                                    <div className="col-md-5">
                                        <label className="text-white">Select Branch:</label>
                                        <select
                                            className="form-select"
                                            value={selectedNonRegDept}
                                            onChange={(e) => setSelectedNonRegDept(e.target.value)}
                                        >
                                            <option value="">Select Branch</option>
                                            <option value="All">All Branches</option>
                                            <option value="CSE">CSE</option>
                                            <option value="IT">IT</option>
                                            <option value="AIML">AIML</option>
                                            <option value="AIDS">AIDS</option>
                                            <option value="ECE">ECE</option>
                                            <option value="MECH">MECH</option>
                                            <option value="CIVIL">CIVIL</option>
                                            <option value="EEE">EEE</option>
                                        </select>
                                    </div>
                                    <div className="col-md-5">
                                        <label className="text-white">Select Year:</label>
                                        <select
                                            className="form-select"
                                            value={selectedNonRegYear}
                                            onChange={(e) => setSelectedNonRegYear(e.target.value)}
                                        >
                                            <option value="">Select Year</option>
                                            <option value="All">All Years</option>
                                            <option value="1">1st Year</option>
                                            <option value="2">2nd Year</option>
                                            <option value="3">3rd Year</option>
                                            <option value="4">4th Year</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <button className="btn btn-success w-100" onClick={handleNonRegExcelDownload}>
                                        Download Filtered Data ({nonRegList.length})
                                    </button>
                                </div>


                                {selectedNonRegEvent && (
                                    <>
                                        {/* Data Table */}
                                        <div className="mt-4">
                                            <h4 className="text-center text-white border-bottom pb-2">
                                                Student List ({nonRegList.length})
                                            </h4>

                                            {nonRegList.length > 0 ? (
                                                <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
                                                    <table className="table table-striped table-dark table-bordered table-hover">
                                                        <thead className="sticky-top bg-dark">
                                                            <tr>
                                                                <th>S.No</th>
                                                                <th>Name</th>
                                                                <th>JNTU No</th>
                                                                <th>Branch</th>
                                                                <th>Year</th>
                                                                <th>Gender</th>
                                                                <th>Mobile</th>
                                                                <th>Email</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {nonRegList.map((stud, idx) => (
                                                                <tr key={idx}>
                                                                    <td>{idx + 1}</td>
                                                                    <td>{stud.username}</td>
                                                                    <td>{stud.jntuno}</td>
                                                                    <td>{stud.branch}</td>
                                                                    <td>{stud.term}</td>
                                                                    <td>{stud.gender}</td>
                                                                    <td>{stud.mobile}</td>
                                                                    <td>{stud.email}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                <div className="alert alert-info text-center">
                                                    No students found matching the selected filters.
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        )
                    }

                    {
                        !loading && (showDeptCount && currEvent === 'Departmental Event Count') && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex  flex-column justify-content-center ">
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >Departmental Event Count</h1>
                                    <h4 className='text-dark'>Total Departments: {deptEventData.length}</h4>
                                </div>
                                <table className="adm-data-table table table-striped">
                                    <thead>
                                        <tr>
                                            <th scope="col">S.No</th>
                                            <th scope="col">Department</th>
                                            <th scope="col">Event Name</th>
                                            <th scope="col">Total Participants</th>
                                            <th scope="col">Total Teams</th>
                                            <th scope="col">Internal</th>
                                            <th scope="col">External</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            deptEventData && deptEventData.length > 0 ? (
                                                deptEventData.map((dept, index) => (
                                                    <tr key={index}>
                                                        <th scope="row">{index + 1}</th>
                                                        <td>{dept.department}</td>
                                                        <td>{dept.eventName}</td>
                                                        <td>{dept.totalParticipants}</td>
                                                        <td>{dept.totalTeams}</td>
                                                        <td>{dept.internalCount}</td>
                                                        <td>{dept.externalCount}</td>
                                                    </tr>
                                                ))
                                            ) : (
                                                <tr>
                                                    <td colSpan="7" className="text-center text-danger">No data found</td>
                                                </tr>
                                            )
                                        }
                                    </tbody>
                                </table>
                                <div className='d-flex justify-content-center gap-2 m-3 no-print'>
                                    <button className='btn btn-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className='btn btn-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }

                    {
                        (currEvent === "Internal") && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex  flex-column justify-content-center ">
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >{currEvent}</h1>
                                    <h4 className='text-dark'>Number of Students: {eventFetchedData ? eventFetchedData[0] ? eventFetchedData.length : "N/A" : 'N/A'}</h4>
                                </div>
                                <table className="adm-data-table table table-striped">
                                    <thead>
                                        <tr>
                                            <th scope="col">S.No</th>
                                            <th scope="col">Student Name</th>
                                            <th scope="col">JNTU NO</th>
                                            <th scope="col">Email</th>
                                            <th scope="col">Mobile</th>
                                            <th scope="col">Term</th>
                                            <th scope="col">Branch</th>
                                            <th scope="col">Gender</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            eventFetchedData && Array.isArray(eventFetchedData) && eventFetchedData.length > 0 ? (
                                                eventFetchedData
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr key={index}>
                                                            <th scope="row">{(currentPage - 1) * itemsPerPage + index + 1}</th>
                                                            <td>{stud?.username || 'N/A'}</td>
                                                            <td>{stud?.jntu || 'N/A'}</td>
                                                            <td>{stud?.email || 'N/A'}</td>
                                                            <td>{stud?.mobile || 'N/A'}</td>
                                                            <td>term-{stud?.term || 'N/A'}</td>
                                                            <td>{stud?.branch || 'N/A'}</td>
                                                            <td>{stud?.gender || stud?.Gender || 'N/A'}</td>
                                                            <td>{stud?.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                                                                new Date(stud.live_timestamp).getHours() + 5,
                                                                new Date(stud.live_timestamp).getMinutes() + 30
                                                            )).toLocaleString() : 'N/A'}</td>
<td><button type="button" className="btn btn-sm btn-outline-light" onClick={() => resetStudentPassword(stud?.email)}>Reset</button></td>
                                                        </tr>
                                                    ))
                                            ) : (
                                                <tr>
                                                    <td colSpan="10" className="text-center text-danger">No data found</td>
                                                </tr>
                                            )
                                        }
                                        {
                                            !eventFetchedData && (
                                                <div className='d-flex justify-content-center' >
                                                    <h3 className='text-center text-danger m-auto'>No data found</h3>
                                                </div>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={eventFetchedData ? eventFetchedData.length : 0} />
                                <div className='d-flex justify-content-center gap-2 m-3 no-print'>
                                    <button className='btn btn-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className='btn btn-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }




                    {
                        (currEvent === "External") && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex  flex-column justify-content-center ">
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >{currEvent}</h1>
                                    <h4 className='text-dark'>Number of Students: {eventFetchedData ? eventFetchedData[0] ? eventFetchedData.length : "N/A" : 'N/A'}</h4>
                                </div>
                                <table className="adm-data-table table table-striped">
                                    <thead>
                                        <tr>
                                            <th scope="col">S.No</th>
                                            <th scope="col">Student Name</th>
                                            <th scope="col">Stepcone Id</th>
                                            <th scope="col">College Name</th>
                                            <th scope="col">Email</th>
                                            <th scope="col">Mobile</th>
                                            <th scope="col">Term</th>
                                            <th scope="col">Branch</th>
                                            <th scope="col">Gender</th>
                                            <th scope="col">Accomodation</th>
                                            <th scope="col">Amount Paid</th>
                                            <th scope="col">Trans. Status</th>
                                            <th scope="col">Trans. Id</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>

                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            eventFetchedData && (
                                                eventFetchedData
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr key={index}>
                                                            <th scope="row">{(currentPage - 1) * itemsPerPage + index + 1}</th>
                                                            <td>{stud.username}</td>
                                                            <td>{stud.stepcone_id}</td>
                                                            <td>{stud.clg_name}</td>
                                                            <td>{stud.email}</td>
                                                            <td>{stud.mobile}</td>
                                                            <td>term-{stud.term}</td>
                                                            <td>{stud.branch}</td>
                                                            <td>{stud.gender || stud.Gender || 'N/A'}</td>
                                                            <td>
                                                                {
                                                                    stud.accomodation == 0 && (
                                                                        "not Registered"
                                                                    )
                                                                }
                                                                {
                                                                    stud.accomodation == 1 && (
                                                                        "Registered"
                                                                    )
                                                                }
                                                            </td>
                                                            <td>{stud.paid_amount}</td>
                                                            <td>{stud.TransStatus}</td>
                                                            <td>{stud.TransId}</td>
                                                            <td>{new Date(new Date(stud.live_timestamp).setHours(
                                                                new Date(stud.live_timestamp).getHours() + 5,
                                                                new Date(stud.live_timestamp).getMinutes() + 30
                                                            )).toLocaleString()}</td>
<td><button type="button" className="btn btn-sm btn-outline-light" onClick={() => resetStudentPassword(stud?.email)}>Reset</button></td>

                                                        </tr>
                                                    ))
                                            )
                                        }
                                        {
                                            !eventFetchedData && (
                                                <div className='d-flex justify-content-center' >
                                                    <h3 className='text-center text-danger m-auto'>No data found</h3>
                                                </div>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={eventFetchedData ? eventFetchedData.length : 0} />
                                <div className='d-flex justify-content-center gap-2 m-3 no-print'>
                                    <button className='btn btn-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className='btn btn-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }

                    {/* Bulk View Table */}
                    {
                        showBulk ? (
                            <div className='adm-panel' id='adm-table-div'>
                                <div className="adm-event-hdng text-center d-flex flex-column justify-content-center">
                                    <h3 className='text-secondary sc-adm-curr-event fs-2 py-4 border-bottom'>Bulk Registrations (College Referrals)</h3>
                                </div>
                                <table className="adm-data-table table table-striped table-bordered border-primary">
                                    <thead>
                                        <tr>
                                            <th>S.No</th>
                                            <th>Date</th>
                                            <th>Txn ID</th>
                                            <th>College</th>
                                            <th>Faculty</th>
                                            <th>Amount</th>
                                            <th>Count</th>
                                            <th>Students</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bulkData.map((item, index) => (
                                            <tr key={index}>
                                                <td>{index + 1}</td>
                                                <td>{item.date}</td>
                                                <td>{item.txnid}</td>
                                                <td>{item.college}</td>
                                                <td>{item.faculty}</td>
                                                <td>{item.amount_paid}</td>
                                                <td>{item.count}</td>
                                                <td>
                                                    <div style={{ maxHeight: '100px', overflowY: 'auto' }}>
                                                        {Array.isArray(item.students) ? item.students.join(", ") : ""}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <div className='d-flex justify-content-center gap-2 m-auto sc-adm-print position-fixed w-100' style={{ bottom: '20px' }}>
                                    <button className='bg-success text-white p-2 rounded' onClick={handleBulkExcelDownload}>Download Bulk Excel</button>
                                </div>
                            </div>
                        ) : null
                    }
                    {
                        (currEvent === "four") && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex  flex-column justify-content-center ">
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >Five Hundred</h1>
                                    <h4 className='text-dark'>Number of Students: {eventFetchedData && eventFetchedData.length > 0 ? eventFetchedData.filter(stud => stud.paid_amount == 500).length : "N/A"}</h4>
                                </div>
                                <table className="adm-data-table table table-striped">
                                    <thead>
                                        <tr>
                                            <th scope="col">S.No</th>
                                            <th scope="col">Student Name</th>
                                            <th scope="col">Stepcone Id</th>
                                            <th scope="col">College Name</th>
                                            <th scope="col">Email</th>
                                            <th scope="col">Mobile</th>
                                            <th scope="col">Term</th>
                                            <th scope="col">Branch</th>
                                            <th scope="col">Gender</th>
                                            <th scope="col">Accomodation</th>
                                            <th scope="col">Amount Paid</th>
                                            <th scope="col">Trans. Status</th>
                                            <th scope="col">Trans. Id</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>

                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            eventFetchedData && (
                                                eventFetchedData
                                                    .filter(stud => stud.paid_amount == 500)
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr key={index}>
                                                            <th scope="row">{(currentPage - 1) * itemsPerPage + index + 1}</th>
                                                            <td>{stud.username}</td>
                                                            <td>{stud.stepcone_id}</td>
                                                            <td>{stud.clg_name}</td>
                                                            <td>{stud.email}</td>
                                                            <td>{stud.mobile}</td>
                                                            <td>term-{stud.term}</td>
                                                            <td>{stud.branch}</td>
                                                            <td>{stud.gender || stud.Gender || 'N/A'}</td>
                                                            <td>
                                                                {
                                                                    stud.accomodation == 0 && (
                                                                        "not Registered"
                                                                    )
                                                                }
                                                                {
                                                                    stud.accomodation == 1 && (
                                                                        "Registered"
                                                                    )
                                                                }
                                                            </td>
                                                            <td>{stud.paid_amount}</td>
                                                            <td>{stud.TransStatus}</td>
                                                            <td>{stud.TransId}</td>
                                                            <td>{new Date(new Date(stud.live_timestamp).setHours(
                                                                new Date(stud.live_timestamp).getHours() + 5,
                                                                new Date(stud.live_timestamp).getMinutes() + 30
                                                            )).toLocaleString()}</td>
<td><button type="button" className="btn btn-sm btn-outline-light" onClick={() => resetStudentPassword(stud?.email)}>Reset</button></td>

                                                        </tr>
                                                    ))
                                            )
                                        }
                                        {
                                            !eventFetchedData && (
                                                <div className='d-flex justify-content-center' >
                                                    <h3 className='text-center text-danger m-auto'>No data found</h3>
                                                </div>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={eventFetchedData ? eventFetchedData.filter(stud => stud.paid_amount == 500).length : 0} />
                                <div className='d-flex justify-content-center gap-2 m-3 no-print'>
                                    <button className='btn btn-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className='btn btn-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }

                    {/* Department Specific View */}
                    {
                        (selectedDept && !showDeptCount) && (
                            <div className='adm-panel' id='adm-table-div'>
                                <div className="adm-event-hdng text-center d-flex flex-column justify-content-center">
                                    <h1 className='text-secondary sc-adm-curr-event fs-2 py-4 border-bottom'>{selectedDept} - {selectedCategory || "Select Category"}</h1>
                                </div>

                                {/* Category Selection for Department */}
                                <div className="d-flex justify-content-center gap-3 my-3 flex-wrap">
                                    {["central", "signature", "frontline", "workshops", "onsite"].map(cat => (
                                        <button
                                            key={cat}
                                            className={`btn ${selectedCategory === cat ? 'btn-primary' : 'btn-outline-primary'}`}
                                            onClick={() => {
                                                setSelectedCategory(cat);
                                                // Reset events data when category changes to allow fetch
                                                setEventFetchedData([]);
                                            }}
                                        >
                                            {cat.toUpperCase()}
                                        </button>
                                    ))}
                                </div>

                                {selectedCategory && (
                                    <div className="row p-3">
                                        <div className="col-12 text-end mb-3">
                                            <button className="btn btn-success" onClick={() => {
                                                // Logic to download entire category for this department
                                                // Filter events for this dept & category
                                                const eventsInCat = (eventsData?.events.find(e => e.eventType === selectedCategory)?.departments || [])
                                                    .filter(d => {
                                                        // Loose matching for department names as they might vary (e.g., CSE/IT... vs CSE)
                                                        // Or just checking if the selectedDept string contains the json dept string or vice versa
                                                        // normalizing for safety
                                                        const d1 = d.dept.replace(/\s/g, '').toLowerCase();
                                                        const d2 = selectedDept.replace("&", "").replace(/\s/g, '').toLowerCase();
                                                        return d2.includes(d1) || d1.includes(d2);
                                                    })
                                                    .flatMap(d => d.events);

                                                if (eventsInCat.length === 0) {
                                                    notify("No events found for this category in this department.");
                                                    return;
                                                }
                                                notify("Logic to download all " + eventsInCat.length + " events in one excel coming soon (requires chaining backend calls or handling bulk data).");
                                                // For now, implementing individual download is priority as requested per event row below.
                                            }}>
                                                Download All {selectedCategory} (Bulk logic placeholder)
                                            </button>
                                        </div>
                                        {
                                            // Render list of events in this category for this department
                                            (() => {
                                                const deptEvents = (eventsData?.events || [])
                                                    .filter(e => e.eventType === selectedCategory)
                                                    .flatMap(cat => cat.departments || [])
                                                    .filter(d => {
                                                        const d1 = d.dept.replace(/\s/g, '').toLowerCase();
                                                        const d2 = selectedDept.replace("&", "").replace(/\s/g, '').toLowerCase();
                                                        // Complex matching because "CSE/IT/AIML/AI&DS" vs "CSE/IT/AI&ML/AI&DS" in JSON
                                                        return d2.includes(d1) || d1.includes(d2);
                                                    })
                                                    .flatMap(d => d.events || []);

                                                if (deptEvents.length === 0) return <h4 className="text-center text-muted">No events found for this category.</h4>;

                                                return deptEvents.map(event => (
                                                    <div key={event.id} className="card mb-3 p-3 shadow-sm">
                                                        <div className="d-flex justify-content-between align-items-center">
                                                            <h5 className="m-0">{event.name}</h5>
                                                            <div>
                                                                <button
                                                                    className="btn btn-sm btn-info text-white me-2"
                                                                    onClick={() => handleEventClick(event)}
                                                                >
                                                                    View Data
                                                                </button>
                                                                <button
                                                                    className="btn btn-sm btn-success"
                                                                    onClick={async () => {
                                                                        // Trigger download for this specific event
                                                                        // We need to fetch data first if not loaded, but handleExcelDownload uses 'eventFetchedData' state.
                                                                        // So we probably need to invoke the fetch and then download, or just reuse handleEventClick to load it into view then user clicks download.
                                                                        // Requested: "in each category every event is will have the option to download the excel"

                                                                        // Workaround: Load data temporarily to download
                                                                        try {
                                                                            const eventNameData = { "event": event.name };
                                                                            const response = await axios.post('/stepcone/stepcone_backend/sc_admin.php', eventNameData);
                                                                            const specificEventData = response.data?.EventData || [];
                                                                            if (specificEventData.length === 0) {
                                                                                notify(`No participants for ${event.name}`);
                                                                                return;
                                                                            }

                                                                            // Reuse export logic (simplified here for brevity, or refactor handleExcelDownload to accept data)
                                                                            // Ideally refactor handleExcelDownload to take arguments
                                                                            // For now, I'll alert or auto-trigger.
                                                                            // Let's refactor handleExcelDownload to accept optional data/name.
                                                                            // Since I can't refactor that function in this chunk easily without re-reading, I will assume user clicks "View Data" then "Download Excel" at bottom.
                                                                            // BUT user asked for option IN the list.
                                                                            // I will add a special button that fetches and downloads.
                                                                            downloadEventExcel(event.name, specificEventData);

                                                                        } catch (e) {
                                                                            console.error(e);
                                                                            notify("Error downloading " + event.name);
                                                                        }
                                                                    }}
                                                                >
                                                                    Download Excel
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                ));
                                            })()
                                        }
                                    </div>
                                )}
                            </div>
                        )
                    }

                    {
                        (currEvent === "six") && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex  flex-column justify-content-center ">
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >Seven Hundred</h1>
                                    <h4 className='text-dark'>Number of Students: {eventFetchedData ? eventFetchedData[0] ? eventFetchedData.filter(stud => stud.paid_amount >= 700).length : "N/A" : 'N/A'}</h4>
                                </div>
                                <table className="adm-data-table table table-striped">
                                    <thead>
                                        <tr>
                                            <th scope="col">S.No</th>
                                            <th scope="col">Student Name</th>
                                            <th scope="col">Stepcone Id</th>
                                            <th scope="col">College Name</th>
                                            <th scope="col">Email</th>
                                            <th scope="col">Mobile</th>
                                            <th scope="col">Term</th>
                                            <th scope="col">Branch</th>
                                            <th scope="col">Gender</th>
                                            <th scope="col">Accomodation</th>
                                            <th scope="col">Amount Paid</th>
                                            <th scope="col">Trans. Status</th>
                                            <th scope="col">Trans. Id</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>

                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            eventFetchedData && (
                                                eventFetchedData
                                                    .filter(stud => stud.paid_amount >= 700)
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr key={index}>
                                                            <th scope="row">{(currentPage - 1) * itemsPerPage + index + 1}</th>
                                                            <td>{stud.username}</td>
                                                            <td>{stud.stepcone_id}</td>
                                                            <td>{stud.clg_name}</td>
                                                            <td>{stud.email}</td>
                                                            <td>{stud.mobile}</td>
                                                            <td>term-{stud.term}</td>
                                                            <td>{stud.branch}</td>
                                                            <td>{stud.gender || stud.Gender || 'N/A'}</td>
                                                            <td>
                                                                {
                                                                    stud.accomodation == 0 && (
                                                                        "not Registered"
                                                                    )
                                                                }
                                                                {
                                                                    stud.accomodation == 1 && (
                                                                        "Registered"
                                                                    )
                                                                }
                                                            </td>
                                                            <td>{stud.paid_amount}</td>
                                                            <td>{stud.TransStatus}</td>
                                                            <td>{stud.TransId}</td>
                                                            <td>{new Date(new Date(stud.live_timestamp).setHours(
                                                                new Date(stud.live_timestamp).getHours() + 5,
                                                                new Date(stud.live_timestamp).getMinutes() + 30
                                                            )).toLocaleString()}</td>
<td><button type="button" className="btn btn-sm btn-outline-light" onClick={() => resetStudentPassword(stud?.email)}>Reset</button></td>

                                                        </tr>
                                                    ))
                                            )
                                        }
                                        {
                                            !eventFetchedData && (
                                                <div className='d-flex justify-content-center' >
                                                    <h3 className='text-center text-danger m-auto'>No data found</h3>
                                                </div>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={eventFetchedData ? eventFetchedData.filter(stud => stud.paid_amount >= 700).length : 0} />
                                <div className='d-flex justify-content-center gap-2 m-3 no-print'>
                                    <button className='btn btn-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className='btn btn-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }

                    {
                        !loading && (!showDeptCount && !showNonReg && !showExtPackages && !showTransactions && !showFinancials && currEvent !== "Internal" && currEvent !== "External" && currEvent !== "six" && currEvent !== "four" && currEvent !== 'Departmental Event Count') && (!selectedDept) && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex  flex-column justify-content-center ">
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >{currEvent}</h1>
                                    <h4 className='text-dark'>Total Number of Teams: {eventFetchedData ? eventFetchedData[0] ? teamsCount : "N/A" : 'N/A'}</h4>
                                    <h4 className='text-dark'>Total Number of Participants: {eventFetchedData ? eventFetchedData.length : 'N/A'}</h4>
                                </div>
                                <table className="adm-data-table table table-striped">
                                    <thead>
                                        <tr>
                                            <th scope="col">S.No</th>
                                            <th scope="col">Team Id</th>
                                            <th scope="col">Team Name</th>
                                            <th scope="col">Event Name</th>
                                            <th scope="col">Name</th>
                                            <th scope="col">Student Email</th>
                                            <th scope="col">Mobile</th>
                                            <th scope="col">Department</th>
                                            <th scope="col">Gender</th>
                                            <th scope="col">Amount</th>
                                            <th scope="col">payment Status</th>
                                            <th scope="col">trans Id</th>
                                            <th scope="col">Participant</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            eventFetchedData && (
                                                eventFetchedData
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr>
                                                            <th scope="row">{(currentPage - 1) * itemsPerPage + index + 1}</th>
                                                            <td>{stud.teamId}</td>
                                                            <td>{stud.Teamname}</td>
                                                            <td>{stud.Eventname}</td>
                                                            <td>{stud.name}</td>
                                                            <td>{stud.email}</td>
                                                            <td>{stud.mobile}</td>
                                                            <td>{stud.Branch || stud.branch || 'N/A'}</td>
                                                            <td>{stud.gender || stud.Gender || 'N/A'}</td>
                                                            <td>{stud.amount}/-</td>
                                                            <td>{stud.TransStatus}</td>
                                                            <td>{stud.TransId}</td>
                                                            <td>
                                                                {
                                                                    stud.Affiliated == 1 && (
                                                                        "Internal"
                                                                    )
                                                                }
                                                                {
                                                                    stud.Affiliated == 0 && (
                                                                        "External"
                                                                    )
                                                                }
                                                            </td>
                                                            <td>{new Date(new Date(stud.live_timestamp).setHours(
                                                                new Date(stud.live_timestamp).getHours() + 5,
                                                                new Date(stud.live_timestamp).getMinutes() + 30
                                                            )).toLocaleString()}</td>
<td><button type="button" className="btn btn-sm btn-outline-light" onClick={() => resetStudentPassword(stud?.email)}>Reset</button></td>
                                                        </tr>
                                                    ))
                                            )
                                        }
                                        {
                                            !eventFetchedData && (
                                                <div className='d-flex justify-content-center' >
                                                    <h3 className='text-center text-danger m-auto'>No data found</h3>
                                                </div>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={eventFetchedData ? eventFetchedData.length : 0} />



                                <div className=' d-flex justify-content-center gap-2 m-auto sc-adm-print position-fixed w-100'>
                                    <button className=' bg-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className=' bg-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }
                </main>
            </div>
        </div>
    );
};

export default TreasurerDashboard;

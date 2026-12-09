import React, { useEffect, useMemo, useState } from 'react';
import './StepconeAdmin.css';
import { Link, useNavigate } from "react-router-dom";
import axios from 'axios';

import StepconeLogo from '/Assets/STEPCONE[1].webp';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import * as XLSX from 'xlsx';
import { notify } from '../../utils/notify.js';
import { resetStudentPassword } from '../../utils/adminTools.js';
import { adminLogout } from '../../utils/adminAuth.js';
import { BASE, APP_BASE } from '../../utils/paths.js';
const TITLES = { allevents: 'All events', six: '₹700 general package', four: '₹500 general package', bulk_students: 'Bulk student list', External: 'External students', Internal: 'Internal students' };
const BRANCH_OPTIONS = ['CSE', 'IT', 'AIML', 'AIDS', 'ECE', 'EEE', 'MECH', 'CIVIL'];
// A bulk (college group) registration: saved with discount = 'Yes'; older ones were stored as the discounted 375 / 525.
const isBulk = (stud) => stud && (stud.discount === 'Yes' || stud.paid_amount == 375 || stud.paid_amount == 525);
const StepconeAdmin = () => {
    const navigate = useNavigate();
    const [eventsData, setEventsData] = useState({ events: [] });
    const [pendingSpocs, setPendingSpocs] = useState(0);
    const [pendingQueries, setPendingQueries] = useState(0);
    const [pdfBusy, setPdfBusy] = useState(false);
    const [tableSearch, setTableSearch] = useState('');
    const [branchFilter, setBranchFilter] = useState('ALL');
    const [typeFilter, setTypeFilter] = useState('ALL');

    useEffect(() => {
        let alive = true;
        fetch('/stepcone/stepcone_backend/content_public.php?name=events')
            .then((r) => (r.status === 200 ? r.json() : Promise.reject()))
            .catch(() => fetch(`${BASE}Assets/events.json`).then((r) => r.json()))
            .then((d) => { if (alive && d?.events) setEventsData(d); })
            .catch(() => {});

        axios.post('/stepcone/stepcone_backend/sc_coordinators.php', { action: 'list' })
            .then((r) => {
                const list = r.data?.coordinators;
                if (alive && Array.isArray(list)) setPendingSpocs(list.filter((c) => c.status === 'pending').length);
            }).catch(() => {});
        axios.post('/stepcone/stepcone_backend/sc_queries_admin.php', {})
            .then((r) => {
                const list = r.data?.allQueriesData;
                if (alive && Array.isArray(list)) setPendingQueries(list.filter((q) => String(q.status) === '0').length);
            }).catch(() => {});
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
    const [currEvent, setCurrEvent] = useState("");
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
        setCurrEvent("Bulk Registrations");
        try {
            const response = await axios.get('/stepcone/stepcone_backend/sc_admin_bulk_fetch.php');
            setBulkData(Array.isArray(response.data) ? response.data : []);
            setShowBulk(true);
            setEventFetchedData([]); // Clear other data
        } catch (error) {
            console.error("Error fetching bulk data:", error);
        }
    };

    // Function to download Bulk Excel
    const handleBulkExcelDownload = () => {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(bulkData.map(item => ({
            "Transaction ID": item.txnid,
            "Date": item.date,
            "College": item.college,
            "Faculty Name": item.faculty,
            "Faculty Mobile": JSON.stringify(item.mobile),
            "Amount Paid": item.amount_paid,
            "Student Count": item.count,
            "Student Emails": Array.isArray(item.students) ? item.students.join(", ") : ""
        })));
        XLSX.utils.book_append_sheet(wb, ws, "Bulk Registrations");
        XLSX.writeFile(wb, "Bulk_Registrations.xlsx");
    };

    const handleEventClick = async (item) => {
        setShowBulk(false);
        setShowDeptCount(false);
        setCurrentPage(1);
        setTableSearch('');
        setBranchFilter('ALL');
        setTypeFilter('ALL');
        setSelectedDept(null);
        setSelectedCategory(null);
        if (item == 'allevents') {
            setLoading(true);
            try {
                const eventNameData = {
                    "event": "allevents"
                }
                setCurrEvent(item.name || item);
                const response = await axios.post(
                    '/stepcone/stepcone_backend/sc_admin.php',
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

                if (eventName !== "Internal" && eventName !== "External" && eventName !== "six" && eventName !== "four" && eventName !== "bulk_students") {
                    // setEventCount(0);
                    const eventNameData = {
                        "event": item.name
                    }
                    const response = await axios.post(
                        '/stepcone/stepcone_backend/sc_admin.php',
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
                        '/stepcone/stepcone_backend/sc_admin_students.php',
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
        if (currEvent !== "Internal" && currEvent !== "External" && currEvent !== "six" && currEvent !== "four" && currEvent !== "bulk_students") {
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
        setShowDeptCount(true);
        setCurrEvent('Departmental Event Count');
        setLoading(true);
        try {
            const eventNameData = {
                "event": "allevents"
            }
            const response = await axios.post(
                '/stepcone/stepcone_backend/sc_admin.php',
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

    const handlePdfDownload = () => {
        const pdfContainer = document.getElementById("adm-table-div");
        if (!pdfContainer) {
            notify("No data available to print");
            return;
        }
        setPdfBusy(true);
        setTimeout(() => {
            try {
                const clone = pdfContainer.cloneNode(true);
                clone.querySelectorAll('.no-print, .sc-adm-print, .adm-filter-bar').forEach((el) => el.remove());
                // Remove "Password" / "Reset" action column if present
                clone.querySelectorAll('table').forEach((tbl) => {
                    const ths = [...tbl.querySelectorAll('thead th')];
                    const pwIdx = ths.findIndex((th) => th.textContent.trim().toLowerCase() === 'password');
                    if (pwIdx >= 0) {
                        tbl.querySelectorAll('tr').forEach((tr) => {
                            const cells = tr.children;
                            if (cells[pwIdx]) cells[pwIdx].remove();
                        });
                    }
                });
                const iframe = document.createElement('iframe');
                iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
                document.body.appendChild(iframe);
                const doc = iframe.contentWindow?.document;
                if (!doc) { iframe.remove(); setPdfBusy(false); return; }
                doc.open();
                doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>STEPCONE 2027 Report</title>
                    <style>
                      body { font-family: "Plus Jakarta Sans", "Mulish", system-ui, sans-serif; color: #0f172a; margin: 18px; font-size: 11px; }
                      .header { text-align: center; border-bottom: 2px solid #636b2f; padding-bottom: 10px; margin-bottom: 14px; }
                      .header h1 { margin: 0; font-size: 17px; } .header h2 { margin: 2px 0 0; font-size: 13px; color: #4f5625; }
                      h1.sc-adm-curr-event, h3.sc-adm-curr-event { font-size: 15px; margin: 0 0 6px; color: #0f172a; }
                      .adm-event-hdng h4 { display: inline-block; margin: 2px 8px 8px 0; font-size: 11px; color: #475569; }
                      table { width: 100%; border-collapse: collapse; margin-top: 8px; }
                      th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
                      th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; }
                      tr:nth-child(even) td { background: #f8fafc; }
                      @page { size: landscape; margin: 10mm; }
                    </style></head><body>
                    <div class="header"><h1>GMR INSTITUTE OF TECHNOLOGY</h1><h2>STEPCONE 2027 · ${TITLES[currEvent] || currEvent}</h2></div>
                    ${clone.innerHTML}
                    <footer style="text-align:center;margin-top:16px;font-size:10px;color:#64748b;">Generated on ${new Date().toLocaleString()}</footer>
                    </body></html>`);
                doc.close();
                setTimeout(() => {
                    try { iframe.contentWindow?.focus(); iframe.contentWindow?.print(); }
                    finally { setPdfBusy(false); setTimeout(() => iframe.remove(), 1200); }
                }, 320);
            } catch {
                setPdfBusy(false);
                notify('Could not generate PDF.');
            }
        }, 180);
    };

    const handleExcelDownload = () => {
        if (!eventFetchedData || eventFetchedData.length === 0) {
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
        if (currEvent === "Internal" || currEvent === "External") {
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
        } else if (currEvent === "bulk_students") {
            // Bulk Students
            const filteredData = eventFetchedData.filter(isBulk);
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
            fileName = `Bulk_Students_${new Date().toISOString().split('T')[0]}.csv`;

            let csvContent = "GMR INSTITUTE OF TECHNOLOGY\n";
            csvContent += "STEPCONE 2027\n";
            csvContent += "Bulk Discount Students (375/525)\n";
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
                dept.totalTeams || 0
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
                stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                    new Date(stud.live_timestamp).getHours() + 5,
                    new Date(stud.live_timestamp).getMinutes() + 30
                )).toLocaleString() : 'N/A'
            ]);
            const headers = ["S.No", "Team Id", "Team Name", "Event Name", "Name", "Student Email", "Mobile", "Term", "Department", "Gender", "Amount", "Payment Status", "Trans Id", "Participant", "Time Stamp"];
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
            stud.live_timestamp ? new Date(new Date(stud.live_timestamp).setHours(
                new Date(stud.live_timestamp).getHours() + 5,
                new Date(stud.live_timestamp).getMinutes() + 30
            )).toLocaleString() : 'N/A'
        ]);

        const headers = ["S.No", "Team Id", "Team Name", "Event Name", "Name", "Student Email", "Mobile", "Term", "Department", "Gender", "Amount", "Payment Status", "Trans Id", "Participant", "Time Stamp"];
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
    const filteredTableData = useMemo(() => {
        const list = Array.isArray(eventFetchedData) ? eventFetchedData : [];
        const needle = tableSearch.trim().toLowerCase();
        const bNorm = branchFilter.toUpperCase();
        return list.filter((row) => {
            if (!row) return false;
            if (typeFilter !== 'ALL' && String(row.Affiliated ?? '1') !== typeFilter) return false;
            if (bNorm !== 'ALL') {
                const br = String(row.Branch || row.branch || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
                if (!br.includes(bNorm)) return false;
            }
            if (!needle) return true;
            return Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(needle));
        });
    }, [eventFetchedData, tableSearch, branchFilter, typeFilter]);
    const handleAdminSignOut = () => {
        adminLogout();
        navigate('/admin', { replace: true });
    };
    const toggleAdminAttendance = async (rowId, nextPresent) => {
        try {
            const res = await axios.post('/stepcone/stepcone_backend/sc_attendance.php', { ids: [rowId], attended: nextPresent });
            if (res.data?.status === 'success') {
                setEventFetchedData((prev) => (prev || []).map((r) => (Number(r.id) === Number(rowId) ? { ...r, attended: nextPresent ? 1 : 0 } : r)));
                notify(nextPresent ? 'Marked Present.' : 'Marked Pending.', 'ok');
            } else {
                notify(res.data?.message || 'Could not update attendance.');
            }
        } catch (err) {
            notify(err?.response?.data?.message || 'Could not update attendance.');
        }
    };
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
    const DEPTS = ["CSE/IT/AI&ML/AI&DS", "ECE", "EEE", "MECH", "CIVIL"];

    return (
        <div className='sc-adm-main adm-shell'>
            {pdfBusy && (
                <div className="sc-pdf-loader-bg" role="status" aria-live="polite">
                    <div className="sc-pdf-loader-card">
                        <div className="sc-ring-3d" />
                        <strong>Generating PDF report…</strong>
                    </div>
                </div>
            )}
            <header className='adm-top'>
                <button type="button" className="adm-burger" aria-label="Open menu" onClick={() => setNavOpen((o) => !o)}>
                    <span /><span /><span />
                </button>
                <img src={StepconeLogo} height='32' alt="Stepcone Logo" />
                <strong>STEPCONE ADMIN</strong>
                <span className="adm-top-gap" />
                <Link className="adm-top-link" to='/B90sc86-2025-adm-g19M98R/settings'>Settings &amp; Gates</Link>
                <Link className="adm-top-link" to='/treasurer'>Treasurer</Link>
                <a className="adm-top-link" href={`${APP_BASE}admin-control/`} target='_blank' rel='noopener noreferrer'>Control Centre</a>
                <a className="adm-top-link" href={`${APP_BASE}admin-control/content.html`} target='_blank' rel='noopener noreferrer'>Content Editor</a>
                <Link className="adm-top-link" to='/B90sc86-2025-adm-g19M98R/stepcone-queries'>
                    Queries{pendingQueries > 0 ? <span className="adm-badge-pill">{pendingQueries}</span> : null}
                </Link>
                <Link className="adm-top-link" to='/B90sc86-2025-adm-g19M98R/spocs'>
                    SPOCs{pendingSpocs > 0 ? <span className="adm-badge-pill">{pendingSpocs}</span> : null}
                </Link>
                <button type="button" className="adm-top-link" onClick={handleAdminSignOut}>Sign out</button>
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
                            ["Bulk List", () => { setShowDeptCount(false); handleEventClick("bulk_students"); }],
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
                    {loading && (
                        <div className="adm-panel d-flex justify-content-center align-items-center" style={{ minHeight: "400px" }}>
                            <h2 className="text-primary">Loading data, please wait...</h2>
                        </div>
                    )}


                    {/* Table Content */}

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
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >{TITLES[currEvent] || currEvent}</h1>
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
                                            filteredTableData.length === 0 && (
                                                <tr>
                                                    <td colSpan="16" className="text-center text-danger">No data found</td>
                                                </tr>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={filteredTableData.length} />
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
                                    <h1 className='text-secondary sc-adm-curr-event  fs-2 py-4 border-bottom' >{TITLES[currEvent] || currEvent}</h1>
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
                                            filteredTableData.length === 0 && (
                                                <tr>
                                                    <td colSpan="16" className="text-center text-danger">No data found</td>
                                                </tr>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={filteredTableData.length} />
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
                                        {bulkData.length === 0 && <tr><td colSpan="8" className="text-center text-danger">No bulk registrations yet</td></tr>}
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




                    {/* FOR 400 PAID PEOPLE */}
                    {/*  {products
          .filter(product => product.category === "Men") // Filter products based on category
          .map(product => (
            <li key={product.id}>{product.name}</li> // Render filtered products
          ))} */}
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
                                            <button className="btn btn-success" onClick={async () => {
                                                // Download every event of this category in this department as one file
                                                // Filter events for this dept & category
                                                const eventsInCat = (eventsData?.events.find(e => e.eventType === selectedCategory)?.departments || [])
                                                    .filter(d => {
                                                        // Loose matching for department names as they might vary (e.g., CSE/IT... vs CSE)
                                                        // Or just checking if the selectedDept string contains the json dept string or vice versa
                                                        // normalizing for safety
                                                        const d1 = d.dept.replace(/&/g, '').replace(/\s/g, '').toLowerCase();
                                                        const d2 = selectedDept.replace(/&/g, '').replace(/\s/g, '').toLowerCase();
                                                        return d2.includes(d1) || d1.includes(d2);
                                                    })
                                                    .flatMap(d => d.events);

                                                if (eventsInCat.length === 0) {
                                                    notify("No events found for this category in this department.");
                                                    return;
                                                }
                                                // one request for every paid registration, then keep the rows of these events
                                                const names = new Set(eventsInCat.map(ev => String(ev.name).trim()));
                                                try {
                                                    const response = await axios.post('/stepcone/stepcone_backend/sc_admin.php', { event: 'allevents' });
                                                    const rows = (response.data?.EventData || []).filter(r => r && names.has(String(r.Eventname).trim()));
                                                    if (rows.length === 0) {
                                                        notify(`No participants yet in ${selectedDept} ${selectedCategory} events.`);
                                                        return;
                                                    }
                                                    downloadEventExcel(`${selectedDept} ${selectedCategory} (all events)`, rows);
                                                } catch (err) {
                                                    console.error('Download all failed:', err);
                                                    notify('Could not download the list. Please try again.');
                                                }
                                            }}>
                                                Download all {selectedCategory} events
                                            </button>
                                        </div>
                                        {
                                            // Render list of events in this category for this department
                                            (() => {
                                                const deptEvents = (eventsData?.events || [])
                                                    .filter(e => e.eventType === selectedCategory)
                                                    .flatMap(cat => cat.departments || [])
                                                    .filter(d => {
                                                        const d1 = d.dept.replace(/&/g, '').replace(/\s/g, '').toLowerCase();
                                                        const d2 = selectedDept.replace(/&/g, '').replace(/\s/g, '').toLowerCase();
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
                        (currEvent === "bulk_students") && (
                            <div className='adm-panel' id='adm-table-div'>
                                <div className="adm-event-hdng text-center d-flex flex-column justify-content-center">
                                    <h1 className='text-secondary sc-adm-curr-event fs-2 py-4 border-bottom'>Bulk Discount Students</h1>
                                    <h4 className='text-dark'>Total Students: {eventFetchedData ? eventFetchedData.filter(isBulk).length : "N/A"}</h4>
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
                                            <th scope="col">Branch</th>
                                            <th scope="col">Accomodation</th>
                                            <th scope="col">Amount Paid (Pkg)</th>
                                            <th scope="col">Trans. Id</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            eventFetchedData && (
                                                eventFetchedData
                                                    .filter(isBulk)
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr key={index}>
                                                            <th scope="row">{(currentPage - 1) * itemsPerPage + index + 1}</th>
                                                            <td>{stud.username}</td>
                                                            <td>{stud.stepcone_id}</td>
                                                            <td>{stud.clg_name}</td>
                                                            <td>{stud.email}</td>
                                                            <td>{stud.mobile}</td>
                                                            <td>{stud.branch}</td>
                                                            <td>
                                                                {stud.accomodation == 1 ? "Registered" : "not Registered"}
                                                            </td>
                                                            <td>{stud.paid_amount}{stud.paid_amount == 525 ? ' (700 pkg)' : stud.paid_amount == 375 ? ' (500 pkg)' : ''}</td>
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
                                        {!eventFetchedData && (
                                            <div className='d-flex justify-content-center' >
                                                <h3 className='text-center text-danger m-auto'>No data found</h3>
                                            </div>
                                        )}
                                    </tbody>
                                </table>
                                <PaginationControls totalItems={eventFetchedData ? eventFetchedData.filter(stud => stud.paid_amount == 375 || stud.paid_amount == 525).length : 0} />
                                <div className='d-flex justify-content-center gap-2 m-3 no-print'>
                                    <button className='btn btn-primary' onClick={handlePdfDownload}>Download PDF</button>
                                    <button className='btn btn-success' onClick={handleExcelDownload}>Download Excel</button>
                                </div>
                            </div>
                        )
                    }

                    {
                        !loading && currEvent && (!showBulk && !showDeptCount && currEvent !== "Internal" && currEvent !== "External" && currEvent !== "six" && currEvent !== "four" && currEvent !== "bulk_students" && currEvent !== 'Departmental Event Count') && (!selectedDept) && (
                            <div className='adm-panel' id='adm-table-div' >
                                <div className="adm-event-hdng text-center d-flex flex-column justify-content-center">
                                    <h1 className='sc-adm-curr-event fs-2 py-4 border-bottom'>{TITLES[currEvent] || currEvent}</h1>
                                    <h4 className='text-dark'>Total Number of Teams: {filteredTableData.length ? new Set(filteredTableData.map((r) => r.teamId).filter(Boolean)).size : 0}</h4>
                                    <h4 className='text-dark'>Total Number of Participants: {filteredTableData.length}</h4>
                                </div>
                                <div className="adm-filter-bar no-print">
                                    <input id="adm-tbl-search" name="tableSearch" type="search" placeholder="Search name, email, team ID, mobile, txn…"
                                        value={tableSearch} onChange={(e) => { setTableSearch(e.target.value); setCurrentPage(1); }} />
                                    <select id="adm-tbl-branch" name="branchFilter" value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setCurrentPage(1); }} aria-label="Filter by department">
                                        <option value="ALL">All Departments</option>
                                        {BRANCH_OPTIONS.map((b) => <option key={b} value={b}>{b}</option>)}
                                    </select>
                                    <select id="adm-tbl-type" name="typeFilter" value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setCurrentPage(1); }} aria-label="Filter by participant type">
                                        <option value="ALL">Internal &amp; External</option>
                                        <option value="1">Internal (GMRIT)</option>
                                        <option value="0">External</option>
                                    </select>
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
                                            <th scope="col">Attendance</th>
                                            <th scope="col">Time Stamp</th>
<th scope="col">Password</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {
                                            filteredTableData.length > 0 && (
                                                filteredTableData
                                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                                    .map((stud, index) => (
                                                        <tr key={`${stud.teamId || ''}-${stud.email || ''}-${index}`}>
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
                                                            <td>
                                                                <button type="button" className={`btn btn-sm ${Number(stud.attended) === 1 ? 'btn-success' : 'btn-outline-secondary'}`}
                                                                    onClick={() => toggleAdminAttendance(stud.id, Number(stud.attended) !== 1)}>
                                                                    {Number(stud.attended) === 1 ? 'Present ✓' : 'Mark Present'}
                                                                </button>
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
                                            filteredTableData.length === 0 && (
                                                <tr>
                                                    <td colSpan="16" className="text-center text-danger">No data found</td>
                                                </tr>
                                            )
                                        }

                                    </tbody>
                                </table>
                                <PaginationControls totalItems={filteredTableData.length} />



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

export default StepconeAdmin;

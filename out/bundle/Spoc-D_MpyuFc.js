import{u as x,w as y}from"./xlsx-CZADn9xJ.js";function w({title:a,subtitle:e="",columns:d,rows:i,sheetName:h="Report",filename:o="report.xlsx"}){const b=[["GMR INSTITUTE OF TECHNOLOGY"],["STEPCONE 2027"],[a||"Report"],[e||`Generated on: ${new Date().toLocaleString()}`],[],d,...i.map(s=>d.map((m,r)=>s[r]==null?"":s[r]))],f=x.aoa_to_sheet(b);f["!cols"]=d.map((s,m)=>{var l,n;let r=String(s).length;for(let p=0;p<Math.min(i.length,300);p++){const g=String((n=(l=i[p])==null?void 0:l[m])!=null?n:"");g.length>r&&(r=g.length)}return{wch:Math.min(48,Math.max(10,r+3))}});const t=x.book_new();x.book_append_sheet(t,f,String(h).slice(0,31)),y(t,o.endsWith(".xlsx")?o:`${o}.xlsx`)}const c=a=>String(a!=null?a:"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function S({title:a,subtitle:e="",metaLines:d=[],columns:i,rows:h,onBusy:o}){typeof o=="function"&&o(!0),setTimeout(()=>{var f;try{const t=document.createElement("iframe");t.style.position="fixed",t.style.right="0",t.style.bottom="0",t.style.width="0",t.style.height="0",t.style.border="0",document.body.appendChild(t);const s=d.filter(Boolean).map(n=>`<span>${c(n)}</span>`).join(" &nbsp;·&nbsp; "),m=`<tr>${i.map(n=>`<th>${c(n)}</th>`).join("")}</tr>`,r=h.length?h.map(n=>`<tr>${i.map((p,g)=>{var u;return`<td>${c((u=n[g])!=null?u:"")}</td>`}).join("")}</tr>`).join(""):`<tr><td colspan="${i.length}" style="text-align:center;color:#64748b;padding:18px;">No records available</td></tr>`,l=(f=t.contentWindow)==null?void 0:f.document;if(!l){t.remove(),typeof o=="function"&&o(!1);return}l.open(),l.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${c(a||"STEPCONE 2027 Report")}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: "Plus Jakarta Sans", "Mulish", system-ui, -apple-system, sans-serif; color: #0f172a; margin: 20px; font-size: 12px; }
    .hdr { text-align: center; border-bottom: 2px solid #636b2f; padding-bottom: 12px; margin-bottom: 14px; }
    .hdr h1 { margin: 0; font-size: 18px; letter-spacing: .04em; color: #0f172a; }
    .hdr h2 { margin: 3px 0 6px; font-size: 14px; color: #4f5625; }
    .meta { font-size: 11px; color: #475569; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; word-break: break-word; }
    th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; letter-spacing: .04em; color: #334155; }
    tr:nth-child(even) td { background: #f8fafc; }
    @page { size: landscape; margin: 12mm; }
  </style>
</head>
<body>
  <div class="hdr">
    <h1>GMR INSTITUTE OF TECHNOLOGY · STEPCONE 2027</h1>
    <h2>${c(a||"Report")}</h2>
    ${e?`<div class="meta">${c(e)}</div>`:""}
    ${s?`<div class="meta">${s}</div>`:""}
    <div class="meta">Generated on ${c(new Date().toLocaleString())}</div>
  </div>
  <table>
    <thead>${m}</thead>
    <tbody>${r}</tbody>
  </table>
</body>
</html>`),l.close(),setTimeout(()=>{var n,p;try{(n=t.contentWindow)==null||n.focus(),(p=t.contentWindow)==null||p.print()}finally{typeof o=="function"&&o(!1),setTimeout(()=>t.remove(),1200)}},320)}catch{typeof o=="function"&&o(!1)}},180)}function T(a){const e=String(a||"").trim();return e?/^https?:\/\//i.test(e)||e.startsWith("/stepcone/")?e:`/stepcone/Assets/events_info${e.startsWith("/")?e:`/${e}`}`:""}export{S as a,w as e,T as r};

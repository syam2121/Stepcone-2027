import{_ as u}from"./index-DL8asJrW.js";async function $({title:r,subtitle:e="",columns:d,rows:i,sheetName:g="Report",filename:o="report.xlsx"}){const c=await u(()=>import("./xlsx-BTwA1Voq.js"),[]),x=[["GMR INSTITUTE OF TECHNOLOGY"],["STEPCONE 2027"],[r||"Report"],[e||`Generated on: ${new Date().toLocaleString()}`],[],d,...i.map(l=>d.map((b,n)=>l[n]==null?"":l[n]))],t=c.utils.aoa_to_sheet(x);t["!cols"]=d.map((l,b)=>{var a,p;let n=String(l).length;for(let h=0;h<Math.min(i.length,300);h++){const m=String((p=(a=i[h])==null?void 0:a[b])!=null?p:"");m.length>n&&(n=m.length)}return{wch:Math.min(48,Math.max(10,n+3))}});const f=c.utils.book_new();c.utils.book_append_sheet(f,t,String(g).slice(0,31)),c.writeFile(f,o.endsWith(".xlsx")?o:`${o}.xlsx`)}const s=r=>String(r!=null?r:"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function T({title:r,subtitle:e="",metaLines:d=[],columns:i,rows:g,onBusy:o}){typeof o=="function"&&o(!0),setTimeout(()=>{var x;try{const t=document.createElement("iframe");t.style.position="fixed",t.style.right="0",t.style.bottom="0",t.style.width="0",t.style.height="0",t.style.border="0",document.body.appendChild(t);const f=d.filter(Boolean).map(a=>`<span>${s(a)}</span>`).join(" &nbsp;·&nbsp; "),l=`<tr>${i.map(a=>`<th>${s(a)}</th>`).join("")}</tr>`,b=g.length?g.map(a=>`<tr>${i.map((p,h)=>{var m;return`<td>${s((m=a[h])!=null?m:"")}</td>`}).join("")}</tr>`).join(""):`<tr><td colspan="${i.length}" style="text-align:center;color:#64748b;padding:18px;">No records available</td></tr>`,n=(x=t.contentWindow)==null?void 0:x.document;if(!n){t.remove(),typeof o=="function"&&o(!1);return}n.open(),n.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${s(r||"STEPCONE 2027 Report")}</title>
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
    <h2>${s(r||"Report")}</h2>
    ${e?`<div class="meta">${s(e)}</div>`:""}
    ${f?`<div class="meta">${f}</div>`:""}
    <div class="meta">Generated on ${s(new Date().toLocaleString())}</div>
  </div>
  <table>
    <thead>${l}</thead>
    <tbody>${b}</tbody>
  </table>
</body>
</html>`),n.close(),setTimeout(()=>{var a,p;try{(a=t.contentWindow)==null||a.focus(),(p=t.contentWindow)==null||p.print()}finally{typeof o=="function"&&o(!1),setTimeout(()=>t.remove(),1200)}},320)}catch{typeof o=="function"&&o(!1)}},180)}function _(r){const e=String(r||"").trim();return e?/^https?:\/\//i.test(e)||e.startsWith("/stepcone/")?e:`/stepcone/Assets/events_info${e.startsWith("/")?e:`/${e}`}`:""}export{T as a,$ as e,_ as r};

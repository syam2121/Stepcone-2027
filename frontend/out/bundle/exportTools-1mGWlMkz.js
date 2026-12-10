import{_ as u}from"./index-RoYSkXa6.js";async function y({title:r,subtitle:e="",columns:i,rows:s,sheetName:g="Report",filename:o="report.xlsx"}){const d=await u(()=>import("./xlsx-BTwA1Voq.js"),[]),x=[["GMR INSTITUTE OF TECHNOLOGY"],["STEPCONE 2027"],[r||"Report"],[e||`Generated on: ${new Date().toLocaleString()}`],[],i,...s.map(p=>i.map((b,n)=>p[n]==null?"":p[n]))],t=d.utils.aoa_to_sheet(x);t["!cols"]=i.map((p,b)=>{var a,c;let n=String(p).length;for(let h=0;h<Math.min(s.length,300);h++){const m=String((c=(a=s[h])==null?void 0:a[b])!=null?c:"");m.length>n&&(n=m.length)}return{wch:Math.min(48,Math.max(10,n+3))}});const f=d.utils.book_new();d.utils.book_append_sheet(f,t,String(g).slice(0,31)),d.writeFile(f,o.endsWith(".xlsx")?o:`${o}.xlsx`)}const l=r=>String(r!=null?r:"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function S({title:r,subtitle:e="",metaLines:i=[],columns:s,rows:g,onBusy:o}){typeof o=="function"&&o(!0),setTimeout(()=>{var x;try{const t=document.createElement("iframe");t.style.position="fixed",t.style.right="0",t.style.bottom="0",t.style.width="0",t.style.height="0",t.style.border="0",document.body.appendChild(t);const f=i.filter(Boolean).map(a=>`<span>${l(a)}</span>`).join(" &nbsp;·&nbsp; "),p=`<tr>${s.map(a=>`<th>${l(a)}</th>`).join("")}</tr>`,b=g.length?g.map(a=>`<tr>${s.map((c,h)=>{var m;return`<td>${l((m=a[h])!=null?m:"")}</td>`}).join("")}</tr>`).join(""):`<tr><td colspan="${s.length}" style="text-align:center;color:#64748b;padding:18px;">No records available</td></tr>`,n=(x=t.contentWindow)==null?void 0:x.document;if(!n){t.remove(),typeof o=="function"&&o(!1);return}n.open(),n.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${l(r||"STEPCONE 2027 Report")}</title>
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
    <h2>${l(r||"Report")}</h2>
    ${e?`<div class="meta">${l(e)}</div>`:""}
    ${f?`<div class="meta">${f}</div>`:""}
    <div class="meta">Generated on ${l(new Date().toLocaleString())}</div>
  </div>
  <table>
    <thead>${p}</thead>
    <tbody>${b}</tbody>
  </table>
</body>
</html>`),n.close(),setTimeout(()=>{var a,c;try{(a=t.contentWindow)==null||a.focus(),(c=t.contentWindow)==null||c.print()}finally{typeof o=="function"&&o(!1),setTimeout(()=>t.remove(),1200)}},320)}catch{typeof o=="function"&&o(!1)}},180)}function T(r){const e=String(r||"").trim();if(!e)return"";const i="/stepcone/".replace(/\/?$/,"/");return/^https?:\/\//i.test(e)||e.startsWith(i)||e.startsWith("/stepcone/")?e:`${i}Assets/events_info${e.startsWith("/")?e:`/${e}`}`}export{S as a,y as e,T as r};

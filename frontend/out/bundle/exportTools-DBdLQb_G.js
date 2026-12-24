import{_}from"./index-Cyd8TOsP.js";async function E({title:i,subtitle:o="",columns:r,rows:s,sheetName:m="Report",filename:n="report.xlsx"}){const g=await _(()=>import("./xlsx-BTwA1Voq.js"),[]),h=[["GMR INSTITUTE OF TECHNOLOGY"],["STEPCONE 2027"],[i||"Report"],[o||`Generated on: ${new Date().toLocaleString()}`],[],r,...s.map(l=>r.map((p,a)=>l[a]==null?"":l[a]))],t=g.utils.aoa_to_sheet(h);t["!cols"]=r.map((l,p)=>{var e,c;let a=String(l).length;for(let f=0;f<Math.min(s.length,300);f++){const d=String((c=(e=s[f])==null?void 0:e[p])!=null?c:"");d.length>a&&(a=d.length)}return{wch:Math.min(48,Math.max(10,a+3))}});const x=g.utils.book_new();g.utils.book_append_sheet(x,t,String(m).slice(0,31)),g.writeFile(x,n.endsWith(".xlsx")?n:`${n}.xlsx`)}async function $({sheets:i,filename:o="report.xlsx"}){const r=await _(()=>import("./xlsx-BTwA1Voq.js"),[]),s=r.utils.book_new();(i||[]).forEach(({sheetName:m,title:n,subtitle:g="",columns:h,rows:t})=>{const x=[["GMR INSTITUTE OF TECHNOLOGY"],["STEPCONE 2027"],[n||m||"Report"],[g||`Generated on: ${new Date().toLocaleString()}`],[],h,...(t||[]).map(p=>h.map((a,e)=>p[e]==null?"":p[e]))],l=r.utils.aoa_to_sheet(x);l["!cols"]=h.map((p,a)=>{var c,f;let e=String(p).length;for(let d=0;d<Math.min((t||[]).length,400);d++){const u=String((f=(c=t[d])==null?void 0:c[a])!=null?f:"");u.length>e&&(e=u.length)}return{wch:Math.min(50,Math.max(10,e+3))}}),r.utils.book_append_sheet(s,l,String(m||"Sheet").slice(0,31))}),r.writeFile(s,o.endsWith(".xlsx")?o:`${o}.xlsx`)}const b=i=>String(i!=null?i:"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function T({title:i,subtitle:o="",metaLines:r=[],columns:s,rows:m,onBusy:n}){typeof n=="function"&&n(!0),setTimeout(()=>{var h;try{const t=document.createElement("iframe");t.style.position="fixed",t.style.right="0",t.style.bottom="0",t.style.width="0",t.style.height="0",t.style.border="0",document.body.appendChild(t);const x=r.filter(Boolean).map(e=>`<span>${b(e)}</span>`).join(" &nbsp;·&nbsp; "),l=`<tr>${s.map(e=>`<th>${b(e)}</th>`).join("")}</tr>`,p=m.length?m.map(e=>`<tr>${s.map((c,f)=>{var d;return`<td>${b((d=e[f])!=null?d:"")}</td>`}).join("")}</tr>`).join(""):`<tr><td colspan="${s.length}" style="text-align:center;color:#64748b;padding:18px;">No records available</td></tr>`,a=(h=t.contentWindow)==null?void 0:h.document;if(!a){t.remove(),typeof n=="function"&&n(!1);return}a.open(),a.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${b(i||"STEPCONE 2027 Report")}</title>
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
    <h2>${b(i||"Report")}</h2>
    ${o?`<div class="meta">${b(o)}</div>`:""}
    ${x?`<div class="meta">${x}</div>`:""}
    <div class="meta">Generated on ${b(new Date().toLocaleString())}</div>
  </div>
  <table>
    <thead>${l}</thead>
    <tbody>${p}</tbody>
  </table>
</body>
</html>`),a.close(),setTimeout(()=>{var e,c;try{(e=t.contentWindow)==null||e.focus(),(c=t.contentWindow)==null||c.print()}finally{typeof n=="function"&&n(!1),setTimeout(()=>t.remove(),1200)}},320)}catch{typeof n=="function"&&n(!1)}},180)}function y(i){const o=String(i||"").trim();if(!o)return"";const r="/stepcone/".replace(/\/?$/,"/");return/^https?:\/\//i.test(o)||o.startsWith(r)||o.startsWith("/stepcone/")?o:`${r}Assets/events_info${o.startsWith("/")?o:`/${o}`}`}export{T as a,$ as b,E as e,y as r};

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Campaign = { id: string; name: string; notes: string; status: "current" | "archived"; updatedAt: string };
type LinkRecord = { id: string; url: string; campaign: string; source: string; medium: string; createdAt: string };
type HubData = { campaigns: Campaign[]; links: LinkRecord[]; notes: string; reference: string };
const inStoreReference = "In-store initiative: in-store-discovery (evergreen; do not add a year suffix).\n• Source is the physical shop location: houston-shop or round-top.\n• Medium identifies the physical-to-digital interaction technology: qr or nfc.\n• Campaign is the overarching customer engagement initiative: in-store-discovery.\n• Content identifies the individual display subject, such as bouillotte-table, faux-bois, or papier-d-armenie.\n• These source and medium values let GA4 and Jetpack Stats distinguish location and interaction method.\n\nGA4 channel grouping: The default channel group has no dedicated QR or NFC medium rule, so these custom mediums may appear as Unassigned unless another rule matches. In a custom channel group, create a channel named Physical / Offline with a Medium condition matching ^(qr|nfc)$ to group both interaction types. See https://support.google.com/analytics/answer/13051316 for custom channel groups.";
const baseReference = "JDF UTM conventions\n\n• Use lowercase values.\n• Separate words with hyphens: holiday-gift-selection-2026.\n• Keep campaign names consistent across channels; use utm_content to identify the placement or button.\n• Use utm_source for the platform (instagram, tiktok, linktree, emailoctopus).\n• Use utm_medium for the channel (social, email).\n• EmailOctopus automatically adds utm_source=emailoctopus and utm_medium=email. It adds missing values only, so matching values can be included in your link.\n• For Linktree use source=linktree and medium=social; use content to distinguish buttons.\n• Keep campaign names descriptive and reusable in GA4 reports.";
const blank: HubData = { campaigns: [], links: [], notes: "", reference: `${baseReference}\n\n${inStoreReference}` };
function upgradeReference(text: string) { return text.includes("In-store initiative:") ? text : `${text.trim()}\n\n${inStoreReference}`; }
const nav = ["UTM Generator", "Campaign Manager", "Link History", "Marketing Notes", "UTM Reference"] as const;
type Section = (typeof nav)[number];

function id() { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function dateLabel(iso: string) { try { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch { return ""; } }

export default function Home() {
  const [section, setSection] = useState<Section>(nav[0]);
  const [data, setData] = useState<HubData>(blank);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [campaignName, setCampaignName] = useState("");
  const [campaignNotes, setCampaignNotes] = useState("");
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState<"current" | "archived" | "all">("current");
  const frame = useRef<HTMLIFrameElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirtyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const filtered = useMemo(() => data.campaigns.filter(c => (filter === "all" || c.status === filter) && c.name.toLowerCase().includes(query.toLowerCase())).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)), [data.campaigns, filter, query]);
  const persist = useCallback(async (next: HubData) => {
    setData(next);
    if (dirtyTimer.current) clearTimeout(dirtyTimer.current);
    dirtyTimer.current = setTimeout(async () => {
      try { const res = await fetch("/api/state", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }); if (!res.ok) throw new Error(); setMessage("Saved"); setTimeout(() => setMessage(""), 1600); }
      catch { setMessage("Could not save. Your latest edits remain in this tab; try again when connected."); }
    }, 250);
  }, []);
  useEffect(() => { (async () => { try { const r = await fetch("/api/state", { cache: "no-store" }); if (r.ok) { const d = await r.json(); const loaded = { ...blank, ...d, reference: upgradeReference(d.reference || baseReference) }; setData(loaded); if (loaded.reference !== d.reference) await fetch("/api/state", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(loaded) }); } else setMessage("Sign in to access your private Marketing Hub."); } catch { setMessage("Could not connect to your saved data."); } finally { setReady(true); } })(); }, []);
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !event.data || !["jdf-link-generated", "jdf-links-generated"].includes(event.data.type)) return;
      const items = (event.data.links || [event.data]).map((link: Omit<LinkRecord, "id" | "createdAt">) => ({ ...link, id: id(), createdAt: new Date().toISOString() } as LinkRecord));
      persist({ ...data, links: [...items, ...data.links] });
    };
    window.addEventListener("message", listener); return () => window.removeEventListener("message", listener);
  }, [data, persist]);
  const campaign = data.campaigns.find(c => c.id === selected);
  const [generatorDoc, setGeneratorDoc] = useState("");
  useEffect(() => { if (section === "UTM Generator" && frame.current?.contentWindow && campaign) frame.current.contentWindow.postMessage({ type: "jdf-set-campaign", name: campaign.name }, "*"); }, [section, campaign]);
  // The existing generator is preserved verbatim and bridged to this hub.
  useEffect(() => { import("../reference/index.html?raw").then(m => {
    const html = m.default.replace("form.addEventListener('submit', event => { event.preventDefault(); makeUrl(); });", "form.addEventListener('submit', event => { event.preventDefault(); makeUrl(); if(generatedUrl) window.parent.postMessage({type:'jdf-link-generated', url:generatedUrl, campaign:campaign.value.trim(), source:source.value.trim(), medium:medium.value.trim()}, '*'); });")
      .replace("  </script>\n</body>", "  </script><script>window.addEventListener('message',e=>{if(e.data?.type==='jdf-set-campaign'){const c=document.getElementById('campaign'); c.value=e.data.name||''; c.dispatchEvent(new Event('input',{bubbles:true}));}});</script>\n</body>");
    setGeneratorDoc(html);
  }); }, []);

  function addCampaign() {
    const name = campaignName.trim(); if (!name) return;
    const c: Campaign = { id: id(), name, notes: campaignNotes, status: "current", updatedAt: new Date().toISOString() };
    persist({ ...data, campaigns: [c, ...data.campaigns] }); setSelected(c.id); setCampaignName(""); setCampaignNotes(""); setMessage("Campaign saved");
  }
  function updateCampaign(c: Campaign, changes: Partial<Campaign>) { persist({ ...data, campaigns: data.campaigns.map(x => x.id === c.id ? { ...x, ...changes, updatedAt: new Date().toISOString() } : x) }); }
  function exportData() { const blob = new Blob([JSON.stringify({ format: "jdf-marketing-hub", version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `jdf-marketing-hub-${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(a.href); }
  async function importData(file?: File) { if (!file) return; try { const d = JSON.parse(await file.text()); if (!Array.isArray(d.campaigns) || !Array.isArray(d.links) || typeof d.notes !== "string") throw new Error(); persist({ campaigns: d.campaigns, links: d.links, notes: d.notes, reference: typeof d.reference === "string" ? d.reference : blank.reference }); setMessage("Import complete"); } catch { setMessage("That file is not a valid Marketing Hub export."); } if (fileInput.current) fileInput.current.value = ""; }
  function copy(text: string) { navigator.clipboard.writeText(text).then(() => { setMessage("Copied"); setTimeout(() => setMessage(""), 1500); }).catch(() => setMessage("Copy failed")); }

  return <main className="hub-shell">
    <header className="hub-header"><div className="brand"><span className="brand-mark">J</span><div><div className="brand-name">Jardin de France</div><div className="brand-tag">L’esprit Français</div></div></div><div className="header-actions"><span className="save-state" aria-live="polite">{ready ? message || "Private · synced" : "Loading saved workspace…"}</span><button className="button small" onClick={exportData}>Export</button><button className="button small" onClick={() => fileInput.current?.click()}>Import</button><input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={e => void importData(e.target.files?.[0])}/></div></header>
    <section className="hub-intro"><p className="eyebrow">JDF MARKETING TOOLS</p><h1>Marketing Hub</h1><p>Campaign links, notes, and naming guidance in one private workspace.</p></section>
    <nav className="hub-nav" aria-label="Marketing Hub sections">{nav.map(n => <button key={n} className={`nav-item ${section === n ? "active" : ""}`} onClick={() => setSection(n)}>{n}</button>)}</nav>
    {section === "UTM Generator" && <section className="generator-wrap"><div className="generator-toolbar"><label htmlFor="campaign-select">Fill campaign from manager</label><select id="campaign-select" value={selected} onChange={e => { setSelected(e.target.value); const c = data.campaigns.find(x => x.id === e.target.value); frame.current?.contentWindow?.postMessage({ type: "jdf-set-campaign", name: c?.name ?? "" }, "*"); }}><option value="">Choose a campaign…</option>{data.campaigns.filter(c=>c.status === "current").map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></div>{generatorDoc ? <iframe ref={frame} onLoad={() => { if (campaign) frame.current?.contentWindow?.postMessage({ type: "jdf-set-campaign", name: campaign.name }, "*"); }} title="JDF UTM Generator" className="generator-frame" srcDoc={generatorDoc}/> : <div className="loading-card">Loading generator…</div>}</section>}
    {section === "Campaign Manager" && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">PLAN & ORGANIZE</p><h2>Campaign Manager</h2></div><div className="segmented">{(["current","archived","all"] as const).map(f=><button className={filter===f?"selected":""} onClick={()=>setFilter(f)} key={f}>{f[0].toUpperCase()+f.slice(1)}</button>)}</div></div><div className="campaign-create"><div className="field"><label htmlFor="new-campaign">Campaign name</label><input id="new-campaign" value={campaignName} onChange={e=>setCampaignName(e.target.value)} placeholder="noel-gift-selection-2026"/></div><div className="field"><label htmlFor="new-notes">Campaign notes</label><textarea id="new-notes" value={campaignNotes} onChange={e=>setCampaignNotes(e.target.value)} placeholder="Goals, dates, placements, reminders…" rows={3}/></div><button className="button primary-button" onClick={addCampaign}>Create campaign</button></div><div className="search-row"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search campaigns…" aria-label="Search campaigns"/></div><div className="campaign-list">{filtered.map(c=><article className="campaign-card" key={c.id}><div className="campaign-top"><input aria-label="Campaign name" value={c.name} onChange={e=>updateCampaign(c,{name:e.target.value})}/><span className={`status-pill ${c.status}`}>{c.status}</span></div><textarea aria-label={`Notes for ${c.name}`} value={c.notes} onChange={e=>updateCampaign(c,{notes:e.target.value})} placeholder="Add notes for this campaign…" rows={3}/><div className="campaign-footer"><span>Updated {dateLabel(c.updatedAt)}</span><div><button className="text-button" onClick={()=>{setSelected(c.id); setSection("UTM Generator");}}>Use in generator</button><button className="text-button" onClick={()=>updateCampaign(c,{status:c.status==="current"?"archived":"current"})}>{c.status==="current"?"Archive":"Restore"}</button><button className="text-button danger" onClick={()=>{if(confirm(`Delete “${c.name}”?`)) persist({...data,campaigns:data.campaigns.filter(x=>x.id!==c.id)});}}>Delete</button></div></div></article>)}{filtered.length===0&&<div className="empty-state">No campaigns match this view yet.</div>}</div></section>}
    {section === "Link History" && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">YOUR GENERATED LINKS</p><h2>Link History</h2></div><input className="search-input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search links or campaigns…"/></div><div className="history-list">{data.links.filter(l=>`${l.url} ${l.campaign} ${l.source}`.toLowerCase().includes(query.toLowerCase())).map(l=><article className="history-card" key={l.id}><div className="history-meta"><strong>{l.campaign||"Untitled campaign"}</strong><span>{l.source} · {l.medium} · {dateLabel(l.createdAt)}</span></div><div className="history-url">{l.url}</div><div className="history-actions"><button className="text-button" onClick={()=>copy(l.url)}>Copy link</button><a className="text-button" href={l.url} target="_blank" rel="noreferrer">Open link</a><button className="text-button danger" onClick={()=>persist({...data,links:data.links.filter(x=>x.id!==l.id)})}>Remove</button></div></article>)}{data.links.length===0&&<div className="empty-state">Generated links will be saved here automatically.</div>}</div></section>}
    {section === "Marketing Notes" && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">WORKING NOTEPAD</p><h2>Marketing Notes</h2></div><span className="muted">Autosaves across your devices</span></div><textarea className="big-notepad" value={data.notes} onChange={e=>persist({...data,notes:e.target.value})} placeholder="Ideas, launch dates, content reminders, and follow-ups…"/></section>}
    {section === "UTM Reference" && <section className="panel"><div className="panel-heading"><div><p className="eyebrow">CONSISTENCY GUIDE</p><h2>UTM Reference</h2></div></div><p className="reference-lead">Keep naming predictable so your campaign reports stay easy to read.</p><textarea className="big-notepad reference-pad" value={data.reference} onChange={e=>persist({...data,reference:e.target.value})} aria-label="Editable UTM naming conventions and marketing guidelines"/><div className="reference-tip"><strong>Suggested format</strong><code>lowercase-hyphenated-campaign-name</code><span>Use the same campaign value across channels. Add placement details in <code>utm_content</code>.</span></div></section>}
    <footer className="hub-footer">Jardin de France <span>·</span> Private marketing utility <span>·</span> Data saves to your account</footer>
  </main>;
}

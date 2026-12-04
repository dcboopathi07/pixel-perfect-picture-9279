import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Upload, FileText, Loader2, Trash2, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { indexDocument } from "@/lib/lexforge.functions";
import { Button } from "./ui/button";
import { AuthRequired, EmptyState, PageHeading, WorkspaceShell, useWorkspace } from "./workspace";

export function DocumentsPage() {
  const w = useWorkspace(); const inputRef = useRef<HTMLInputElement>(null); const index = useServerFn(indexDocument);
  const [jurisdiction, setJurisdiction] = useState("European Union"); const [custom, setCustom] = useState(""); const [busy, setBusy] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  async function upload(file: File) {
    if (!w.session) { w.requestAuth(); return; }
    if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) { toast.error("Select a PDF document."); return; }
    if (file.size > 20 * 1024 * 1024) { toast.error("PDFs must be 20 MB or smaller."); return; }
    const country = jurisdiction === "Other" ? custom.trim() : jurisdiction;
    if (!country) { toast.error("Enter the document’s jurisdiction."); return; }
    let path: string | null = null;
    try {
      setBusy("Extracting statutory text…"); const { extractPdf } = await import("@/lib/pdf.client"); const pages = await extractPdf(file);
      setBusy("Saving your private document…"); path = `${w.session.user.id}/${crypto.randomUUID()}.pdf`;
      const { error } = await supabase.storage.from("legal-documents").upload(path, file, { contentType: "application/pdf" }); if (error) throw error;
      setBusy("Indexing clauses for semantic retrieval…"); const result = await index({ data: { name: file.name, jurisdiction: country, storagePath: path, pages } });
      await w.refresh(); toast.success(`${file.name} indexed: ${result.clauses} excerpts.`);
    } catch (error) { if (path) await supabase.storage.from("legal-documents").remove([path]); toast.error(error instanceof Error ? error.message : "Upload failed."); }
    finally { setBusy(""); if (inputRef.current) inputRef.current.value = ""; }
  }
  async function remove(id: string, path: string) {
    if (!window.confirm("Delete this document and its extracted clauses? Saved analyses remain, but their citations may become unavailable.")) return;
    const { error } = await supabase.from("legal_documents").delete().eq("id", id);
    if (error) { toast.error("Could not delete the document."); return; }
    const result = await supabase.storage.from("legal-documents").remove([path]);
    if (result.error) toast.error("The corpus entry was deleted, but the stored PDF could not be removed."); else toast.success("Document deleted.");
    await w.refresh();
  }
  return <WorkspaceShell title="Legal documents"><PageHeading title="Legal document corpus" description="The source of truth for every requirement, conflict, and recommendation."/><AuthRequired><div className="form-layout"><section className="panel"><div className="panel-header"><h2 className="panel-title">Upload legal documents</h2><span className="pill success"><ShieldCheck size={11}/>Private storage</span></div><div className="form-section"><div className="field-group"><label className="field-label" htmlFor="jurisdiction">Document jurisdiction</label><select id="jurisdiction" className="field-input" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)}><option>European Union</option><option>India</option><option>United Kingdom</option><option>United States</option><option>Other</option></select>{jurisdiction === "Other" && <input className="field-input mt-3" aria-label="Custom jurisdiction" placeholder="Jurisdiction name" value={custom} onChange={(e) => setCustom(e.target.value)}/>}</div><input ref={inputRef} type="file" accept="application/pdf" className="hidden" aria-label="Upload legal PDF" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); }}/><div className="upload-zone" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer.files[0]; if (file && !busy) void upload(file); }}>{busy ? <Loader2 size={30} className="mx-auto text-primary animate-spin"/> : <Upload size={30} className="mx-auto text-primary mb-4"/>}<h3 className="font-semibold text-sm mt-3">{busy || "Drop a legal PDF here"}</h3><p className="text-xs text-muted-foreground mt-2 mb-5">Text-based PDF · Up to 20 MB · Maximum 300 pages</p><Button variant="outline" disabled={Boolean(busy)} onClick={() => inputRef.current?.click()}><FileText/>Browse files</Button></div><p className="field-hint mt-4">Scanned documents need OCR before upload. Check extracted excerpts against the original PDF.</p></div></section><aside><div className="eyebrow">CORPUS STANDARDS</div><h2 className="text-lg font-semibold mb-4">Good evidence starts here.</h2><div className="space-y-5 text-xs leading-relaxed text-muted-foreground"><p>Upload official statutes, regulatory rules, or authoritative legal documents for each jurisdiction.</p><p>Exact excerpts retain the document name, section label when present, and original page number.</p><p>Source documents remain private. Hypothetical amendments never overwrite your original corpus.</p></div></aside></div>
    <section className="panel mt-6"><div className="panel-header"><h2 className="panel-title">Indexed documents</h2><span className="pill">{w.documentCount} documents</span></div>{!w.documents.length ? <EmptyState title="Your corpus is empty" description="Upload statutory text to begin evidence-backed legal research."/> : w.documents.map((doc) => <div key={doc.id} className="border-t border-border first:border-0"><div className="flex items-center gap-3 p-5"><FileText size={21} className="text-primary shrink-0"/><div className="min-w-0 flex-1"><div className="text-sm font-medium break-words">{doc.name}</div><div className="text-[11px] text-muted-foreground mt-1">{doc.jurisdiction} · {doc.page_count} pages · {w.corpus.filter((c) => c.documentId === doc.id).length} excerpts</div></div><Button variant="ghost" size="icon" title="View extracted text" aria-label={`View excerpts for ${doc.name}`} onClick={() => setExpanded(expanded === doc.id ? null : doc.id)}><FileText/></Button><Button variant="ghost" size="icon" title="Open original PDF" aria-label={`Open ${doc.name}`} onClick={async () => { const { data, error } = await supabase.storage.from("legal-documents").createSignedUrl(doc.storage_path, 60); if (error) toast.error("Could not open this PDF."); else if (data) window.open(data.signedUrl, "_blank", "noopener,noreferrer"); }}><ExternalLink/></Button><Button variant="ghost" size="icon" title="Delete document" aria-label={`Delete ${doc.name}`} onClick={() => void remove(doc.id, doc.storage_path)}><Trash2/></Button></div>{expanded === doc.id && <div className="px-5 pb-5 max-h-96 overflow-auto">{w.corpus.filter((c) => c.documentId === doc.id).map((c) => <div key={c.id}><div className="source-label">{c.section} · Page {c.page}</div><blockquote className="source-text whitespace-pre-wrap">{c.text}</blockquote></div>)}</div>}</div>)}</section></AuthRequired></WorkspaceShell>;
}
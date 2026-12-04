import { generateEmbeddings, streamResponse, GatewayError } from "@lovable.dev/ai-gateway";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { z } from "zod";
import { cosineSimilarity, reportSchema, requirementSchema, conflictSchema, solutionSchema, safetyInstructions, validateEvidence, type Clause, type Amendment } from "./legal";

type Context = { supabase: SupabaseClient<Database>; userId: string };
async function embed(input: string[]) {
  const response = await generateEmbeddings({ model: "google/gemini-embedding-2", input, encoding_format: "float" });
  return input.map((_, index) => {
    const value = response.data.find((v) => v.index === index)?.embedding;
    if (!Array.isArray(value) || !value.length) throw new Error("Document indexing returned an invalid result.");
    return value;
  });
}
export async function loadClauses(client: SupabaseClient<Database>, jurisdictions?: string[]) {
  let docQuery = client.from("legal_documents").select("id,name,jurisdiction").order("created_at", { ascending: false }).limit(500);
  if (jurisdictions) docQuery = docQuery.in("jurisdiction", jurisdictions);
  const { data: docs, error: docError } = await docQuery;
  if (docError) throw new Error("Could not read the legal corpus.");
  if (!docs?.length) return [];
  const result: Clause[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from("legal_clauses").select("id,document_id,page,section,text").in("document_id", docs.map((d) => d.id)).order("id").range(offset, offset + 499);
    if (error) throw new Error("Could not retrieve statutory text.");
    for (const row of data ?? []) {
      const doc = docs.find((d) => d.id === row.document_id);
      if (doc) result.push({ id: row.id, documentId: doc.id, documentName: doc.name, jurisdiction: doc.jurisdiction, page: row.page, section: row.section, text: row.text });
    }
    if (!data || data.length < 500) break;
  }
  return result;
}
export async function indexLegalDocument(data: { name: string; jurisdiction: string; storagePath: string; pages: { page: number; text: string }[] }, context: Context) {
  if (!data.storagePath.startsWith(`${context.userId}/`)) throw new Error("Invalid document ownership.");
  const { data: file, error: fileError } = await context.supabase.storage.from("legal-documents").download(data.storagePath);
  if (fileError || !file || file.size > 20 * 1024 * 1024) throw new Error("Upload a valid PDF first.");
  const header = new TextDecoder().decode(await file.slice(0, 5).arrayBuffer());
  if (header !== "%PDF-") throw new Error("The uploaded file is not a PDF.");
  const chunks: { page: number; section: string; text: string }[] = [];
  for (const page of data.pages) {
    const text = page.text.trim();
    for (let start = 0; start < text.length; start += 1800) {
      const part = text.slice(start, start + 2200);
      if (part.length < 12) continue;
      const section = part.match(/(?:Article|Section|Sec\.|§)\s*[\dA-Za-z]+(?:[.(][\dA-Za-z]+[)]?)?/i)?.[0] ?? `Page ${page.page}`;
      chunks.push({ page: page.page, section, text: part });
    }
  }
  if (!chunks.length) throw new Error("No readable text found. Scanned PDFs need OCR before upload.");
  if (chunks.length > 600) throw new Error("This corpus is too large for one upload. Split the PDF into smaller documents.");
  const vectors: number[][] = [];
  try {
    for (let i = 0; i < chunks.length; i += 24) vectors.push(...await embed(chunks.slice(i, i + 24).map((c) => c.text)));
  } catch (error) { handleAIError(error); }
  const { data: doc, error } = await context.supabase.from("legal_documents").insert({ user_id: context.userId, name: data.name, jurisdiction: data.jurisdiction, storage_path: data.storagePath, page_count: data.pages.length }).select("id").single();
  if (error || !doc) throw new Error("Could not save the document.");
  const { error: clauseError } = await context.supabase.from("legal_clauses").insert(chunks.map((c, i) => ({ document_id: doc.id, user_id: context.userId, ...c, embedding: vectors[i] ?? [] })));
  if (clauseError) {
    await context.supabase.from("legal_documents").delete().eq("id", doc.id);
    throw new Error("Could not save indexed clauses. Please upload again.");
  }
  return { id: doc.id, clauses: chunks.length };
}
function handleAIError(error: unknown): never {
  if (error instanceof GatewayError) {
    console.error("LEXFORGE AI", { code: error.code, ids: error.ids, outcome: error.outcome });
    if (error.httpStatus === 402) throw new Error("AI credits are exhausted. Add credits before trying again.");
    if (error.httpStatus === 403) throw new Error("This AI model is not permitted by your workspace settings.");
    if (error.httpStatus === 429) throw new Error("AI capacity is busy. Please wait before trying again.");
    throw new Error("AI processing could not complete. Your input is preserved; no automatic retry was made.");
  }
  console.error("LEXFORGE analysis failure", error);
  throw new Error("Processing could not complete. Your input is preserved.");
}
async function askAgent<T extends z.ZodType>(name: string, schema: T, input: string): Promise<z.infer<T>> {
  const jsonSchema = z.toJSONSchema(schema);
  let text = "";
  let completed = false;
  let refusedOrIncomplete = false;
  try {
    const stream = await streamResponse({ model: "openai/gpt-6-astra", instructions: `${safetyInstructions}\nAgent: ${name}`, input, reasoning: { effort: "low" }, text: { format: { type: "json_schema", name: name.replace(/\s/g, "_"), schema: jsonSchema, strict: true } } });
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.completed") completed = true;
      if (event.type === "response.incomplete" || event.type === "response.refusal.done") refusedOrIncomplete = true;
    }
    if (!completed || refusedOrIncomplete) throw new Error("The agent could not produce a complete evidence-backed response.");
    return schema.parse(JSON.parse(text));
  } catch (error) { return handleAIError(error); }
}
export async function analyzeSpecification(data: { title: string; feature: string; jurisdictions: string[]; amendment?: Amendment; baselineId?: string }, context: Context) {
  if (data.amendment && !data.baselineId) throw new Error("Select a baseline analysis for this simulation.");
  if (data.baselineId) {
    const { data: baseline } = await context.supabase.from("analyses").select("id,feature,jurisdictions").eq("id", data.baselineId).single();
    if (!baseline || baseline.feature !== data.feature || JSON.stringify(baseline.jurisdictions) !== JSON.stringify(data.jurisdictions)) throw new Error("The simulation must use the original specification and jurisdictions.");
  }
  let clauses = await loadClauses(context.supabase, data.jurisdictions);
  if (data.amendment) {
    const amendment = data.amendment;
    if (!clauses.some((c) => c.id === amendment.clauseId)) throw new Error("Amended clause is not in the selected corpus.");
    clauses = clauses.map((c) => c.id === amendment.clauseId ? { ...c, text: amendment.text, simulated: true } : c);
  }
  if (!clauses.length) throw new Error("Upload legal documents for the selected jurisdictions before analyzing.");
  let vector: number[];
  try { vector = (await embed([data.feature]))[0] ?? []; } catch (error) { return handleAIError(error); }
  const scores = new Map<string, number>();
  for (let offset = 0; ; offset += 100) {
    const { data: rows, error } = await context.supabase.from("legal_clauses").select("id,embedding").order("id").range(offset, offset + 99);
    if (error) throw new Error("Could not retrieve indexed evidence.");
    for (const row of rows ?? []) {
      if (Array.isArray(row.embedding) && row.embedding.every((n) => typeof n === "number")) scores.set(row.id, cosineSimilarity(vector, row.embedding));
    }
    if (!rows || rows.length < 100) break;
  }
  // Balance retrieval across jurisdictions rather than allowing one corpus to crowd out another.
  const retrieved = data.jurisdictions.flatMap((j) => clauses.filter((c) => c.jurisdiction === j).sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0)).slice(0, 12));
  if (data.amendment) { const amended = clauses.find((c) => c.id === data.amendment?.clauseId); if (amended && !retrieved.some((c) => c.id === amended.id)) retrieved.push(amended); }
  const corpus = JSON.stringify(retrieved);
  const brief = `Product specification: ${data.feature}\nJurisdictions: ${data.jurisdictions.join(", ")}\nCorpus: ${corpus}\n${data.amendment ? "HYPOTHETICAL AMENDMENT SIMULATION, not current law." : ""}`;
  const regulatory = await askAgent("Regulatory Analysis", z.object({ requirements: z.array(requirementSchema), limitations: z.array(z.string()) }), `${brief}\nMap applicable requirements to exact quotes. No evidence means no requirement. Consider exceptions and applicability.`);
  const checkedRequirements = validateEvidence({ summary: "", requirements: regulatory.requirements, conflicts: [], solutions: [], limitations: regulatory.limitations }, retrieved);
  const detection = await askAgent("Conflict Detection", z.object({ conflicts: z.array(conflictSchema), limitations: z.array(z.string()) }), `${brief}\nVerified candidate requirements: ${JSON.stringify(checkedRequirements.requirements)}\nIdentify cross-jurisdiction contradictions, if established, and potential tensions. Zero conflicts is a valid result.`);
  const checkedConflicts = validateEvidence({ ...checkedRequirements, conflicts: detection.conflicts, limitations: [...checkedRequirements.limitations, ...detection.limitations] }, retrieved);
  const architecture = await askAgent("Solution Architect", z.object({ solutions: z.array(solutionSchema), limitations: z.array(z.string()) }), `${brief}\nRequirements: ${JSON.stringify(checkedRequirements.requirements)}\nConflicts: ${JSON.stringify(checkedConflicts.conflicts)}\nRecommend technically feasible safeguards. Each solution needs exact source quotes. Set preservesErasureRights and preservesBreachDeadlines truthfully: false if any safeguard removes mandatory erasure rights or weakens mandatory breach notification deadlines. Preserve all mandatory rights. Do not claim definitive compliance.`);
  const report = validateEvidence(reportSchema.parse({ summary: "Three analysis agents completed an evidence-grounded review of the retrieved corpus. Findings remain subject to applicability review and legal counsel.", requirements: checkedRequirements.requirements, conflicts: checkedConflicts.conflicts, solutions: architecture.solutions, limitations: [...checkedConflicts.limitations, ...architecture.limitations, "Retrieval is limited to 12 relevant excerpts per jurisdiction; omitted provisions may alter these findings.", "PDF text is extracted in your browser and must be checked against the original document.", ...(!checkedConflicts.conflicts.length ? ["A regulatory conflict cannot be established from the retrieved evidence."] : [])] }), retrieved);
  const { data: saved, error } = await context.supabase.from("analyses").insert({ user_id: context.userId, title: data.title, feature: data.feature, jurisdictions: data.jurisdictions, report: JSON.parse(JSON.stringify(report)) as NonNullable<Json>, amendment: data.amendment ? JSON.parse(JSON.stringify(data.amendment)) as Json : null, baseline_id: data.baselineId ?? null }).select("id,created_at").single();
  if (error || !saved) throw new Error("The review completed but could not be saved. Please check the connection.");
  return { ...saved, report, clauses: retrieved };
}
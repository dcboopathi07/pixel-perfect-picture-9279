import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { reportSchema } from "./legal";

export const indexDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ name: z.string().min(1).max(250), jurisdiction: z.string().min(1).max(100), storagePath: z.string().max(500), pages: z.array(z.object({ page: z.number().int().positive(), text: z.string().max(100000) })).min(1).max(300) }))
  .handler(async ({ data, context }) => {
    const { indexLegalDocument } = await import("./lexforge.server");
    return indexLegalDocument(data, context);
  });

export const runAnalysis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ title: z.string().min(1).max(200), feature: z.string().min(20).max(12000), jurisdictions: z.array(z.string().min(1).max(100)).min(1).max(10), amendment: z.object({ clauseId: z.string().uuid(), text: z.string().min(20).max(12000) }).optional(), baselineId: z.string().uuid().optional() }))
  .handler(async ({ data, context }) => {
    const { analyzeSpecification } = await import("./lexforge.server");
    return analyzeSpecification({ title: data.title, feature: data.feature, jurisdictions: data.jurisdictions, ...(data.amendment ? { amendment: data.amendment } : {}), ...(data.baselineId ? { baselineId: data.baselineId } : {}) }, context);
  });

export const getAnalysis = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.from("analyses").select("*").eq("id", data.id).single();
    if (error || !row) throw new Error("Analysis unavailable.");
    const { loadClauses } = await import("./lexforge.server");
    let clauses = await loadClauses(context.supabase, row.jurisdictions);
    const amendment = z.object({ clauseId: z.string(), text: z.string() }).safeParse(row.amendment);
    if (amendment.success) clauses = clauses.map((c) => c.id === amendment.data.clauseId ? { ...c, text: amendment.data.text, simulated: true } : c);
    return { ...row, report: reportSchema.parse(row.report), clauses };
  });

export const getCorpus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadClauses } = await import("./lexforge.server");
    return loadClauses(context.supabase);
  });
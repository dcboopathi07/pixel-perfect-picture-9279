import { describe, expect, it } from "vitest";
import { verifyCitation, validateEvidence, compareConflicts, cosineSimilarity, type Report, type Clause } from "@/lib/legal";

const clauses: Clause[] = [
  { id: "eu-17", documentId: "eu", documentName: "Test EU corpus", jurisdiction: "European Union", page: 1, section: "Article 17", text: "The customer shall have the right to erasure of personal data." },
  { id: "in-8", documentId: "in", documentName: "Test India corpus", jurisdiction: "India", page: 2, section: "Section 8", text: "The operator shall notify a personal data breach within the mandatory deadline." },
];
const citation = { clauseId: "eu-17", quote: "shall have the right to erasure of personal data" };
const blank: Report = { summary: "", requirements: [], conflicts: [], solutions: [], limitations: [] };
const solution = { title: "Regional storage", architecture: "Preserve mandatory rights and deadlines.", safeguards: ["Erasure workflow"], citations: [citation], preservesErasureRights: true, preservesBreachDeadlines: true };
const conflict: Report["conflicts"][number] = { title: "Test tension", jurisdictionA: "European Union", jurisdictionB: "India", citationA: citation, citationB: { clauseId: "in-8", quote: "shall notify a personal data breach within the mandatory deadline" }, nature: "Hypothetical test only", severity: "Medium", status: "Potential", resolution: "Review applicability" };
describe("LEXFORGE mandatory evidence rules", () => {
  it("rejects fabricated statutory citations", () => { expect(verifyCitation({ clauseId: "invented-99", quote: citation.quote }, clauses)).toBe(false); });
  it("rejects unavailable quoted text even for a real statutory section", () => { expect(verifyCitation({ clauseId: "eu-17", quote: "All data must be retained forever" }, clauses)).toBe(false); });
  it("matches exact corpus text while allowing PDF whitespace differences", () => { expect(verifyCitation({ ...citation, quote: "shall have the right\nto erasure of personal data" }, clauses)).toBe(true); });
  it("rejects a legal requirement without exact statutory support", () => { expect(validateEvidence({ ...blank, requirements: [{ jurisdiction: "India", requirement: "Retain forever", citation }] }, clauses).requirements).toEqual([]); });
  it("cannot establish a conflict when either jurisdiction lacks evidence", () => { expect(validateEvidence({ ...blank, conflicts: [{ ...conflict, citationB: { clauseId: "missing", quote: "Mandatory statutory requirement" } }] }, clauses).conflicts).toEqual([]); });
  it("preserves the distinction between actual and potential conflicts", () => { expect(validateEvidence({ ...blank, conflicts: [conflict] }, clauses).conflicts[0]?.status).toBe("Potential"); });
  it("never accepts an architecture that removes mandatory erasure rights", () => { expect(validateEvidence({ ...blank, solutions: [{ ...solution, preservesErasureRights: false }] }, clauses).solutions).toEqual([]); });
  it("never accepts an architecture that weakens breach notification deadlines", () => { expect(validateEvidence({ ...blank, solutions: [{ ...solution, preservesBreachDeadlines: false }] }, clauses).solutions).toEqual([]); });
  it("accepts an exact-cited draft that preserves both mandatory safeguards", () => { expect(validateEvidence({ ...blank, solutions: [solution] }, clauses).solutions).toHaveLength(1); });
  it("rejects uncited architecture drafts", () => { expect(validateEvidence({ ...blank, solutions: [{ ...solution, citations: [] }] }, clauses).solutions).toEqual([]); });
  it("identifies newly introduced conflict pairs without mutating baseline", () => { const before = { ...blank }; const after = { ...blank, conflicts: [conflict] }; expect(compareConflicts(before, after).introduced).toEqual([conflict]); expect(before.conflicts).toEqual([]); });
  it("detects updated evidence on an existing conflict pair", () => { const after = { ...conflict, severity: "High" as const }; expect(compareConflicts({ ...blank, conflicts: [conflict] }, { ...blank, conflicts: [after] }).changed).toEqual([after]); });
  it("uses vector meaning similarity, not keyword overlap", () => { expect(cosineSimilarity([1, 0], [0, 1])).toBe(0); expect(cosineSimilarity([1, 0], [1, 0])).toBe(1); });
});
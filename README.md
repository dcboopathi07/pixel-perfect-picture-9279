# LEXFORGE

Cross-Jurisdictional Regulatory Conflict Resolver. A college-level legal-engineering demonstration with private PDF uploads, semantic legal retrieval, multi-agent analysis, conflict matrices, architecture drafts, hypothetical amendments, and exact-text citation checks.

## Installation and execution

Requires Bun 1.3+ and a connected Lovable Cloud project. The implementation uses TanStack Start, React, TypeScript, and PostgreSQL rather than the requested Streamlit/Python/SQLite stack, which is not supported by the Lovable runtime.

```sh
bun install
bun run dev
```

Use the address printed by the development server. Lovable hosts a running preview automatically. For a separate environment, connect Lovable Cloud, provision the database through the migration tool, and create the private `legal-documents` bucket with the policies in `drizzle/migrations`. The generated public configuration is committed; privileged configuration belongs in server secrets, never browser code. AI inference requires the platform-managed `LOVABLE_API_KEY` in the server environment and workspace access to the selected models.

```sh
bun run test -- --maxWorkers=2
bunx ai-gateway generate --model openai/gpt-6-astra --model google/gemini-embedding-2
```

## Demonstration workflow

1. Sign in using Google, Lovable, or email. Email sign-up requires confirmation; password reset is supported.
2. Upload official, text-based legal PDFs separately for India and the European Union. Maximum 20 MB, 300 pages, and 600 excerpts per file. Scanned PDFs require external OCR first.
3. Inspect extracted excerpts and original PDFs. PDF extraction runs in the browser with PDF.js and preserves page references. Section labels are extracted when found; otherwise the page is the locator.
4. Open Product analysis, choose the example scenario or write your feature, select corpus jurisdictions, and run the review. Processing can take several minutes.
5. Inspect exact requirements, conflict status, architecture recommendations, and evidence limitations. Export the matrix or entire review as JSON.
6. Verify a copied quote on Citation verification. An unavailable quote is rejected, even if it names a real document.
7. Select a baseline in Amendment simulator, choose an excerpt, replace its text hypothetically, and re-evaluate. Compare introduced, resolved, and changed conflict pairs. The original corpus remains unchanged.
8. Reopen saved reports from Analysis history. The most recent 100 reviews are listed.

## Multi-agent design

- **Legal Research Agent:** deterministic PDF extraction, chunking, and semantic retrieval with `google/gemini-embedding-2` native-size embeddings. Vectors are stored with each clause and compared by cosine similarity. Retrieval selects up to 12 excerpts per selected jurisdiction.
- **Regulatory Analysis Agent:** maps feature requirements to precise clause IDs and verbatim quotes.
- **Conflict Detection Agent:** considers applicability and exceptions, distinguishing actual mandatory contradictions from potential tensions.
- **Solution Architect Agent:** creates cited engineering drafts, with explicit erasure-right and breach-deadline preservation attestations.
- **Citation verifier:** deterministic source-ID and normalized-whitespace substring checks reject unavailable evidence. Rights-preservation attestations must both pass before architecture drafts are accepted.

The three LLM agents use the workspace default `openai/gpt-6-astra`, native structured outputs, and fully consumed streams on the server. All model calls and persistence are behind authenticated server functions. User input and documents are treated as untrusted data. No inference automatically replays after ambiguous failure. Private database and file access is scoped to the authenticated owner.

## Legal and operational limitations

Exact quote matching does not establish authenticity, statutory interpretation, jurisdictional applicability, or legal correctness. An uploaded PDF can be incomplete or outdated. Browser extraction must be checked against the original. Relevant provisions may fall outside the retrieved excerpt window. Rights-preservation fields are model attestations, not formal legal verification. Human legal review is mandatory before deployment of any proposed architecture. No sample statutes, invented citations, or fabricated findings are preloaded.

Simulated amendments replace a single chunk, not the entire statute; overlapping chunks can retain original wording and must be considered when reviewing a simulation. Simulation comparisons are based on evidence pairs and may vary with stochastic model output. Deleting a document leaves historical reports intact but their original citations become unavailable. No legal corpus was supplied in the brief.

**LexForge provides compliance-engineering drafts and does not constitute formal legal counsel.**

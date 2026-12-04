import { createFileRoute } from "@tanstack/react-router";
import { DocumentsPage } from "@/components/documents-page";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/documents")({ head: () => pageHead("Legal document corpus", "Upload and index private legal PDFs for exact-text regulatory research with LEXFORGE."), component: DocumentsPage });
import { createFileRoute } from "@tanstack/react-router";
import { ConflictsPage } from "@/components/review-pages";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/conflicts")({ head: () => pageHead("Regulatory conflict matrix", "Compare cross-jurisdictional requirements, exact statutory quotes, severity, and proposed resolutions in LEXFORGE."), component: ConflictsPage });
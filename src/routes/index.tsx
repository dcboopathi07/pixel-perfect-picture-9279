import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/dashboard";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/")({
  head: () => pageHead("Regulatory overview", "LEXFORGE is a cross-jurisdictional regulatory conflict resolver for evidence-grounded product analysis and compliance engineering."),
  component: Dashboard,
});

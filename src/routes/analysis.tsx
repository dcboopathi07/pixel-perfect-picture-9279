import { createFileRoute } from "@tanstack/react-router";
import { AnalysisPage } from "@/components/analysis-page";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/analysis")({ head: () => pageHead("Product feature analysis", "Analyze product specifications against your uploaded statutory corpus with evidence-grounded legal agents."), component: AnalysisPage });
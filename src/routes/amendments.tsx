import { createFileRoute } from "@tanstack/react-router";
import { AmendmentsPage } from "@/components/review-pages";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/amendments")({ head: () => pageHead("Regulatory amendment simulator", "Test hypothetical statutory changes against a saved specification without changing the original legal corpus."), component: AmendmentsPage });
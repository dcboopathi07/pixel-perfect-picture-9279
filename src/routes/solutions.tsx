import { createFileRoute } from "@tanstack/react-router";
import { SolutionsPage } from "@/components/review-pages";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/solutions")({ head: () => pageHead("Technical solution recommendations", "Explore evidence-grounded compliance engineering drafts that preserve statutory rights and deadlines."), component: SolutionsPage });
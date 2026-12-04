import { createFileRoute } from "@tanstack/react-router";
import { HistoryPage } from "@/components/review-pages";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/history")({ head: () => pageHead("Analysis history", "Review, reopen, and export saved regulatory analyses and hypothetical amendment simulations in LEXFORGE."), component: HistoryPage });
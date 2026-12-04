import { createFileRoute } from "@tanstack/react-router";
import { CitationsPage } from "@/components/review-pages";
import { pageHead } from "@/lib/page-head";
export const Route = createFileRoute("/citations")({ head: () => pageHead("Citation verification", "Verify exact statutory quotes and reject unavailable citations against your private LEXFORGE legal corpus."), component: CitationsPage });
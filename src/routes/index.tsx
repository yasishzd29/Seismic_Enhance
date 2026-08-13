import { createFileRoute } from "@tanstack/react-router";
import { SeismicWorkstation } from "../components/seismic/SeismicWorkstation";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SeismicEnhance — SEG-Y Enhancement & Interpretation" },
      { name: "description", content: "Load, enhance, and interpret 2D seismic reflection profiles: noise diagnostics, structure-oriented filtering, and horizon/fault picking — all client-side." },
      { property: "og:title", content: "SeismicEnhance — SEG-Y Enhancement & Interpretation" },
      { property: "og:description", content: "A browser-based seismic interpretation workstation for noise analysis, enhancement filtering, and structural picking." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://seismicenhance.com/" },
      { name: "twitter:title", content: "SeismicEnhance — SEG-Y Enhancement & Interpretation" },
      { name: "twitter:description", content: "A browser-based seismic interpretation workstation for noise analysis, enhancement filtering, and structural picking." },
    ],
    links: [{ rel: "canonical", href: "https://seismicenhance.com/" }],
  }),
  component: Index,
});

function Index() {
  return <SeismicWorkstation />;
}

import { createFileRoute, Link } from "@tanstack/react-router";

const PAGE_URL = "https://seismicenhance.com/blog/how-to-interpret-seismic-data";
const TITLE = "How to Interpret Seismic Data: A Practical Guide";
const DESC =
  "Step-by-step guide to reading 2D seismic sections: identifying reflectors, mapping faults, judging noise, and using AGC, median and structure-oriented filters before interpretation.";

export const Route = createFileRoute("/blog/how-to-interpret-seismic-data")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "article" },
      { property: "og:url", content: PAGE_URL },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESC },
    ],
    links: [{ rel: "canonical", href: PAGE_URL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Article",
          headline: TITLE,
          description: DESC,
          mainEntityOfPage: PAGE_URL,
          author: { "@type": "Organization", name: "SeismicEnhance" },
          publisher: { "@type": "Organization", name: "SeismicEnhance" },
        }),
      },
    ],
  }),
  component: Guide,
});

const h2Style = { fontSize: 19, fontWeight: 600, margin: "32px 0 10px", color: "var(--sw-text)" } as const;
const ulStyle = { paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 } as const;

function Guide() {
  return (
    <div className="sw-root" style={{ height: "auto", minHeight: "100dvh", overflow: "auto" }}>
      <article style={{ maxWidth: 760, margin: "0 auto", padding: "48px 20px 80px", lineHeight: 1.65, fontSize: 15 }}>
        <Link to="/" style={{ color: "var(--sw-accent)", fontSize: 13 }}>
          &larr; Back to the SeismicEnhance workstation
        </Link>

        <h1 style={{ fontSize: 30, fontWeight: 700, margin: "24px 0 8px" }}>{TITLE}</h1>
        <p style={{ color: "var(--sw-text-dim)", marginBottom: 32 }}>
          What to look at first on a 2D seismic section, how to tell signal from noise, and which
          enhancement filters to apply before you start picking.
        </p>

        <h2 style={h2Style}>1. Read the axes before the image</h2>
        <p>
          A 2D seismic section plots trace number (or distance along the line) horizontally and two-way
          travel time (TWT) vertically, with time increasing downward. TWT is not depth: a reflector at
          1.5 s may sit anywhere from roughly 1.5 km to 3 km down depending on interval velocity. Always
          confirm the vertical unit and the trace spacing before quoting a fault throw or a layer
          thickness &mdash; in SeismicEnhance those live in the Display / Scale panel, where you can show
          the TWT axis in seconds and a distance axis in metres or kilometres.
        </p>

        <h2 style={h2Style}>2. Identify continuous reflectors</h2>
        <p>
          Reflectors are the laterally continuous bright and dark bands produced by acoustic impedance
          contrasts &mdash; typically bedding planes, unconformities, or fluid contacts. Work from the
          strongest, most continuous events downward. Useful cues:
        </p>
        <ul style={ulStyle}>
          <li>
            <strong>Continuity</strong> &mdash; genuine geology tracks smoothly across many traces; noise
            does not.
          </li>
          <li>
            <strong>Polarity and amplitude</strong> &mdash; a consistent bright event that changes
            polarity laterally often marks a fluid or lithology change.
          </li>
          <li>
            <strong>Termination geometry</strong> &mdash; onlap, downlap and truncation against a surface
            identify unconformities and sequence boundaries.
          </li>
        </ul>

        <h2 style={h2Style}>3. Map faults by offsets, not by dark lines</h2>
        <p>
          A fault is inferred where a set of reflectors is systematically offset or abruptly loses
          coherence along a consistent trend. Follow the same reflector on both sides and measure the
          vertical separation &mdash; that is the throw in time. Steeply dipping zones of low similarity,
          rather than any single dark streak, are the reliable indicator. Migration artefacts and
          diffraction tails commonly mimic faults, so require the offset to repeat across several
          reflectors before committing a pick.
        </p>

        <h2 style={h2Style}>4. Judge the noise before you filter</h2>
        <p>
          Noise on a seismic section splits along two independent axes, and confusing them leads to the
          wrong filter:
        </p>
        <ul style={ulStyle}>
          <li>
            <strong>Noise level</strong> &mdash; how much of the section is low signal-to-noise. A
            magnitude question, answered by an SNR map.
          </li>
          <li>
            <strong>Noise type</strong> &mdash; random (speckle, ambient, broadband in the amplitude
            spectrum) versus coherent (ground roll, multiples, acquisition footprint, which appear as
            organised dipping energy or narrow spectral peaks).
          </li>
        </ul>
        <p>
          The diagnostics panel in SeismicEnhance reports both axes plus the amplitude spectrum, so you
          can see whether you are fighting speckle or structured interference.
        </p>

        <h2 style={h2Style}>5. Apply enhancement filters in the right order</h2>
        <ul style={ulStyle}>
          <li>
            <strong>AGC (automatic gain control)</strong> &mdash; normalises amplitude down the trace so
            deep, weak reflectors become visible next to shallow strong ones. Apply first; lengthen the
            window if it starts flattening real amplitude contrasts.
          </li>
          <li>
            <strong>Median filter</strong> &mdash; removes isolated random speckle while preserving
            edges. The right choice for random-dominant noise; keep the kernel small so thin beds
            survive.
          </li>
          <li>
            <strong>Structure-oriented filtering (SOF)</strong> &mdash; smooths along the estimated local
            dip rather than across it, improving continuity without blurring faults. The best
            general-purpose step before picking horizons.
          </li>
          <li>
            <strong>Unsharp masking</strong> &mdash; sharpens reflector boundaries after smoothing. Use
            sparingly; it amplifies whatever noise remains.
          </li>
        </ul>
        <p>
          Filtering is a display aid, not a data fix. Toggle back to the raw section regularly and
          confirm any feature you interpret also exists before enhancement.
        </p>

        <h2 style={h2Style}>6. Use attributes to confirm interpretations</h2>
        <p>
          Seismic attributes recast the same data to emphasise one property. Instantaneous amplitude
          (envelope) highlights bright spots; instantaneous phase makes weak but continuous events stand
          out; instantaneous frequency drops across attenuating intervals; similarity (coherence) lights
          up faults and channel edges; sweetness helps flag potential reservoir intervals. Treat an
          attribute as corroboration for a feature you already see, not as evidence on its own.
        </p>

        <h2 style={h2Style}>7. Pick, quality-check, export</h2>
        <p>
          Pick the strongest horizon across the full line before moving to weaker ones, keep picks on a
          consistent phase (always the peak, or always the trough), then check that horizons and faults
          stay geologically consistent &mdash; horizons should not cross, and throws should vary smoothly
          along a fault. Export picks as CSV for mapping or depth conversion elsewhere.
        </p>

        <h2 style={h2Style}>Try it on your own line</h2>
        <p>
          <Link to="/" style={{ color: "var(--sw-accent)" }}>
            Open the SeismicEnhance workstation
          </Link>{" "}
          and drop in a SEG-Y file &mdash; diagnostics, filters, attributes, and horizon/fault picking all
          run in your browser, with nothing uploaded to a server.
        </p>
      </article>
    </div>
  );
}

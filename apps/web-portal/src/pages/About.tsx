import { registry } from "../lib/registry";
import { Card, SectionTitle } from "../components/ui";

export default function About() {
  return (
    <div className="space-y-5">
      <SectionTitle sub="What this platform is, who made it, and how it is licensed.">About</SectionTitle>

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">Mission</h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{registry.meta.description}</p>
        <p className="mt-3 text-sm font-semibold text-[var(--accent2)]">
          One canonical security knowledge model. Many consistent educational, operational, and interactive experiences.
        </p>
      </Card>

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">Author</h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{registry.meta.authorBio}</p>
      </Card>

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">Licensing</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Code is licensed under the <b>MIT License</b> (see <code>LICENSE</code>). Original documentation, book text,
          diagrams, and educational content are licensed under <b>Creative Commons Attribution-ShareAlike 4.0</b>
          (see <code>LICENSE-DOCS.md</code>). Third-party components are recorded in
          <code> THIRD_PARTY_NOTICES.md</code> and <code>attributions.json</code>.
        </p>
      </Card>

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">Safety &amp; responsible use</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          This is a defensive education platform. All case-study material is an educational reconstruction with
          synthetic data; it contains no working exploits, credential-harvesting procedures, or unauthorized-access
          instructions. Security-relevant issues in the platform itself can be reported per <code>SECURITY.md</code>.
        </p>
      </Card>

      <Card>
        <h3 className="font-semibold text-[var(--accent)]">Registry provenance</h3>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Registry <b>v{registry.meta.version}</b> (schema v{registry.meta.schemaVersion}, updated {registry.meta.updated}),
          checksum-published in the release manifest. The portal renders the registry directly — it keeps no duplicated
          copy of stages or controls. Acceptable schema versions: {registry.meta.compatibility.join(", ")}.
        </p>
      </Card>
    </div>
  );
}

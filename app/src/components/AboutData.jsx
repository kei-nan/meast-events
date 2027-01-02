import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { loadFramingReviewSummary, loadSelectionFunnel } from "../lib/dataClient";
import { countryLabel } from "../lib/eventCountries.js";
import { handPickedCountriesClause, handPickedStartDatesSentence } from "../lib/funnelText.js";
import "./AboutData.css";

const REPO = "https://github.com/kei-nan/meast-events";
// Credited in "Borders" and "Sources & licences" (NOTICE); event-page.test.mjs
// checks that every border source in data/boundaries.json is credited here.
const OCHA_AREAS_URL = "https://data.humdata.org/dataset/state-of-palestine-other-0-0-0-0-0";
// Cloudflare's privacy statement for Web Analytics (no cookies or localStorage).
const CF_ANALYTICS_URL = "https://www.cloudflare.com/web-analytics/";

const fmt = (v) => (typeof v === "number" ? v.toLocaleString("en-US") : String(v));
const label = (k) => k.replace(/_/g, " ");
// "2026-10-03" -> "3 October 2026" (UTC, so the day never shifts with the viewer's time zone).
const longDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const isPlain = (v) => v === null || ["string", "number", "boolean"].includes(typeof v);

// Renders whatever selection-funnel.json contains, without assuming a schema:
// an array of {label|step|reason|name, count|n|value} becomes a bar list, any
// other array of objects a table, an object of scalars a two-column table.
// Every number shown comes from the file; nothing is computed or invented here.
function pickLabel(row) {
  for (const k of ["label", "step", "stage", "reason", "name", "country", "category", "id"]) {
    if (typeof row[k] === "string") return [k, row[k]];
  }
  return [null, null];
}
function pickCount(row) {
  for (const k of ["count", "n", "value", "events", "total"]) {
    if (typeof row[k] === "number") return [k, row[k]];
  }
  return [null, null];
}

function BarList({ rows }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <ol className="about-bars">
      {rows.map((r, i) => (
        <li key={i}>
          <span className="about-bar-label">{r.label}</span>
          <span className="about-bar-track" aria-hidden="true">
            <span className="about-bar-fill" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          <span className="about-bar-count">{fmt(r.count)}</span>
        </li>
      ))}
    </ol>
  );
}

function Section({ name, value }) {
  const title = label(name);
  if (Array.isArray(value) && value.length && value.every((r) => r && typeof r === "object" && !Array.isArray(r))) {
    const bars = value.map((r) => ({ label: pickLabel(r)[1], count: pickCount(r)[1] }));
    if (bars.every((b) => b.label !== null && b.count !== null)) {
      return (
        <section>
          <h4>{title}</h4>
          <BarList rows={bars} />
        </section>
      );
    }
    const cols = [...new Set(value.flatMap((r) => Object.keys(r)))].filter((c) => value.every((r) => isPlain(r[c] ?? null)));
    return (
      <section>
        <h4>{title}</h4>
        <div className="about-scroll" tabIndex={0} role="region" aria-label={title}>
          <table className="about-table">
            <thead>
              <tr>{cols.map((c) => <th key={c} scope="col">{label(c)}</th>)}</tr>
            </thead>
            <tbody>
              {value.map((r, i) => (
                <tr key={i}>{cols.map((c) => <td key={c}>{r[c] == null ? "" : fmt(r[c])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (entries.length && entries.every(([, v]) => isPlain(v))) {
      const numeric = entries.every(([, v]) => typeof v === "number");
      if (numeric) return (
        <section>
          <h4>{title}</h4>
          <BarList rows={entries.map(([k, v]) => ({ label: k, count: v }))} />
        </section>
      );
      return (
        <section>
          <h4>{title}</h4>
          <dl className="about-dl">
            {entries.map(([k, v]) => (
              <div key={k}><dt>{label(k)}</dt><dd>{fmt(v)}</dd></div>
            ))}
          </dl>
        </section>
      );
    }
    return (
      <section>
        <h4>{title}</h4>
        {entries.map(([k, v]) => <Section key={k} name={k} value={v} />)}
      </section>
    );
  }
  if (Array.isArray(value) && value.every(isPlain)) {
    return (
      <section>
        <h4>{title}</h4>
        <ul>{value.map((v, i) => <li key={i}>{fmt(v)}</li>)}</ul>
      </section>
    );
  }
  return null;
}

function Funnel({ state }) {
  if (state.status === "loading") return <p role="status">Loading the selection funnel…</p>;
  if (state.status === "error") {
    return (
      <p className="about-unavailable" role="status">
        Funnel unavailable: the published selection-funnel file could not be loaded.
      </p>
    );
  }
  // "coverage" has its own section (Coverage below).
  const data = Object.fromEntries(Object.entries(state.data).filter(([k]) => k !== "coverage"));
  const scalars = Object.entries(data).filter(([, v]) => isPlain(v));
  const rest = Object.entries(data).filter(([, v]) => !isPlain(v));
  return (
    <>
      {scalars.length > 0 && (
        <dl className="about-dl">
          {scalars.map(([k, v]) => (
            <div key={k}><dt>{label(k)}</dt><dd>{fmt(v)}</dd></div>
          ))}
        </dl>
      )}
      {rest.map(([k, v]) => <Section key={k} name={k} value={v} />)}
    </>
  );
}

// What is shown, counted by the pipeline (selection-funnel.json "coverage"): per country as tagged and without the
// region-wide events, per decade and per category. Numbers come from the file; nothing is computed here.
function Coverage({ state }) {
  if (state.status === "loading") return <p role="status">Loading the coverage counts…</p>;
  const c = state.status === "ready" ? state.data.coverage : null;
  if (!c) {
    return (
      <p className="about-unavailable" role="status">
        Coverage unavailable: the published selection-funnel file could not be loaded or has no coverage counts.
      </p>
    );
  }
  const without = c.by_country_without_events_tagged_with_8_or_more_countries ?? {};
  const eco = c.economic_events;
  return (
    <>
      <p>
        Counts of the {fmt(c.shown_total)} events shown. An event tagged with several countries counts once in each
        of them, so the country rows add up to more than the total. {fmt(c.events_tagged_with_8_or_more_countries)} events
        (world wars and other region-wide conflicts) are tagged with 8 or more countries; the second column leaves
        them out. &ldquo;Regional&rdquo; is a tag of some hand-picked events that concern the whole region, not a country.
      </p>
      <div className="about-scroll" tabIndex={0} role="region" aria-label="Events by country">
        <table className="about-table about-coverage-table">
          <thead>
            <tr>
              <th scope="col">Country</th>
              <th scope="col">Events as tagged</th>
              <th scope="col">Without events tagged with 8+ countries</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(c.by_country).map(([k, v]) => (
              <tr key={k}>
                <th scope="row">{countryLabel(k)}</th>
                <td>{fmt(v)}</td>
                <td>{fmt(without[k] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h4 className="about-sentence-case">By decade of the start date</h4>
      <BarList rows={Object.entries(c.by_decade).map(([k, v]) => ({ label: k, count: v }))} />
      <h4 className="about-sentence-case">By category (our grouping)</h4>
      <BarList rows={Object.entries(c.by_category).map(([k, v]) => ({ label: k, count: v }))} />
      {eco && (
        <p>
          {eco.total === 0 ? "No event is" : eco.total === 1 ? "Only one event is" : `${fmt(eco.total)} events are`} in the
          economic category
          {eco.titles?.length ? ` (${eco.titles.join(", ")})` : ""}
          {eco.total > 0 && eco.from_hand_picked_list === eco.total
            ? `, and ${eco.total === 1 ? "it comes" : "all come"} from the hand-picked list, not from the inclusion rule.`
            : "."}
        </p>
      )}
    </>
  );
}

function FramingCounts({ state }) {
  if (state.status === "loading") return <p role="status">Loading the review counts…</p>;
  if (state.status === "error") {
    return (
      <p className="about-unavailable" role="status">
        Counts unavailable: the published review summary could not be loaded.
      </p>
    );
  }
  const { guidelines, counts, total, reviewed_on, updated_on } = state.data;
  const rows = Object.entries(guidelines)
    .map(([k, g]) => ({ label: g.name, count: counts.guideline[k] ?? 0 }))
    .sort((a, b) => b.count - a.count);
  return (
    <>
      <p>
        Each summary gets two separate reviews, shown as two tabs. <strong>Overall fairness</strong> (our judgement of
        emphasis, balance and omissions) found an issue in {fmt(counts.fairness)} of {fmt(total)} summaries.{" "}
        <strong>Wording check</strong> (against Wikipedia&apos;s own guidelines) found at least one wording point in{" "}
        {fmt(counts.with_wording)}. Wording points by guideline:
      </p>
      <BarList rows={rows} />
      {reviewed_on && (
        <p className="about-muted">
          All summaries were reviewed on {longDate(reviewed_on)}
          {updated_on && updated_on !== reviewed_on
            ? `; summaries that changed on Wikipedia since then were re-reviewed, most recently on ${longDate(updated_on)}.`
            : "."}
        </p>
      )}
      {counts.stale > 0 && (
        <p className="about-muted">{fmt(counts.stale)} summaries have changed on Wikipedia since they were reviewed.</p>
      )}
      <GuidelineChanges guidelines={guidelines} />
    </>
  );
}

// The guideline sections edited on Wikipedia since the reviews applied them
// (scripts/refresh-guidelines.js records `changed_revision`).
function GuidelineChanges({ guidelines }) {
  const all = Object.values(guidelines);
  if (!all.some((g) => g.reviewed_revision)) return null;
  const changed = all.filter((g) => g.changed_revision);
  return (
    <p className="about-muted">
      Each wording point links to the guideline as it read when the review applied it.
      {changed.length > 0 &&
        ` Wikipedia has since edited ${changed.length === 1 ? "one of these sections" : `${changed.length} of these sections`}: ${changed
          .map((g) => `${g.name} (${longDate(g.changed_revision.timestamp.slice(0, 10))})`)
          .join(", ")}.`}
    </p>
  );
}

/**
 * "About the data" modal (native <dialog>: focus trap, Esc, focus restore).
 * section "credits" opens it scrolled to, and focused on, the credits.
 */
export default function AboutData({ section = null, onClose }) {
  const ref = useRef(null);
  const [funnel, setFunnel] = useState({ status: "loading", data: null });
  const [framing, setFraming] = useState({ status: "loading", data: null });

  useEffect(() => {
    let cancelled = false;
    loadFramingReviewSummary()
      .then((data) => {
        if (!cancelled) setFraming({ status: "ready", data });
      })
      .catch(() => {
        if (!cancelled) setFraming({ status: "error", data: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const d = ref.current;
    // No close() in cleanup: it would fire onClose (and un-open the page) when
    // StrictMode re-runs this effect. Unmounting removes the dialog anyway.
    if (d && !d.open) {
      d.showModal();
      const credits = section === "credits" ? d.querySelector("#about-credits") : null;
      if (credits) {
        credits.focus({ preventScroll: true });
        credits.scrollIntoView({ block: "start" });
      } else {
        d.querySelector("button")?.focus(); // start on Close, not the dialog element itself
      }
    }
    // Only on opening: the dialog is mounted afresh each time it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The review counts and the (long) funnel above the credits load after the
  // dialog opens and push them down, so the credits are scrolled back into
  // view as each arrives - until the reader scrolls or types themselves.
  const keepCredits = useRef(section === "credits");
  useLayoutEffect(() => {
    if (keepCredits.current) ref.current?.querySelector("#about-credits")?.scrollIntoView({ block: "start" });
  }, [funnel.status, framing.status]);
  const releaseCredits = () => {
    keepCredits.current = false;
  };

  useEffect(() => {
    let cancelled = false;
    loadSelectionFunnel()
      .then((data) => {
        if (!cancelled) setFunnel({ status: "ready", data });
      })
      .catch(() => {
        if (!cancelled) setFunnel({ status: "error", data: null });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="about-dialog"
      aria-labelledby="about-title"
      onClose={onClose}
      onWheel={releaseCredits}
      onPointerDown={releaseCredits}
      onKeyDown={releaseCredits}
      onClick={(e) => {
        if (e.target === ref.current) ref.current.close(); // backdrop click
      }}
    >
      <div className="about-inner">
        <div className="about-head">
          <h2 id="about-title">About the data</h2>
          <button type="button" className="sp-btn" aria-label="Close About the data" onClick={() => ref.current?.close()}>
            Close
          </button>
        </div>

        <h3>What is on the map</h3>
        <p>
          This site shows Wikipedia and Wikidata content as it is. Titles and article text are copied from
          Wikipedia, not rewritten, and the dates and countries of the events the rule below finds are
          Wikidata&apos;s. The dates and countries of the 102 hand-picked events (see below) were typed by hand for
          that list and can differ from Wikidata&apos;s: {handPickedCountriesClause(funnel.data?.shown_now)}
          {handPickedStartDatesSentence(funnel.data?.shown_now)}Each hand-picked event says so. Wikidata&apos;s classes are listed only where
          they are on our event-class list, with a link to the item for all of them. The other exceptions are a
          small number of documented corrections, where a value was checked against both sources and changed by
          hand; each of those events says so and links to its entry in our{" "}
          <a href={`${REPO}/blob/main/docs/data-fixes.md`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            log of data fixes
          </a>
          . Automated checks may only add a visible note, never change or remove content.
        </p>
        <p>An event is included when all of the following hold:</p>
        <ul>
          <li>Wikidata classes it as one of a fixed list of event types (battle, siege, referendum and so on).</li>
          <li>It is located in one of the tracked countries or territories.</li>
          <li>It has a date from 1900 onward.</li>
          <li>Its Wikidata item has at least 10 links to Wikimedia sites (Wikipedia language editions and sister projects such as Wikisource or Commons), and English Wikipedia has an article.</li>
        </ul>
        <p>
          Events without coordinates are still listed and searchable, tagged “No map location”; they get no map
          marker and are left out of drawn-area searches. Events pinned at one fixed reference point for their
          country (a city, the same point whatever the date, not a statement about its status) because no specific
          site is known, and events whose coordinates the sources give only to the nearest degree or tenth of a degree, are
          marked “Approximate location”. A hand-picked seed list of events is also included; that part is
          our own choice.
        </p>

        <h3>Known biases</h3>
        <p>
          The rule is published and applied mechanically, but that does not make it neutral. Each filter favours
          some kinds of events over others:
        </p>
        <ul>
          <li>
            <strong>Language-edition counts favour European-language coverage.</strong> The 10-link threshold
            counts how many Wikimedia sites (mostly Wikipedia language editions) link to an event&apos;s Wikidata
            item, not how important it is. Events with
            many translations pass; events covered mainly in regional languages (for example Arabic, Hebrew,
            Turkish or Persian) can fall below the threshold.
          </li>
          <li>
            <strong>The coordinates rule affects some event types more than others.</strong> Point-like events such as
            battles and attacks are easy to place; wars, treaties, referendums and other diffuse events often lack
            a location in Wikidata and so appear without a map marker.
          </li>
          <li>
            <strong>English article required.</strong> Events documented only in other language editions are not
            included, and the share missing differs by country.
          </li>
          <li>
            <strong>Our own choices.</strong> The list of Wikidata event classes, the set of tracked countries, the
            coarse “category (our grouping)” used for colours and filters, and the hand-picked seed list are
            decisions made by this project, not by Wikipedia. The category comes from one published rule applied to
            every event, hand-picked or not: terrorism or atrocity if any of its Wikidata classes is in that group;
            otherwise the group its listed classes belong to, or “Mixed” when they belong to more than one; an
            event with none of the listed classes is “Unclassified”. The order of the class list plays no part.
            The ⓘ by an entry’s category shows the Wikidata classes it comes from.
          </li>
          <li>
            <strong>Wikidata is modelled unevenly.</strong> Only events someone has classified, dated and located
            in Wikidata can be found at all.
          </li>
          <li>
            <strong>Much-covered conflicts are split into more events.</strong> Wikipedia gives a war that is
            written about a great deal separate articles for its battles, campaigns and attacks. Each one that
            passes the rule is its own event, shown with the larger event it is part of, and both are counted. Counts
            by country and by decade therefore lean toward those conflicts. Overlapping events are not removed:
            where to split an event is Wikipedia&apos;s decision, not ours.
          </li>
        </ul>
        <p>
          A missing event says nothing about whether it happened. An earlier, dated analysis is in the{" "}
          <a href={`${REPO}/blob/main/docs/bias-review/dataset-coverage.md`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            dataset coverage review
          </a>{" "}
          of 26 September 2026 (394 events, before several of the rules changed); the current counts are under
          &ldquo;Coverage&rdquo; and &ldquo;Selection funnel&rdquo; below.
        </p>

        <h3>Framing review</h3>
        <p>
          Each summary is the lead section of a Wikipedia article as plain text, references removed; its words are
          not edited, and some summaries tell an event from one side. Every event
          therefore carries a separately boxed <strong>framing review</strong> with two separate reviews, and the words
          in question are highlighted. <strong>Overall fairness</strong> is our judgement of what no word list can
          catch, such as emphasis, a story told only from one side, or what is left out. The{" "}
          <strong>wording check</strong> cites one of Wikipedia&apos;s own neutrality and wording guidelines
          (contentious labels such as &ldquo;terrorist&rdquo;, editorializing, words that cast doubt, uneven
          &ldquo;claimed&rdquo; and &ldquo;said&rdquo;, and contested opinions stated as fact). There is no score and no verdict on which side a summary
          favours. Every summary was reviewed by Claude, an AI model made by Anthropic; a person has not checked
          every review.
        </p>
        <FramingCounts state={framing} />
        <p>
          The{" "}
          <a href={`${REPO}/blob/main/docs/framing-review.md`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            review method
          </a>{" "}
          gives the rules, the limits and the history of changes. Each review box has a link to contest it.
        </p>

        <h3>Coverage</h3>
        <Coverage state={funnel} />

        <h3>Selection funnel</h3>
        <p className="about-muted">
          How candidates narrow down to what is shown, generated by the data pipeline (numbers below come straight
          from that file).
        </p>
        <Funnel state={funnel} />

        <h3>Report a problem</h3>
        <p>
          Wrong date, missing event, or a mistake in a text? Please{" "}
          <a href={`${REPO}/issues`} target="_blank" rel="noreferrer" title="Opens in a new tab">open an issue</a>. Errors in article text
          are best fixed on Wikipedia or Wikidata itself; the next data refresh picks the fix up.
        </p>

        <h3>Borders</h3>
        <p>
          Borders are adapted from{" "}
          <a href="https://icr.ethz.ch/data/cshapes/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            CShapes 2.0
          </a>{" "}
          (Schvitz et al., ETH Zurich), licensed{" "}
          <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            CC BY-NC-SA 4.0
          </a>
          : <strong>non-commercial use only</strong>. This project has corrected and added some shapes; every changed
          or added shape cites its own source (see the{" "}
          <a href={`${REPO}/blob/main/scripts/boundary-corrections.js`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            corrections list
          </a>
          ). The West Bank&apos;s Areas A, B and C (Oslo II) are UN OCHA&apos;s{" "}
          <a href={OCHA_AREAS_URL} target="_blank" rel="noreferrer" title="Opens in a new tab">
            &ldquo;State of Palestine &ndash; Oslo Agreement in the West Bank&rdquo;
          </a>{" "}
          (source: Palestinian Authority, Ministry of Planning (PA MOP), published on HDX), used under its terms:
          non-commercial use with credit to the source, UN OCHA and PA MOP. The map draws the borders of the last year in the selected period.
        </p>
        <p>
          Dashed borders mark a shape with a status: a mandate, an occupation, an unrecognized annexation, a dispute (current or
          resolved), shared sovereignty, an Oslo-era area, or a divided or contested territory. An occupied or annexed area gets a
          dashed shape of its own only where a source gives us its outline (the West Bank, Gaza, the Golan Heights, Kuwait in
          1990&ndash;1991, Abu Musa and Greater Tunb); we never draw a front line or zone by hand. Others have no shape of their
          own and are shown inside another one, with a note where we have one: Sinai in 1967&ndash;1978 inside Israel, East Jerusalem inside
          the West Bank shapes (from 2000 inside Area C), and, without a note, Israel&apos;s zone in southern Lebanon inside Lebanon,
          Iraqi-held parts of Iran in the Iran&ndash;Iraq War inside Iran and Turkish-held parts of northern Syria inside Syria. The{" "}
          <a href={`${REPO}/blob/main/docs/DATA_POLICY.md#map-borders-which-cases-are-drawn-as-flagged-shapes`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            data policy
          </a>{" "}
          lists these cases and the rule.
        </p>
        <p>
          The names of seas, gulfs and straits, and the two lakes drawn (the Dead Sea and the Sea of Galilee), are physical
          geography and the same in every year. Which water is named is our choice. Each name is the title of its English
          Wikipedia article, as an event&apos;s is, so where water has more than one name the map shows that one: the Persian
          Gulf is also called the Arabian Gulf, the Gulf of Aqaba the Gulf of Eilat, and the Sea of Galilee Lake Kinneret or
          Lake Tiberias. Where each name sits is Wikidata&apos;s coordinate for it, or a point of ours where that one is off the
          map or crowded (the{" "}
          <a href={`${REPO}/blob/main/scripts/build-water.js`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            list
          </a>{" "}
          says which and why). The lake outlines are Natural Earth&apos;s.
        </p>
        <p>
          Cities appear as you zoom in: Natural Earth&apos;s places in the 16 countries with a population of 300,000 or more
          (Natural Earth&apos;s metropolitan figure), at its point. They are today&apos;s cities, named in every year, however small
          they were then; a city that merged into another (Jaffa into Tel Aviv-Yafo) has no name of its own. No capital is
          marked. Each name is the title of the city&apos;s English Wikipedia article, as an event&apos;s is. Before a change of
          name, the map shows the former name (Constantinople until 1930, Rezaiyeh for Urmia in 1925&ndash;1979) where an
          English Wikipedia article gives the former name and the year; where it gives only the decade, the city is unnamed in
          those years. The{" "}
          <a href={`${REPO}/blob/main/scripts/build-cities.js`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            list
          </a>{" "}
          quotes the sentences, and names the changes left out because no article dates them (Soltan Abad for Arak).
        </p>

        {/* What the licence files say (NOTICE, data/LICENSE, LICENSE; the frame-ancestors
            'none' of public/_headers), for a reader who wants to reuse something. Not advice. */}
        <h3>Using this in a publication</h3>
        <p>
          Each part keeps its source&apos;s licence (
          <a href={`${REPO}/blob/main/NOTICE`} target="_blank" rel="noreferrer" title="Opens in a new tab">NOTICE</a>
          ). Event text is Wikipedia&apos;s, CC BY-SA 4.0, credited to Wikipedia contributors with a link to the
          article; it has no non-commercial restriction. The border data, the borders drawn on the map, is CC BY-NC-SA
          4.0 (CShapes 2.0) with the West Bank areas under UN OCHA&apos;s terms: <strong>non-commercial use only</strong>,
          credited to CShapes 2.0 (Schvitz et al.) and, for those areas, to UN OCHA and PA MOP, and adaptations shared
          under the same licence (
          <a href={`${REPO}/blob/main/data/LICENSE`} target="_blank" rel="noreferrer" title="Opens in a new tab">data license</a>
          ). The source code is AGPL-3.0. <strong>Cite</strong>, in an event&apos;s Share menu, gives the article&apos;s
          citation in APA, MLA and Chicago and the credit lines for the map&apos;s borders. The site cannot be shown inside
          another page (an iframe): it does not allow framing, so link to it instead.
        </p>

        {/* The footer's "Sources & licences" opens the dialog here: these are
            the site's required credits, so none of them may be dropped. */}
        <h3 id="about-credits" tabIndex={-1}>
          Sources &amp; licences
        </h3>
        <p>
          Text:{" "}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            Wikipedia (CC BY-SA 4.0)
          </a>
          . Borders:{" "}
          <a href="https://icr.ethz.ch/data/cshapes/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            CShapes 2.0
          </a>{" "}
          (Schvitz et al., ETH Zurich,{" "}
          <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            CC BY-NC-SA 4.0
          </a>
          ), non-commercial use, with{" "}
          <a href={`${REPO}/blob/main/scripts/boundary-corrections.js`} target="_blank" rel="noreferrer" title="Opens in a new tab">
            our cited corrections
          </a>
          . West Bank Areas A, B and C:{" "}
          <a href={OCHA_AREAS_URL} target="_blank" rel="noreferrer" title="Opens in a new tab">
            UN OCHA (HDX)
          </a>
          {" "}(source: Palestinian Authority, Ministry of Planning (PA MOP)), non-commercial use, credited to UN OCHA
          and PA MOP.
        </p>
        <p>
          <a href={REPO} target="_blank" rel="noreferrer" title="Opens in a new tab">Source code</a>:{" "}
          <a href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noreferrer" title="Opens in a new tab">AGPL-3.0</a>. Event text from Wikipedia: CC BY-SA 4.0, credited to Wikipedia contributors, with a
          link to each article; each summary is the article&apos;s lead section as plain text, references removed. Wikidata: CC0. Borders adapted from CShapes 2.0 (CC BY-NC-SA 4.0) and, for the West
          Bank areas, from UN OCHA data whose terms allow non-commercial use only, so the border data is for
          non-commercial use. Some corrected border points are located with{" "}
          <a href="https://www.geonames.org/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            GeoNames
          </a>{" "}
          (CC BY 4.0). Software in the site, such as MapLibre GL JS (BSD-3-Clause) and React (MIT):{" "}
          <a href="/third-party-licenses.txt" target="_blank" rel="noreferrer" title="Opens in a new tab">
            third-party licences
          </a>
          . Details:{" "}
          <a href={`${REPO}/blob/main/docs/DATA_POLICY.md`} target="_blank" rel="noreferrer" title="Opens in a new tab">data policy</a>,{" "}
          <a href={`${REPO}/blob/main/NOTICE`} target="_blank" rel="noreferrer" title="Opens in a new tab">NOTICE</a>,{" "}
          <a href={`${REPO}/blob/main/data/LICENSE`} target="_blank" rel="noreferrer" title="Opens in a new tab">data license</a>.
        </p>
        <p>
          Visits are counted with Cloudflare Web Analytics, which, according to{" "}
          <a href={CF_ANALYTICS_URL} target="_blank" rel="noreferrer" title="Opens in a new tab">
            Cloudflare
          </a>
          , uses no cookies or local storage to collect them and does not fingerprint visitors. The site is hosted by
          Cloudflare, which may receive network error reports from your browser when a connection to the site fails
          (
          <a href="https://developers.cloudflare.com/network-error-logging/" target="_blank" rel="noreferrer" title="Opens in a new tab">
            Network Error Logging
          </a>
          ).
        </p>
      </div>
    </dialog>
  );
}

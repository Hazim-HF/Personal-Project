import { Fragment } from "react";

const tiers = [
  {
    name: "Bronze",
    tag: "Raw",
    desc: "Data exactly as it lands from source systems, kept unchanged so any load can be replayed.",
    layers: ["Landing", "Staging"],
    text: "text-orange-300",
    dot: "bg-orange-400",
    chip: "border-orange-400/25 bg-orange-400/10 text-orange-300",
  },
  {
    name: "Silver",
    tag: "Cleansed & integrated",
    desc: "Validated, deduplicated and standardised, then joined across sources into one model.",
    layers: ["ODS", "SOR"],
    text: "text-slate-200",
    dot: "bg-slate-300",
    chip: "border-slate-300/25 bg-slate-300/10 text-slate-200",
  },
  {
    name: "Gold",
    tag: "Business-ready",
    desc: "Shaped for consumption: conformed entities, aggregates and the KPIs reports run on.",
    layers: ["COMMON", "Data marts"],
    text: "text-amber-300",
    dot: "bg-amber-400",
    chip: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  },
];

const concepts = [
  {
    short: "SOR",
    name: "System of Record",
    lead: "The authoritative source for a data element, and the warehouse layer that keeps it.",
    points: [
      "Integrated from many source systems into the enterprise LDM",
      "Full history kept, typically SCD Type 2 with effective dates",
      "Detail-level (atomic) grain: cleansed, but not aggregated",
    ],
  },
  {
    short: "ODS",
    name: "Operational Data Store",
    lead: "An integrated, near-real-time picture of what is true in operations right now.",
    points: [
      "Current state, updated in place rather than historised",
      "Loaded often: intraday batches or change data capture",
      "Serves operational reporting and lookups, not trend analysis",
    ],
  },
  {
    short: "COMMON",
    name: "Common Layer",
    lead: "Shared business logic built once on top of SOR and reused by every downstream mart.",
    points: [
      "Conformed dimensions and derived attributes, e.g. a single customer view",
      "Pre-built relationships such as C2A and C2C",
      "One definition per metric, so every report agrees",
    ],
  },
];

const mappingPoints = [
  "Source and target table / column, with data types",
  "Transformation, lookup, default and filter rules",
  "Primary keys and load strategy: insert, upsert or SCD Type 2",
  "Drives the DDL for new tables and the DML for each load",
];

const mappingRows = [
  { source: "CIF.CUST_NAME", target: "SOR.CUSTOMER.CUSTOMER_NM", rule: "Trim, upper-case" },
  { source: "CIF.BIRTH_DATE", target: "SOR.CUSTOMER.BIRTH_DT", rule: "Cast YYYYMMDD → DATE" },
  { source: "ACCT_REL.CIF_NO", target: "COMMON.C2A.CUSTOMER_ID", rule: "Look up surrogate key" },
  { source: "ACCT_REL.REL_CD", target: "COMMON.C2A.ROLE_CD", rule: "Map P → PRIMARY, J → JOINT" },
];

const glossary = [
  {
    group: "Data modeling",
    terms: [
      {
        term: "LDM",
        name: "Logical Data Model",
        desc: "Entities, attributes and relationships in business terms, independent of any database.",
      },
      {
        term: "PDM",
        name: "Physical Data Model",
        desc: "The LDM built for one database: tables, columns, data types, keys and indexes.",
      },
    ],
  },
  {
    group: "SQL",
    terms: [
      {
        term: "DDL",
        name: "Data Definition Language",
        desc: "Defines the data structure: CREATE, ALTER and DROP for tables, columns and indexes.",
      },
      {
        term: "DML",
        name: "Data Manipulation Language",
        desc: "Works on the data itself: SELECT, INSERT, UPDATE, DELETE and MERGE.",
      },
    ],
  },
  {
    group: "Customer & KYC",
    terms: [
      {
        term: "UBO",
        name: "Ultimate Beneficial Owner",
        desc: "The person who ultimately owns or controls a company or account, even through layers of other entities.",
      },
      {
        term: "C2A",
        name: "Customer to Account",
        desc: "Links customers to the accounts they hold, with a role: primary, joint, guarantor or signatory.",
      },
      {
        term: "C2C",
        name: "Customer to Customer",
        desc: "Links customers to each other, such as director, shareholder or parent company. The path used to trace a UBO.",
      },
    ],
  },
];

export default function KnowledgeSection() {
  return (
    <section id="knowledge" className="mx-auto max-w-7xl px-6 pb-16 lg:px-8 lg:pb-24">
      <div className="mb-12 max-w-2xl">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-cyan-300">Data Architecture</p>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          How data moves from source to insight.
        </h2>
        <p className="mt-4 text-lg leading-8 text-slate-300">
          The warehouse concepts behind my data work: how the layers are structured, how data is mapped between them, and the terms that come with it.
        </p>
      </div>

      {/* Medallion tiers, each tagged with the traditional layers it lines up with. */}
      <div className="rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur-md lg:p-8">
        <div className="mb-6 max-w-3xl">
          <p className="text-xs uppercase tracking-wide text-slate-400">Medallion architecture</p>
          <h3 className="mt-2 text-xl font-semibold text-white">Bronze → Silver → Gold</h3>
          <p className="mt-2 leading-7 text-slate-300">
            Three tiers named by data quality: each hop makes data cleaner and closer to how the business uses it. The tiers line up with the classic warehouse layers.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:gap-4">
          {tiers.map((tier, i) => (
            <Fragment key={tier.name}>
              {i > 0 && (
                <div aria-hidden="true" className="flex items-center justify-center text-lg text-slate-500">
                  <span className="md:hidden">↓</span>
                  <span className="hidden md:inline">→</span>
                </div>
              )}
              <div className="flex flex-col rounded-3xl border border-white/10 bg-slate-900/70 p-5">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${tier.dot}`} />
                  <p className={`text-lg font-semibold ${tier.text}`}>{tier.name}</p>
                  <p className="text-sm text-slate-400">· {tier.tag}</p>
                </div>
                <p className="mt-3 flex-1 text-sm leading-6 text-slate-300">{tier.desc}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {tier.layers.map((layer) => (
                    <span key={layer} className={`rounded-full border px-3 py-1 text-xs font-medium ${tier.chip}`}>
                      {layer}
                    </span>
                  ))}
                </div>
              </div>
            </Fragment>
          ))}
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {concepts.map((c) => (
          <div
            key={c.short}
            className="flex flex-col rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur-md transition hover:-translate-y-1 hover:bg-white/7"
          >
            <span className="w-fit rounded-xl bg-gradient-to-br from-cyan-400/20 to-violet-500/20 px-3 py-1.5 font-mono text-sm font-semibold text-cyan-300">
              {c.short}
            </span>
            <h3 className="mt-4 text-xl font-semibold text-white">{c.name}</h3>
            <p className="mt-2 leading-7 text-slate-300">{c.lead}</p>
            <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-400">
              {c.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-violet-400" />
                  {p}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur-md lg:p-8">
        <div className="grid gap-8 xl:grid-cols-[0.85fr_1.15fr] xl:items-center">
          <div>
            <span className="w-fit rounded-xl bg-gradient-to-br from-cyan-400/20 to-violet-500/20 px-3 py-1.5 font-mono text-sm font-semibold text-cyan-300">
              Source → Target
            </span>
            <h3 className="mt-4 text-xl font-semibold text-white">Data Mapping Document</h3>
            <p className="mt-2 leading-7 text-slate-300">
              The source-to-target specification that analysts, modelers and ETL developers build from, and the lineage record once it ships.
            </p>
            <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-400">
              {mappingPoints.map((p) => (
                <li key={p} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-violet-400" />
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <div className="overflow-hidden rounded-3xl border border-white/10 bg-slate-900/70">
            <p className="border-b border-white/10 px-5 py-3 text-xs uppercase tracking-wide text-slate-400">
              Example mapping rows
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="text-xs text-slate-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">Source</th>
                    <th className="px-5 py-3 font-medium">Target</th>
                    <th className="px-5 py-3 font-medium">Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {mappingRows.map((row) => (
                    <tr key={row.target}>
                      <td className="px-5 py-3 font-mono text-xs text-slate-300">{row.source}</td>
                      <td className="px-5 py-3 font-mono text-xs text-cyan-300">{row.target}</td>
                      <td className="px-5 py-3 text-slate-300">{row.rule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-[2rem] border border-white/10 bg-white/5 p-6 backdrop-blur-md lg:p-8">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-violet-300">Glossary</p>
        <div className="mt-6 grid gap-8 md:grid-cols-3">
          {glossary.map((g) => (
            <div key={g.group}>
              <p className="text-xs uppercase tracking-wide text-slate-400">{g.group}</p>
              <dl className="mt-3 space-y-3">
                {g.terms.map((t) => (
                  <div key={t.term} className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
                    <dt className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-sm font-semibold text-cyan-300">{t.term}</span>
                      <span className="text-sm font-medium text-white">{t.name}</span>
                    </dt>
                    <dd className="mt-1.5 text-sm leading-6 text-slate-400">{t.desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

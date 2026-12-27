const studies = [
  {
    id: "robotics",
    title: "Real-Time Robotics Data Platform",
    inspiration: "Optimus",
    context: "When a humanoid robot drops a part, engineers need to line up grip force, joint torque and firmware changes. The robot must keep its safety controls local even when the network fails.",
    flow: ["Robot buffer", "Kafka events", "Flink windows", "ClickHouse traces"],
    choices: "Kafka preserves order per robot. Flink groups samples by event time so network jitter does not shift a spike into the wrong window. ClickHouse serves time-range queries for incident review.",
    scale: "Size ingestion from active robots × samples per second × bytes per sample. Partition by robot ID and add consumers as lag grows. Send camera clips directly to object storage and reference them by capture ID.",
    quality: "Require a boot ID, sequence number, unit and calibration version. Flag clock drift and sequence gaps on the trace so a missing sample cannot look like zero torque.",
    recovery: "Buffer unacknowledged samples on disk. After reconnect, replay them at a capped rate. Restore Flink from a checkpoint and deduplicate writes by robot, boot and sequence. Mark gaps if the buffer fills.",
    trade: "Short windows surface anomalies sooner but miss delayed samples. Show provisional traces immediately and revise them when late events arrive. Keep emergency stops independent of this pipeline."
  },
  {
    id: "safety",
    title: "Safety and Compliance Analytics Platform",
    inspiration: "EHS&S",
    context: "Site managers need to find overdue corrective actions after inspections. Auditors need to see which evidence and reporting rules supported a decision, even after someone corrects a record.",
    flow: ["Site reports", "S3 revisions", "dbt on Snowflake", "Site dashboards"],
    choices: "Keep each source revision in versioned S3 storage with restricted access. Use dbt to join incidents, inspections and actions in Snowflake. Apply site-level row policies and mask personal details in reporting views.",
    scale: "Load changes by site and ingestion date. Rebuild only affected incident histories, including older cases reopened by a new revision. Isolate dashboard queries from backfills with separate warehouses.",
    quality: "Check site codes, action owners and due dates. Reject closure without an evidence reference. Reconcile accepted and quarantined counts to each source manifest before publishing.",
    recovery: "If a site export is incomplete, keep its last verified snapshot visible with a stale-data warning. Reload the corrected batch by source ID and revision, rerun checks and atomically swap the reporting view.",
    trade: "Scheduled publication gives reviewers a stable record but delays visibility. Route urgent hazards through the site response process. Retain the rule version and approval history for each published report."
  },
  {
    id: "fleet",
    title: "Fleet Telemetry and AI Evaluation Platform",
    inspiration: "Self-Driving",
    context: "Before a model review, engineers need to know whether a candidate misses more pedestrians at night than the baseline. Both models need the same labeled scenes and a clear account of missing coverage.",
    flow: ["Redacted clips", "Iceberg snapshot", "Ray replay jobs", "MLflow comparison"],
    choices: "Redact identifying details at the edge and store approved clips in object storage. Pin clip references and label versions in an Iceberg snapshot. Ray distributes offline inference and MLflow records model versions and metrics.",
    scale: "Shard the manifest by clip duration to balance GPU work. Cache decoded frames for paired runs and cap concurrency against storage bandwidth. Track queued video minutes to plan capacity.",
    quality: "Verify timestamps and label alignment. Split by trip to prevent training overlap. Compare missed detections per labeled pedestrian at a fixed threshold and display sample counts by lighting and weather.",
    recovery: "Checkpoint each shard by snapshot, model and evaluator version. Retry missing shards and quarantine unreadable clips. Withhold the paired comparison until both runs cover the same approved manifest.",
    trade: "Trigger-based sampling saves bandwidth but overrepresents unusual events. Maintain a separate random sample for coverage estimates and report challenge cases separately. Offline replay alone cannot establish road safety."
  }
];

function renderStudy(study) {
  const sections = [
    ["Business context", study.context],
    ["Architecture", study.flow.join(" → ")],
    ["Technology choices", study.choices],
    ["Scalability", study.scale],
    ["Data quality", study.quality],
    ["Failure recovery", study.recovery],
    ["Design trade-offs", study.trade]
  ];
  const label = study.inspiration + "-inspired";
  const brief = [
    "# " + study.title,
    "Sneha Bankapalli · Independent architecture proposal · " + label,
    "Concept only. No deployment, measured results or Tesla affiliation.",
    ...sections.map(([heading, body]) => "## " + heading + "\n\n" + body)
  ].join("\n\n");
  const url = URL.createObjectURL(new Blob([brief], { type: "text/markdown;charset=utf-8" }));
  return `<details>
    <summary><span><small>${label} · Proposal</small>${study.title}</span></summary>
    <p>${study.context}</p>
    <ol aria-label="Proposed data flow">${study.flow.map(node => `<li>${node}</li>`).join("")}</ol>
    <dl>${sections.slice(2).map(([heading, body]) =>
      `<div><dt>${heading}</dt><dd>${body}</dd></div>`).join("")}</dl>
    <a download="${study.id}-solution-brief.md" href="${url}">↓ Download solution brief (.md)</a>
  </details>`;
}

// Wait for the Next.js route announcer to mount before changing the hydrated tree.
function mountStudies() {
  document.querySelector("#work").insertAdjacentHTML("afterend", `
    <section class="section" id="case-studies">
      <div class="section-label">02B / PROPOSED ARCHITECTURES</div>
      <div class="section-heading">
        <h2>Engineering Case Studies</h2>
        <p>Three independent design proposals. These concepts have no production deployments or measured results and are unaffiliated with Tesla.</p>
      </div>
      ${studies.map(renderStudy).join("")}
    </section>`);
  if (location.hash === "#case-studies") document.querySelector(location.hash).scrollIntoView();
}

if (document.querySelector("next-route-announcer")) {
  mountStudies();
} else {
  const observer = new MutationObserver(() => {
    if (!document.querySelector("next-route-announcer")) return;
    observer.disconnect();
    mountStudies();
  });
  observer.observe(document.body, { childList: true });
}

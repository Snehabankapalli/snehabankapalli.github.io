const studies = [
  {
    id: "robotics",
    title: "Real-Time Robotics Data Platform",
    domain: "Robotics telemetry",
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
    domain: "Safety and compliance analytics",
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
    domain: "Fleet AI evaluation",
    context: "Before a model review, engineers need to know whether a candidate misses more pedestrians at night than the baseline. Both models need the same labeled scenes and a clear account of missing coverage.",
    flow: ["Redacted clips", "Iceberg snapshot", "Ray replay jobs", "MLflow comparison"],
    choices: "Redact identifying details at the edge and store approved clips in object storage. Pin clip references and label versions in an Iceberg snapshot. Ray distributes offline inference and MLflow records model versions and metrics.",
    scale: "Shard the manifest by clip duration to balance GPU work. Cache decoded frames for paired runs and cap concurrency against storage bandwidth. Track queued video minutes to plan capacity.",
    quality: "Verify timestamps and label alignment. Split by trip to prevent training overlap. Compare missed detections per labeled pedestrian at a fixed threshold and display sample counts by lighting and weather.",
    recovery: "Checkpoint each shard by snapshot, model and evaluator version. Retry missing shards and quarantine unreadable clips. Withhold the paired comparison until both runs cover the same approved manifest.",
    trade: "Trigger-based sampling saves bandwidth but overrepresents unusual events. Maintain a separate random sample for coverage estimates and report challenge cases separately. Offline replay alone cannot establish road safety."
  },
  {
    id: "healthcare",
    title: "Healthcare Data Warehouse Modernization",
    domain: "Healthcare data migration",
    context: "A health plan wants to move claims reporting from Snowflake to Amazon Redshift without losing adjustments made during migration. A reversed claim must disappear from payable totals while its history remains available for audit.",
    flow: ["Snowflake changes", "Encrypted S3 files", "Redshift staging", "Verified claims views"],
    choices: "Start a Snowflake change stream at the same snapshot used for the initial export. Persist changes in an ordered batch ledger before unloading Parquet to S3. Use Redshift COPY for staging, then apply inserts, updates and deletes in a transaction with the batch checkpoint.",
    scale: "Split the historical load by service month and load files in parallel. Drive incremental ETL by change position so corrections to old claims still arrive. Monitor stream retention and throttle backfills if the change backlog grows.",
    quality: "At a shared cutoff, reconcile claim keys, line counts, row hashes and exact paid amounts by payer and month. Block release on any unexplained difference. Encrypt protected health information with KMS, restrict access by role, mask identifiers and keep patient details out of reconciliation logs.",
    recovery: "Treat zero data loss as a cutover requirement. Pause source writes, queue incoming changes durably, drain through the final watermark and rerun reconciliation. Switch readers only after sign-off. On mismatch, keep Snowflake active and replay failed batches. Retain Snowflake as the write authority during the rollback window so readers can switch back safely.",
    trade: "Running both warehouses increases compute cost and a write pause delays updates. In return, reviewers can compare both systems at the same boundary. Rehearse the switch with a late reversal and a failed load before scheduling cutover."
  },
  {
    id: "operations",
    title: "AI-Ready Operational Data Platform",
    domain: "AWS data infrastructure and ML",
    context: "Operations teams need a common definition of a late order for daily reporting and delay prediction. A model trained on the final delivery status would learn information unavailable when dispatchers make a decision.",
    flow: ["Kinesis + S3 batches", "AWS Glue ETL", "Iceberg on S3", "BI + ML datasets"],
    choices: "Stream order events through Kinesis and land scheduled inventory extracts in S3. Use AWS Glue to normalize both into Iceberg tables. Define order grain, eligible orders and lateness in a dbt semantic layer. Publish versioned feature tables for SageMaker with labels joined only after the prediction window closes.",
    scale: "Partition streams by order ID and monitor consumer lag. Scale Glue workers separately for batch imports. Partition tables by event day and compact small files so frequent writes do not overwhelm analytical scans.",
    quality: "Automate schema, uniqueness, freshness and inventory coverage checks with Glue Data Quality. For each training row, require both event time and data availability time to precede prediction. Quarantine violations and alert the dataset owner before promotion.",
    recovery: "Archive raw events in S3. After a failed job, replay from the last checkpoint and merge by event ID and revision. Keep dashboards and training jobs on the last approved snapshot until checks pass. Record snapshot IDs and feature definitions with each training run.",
    trade: "Streaming keeps order state current, but inventory arrives in batches. Expose both freshness timestamps and flag stale stock. Reusing governed definitions reduces metric drift while separate publication schedules let training wait for complete labels."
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
  const label = study.domain;
  const brief = [
    "# " + study.title,
    "Sneha Bankapalli · Independent architecture proposal · " + label,
    "Design exercise only. No employer affiliation, deployment or measured results.",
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
        <p>Five independent system design proposals. Each explores an engineering decision and its trade-offs. These are design exercises with no employer affiliation or reported production results.</p>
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

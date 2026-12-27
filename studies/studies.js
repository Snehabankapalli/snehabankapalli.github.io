const studies = [
  {
    "id": "robotics",
    "domain": "Robotics telemetry",
    "title": "Real-Time Robotics Data Platform",
    "problem": "I wanted to know how many units a robotic station finished before a shift ended. A reconnect can deliver both retries and a late completion, making the dashboard surprisingly hard to trust.",
    "question": "Can I recover the shift count after a replay? I expected stable completion IDs and production timestamps to outperform a count of messages received before close.",
    "flow": ["Station events", "Kafka log", "Spark windows", "Shift metrics"],
    "design": "Arrival time makes shift reports cheap to finalize. I would instead validate schema versions and station clocks, group by production time and revise provisional totals when delayed records arrive.",
    "method": "I wrote a Python counter for one station. Five synthetic messages include two retries of unit A and a completion from minute 8 delivered at minute 12. I closed the shift at minute 10 and replayed the full input.",
    "result": "Counting arrivals gave 4. After the late record arrived, distinct completion IDs gave the expected 3 units, even on replay. A correct final total still requires waiting for missing events.",
    "scale": "I would partition by station, watch consumer lag and bound deduplication state by the retry window. After an outage, I would restore a checkpoint and reconcile older events against an archived log. Robot control stays local.",
    "next": "First I would simulate clock drift and reused IDs across restarts. Then I would vary the window length and measure correction frequency, memory use and time to a stable shift total."
  },
  {
    "id": "safety",
    "domain": "Safety and compliance analytics",
    "title": "Safety and Compliance Analytics Platform",
    "problem": "I wondered whether a worker could disappear from an overdue safety training report just because they completed the same course last year.",
    "question": "Does joining on worker and course hide renewals? I expected a separate ID for every assignment to preserve an overdue renewal even when a prior completion exists.",
    "flow": ["Training records", "Revision history", "Assignment facts", "Site reports"],
    "design": "A latest-completion table is compact but loses the link to each obligation. I would build one dbt fact per assignment, preserve course and site history, and restrict identifiable records to authorized site reviewers.",
    "method": "I modeled three assignments for two synthetic workers. Only assignment 1 was complete. I compared both joins on day 10, then duplicated the completion and checked the day 8 due-date boundary.",
    "result": "The worker and course join flagged only assignment 3. Assignment IDs flagged 2 and 3. The missing row was the renewal. Under my rule, an assignment due today becomes overdue tomorrow.",
    "scale": "I would refresh affected sites incrementally and index assignment IDs. Duplicate IDs, orphan completions or a mismatch with source totals would block publication. I would keep the last verified report visible with its refresh date during replay.",
    "next": "I would add transfers and revoked completions, then compare incremental runs with a full rebuild. Before using the metric, I would verify local time zones and grace periods with safety reviewers."
  },
  {
    "id": "fleet",
    "domain": "Fleet AI evaluation",
    "title": "Fleet Telemetry and AI Evaluation Platform",
    "problem": "A model can appear to miss fewer pedestrians simply because a difficult scene never made it into the evaluation. I wanted to isolate that effect before comparing models.",
    "question": "Would an apparent improvement survive a comparison on identical scenes? I expected the difference to disappear if the candidate skipped a scene the baseline missed.",
    "flow": ["Redacted events", "Scene manifest", "Paired replay", "Coverage report"],
    "design": "Independent dashboards can publish as soon as each run ends. I would instead pin scene IDs, labels and evaluator versions in a shared manifest and block release decisions when coverage differs.",
    "method": "I used hand-written hit and miss labels for day, rain and night scenes. I omitted night from the candidate, counted misses separately and repeated the count on shared IDs. No model inference was involved.",
    "result": "The baseline missed 2 of 3 scenes and the candidate missed 1 of 2. Both missed 1 of the 2 shared scenes. Pairing exposed the coverage gap but tells me nothing about candidate performance at night.",
    "scale": "I would balance replay shards by clip duration, track queue time and retry missing shards by manifest and model version. Duplicate scene IDs and stale labels would stop the comparison.",
    "next": "I would add a stratified synthetic manifest and inject missing clips by weather. Then I would compare random and trigger-based samples on a licensed public dataset and report uncertainty by scenario."
  },
  {
    "id": "healthcare",
    "domain": "Healthcare data migration",
    "title": "Healthcare Data Warehouse Modernization",
    "problem": "I wanted to see how a claims warehouse migration could pass a financial check while assigning the wrong amounts to individual claims.",
    "question": "Are row counts and payment totals enough for cutover? I expected a key-level comparison to catch a swap that preserves both totals.",
    "flow": ["Source snapshot", "Encrypted staging", "Incremental ETL", "Reporting views"],
    "design": "A single bulk reload simplifies reconciliation but extends downtime. I would pair a snapshot with ordered changes, including deletes, and commit each batch with its checkpoint. I would mask patient identifiers, audit access and test report permissions before redirecting readers.",
    "method": "I swapped 100 and 200 cents between two of three synthetic claims. I compared totals and individual keys, applied the corrections twice and separately tested a missing key paired with an unexpected one.",
    "result": "Both copies held 3 claims totaling 350 cents. Two keys differed. After correction and replay, zero keys differed. This checks a reconciliation rule on in-memory records. A lossless migration still needs a cutover rehearsal.",
    "scale": "I would compare partitions in parallel at a common cutoff. For a zero-data-loss cutover, queue writes durably, drain changes and require exact parity. Keep the source authoritative through rollback and revert readers on any mismatch.",
    "next": "I would inventory dependent reports and time their refreshes. Then I would interrupt a staged migration during a reversal, recover from the checkpoint and verify every queued write before switching readers."
  },
  {
    "id": "operations",
    "domain": "Operational data and machine learning",
    "title": "AI-Ready Operational Data Platform",
    "problem": "I wanted to predict equipment downtime using maintenance history. A technician can enter a repair hours after it happened, so rebuilding yesterday's features today may reveal information the operator never had.",
    "question": "Can a timestamp filter leak future knowledge? I expected a second cutoff on when each record became available to exclude backdated entries.",
    "flow": ["Streams + files", "Spark ETL", "Iceberg tables", "Metrics + features"],
    "design": "A latest-state join is fast but rewrites history. I would combine streaming signals and batch repair logs in versioned object storage. A dbt semantic layer would define downtime consistently, while training snapshots would record both timestamps and the feature version.",
    "method": "I built a Python feature counter with four synthetic repair records. At minute 10, I compared filtering on repair time alone with requiring both timestamps before prediction. One repair at minute 6 arrived at minute 12.",
    "result": "Event time alone counted 3 repairs. Only 2 were available. I also checked that a record arriving exactly at prediction time was excluded. This establishes the cutoff behavior for this fixture, without measuring prediction quality.",
    "scale": "I would partition streams by asset and compact small files to keep scans efficient. Automated checks on schema, unique IDs and freshness would quarantine bad batches. On failure, I would replay raw events and serve the last verified snapshot.",
    "next": "First I would test corrected timestamps and delayed batches. Then I would compare offline features with logged online values and measure freshness and scan cost at different compaction intervals."
  }
];

const headings = {
  question: "Question and hypothesis",
  design: "Design alternatives",
  method: "Python prototype",
  result: "Observed on synthetic data",
  scale: "Scale and recovery",
  next: "What I would test next"
};

function renderStudy(study) {
  return `<details>
    <summary><span><small>${study.domain} · Research</small>${study.title}</span></summary>
    <p>${study.problem}</p>
    <h3>Proposed architecture</h3>
    <ol aria-label="Proposed data flow">${study.flow.map(node => `<li>${node}</li>`).join("")}</ol>
    <dl>${Object.entries(headings).map(([key, heading]) =>
      `<div><dt>${heading}</dt><dd>${study[key]}</dd></div>`).join("")}</dl>
    ${study.id === "healthcare" ? `<p>In a second experiment, I simulated an interrupted batch of claims and checked the recovery against a synthetic source of 100,000 records.</p>
    <a href="https://github.com/Snehabankapalli/snehabankapalli.github.io/tree/main/studies/healthcare">View the recovery tests and in-memory timings ↗</a><br>` : ""}
    <a href="https://github.com/Snehabankapalli/snehabankapalli.github.io/blob/main/studies/benchmarks.md#${study.id}">Benchmark results and code ↗</a><br>
    <a download href="/studies/${study.id}.pdf">↓ Research brief (PDF)</a>
    <a download href="/studies/experiments.py">↓ Python examples (.py)</a>
    <p>Run <code>python3 experiments.py Experiments.test_${study.id}</code> with Python 3. No packages or external data required.</p>
  </details>`;
}

function mobileNavigation() {
  const links = document.querySelector(".nav-links");
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "menu-toggle";
  toggle.textContent = "Menu";
  links.id = "portfolio-links";
  toggle.setAttribute("aria-controls", links.id);
  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    links.classList.toggle("is-open", open);
  }
  setOpen(false);
  links.before(toggle);
  toggle.addEventListener("click", () => setOpen(!links.classList.contains("is-open")));
  document.addEventListener("click", event => {
    if (event.target !== toggle) setOpen(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && links.classList.contains("is-open")) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener("focusin", event => {
    if (!event.target.closest(".nav-shell")) setOpen(false);
  });
}

function organizeProjects() {
  const work = document.querySelector("#work");
  const list = work.querySelector(".project-list");
  const analytics = list.querySelector('a[href$="/fintech-data-platform"]');
  if (analytics) {
    const extra = document.createElement("details");
    extra.className = "additional-projects";
    extra.innerHTML = "<summary>Additional Projects <span>Fintech Analytics Platform</span></summary>";
    extra.append(analytics);
    list.after(extra);
    work.querySelectorAll(".project-index").forEach((number, index) => {
      number.textContent = String(index + 1).padStart(2, "0");
    });
    work.querySelector(".section-label").textContent = "02 / FEATURED PROJECTS · IMPLEMENTED";
  }
  document.querySelector('.nav-links a[href="#work"]').insertAdjacentHTML(
    "afterend", '<a href="#case-studies" class="lab-link">Research Lab</a>'
  );
}

// Wait for the Next.js route announcer to mount before changing the hydrated tree.
function mountStudies() {
  organizeProjects();
  mobileNavigation();
  document.querySelector("#work").insertAdjacentHTML("afterend", `
    <section class="section" id="case-studies">
      <div class="section-label">02B / INDEPENDENT RESEARCH</div>
      <div class="section-heading">
        <h2>Engineering Research Lab</h2>
        <p>Can two reports agree on the total and still be wrong? I start with small Python examples, then test the same questions on up to a million synthetic rows in Spark. I also tested Kafka replay and consumer recovery. The diagrams show proposed architectures.</p>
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

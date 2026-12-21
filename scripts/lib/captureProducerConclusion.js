/**
 * The capture workflow's producer conclusion, read from its jobs rather than from the run: the
 * workflow's own `check-screenshots` job judges the producer, so a run that is red only because
 * that gate failed still published whatever its stages produced.
 */

/** The capture workflow's gate job, which is not a producer stage. */
export const CAPTURE_GATE_JOB = 'check-screenshots';

const FAILED = new Set(['failure', 'timed_out', 'startup_failure']);

/**
 * The producer stages' conclusion: failure when any failed, cancelled when any was, else success.
 *
 * @param {{name: string, conclusion: string|null}[]} jobs The run's jobs, as the jobs API lists them.
 * @returns {'failure'|'cancelled'|'success'} The conclusion.
 */
export function producerConclusion(jobs) {
  const stages = jobs.filter((job) => job?.name !== CAPTURE_GATE_JOB);
  if (stages.some((job) => FAILED.has(job?.conclusion))) return 'failure';
  if (stages.some((job) => job?.conclusion === 'cancelled')) return 'cancelled';
  return 'success';
}

/** The run's jobs, or null when they cannot be read. */
function readRunJobs(run, context) {
  const query = `repos/${context.repo}/actions/runs/${run.id}/jobs?per_page=100`;
  const result = context.runGh(['api', query]);
  if (result?.status === 0) {
    try {
      const { jobs } = JSON.parse(String(result.stdout || '{}'));
      if (Array.isArray(jobs) && jobs.length > 0) return jobs;
    } catch {
      // Unparseable reads as unreadable below.
    }
  }
  console.warn(
    `::warning::Could not read the jobs of ${context.captureWorkflow} run ${run.id}; diagnosing from the run's own conclusion.`
  );
  return null;
}

/**
 * A concluded run whose conclusion is its producer stages', so its gate job's verdict is not
 * mistaken for a failed capture. A successful run, or one whose jobs cannot be read, is unchanged.
 *
 * @param {object} run The concluded run, as the runs list reports it.
 * @param {{runGh: Function, repo: string, captureWorkflow: string}} context The gate context.
 * @returns {object} The run, its conclusion read from its producer stages.
 */
export function withProducerConclusion(run, context) {
  if (run?.conclusion !== 'failure' && run?.conclusion !== 'cancelled') return run;
  const jobs = readRunJobs(run, context);
  return jobs ? { ...run, conclusion: producerConclusion(jobs) } : run;
}

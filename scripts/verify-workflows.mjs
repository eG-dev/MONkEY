import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(root, 'tests/e2e/package.json'));
const YAML = require('yaml');
const readWorkflow = (filename) =>
  YAML.parse(fs.readFileSync(path.join(root, '.github/workflows', filename), 'utf8'), { uniqueKeys: true });
const ci = readWorkflow('ci.yml');
const release = readWorkflow('ghcr-release.yml');
const wikiPublish = readWorkflow('wiki-publish.yml');

function validateWikiWorkflow(workflow) {
  assert.deepEqual(Object.keys(workflow.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(workflow.on.push.branches, ['main']);
  for (const required of [
    'docs/wiki/**',
    'scripts/wiki.mjs',
    'scripts/check-wiki.mjs',
    'tests/e2e/package-lock.json',
    '.github/workflows/wiki-publish.yml',
  ]) {
    assert(workflow.on.push.paths.includes(required), `Missing Wiki publication trigger: ${required}`);
  }
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.deepEqual(Object.keys(workflow.jobs), ['publish']);
  const job = workflow.jobs.publish;
  assert.equal(job.if, "github.ref == 'refs/heads/main' && github.repository == 'eG-dev/MONkEY'");
  assert.deepEqual(job.permissions ?? workflow.permissions, { contents: 'read' });
  assert(!job.env, 'No job-wide credentials');
  const steps = job.steps;
  const checkout = steps.find((step) => step.uses?.startsWith('actions/checkout@'));
  assert.equal(checkout.with['persist-credentials'], false);
  assert.equal(checkout.with['fetch-depth'], 0);
  for (const step of steps) {
    assert(!step.if && !step['continue-on-error'], 'Wiki checks must not be bypassed');
    if (step.uses) assert(/@[a-f0-9]{40}$/.test(step.uses), 'Wiki actions must be pinned');
  }
  const credentialSteps = steps.filter((step) => JSON.stringify(step).includes('secrets.'));
  assert.equal(credentialSteps.length, 1);
  const publisher = credentialSteps[0];
  assert.deepEqual(publisher.env, { WIKI_PUBLISH_TOKEN: '${{ secrets.WIKI_PUBLISH_TOKEN }}' });
  assert.equal(steps.indexOf(publisher), steps.length - 1);
  assert(publisher.run.includes('git ls-remote --exit-code origin refs/heads/main'));
  assert(publisher.run.includes('"$current" != "$GITHUB_SHA"'));
  assert(publisher.run.includes('node scripts/wiki.mjs --publish'));
  assert(!publisher.run.includes('set -x'));
  const validation = steps
    .slice(0, -1)
    .map((step) => step.run ?? '')
    .join('\n');
  for (const command of [
    'npm --prefix tests/e2e ci --ignore-scripts',
    'node scripts/check-wiki.mjs',
    'node scripts/check-docs.mjs',
    'node scripts/verify-workflows.mjs',
    'node scripts/wiki.mjs',
  ]) {
    assert(validation.includes(command), `Missing pre-publication check: ${command}`);
  }
  assert(!validation.includes('--publish'));
}

validateWikiWorkflow(wikiPublish);
for (const mutate of [
  (workflow) => {
    workflow.permissions.packages = 'write';
  },
  (workflow) => {
    workflow.on.pull_request_target = {};
  },
  (workflow) => {
    workflow.jobs.publish.if = "github.ref == 'refs/heads/main'";
  },
  (workflow) => {
    workflow.jobs.publish.steps[0].env = { TOKEN: '${{ secrets.WIKI_PUBLISH_TOKEN }}' };
  },
  (workflow) => {
    workflow.jobs.publish.steps[3]['continue-on-error'] = true;
  },
]) {
  const changed = structuredClone(wikiPublish);
  mutate(changed);
  assert.throws(() => validateWikiWorkflow(changed), 'Unsafe Wiki publication change was accepted');
}
assert(ci.jobs.repository.steps.some((step) => step.run === 'node scripts/check-wiki.mjs'));
console.log('PASS: validated main-only Wiki publication, isolated credential step and read-only PR checks; 5 unsafe changes rejected');

function validateWorkflows(verification, publication) {
  assert.deepEqual(verification.permissions, { contents: 'read' });
  assert(!JSON.stringify(verification).includes('secrets.'), 'Verification must remain secret-free');
  assert(!Object.hasOwn(verification.on, 'pull_request_target'), 'Do not verify untrusted code with trusted PR permissions');
  assert(Object.hasOwn(verification.on, 'pull_request'));
  assert(verification.on.push.branches.includes('main'));
  for (const trigger of [verification.on.push, verification.on.pull_request]) {
    assert(!trigger.paths && !trigger['paths-ignore'], 'All contributions must receive verification');
  }
  for (const job of Object.values(verification.jobs)) {
    assert.deepEqual(job.permissions ?? verification.permissions, { contents: 'read' });
    assert.equal(job.if, job === verification.jobs.image ? '${{ always() }}' : undefined);
    assert(!job['continue-on-error'], 'Verification jobs must not bypass failures');
  }
  assert.deepEqual(Object.keys(verification.jobs).sort(), ['builds', 'candidate', 'e2e', 'image', 'repository']);
  const repository = verification.jobs.repository;
  const builds = verification.jobs.builds;
  const { candidate, e2e, image } = verification.jobs;
  assert(!repository.needs && !builds.needs, 'Repository checks and application builds must run independently');
  assert.deepEqual([...candidate.needs].sort(), ['builds', 'repository'], 'Image verification must wait for all checks');
  assert.equal(repository['runs-on'], 'ubuntu-26.04');
  const scriptTests = repository.steps.find(
    (step) => step.run === 'node --test tests/scripts/migration-layout.test.mjs tests/scripts/prerelease.test.mjs',
  );
  assert(scriptTests && !scriptTests.if && !scriptTests['continue-on-error'], 'Repository checks must run script safety tests');
  for (const [job, commands] of [
    [
      repository,
      [
        'npm run check:about',
        'node scripts/verify-workflows.mjs',
        'node scripts/test-migration-layout.mjs',
        'node scripts/check-wiki.mjs',
        'node scripts/check-docs.mjs',
        'npm run check:catalogs',
        'npm audit --audit-level=high',
        'npm --prefix tests/e2e audit --audit-level=high',
      ],
    ],
    [
      builds,
      [
        'dotnet build PocketMonkey.slnx --configuration Release -p:RestoreLockedMode=true',
        'npm run build',
        'npm --prefix tests/e2e run check',
      ],
    ],
  ]) {
    for (const command of commands) {
      const step = job.steps.find((item) => item.run?.includes(command));
      assert(step && !step.if && !step['continue-on-error'], `Missing required check: ${command}`);
    }
  }
  assert.equal(e2e.needs, 'candidate');
  assert.deepEqual(image.needs, ['candidate', 'e2e']);
  assert.deepEqual(e2e.strategy.matrix, { shard: '${{ fromJSON(needs.candidate.outputs.shards) }}' });
  assert.equal(candidate.outputs.shards, '${{ steps.suite.outputs.shards }}');
  assert.equal(candidate.outputs.artifact_id, '${{ steps.candidate.outputs.artifact-id }}');
  function requiredSteps(job, names) {
    let previous = -1;
    for (const name of names) {
      const index = job.steps.findIndex((step) => (step.run ?? step.uses ?? '').includes(name));
      assert(index > previous, `Missing or out-of-order step: ${name}`);
      assert(!job.steps[index].if && !job.steps[index]['continue-on-error']);
      previous = index;
    }
  }
  requiredSteps(candidate, ['run build:image', 'docker save', 'actions/upload-artifact@']);
  requiredSteps(e2e, [
    'actions/setup-dotnet@',
    'dotnet build tests/integration/RuntimeChecks/RuntimeChecks.csproj --configuration Release -p:RestoreLockedMode=true',
    'actions/download-artifact@',
    'docker load',
    'npm --prefix tests/e2e test',
  ]);
  assert.equal(e2e.steps.find((step) => step.uses?.startsWith('actions/setup-dotnet@')).with['global-json-file'], 'global.json');
  const [gate, download, artifact] = image.steps;
  assert.equal(gate.run, 'test "$CANDIDATE_RESULT" = success && test "$E2E_RESULT" = success');
  assert.deepEqual(gate.env, { CANDIDATE_RESULT: '${{ needs.candidate.result }}', E2E_RESULT: '${{ needs.e2e.result }}' });
  assert(!gate.if && !gate['continue-on-error']);
  assert.equal(download.if, '${{ inputs.export_image }}');
  for (const step of [download, e2e.steps.find((step) => step.uses?.startsWith('actions/download-artifact@'))]) {
    assert(step.uses.startsWith('actions/download-artifact@') && !step['continue-on-error']);
    assert.equal(step.with['artifact-ids'], '${{ needs.candidate.outputs.artifact_id }}');
    assert.equal(step.with.path, '.local/rehearsal');
  }
  assert.equal(artifact.if, '${{ success() && inputs.export_image }}');
  assert(!artifact['continue-on-error'] && artifact.uses.startsWith('actions/upload-artifact@'));
  assert.equal(artifact.with.name, 'verified-image-${{ github.run_attempt }}');
  assert.equal(artifact.with.path, download.with.path);
  assert.equal(artifact.with['if-no-files-found'], 'error');
  assert.equal(image.outputs.artifact_id, '${{ steps.verified.outputs.artifact-id }}');
  assert.equal(artifact.id, 'verified');
  assert.equal(verification.on.workflow_call.outputs.artifact_id.value, '${{ jobs.image.outputs.artifact_id }}');
  for (const [workflow, reference] of [
    [verification, /@v[0-9]+(?:\.[0-9]+){0,2}$/],
    [publication, /@[a-f0-9]{40}$/],
  ]) {
    for (const job of Object.values(workflow.jobs)) {
      for (const step of job.steps ?? []) {
        if (step.uses) assert(reference.test(step.uses), `Unexpected action reference: ${step.uses}`);
      }
    }
  }

  assert.deepEqual(Object.keys(publication.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(publication.on.push.tags, ['v*']);
  assert.deepEqual(publication.permissions, { contents: 'read' });
  assert.deepEqual(publication.jobs.identity.permissions ?? publication.permissions, { contents: 'read' });
  assert.equal(publication.concurrency['cancel-in-progress'], false);
  const identity = publication.jobs.identity.steps.map((step) => step.run ?? '').join('\n');
  assert(identity.includes('GITHUB_REF_PROTECTED') && identity.includes('merge-base --is-ancestor'));
  const tagRules = publication.jobs.identity.steps.find((step) => step.id === 'tag_rules');
  assert(
    tagRules &&
      tagRules.run.includes('index("creation")') &&
      tagRules.run.includes('index("update")') &&
      tagRules.run.includes('index("deletion")'),
  );
  const verificationJob = publication.jobs.verify;
  assert.equal(verificationJob.uses, './.github/workflows/ci.yml');
  assert.deepEqual(verificationJob.permissions, { contents: 'read' });
  assert(!verificationJob.secrets);
  assert.equal(verificationJob.with.export_image, true);
  assert.equal(verificationJob.with.release_tag, '${{ github.ref_name }}');
  const attester = publication.jobs.attest;
  assert.deepEqual(attester.needs, ['identity', 'verify']);
  assert.deepEqual(attester.permissions, { actions: 'read', contents: 'read', attestations: 'write', 'id-token': 'write' });
  assert(attester.steps.every((step) => !step.if && !step['continue-on-error']));
  assert.equal(attester.steps[0].with['artifact-ids'], '${{ needs.verify.outputs.artifact_id }}');
  assert.equal(attester.steps[0].with.path, '${{ runner.temp }}/release-candidate');
  assert(attester.steps[2].uses.startsWith('actions/attest-build-provenance@'));
  assert.equal(attester.steps[2].with['subject-path'], '${{ runner.temp }}/release-bundle.tar');
  assert(attester.steps[3].uses.startsWith('actions/upload-artifact@'));
  assert.equal(attester.outputs.artifact_id, '${{ steps.bundle.outputs.artifact-id }}');
  assert.equal(attester.outputs.digest, '${{ steps.identity.outputs.digest }}');
  assert.equal(attester.outputs.attempt, '${{ steps.identity.outputs.attempt }}');
  const publisher = publication.jobs.publish;
  assert(['identity', 'verify', 'attest', 'draft'].every((dependency) => publisher.needs.includes(dependency)));
  assert(!publisher.if || publisher.if.replace(/[${}\s]/g, '') === 'success()');
  assert.equal(publisher.environment.name ?? publisher.environment, 'release');
  assert.deepEqual(publisher.concurrency, {
    group: 'ghcr-publish-${{ github.repository }}',
    'cancel-in-progress': false,
    queue: 'max',
  });
  assert.deepEqual(publisher.permissions, { actions: 'read', attestations: 'read', contents: 'write', packages: 'write' });
  assert.deepEqual(publication.jobs.draft.permissions, { contents: 'write' });
  assert(['verify', 'attest'].every((dependency) => publication.jobs.draft.needs.includes(dependency)));
  assert(publisher.steps.filter((step) => step.uses).length === 1);
  const exactDownload = publisher.steps.find((step) => step.id === 'download');
  assert(exactDownload.uses.startsWith('actions/download-artifact@'));
  assert(!exactDownload.if && !exactDownload['continue-on-error']);
  assert.equal(exactDownload.with['artifact-ids'], '${{ needs.attest.outputs.artifact_id }}');
  assert.equal(exactDownload.with.path, '${{ runner.temp }}/release-download');
  assert.equal(publisher.env.ARTIFACT_ID, '${{ needs.attest.outputs.artifact_id }}');
  assert.equal(publisher.env.BUNDLE_DIGEST, '${{ needs.attest.outputs.digest }}');
  assert.equal(publisher.env.BUNDLE_ATTEMPT, '${{ needs.attest.outputs.attempt }}');
  const scripts = publisher.steps.map((step) => step.run ?? '');
  const source = scripts.join('\n');
  const releaseCommand = scripts.find((script) => /gh api --method PATCH\b/.test(script)) ?? '';
  assert(releaseCommand.includes('--argjson prerelease "$PRERELEASE"'));
  assert(releaseCommand.includes('make_latest: (if $prerelease then "false" else "legacy" end)'));
  assert(!/\bdocker\s+(build|buildx)\b/.test(source), 'Publish the tested image without rebuilding');
  for (const evidence of [
    'required_reviewers',
    'GITHUB_RUN_ID',
    'sha256sum --check',
    'org.opencontainers.image.revision',
    'org.pocketmonkey.build.dirty',
    '.config.digest',
  ]) {
    assert(source.includes(evidence), `Missing publication protection: ${evidence}`);
  }
  const approval = publisher.steps.find((step) => step.id === 'access').run;
  assert(
    ['access', 'provenance'].every((id) => {
      const step = publisher.steps.find((item) => item.id === id);
      return step && !step.if && !step['continue-on-error'];
    }),
  );
  assert(approval.includes('test "$BUNDLE_ATTEMPT" = "$GITHUB_RUN_ATTEMPT"'));
  assert(approval.includes('actions/runs/$GITHUB_RUN_ID/approvals'));
  assert(approval.includes('.state == "approved"'));
  assert(!approval.includes('.comment'));
  const provenance = publisher.steps.find((step) => step.id === 'provenance').run;
  for (const required of [
    'gh attestation verify',
    '--cert-identity',
    '--source-ref',
    '--source-digest',
    '--deny-self-hosted-runners',
    'sha256sum --check',
    'GitHub CLI 2.102.0 or later',
  ]) {
    assert(provenance.includes(required), `Missing provenance protection: ${required}`);
  }
  assert(provenance.includes('https://github.com/$GH_REPO/.github/workflows/ghcr-release.yml@refs/tags/$RELEASE_TAG'));
  assert(provenance.indexOf('gh attestation verify') < provenance.indexOf('tar --extract'));
  const aliasStep = publisher.steps.find((step) => step.id === 'aliases');
  assert(aliasStep && aliasStep.if === "${{ needs.identity.outputs.prerelease == 'false' }}");
  assert(publisher.steps.indexOf(aliasStep) > publisher.steps.findIndex((step) => step.id === 'anonymous'));
  assert(publisher.steps.indexOf(aliasStep) < publisher.steps.findIndex((step) => step.id === 'assets'));
  assert(aliasStep.run.includes('for alias in "$major.$minor" "$major" latest'));
  assert(aliasStep.run.includes('test "$existing_digest" = "$DIGEST"'));
  assert(aliasStep.run.includes('test "$actual_digest" = "$DIGEST"'));
  for (const step of publisher.steps) {
    const pushes = [...(step.run ?? '').matchAll(/^\s*docker\s+push\s+(.+)$/gm)];
    assert(
      pushes.every((match) =>
        step.id === 'push'
          ? /^['"]?\$IMAGE:\$VERSION['"]?\s*$/.test(match[1])
          : step.id === 'aliases' && /^['"]?\$IMAGE:\$alias['"]?\s*$/.test(match[1]),
      ),
      'Only the immutable version and guarded stable aliases may be pushed',
    );
  }
  let previous = -1;
  for (const command of [
    /gh attestation verify\b/,
    /docker load\b/,
    /docker push\b/,
    /docker --config\s+["']?\$anonymous["']?\s+pull\s+["']?\$IMAGE@\$DIGEST/,
    /gh api --method PATCH\b/,
  ]) {
    const index = scripts.findIndex((script) => command.test(script));
    assert(index > previous, `Missing or premature publication operation: ${command}`);
    previous = index;
  }
}

validateWorkflows(ci, release);
for (const mutate of [
  (workflow) => {
    workflow.jobs.verify.permissions.packages = 'write';
  },
  (workflow) => {
    workflow.jobs.publish.environment.name = 'unprotected';
  },
  (workflow) => {
    workflow.jobs.publish.needs = ['identity', 'draft'];
  },
  (workflow) => {
    workflow.jobs.publish.steps.push({ run: 'docker build .' });
  },
  (workflow) => {
    workflow.jobs.publish.steps.push({ run: 'docker push "$IMAGE:latest"' });
  },
  (workflow) => {
    workflow.jobs.identity.steps.find((step) => step.uses).uses = 'actions/checkout@v7';
  },
  (workflow) => {
    workflow.jobs.publish.steps.find((step) => step.id === 'aliases').if = undefined;
  },
  (workflow) => {
    delete workflow.jobs.publish.concurrency;
  },
  (workflow) => {
    workflow.jobs.attest.steps[0].with['artifact-ids'] = 'untrusted';
  },
  (workflow) => {
    workflow.jobs.publish.steps.find((step) => step.id === 'download').with['artifact-ids'] = 'untrusted';
  },
  (workflow) => {
    workflow.jobs.publish.steps.find((step) => step.id === 'provenance').run = workflow.jobs.publish.steps
      .find((step) => step.id === 'provenance')
      .run.replace('--source-digest', '--ignored-digest');
  },
  (workflow) => {
    workflow.jobs.publish.steps.find((step) => step.id === 'provenance').run = workflow.jobs.publish.steps
      .find((step) => step.id === 'provenance')
      .run.replace('ghcr-release.yml', 'other.yml');
  },
  (workflow) => {
    workflow.jobs.publish.steps.find((step) => step.id === 'access').run = workflow.jobs.publish.steps
      .find((step) => step.id === 'access')
      .run.replace('.state == "approved"', 'true');
  },
  (workflow) => {
    workflow.jobs.identity.steps = workflow.jobs.identity.steps.filter((step) => step.id !== 'tag_rules');
  },
]) {
  const changed = structuredClone(release);
  mutate(changed);
  assert.throws(() => validateWorkflows(ci, changed), 'Unsafe publication change was accepted');
}
for (const mutate of [
  (workflow) => {
    workflow.jobs.candidate.needs = ['builds'];
  },
  (workflow) => {
    workflow.jobs.builds.if = '${{ false }}';
  },
  (workflow) => {
    workflow.jobs.repository.steps.find((step) => step.run?.includes('check:catalogs'))['continue-on-error'] = true;
  },
  (workflow) => {
    workflow.jobs.candidate.steps.find((step) => step.run?.includes('docker save')).if = '${{ always() }}';
  },
  (workflow) => {
    workflow.jobs.e2e.steps = workflow.jobs.e2e.steps.filter((step) => !step.run?.includes('RuntimeChecks.csproj'));
  },
  (workflow) => {
    workflow.jobs.repository['runs-on'] = 'windows-2025';
  },
  (workflow) => {
    workflow.jobs.repository.steps.find((step) => step.run?.includes('tests/scripts/prerelease.test.mjs'))['continue-on-error'] = true;
  },
  (workflow) => {
    workflow.jobs.repository.steps.find((step) => step.uses).uses = 'actions/checkout@main';
  },
]) {
  const changed = structuredClone(ci);
  mutate(changed);
  assert.throws(() => validateWorkflows(changed, release), 'Unsafe CI split was accepted');
}
console.log('PASS: read-only verification, pinned release actions and protected same-artifact publishing; 14 unsafe changes rejected');
console.log('PASS: parallel checks and builds gate image testing and export; 8 unsafe CI changes rejected');

const selector = ci.jobs.candidate.steps.find((step) => Object.hasOwn(step.env ?? {}, 'FULL_E2E'));
assert(selector && selector.if === undefined, 'Production-image verification must always run');
assert(!selector['continue-on-error'], 'Production-image verification failures must fail the job');
assert.equal(selector.env.FULL_E2E, "${{ contains(github.event.pull_request.labels.*.name, 'full-e2e') }}");
assert.equal(selector.env.EXPORT_IMAGE, '${{ inputs.export_image }}');
assert.equal(selector.env.RELEASE_TAG, '${{ inputs.release_tag }}');
assert(['synchronize', 'labeled', 'unlabeled'].every((activity) => ci.on.pull_request.types.includes(activity)));
const bash =
  process.platform === 'win32'
    ? path.resolve(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe')
    : 'bash';

const tagRulesStep = release.jobs.identity.steps.find((step) => step.id === 'tag_rules');
const tagRulesFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-tag-rules-'));
try {
  for (const [name, types, include, exclude, succeeds] of [
    ['protected tags', ['creation', 'update', 'deletion'], ['refs/tags/v*'], [], true],
    ['unprotected creation', ['update', 'deletion'], ['refs/tags/v*'], [], false],
    ['unprotected update', ['creation', 'deletion'], ['refs/tags/v*'], [], false],
    ['unprotected deletion', ['creation', 'update'], ['refs/tags/v*'], [], false],
    ['different pattern', ['creation', 'update', 'deletion'], ['refs/tags/release-*'], [], false],
    ['excluded tags', ['creation', 'update', 'deletion'], ['refs/tags/v*'], ['refs/tags/v1*'], false],
  ]) {
    const ruleset = { conditions: { ref_name: { include, exclude } }, rules: types.map((type) => ({ type })) };
    const result = spawnSync(
      bash,
      [
        '-e',
        '-o',
        'pipefail',
        '-c',
        `
      function jq() { command "$JQ_EXECUTABLE" "$@"; }
      function gh() {
        if test "$2" = --paginate; then echo '[[{"id":123,"target":"tag","enforcement":"active"}]]'
        else printf '%s' "$RULESET"; fi
      }
      ${tagRulesStep.run}
    `,
      ],
      {
        cwd: tagRulesFixture,
        encoding: 'utf8',
        env: {
          ...process.env,
          JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
          GITHUB_REPOSITORY: 'fixture/repo',
          RUNNER_TEMP: '.',
          RULESET: JSON.stringify(ruleset),
        },
      },
    );
    assert.ifError(result.error);
    assert.equal(result.status === 0, succeeds, `${name}: ${result.stderr}`);
  }
} finally {
  fs.rmSync(tagRulesFixture, { recursive: true, force: true });
}
console.log('PASS: release tags require an active ruleset restricting creation, update and deletion');

const identityStep = release.jobs.identity.steps.find((step) => step.id === 'identity');
const identityFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-release-identity-'));
try {
  for (const [version, tag, protectedRef, tags, expected] of [
    ['1.0.0', 'v1.0.0', 'true', 'v1.0.0\nv0.9.0\nv0.8.0-beta', ['false', 'v0.9.0']],
    ['1.0.0-beta.2', 'v1.0.0-beta.2', 'true', 'v1.0.0-beta.2\nv1.0.0-beta.1', ['true', 'v1.0.0-beta.1']],
    ['1.0.0', 'v1.0.0-beta.1', 'true', '', null],
    ['1.0.0', 'v1.0.0', 'false', '', null],
    ['01.0.0', 'v01.0.0', 'true', '', null],
  ]) {
    fs.writeFileSync(path.join(identityFixture, 'package.json'), JSON.stringify({ version }));
    const result = spawnSync(
      bash,
      [
        '-e',
        '-o',
        'pipefail',
        '-c',
        `
      function git() {
        case "$1" in
          rev-parse) printf '%s\\n' "$GITHUB_SHA" ;;
          merge-base) return 0 ;;
          tag) printf '%s\\n' "$TAGS" ;;
          *) return 1 ;;
        esac
      }
      ${identityStep.run}
    `,
      ],
      {
        cwd: identityFixture,
        encoding: 'utf8',
        env: {
          ...process.env,
          GITHUB_OUTPUT: 'identity-output',
          GITHUB_REF_TYPE: 'tag',
          GITHUB_REF_PROTECTED: protectedRef,
          GITHUB_REF_NAME: tag,
          GITHUB_SHA: 'fixture-revision',
          GITHUB_REPOSITORY: 'eG-dev/MONkEY',
          TAGS: tags,
        },
      },
    );
    assert.ifError(result.error);
    if (expected) {
      assert.equal(result.status, 0, result.stderr);
      const output = fs.readFileSync(path.join(identityFixture, 'identity-output'), 'utf8');
      assert(output.includes(`prerelease=${expected[0]}\n`));
      assert(output.includes(`previous_tag=${expected[1]}\n`));
      fs.unlinkSync(path.join(identityFixture, 'identity-output'));
    } else {
      assert.notEqual(result.status, 0, `${version} at ${tag} unexpectedly passed`);
    }
  }
} finally {
  fs.rmSync(identityFixture, { recursive: true, force: true });
}
console.log('PASS: protected stable and prerelease tag identities select matching release types and baselines');

const draftStep = release.jobs.draft.steps.find((step) => step.run?.includes('gh release create'));
const assetsStep = release.jobs.publish.steps.find((step) => step.id === 'assets');
const releaseFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-release-metadata-'));
try {
  for (const [prerelease, releases, succeeds, creates] of [
    ['false', [], true, true],
    ['true', [], true, true],
    ['false', [{ tag_name: 'v1.0.0', draft: true, prerelease: false }], true, false],
    ['true', [{ tag_name: 'v1.0.0', draft: true, prerelease: true }], true, false],
    ['false', [{ tag_name: 'v1.0.0', draft: true, prerelease: true }], false, false],
    ['false', [{ tag_name: 'v1.0.0', draft: false, prerelease: false }], false, false],
  ]) {
    const createPath = path.join(releaseFixture, 'created');
    if (fs.existsSync(createPath)) fs.unlinkSync(createPath);
    const result = spawnSync(
      bash,
      [
        '-e',
        '-o',
        'pipefail',
        '-c',
        `
      function jq() { command "$JQ_EXECUTABLE" "$@"; }
      function gh() {
        if test "$1" = api; then printf '%s' "$RELEASES"
        elif test "$1" = release && test "$2" = create; then printf '%s\\n' "$@" > created
        else return 1; fi
      }
      ${draftStep.run}
    `,
      ],
      {
        cwd: releaseFixture,
        encoding: 'utf8',
        env: {
          ...process.env,
          JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
          RELEASES: JSON.stringify([releases]),
          GH_REPO: 'fixture/repo',
          RELEASE_TAG: 'v1.0.0',
          VERSION: '1.0.0',
          REVISION: 'fixture',
          PREVIOUS_TAG: 'v0.9.0',
          PRERELEASE: prerelease,
        },
      },
    );
    assert.ifError(result.error);
    assert.equal(result.status === 0, succeeds, result.stderr);
    assert.equal(fs.existsSync(createPath), creates);
    if (creates) {
      const args = fs.readFileSync(createPath, 'utf8').trim().split('\n');
      assert.equal(args.includes('--prerelease'), prerelease === 'true');
      assert(args.includes('--notes-start-tag') && args.includes('v0.9.0'));
    }
  }
  fs.writeFileSync(path.join(releaseFixture, 'notes.md'), 'Reviewed notes');
  for (const prerelease of ['true', 'false']) {
    const result = spawnSync(
      bash,
      [
        '-e',
        '-o',
        'pipefail',
        '-c',
        `
      function jq() { command "$JQ_EXECUTABLE" "$@"; }
      function gh() {
        if test "$1" = release && test "$2" = view; then echo 123
        elif test "$1" = api; then cat > payload.json
        else return 1; fi
      }
      ${assetsStep.run.slice(assetsStep.run.indexOf('release_id='))}
    `,
      ],
      {
        cwd: releaseFixture,
        encoding: 'utf8',
        env: {
          ...process.env,
          JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
          PRERELEASE: prerelease,
          GH_REPO: 'fixture/repo',
          RELEASE_TAG: 'v1.0.0',
          IMAGE: 'fixture',
          DIGEST: 'fixture',
          GITHUB_STEP_SUMMARY: 'summary',
        },
      },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(releaseFixture, 'payload.json'))), {
      draft: false,
      prerelease: prerelease === 'true',
      body: 'Reviewed notes',
      make_latest: prerelease === 'true' ? 'false' : 'legacy',
    });
  }
} finally {
  fs.rmSync(releaseFixture, { recursive: true, force: true });
}
console.log('PASS: stable and prerelease drafts, mismatch rejection and final release metadata');

const reviewStep = release.jobs.draft.steps.find((step) => step.id === 'candidate_review');
assert(reviewStep, 'Missing pre-approval candidate review summary');
assert(release.jobs.draft.needs.includes('verify'));
assert(!release.jobs.draft.environment, 'The candidate instructions must be available before environment approval');
assert(!release.jobs.draft.env.GH_TOKEN, 'Keep draft credentials scoped to release metadata preparation');
assert(!reviewStep.env && !reviewStep.if && !reviewStep['continue-on-error']);
const reviewFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-candidate-summary-'));
try {
  const summaryPath = path.join(reviewFixture, 'summary.md');
  const revision = 'a'.repeat(40);
  const result = spawnSync(
    bash,
    ['-e', '-o', 'pipefail', '-c', 'function gh() { return 99; }\nfunction docker() { return 99; }\n' + reviewStep.run],
    {
      cwd: reviewFixture,
      encoding: 'utf8',
      env: {
        ...process.env,
        GH_REPO: 'eG-dev/MONkEY',
        RELEASE_TAG: 'v0.1.0-beta.3',
        VERSION: '0.1.0-beta.3',
        REVISION: revision,
        GITHUB_RUN_ID: '123456',
        GITHUB_RUN_ATTEMPT: '2',
        GITHUB_STEP_SUMMARY: summaryPath,
        ARTIFACT_ID: '987',
        BUNDLE_DIGEST: 'b'.repeat(64),
        BUNDLE_ATTEMPT: '2',
      },
    },
  );
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  const summary = fs.readFileSync(summaryPath, 'utf8');
  assert(summary.includes('https://github.com/eG-dev/MONkEY/actions/runs/123456'));
  assert(summary.includes('(attempt 2)'));
  assert(summary.includes('Version: 0.1.0-beta.3'));
  assert(summary.includes(`Source: \`${revision}\``));
  assert(
    summary.includes(
      `https://github.com/eG-dev/MONkEY/blob/${revision}/docs/wiki/maintainers/Builds-and-Releases.md#review-before-approval`,
    ),
  );
  assert(summary.includes(`SHA-256 \`${'b'.repeat(64)}\``));
  assert(summary.includes('After reviewing this bundle and the draft release, approve the release environment.'));
  assert(summary.includes('A rerun or changed artifact requires fresh review.'));
} finally {
  fs.rmSync(reviewFixture, { recursive: true, force: true });
}
console.log('PASS: actual pre-approval summary identifies the candidate run, attempt, source and review guidance without lifecycle calls');

const approvalStep = release.jobs.publish.steps.find((step) => step.id === 'access');
const approvalDigest = 'b'.repeat(64);
for (const [name, approvals, attempt, succeeds] of [
  ['free-text approval', [{ state: 'approved', comment: 'Release approved', environments: [{ name: 'Release' }] }], '2', true],
  ['empty approval comment', [{ state: 'approved', comment: '', environments: [{ name: 'Release' }] }], '2', true],
  ['wrong environment', [{ state: 'approved', comment: '', environments: [{ name: 'other' }] }], '2', false],
  ['rejected review', [{ state: 'rejected', comment: '', environments: [{ name: 'release' }] }], '2', false],
  ['publishing-only rerun', [{ state: 'approved', comment: '', environments: [{ name: 'release' }] }], '3', false],
  ['missing approval', [], '2', false],
]) {
  const result = spawnSync(
    bash,
    [
      '-e',
      '-o',
      'pipefail',
      '-c',
      `
    function jq() { command "$JQ_EXECUTABLE" "$@"; }
    function curl() {
      if [[ "$PUBLIC_SOURCE_FAILURE" = true ]]; then
        printf '%s\\n' 'API rate limit exceeded' > "$RUNNER_TEMP/public-source-response"
        return 22
      fi
    }
    function gh() {
      if test "$1" = api && [[ "$2" = */environments/release ]]; then echo true
      elif test "$1" = api && [[ "$2" = */approvals ]]; then printf '%s' "$APPROVALS"
      elif test "$1" = release && test "$2" = view; then echo '{"isDraft":true,"isPrerelease":false}'
      else return 1; fi
    }
    ${approvalStep.run}
  `,
    ],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
        APPROVALS: JSON.stringify(approvals),
        RUNNER_TEMP: process.env.TEMP ?? tmpdir(),
        PUBLIC_SOURCE_FAILURE: 'false',
        GH_REPO: 'fixture/repo',
        REVISION: 'fixture',
        RELEASE_TAG: 'v1.0.0',
        PRERELEASE: 'false',
        GITHUB_RUN_ID: '123456',
        GITHUB_RUN_ATTEMPT: attempt,
        ARTIFACT_ID: '987',
        BUNDLE_DIGEST: approvalDigest,
        BUNDLE_ATTEMPT: '2',
      },
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status === 0, succeeds, `${name}: ${result.stderr}`);
}
console.log('PASS: release environment approvals accept free text and publishing-only reruns are rejected');

const publicSourceFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-public-source-'));
try {
  const result = spawnSync(
    bash,
    [
      '-e',
      '-o',
      'pipefail',
      '-c',
      `
    function gh() { echo true; }
    function curl() {
      printf '%s\\n' 'API rate limit exceeded' > "$RUNNER_TEMP/public-source-response"
      return 22
    }
    ${approvalStep.run}
  `,
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, RUNNER_TEMP: publicSourceFixture, GH_REPO: 'fixture/repo', REVISION: 'fixture' },
    },
  );
  assert.ifError(result.error);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Could not verify anonymous access to the release source/);
  assert.match(result.stderr, /API rate limit exceeded/);
} finally {
  fs.rmSync(publicSourceFixture, { recursive: true, force: true });
}
console.log('PASS: anonymous source check fails closed and reports the GitHub response');

for (const [event, full, exported, tag, command] of [
  ['pull_request', 'false', 'false', '', 'run test:smoke'],
  ['pull_request', 'true', 'false', '', 'test'],
  ['pull_request', 'false', 'true', '', 'test'],
  ['pull_request', 'false', 'false', 'v0.1.0-beta.1', 'test'],
  ['push', 'false', 'false', '', 'test'],
  ['workflow_dispatch', 'false', 'false', '', 'test'],
  ['workflow_call', 'false', 'false', '', 'test'],
]) {
  const output = fs.mkdtempSync(path.join(tmpdir(), 'monkey-shards-'));
  try {
    const file = path.join(output, 'outputs');
    const result = spawnSync(bash, ['-e', '-c', selector.run], {
      cwd: output,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_OUTPUT: 'outputs', GITHUB_EVENT_NAME: event, FULL_E2E: full, EXPORT_IMAGE: exported, RELEASE_TAG: tag },
    });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    const shards = JSON.parse(
      fs
        .readFileSync(file, 'utf8')
        .trim()
        .replace(/^shards=/, ''),
    );
    assert.deepEqual(shards, command === 'test' ? ['1/3', '2/3', '3/3'] : ['smoke']);
    const runner = ci.jobs.e2e.steps.find((step) => step.env?.SHARD === '${{ matrix.shard }}');
    for (const shard of shards) {
      const run = spawnSync(bash, ['-e', '-c', 'function npm() { echo "$*"; }\n' + runner.run], {
        encoding: 'utf8',
        env: { ...process.env, SHARD: shard },
      });
      assert.equal(run.status, 0);
      assert.equal(run.stdout.trim(), '--prefix tests/e2e ' + (shard === 'smoke' ? command : 'test -- --shard=' + shard));
    }
  } finally {
    fs.rmSync(output, { recursive: true, force: true });
  }
}
console.log('PASS: actual smoke/full shell selection for 7 PR, main, manual and release/export contexts');

const aliasStep = release.jobs.publish.steps.find((step) => step.id === 'aliases');
const aliasDigest = `sha256:${'a'.repeat(64)}`;
const newDigest = `sha256:${'b'.repeat(64)}`;
const aliasCases = [
  ['new aliases', {}, ['1.0', '1', 'latest'], true],
  ['older aliases', { '1.0': '1.0.0', 1: '1.0.0', latest: '0.9.0' }, ['1.0', '1', 'latest'], true],
  ['newer aliases', { '1.0': '1.0.9', 1: '1.1.0', latest: '2.0.0' }, [], true],
  ['equal matching aliases', { '1.0': '1.0.1', 1: '1.0.1', latest: '1.0.1' }, [], true, newDigest],
  ['equal conflicting alias', { '1.0': '1.0.1' }, [], false],
  ['invalid alias version', { '1.0': 'not-a-version' }, [], false],
  ['alias outside its version line', { '1.0': '1.1.0' }, [], false],
  ['registry error', { '1.0': 'error' }, [], false],
];
const aliasFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-aliases-'));
try {
  fs.mkdirSync(path.join(aliasFixture, 'verified'));
  fs.writeFileSync(path.join(aliasFixture, 'verified', 'image.json'), JSON.stringify([{ Id: 'image-id' }]));
  for (const [name, aliases, expectedPushes, succeeds, existingDigest = aliasDigest] of aliasCases) {
    for (const file of fs.readdirSync(aliasFixture)) {
      if (file.startsWith('pushed-') || file === 'pushes') fs.unlinkSync(path.join(aliasFixture, file));
    }
    const mocks = `
      function jq() { command "$JQ_EXECUTABLE" "$@"; }
      function docker() {
        case "$1" in
          login|logout|tag) return 0 ;;
          push) alias=\${2##*:}; printf '%s\\n' "$alias" >> pushes; touch "pushed-$alias" ;;
          *) return 1 ;;
        esac
      }
      function curl() {
        local output= headers= url= version= digest= status=200
        while test "$#" -gt 0; do
          case "$1" in
            --output) output=$2; shift 2 ;;
            --dump-header) headers=$2; shift 2 ;;
            --write-out|--header|--user) shift 2 ;;
            http*) url=$1; shift ;;
            *) shift ;;
          esac
        done
        case "$url" in
          *ghcr.io/token*) printf '{"token":"fixture"}' ;;
          */blobs/*) jq -nc --arg v "$(cat active-version)" '{config:{Labels:{"org.opencontainers.image.version":$v}}}' ;;
          */manifests/*)
            local alias=\${url##*/}
            version=$(jq -r --arg a "$alias" '.[$a] // empty' <<< "$ALIASES")
            digest=$EXISTING_DIGEST
            if test -f "pushed-$alias"; then version=$VERSION; digest=$DIGEST; fi
            if test "$version" = error; then status=403
            elif test -z "$version"; then status=404
            else printf '%s' "$version" > active-version
            fi
            printf '{"config":{"digest":"sha256:%064d"}}' 0 > "$output"
            printf 'Docker-Content-Digest: %s\\r\\n' "$digest" > "$headers"
            printf '%s' "$status"
            ;;
          *) return 1 ;;
        esac
      }
    `;
    const result = spawnSync(bash, ['-e', '-o', 'pipefail', '-c', mocks + aliasStep.run], {
      cwd: aliasFixture,
      encoding: 'utf8',
      env: {
        ...process.env,
        JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
        ALIASES: JSON.stringify(aliases),
        EXISTING_DIGEST: existingDigest,
        DIGEST: newDigest,
        IMAGE: 'ghcr.io/fixture/image',
        VERSION: '1.0.1',
        GH_TOKEN: 'fixture',
        GITHUB_ACTOR: 'fixture',
      },
    });
    assert.ifError(result.error);
    if (succeeds) assert.equal(result.status, 0, `${name}: ${result.stderr}`);
    else assert.notEqual(result.status, 0, `${name} unexpectedly passed`);
    const pushesFile = path.join(aliasFixture, 'pushes');
    const pushes = fs.existsSync(pushesFile) ? fs.readFileSync(pushesFile, 'utf8').trim().split('\n') : [];
    assert.deepEqual(pushes, expectedPushes, name);
  }
} finally {
  fs.rmSync(aliasFixture, { recursive: true, force: true });
}
console.log('PASS: stable aliases advance only from older or absent versions and reject conflicts and registry errors');

const pushScript = release.jobs.publish.steps.find((step) => step.id === 'push').run;
const manifestFunctions = pushScript.slice(pushScript.indexOf('accept='), pushScript.indexOf('status=$(manifest)'));
assert(manifestFunctions.includes('verify_manifest()'));
const configDigest = `sha256:${'1'.repeat(64)}`;
const indexDigest = `sha256:${'2'.repeat(64)}`;
const runtimeDigest = `sha256:${'3'.repeat(64)}`;
const otherDigest = `sha256:${'4'.repeat(64)}`;
const runtime = { config: { digest: configDigest } };
const platform = { digest: runtimeDigest, platform: { os: 'linux', architecture: 'amd64' } };
const index = { manifests: [platform, { platform: { os: 'unknown', architecture: 'unknown' } }] };
const manifestCases = [
  ['index with attestation', index, indexDigest, indexDigest, runtime, '200', true],
  ['different index with identical runtime', index, otherDigest, indexDigest, runtime, '200', false],
  ['ambiguous runtime', { manifests: [platform, platform] }, indexDigest, indexDigest, runtime, '200', false],
  ['missing runtime', { manifests: [] }, indexDigest, indexDigest, runtime, '200', false],
  ['missing runtime response', index, indexDigest, indexDigest, runtime, '404', false],
  ['invalid runtime config', index, indexDigest, indexDigest, { config: { digest: 'invalid' } }, '200', false],
  ['classic config identity', runtime, runtimeDigest, configDigest, runtime, '200', true],
  ['single manifest identity', runtime, runtimeDigest, runtimeDigest, runtime, '200', true],
  ['different classic config', runtime, runtimeDigest, otherDigest, runtime, '200', false],
];
const fixtureRoot = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-manifests-'));
try {
  for (const [name, top, topDigest, expected, child, childStatus, succeeds] of manifestCases) {
    fs.writeFileSync(path.join(fixtureRoot, 'top.json'), JSON.stringify(top));
    fs.writeFileSync(path.join(fixtureRoot, 'child.json'), JSON.stringify(child));
    const script = `
      function jq() { command "$JQ_EXECUTABLE" "$@"; }
      function curl() {
        local output headers url
        while test "$#" -gt 0; do
          case "$1" in
            --output) output=$2; shift 2 ;;
            --dump-header) headers=$2; shift 2 ;;
            --write-out|--header) shift 2 ;;
            *) url=$1; shift ;;
          esac
        done
        if test "\${url##*/}" = "$VERSION"; then
          cp top.json "$output"
          printf 'Docker-Content-Digest: %s\\r\\n' "$TOP_DIGEST" > "$headers"
          printf 200
        else
          cp child.json "$output"
          printf 'Docker-Content-Digest: %s\\r\\n' "$RUNTIME_DIGEST" > "$headers"
          printf '%s' "$CHILD_STATUS"
        fi
      }
      ${manifestFunctions}
      test "$(manifest)" = 200
      verify_manifest
      test "$config_digest" = "$EXPECTED_CONFIG"
      test "$registry_digest" = "$TOP_DIGEST"
      test "$(tr -d '\\r' < manifest.headers | awk '{ print $2 }')" = "$TOP_DIGEST"
    `;
    const result = spawnSync(bash, ['-e', '-o', 'pipefail', '-c', script], {
      cwd: fixtureRoot,
      encoding: 'utf8',
      env: {
        ...process.env,
        JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
        VERSION: 'test-version',
        package: 'owner/package',
        registry_token: 'fixture',
        expected_id: expected,
        TOP_DIGEST: topDigest,
        RUNTIME_DIGEST: runtimeDigest,
        CHILD_STATUS: childStatus,
        EXPECTED_CONFIG: configDigest,
      },
    });
    assert.ifError(result.error);
    if (succeeds) assert.equal(result.status, 0, `${name}: ${result.stderr}`);
    else assert.notEqual(result.status, 0, `${name} unexpectedly passed`);
  }
} finally {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
}
console.log(
  `PASS: actual registry verifier for ${manifestCases.length} index, classic, mismatch and malformed-manifest cases (jq required; JQ_EXECUTABLE overrides its path)`,
);

const deploymentFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-deployment-'));
try {
  const compose = YAML.parse(fs.readFileSync(path.join(root, 'deploy/compose.yaml'), 'utf8'));
  delete compose.services.app.build;
  for (const value of Object.values(compose.services.app.environment)) {
    assert.equal(typeof value, 'string');
    assert(!value.includes('${'), 'Default deployment settings must be directly editable');
  }
  const assets = release.jobs.publish.steps.find((step) => step.id === 'assets').run;
  const boundary = assets.indexOf('cp verified/image.json verified/build-info.json ./');
  assert(boundary > 0, 'Missing release deployment guide');
  assert(!assets.includes('compose.env'), 'Release bundles must not require an environment file');
  fs.mkdirSync(path.join(deploymentFixture, 'verified'));
  fs.writeFileSync(path.join(deploymentFixture, 'verified/deployment.json'), JSON.stringify(compose));
  fs.copyFileSync(path.join(root, 'deploy/compose.exports.yaml'), path.join(deploymentFixture, 'verified/compose.exports.yaml'));
  fs.copyFileSync(path.join(root, 'docs/wiki/operators/Release-Deployment.md'), path.join(deploymentFixture, 'verified/DEPLOYMENT.md'));
  const result = spawnSync(
    bash,
    ['-e', '-o', 'pipefail', '-c', 'function jq() { command "$JQ_EXECUTABLE" "$@"; }\n' + assets.slice(0, boundary)],
    {
      cwd: deploymentFixture,
      encoding: 'utf8',
      env: {
        ...process.env,
        IMAGE: 'ghcr.io/eg-dev/monkey',
        DIGEST: indexDigest,
        GH_REPO: 'eG-dev/MONkEY',
        REVISION: 'a'.repeat(40),
        JQ_EXECUTABLE: process.env.JQ_EXECUTABLE ?? 'jq',
      },
    },
  );
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  const generated = YAML.parse(fs.readFileSync(path.join(deploymentFixture, 'bundle/compose.yaml'), 'utf8'));
  assert.equal(generated.name, 'pocket-monkey');
  assert.equal(generated.services.app.image, `ghcr.io/eg-dev/monkey@${indexDigest}`);
  assert(!generated.services.app.build);
  assert.deepEqual(generated.services.app.environment, compose.services.app.environment);
  assert.deepEqual(generated.services.app.volumes, ['./storage:/storage']);
  assert.equal(generated.services.app.environment.MONKEY_DATA_PATH, '/storage/data');
  assert.equal(generated.services.app.user, '0:0');
  assert.deepEqual(generated.services.app.cap_drop, ['ALL']);
  assert.deepEqual(generated.services.app.cap_add, ['CHOWN', 'SETUID', 'SETGID', 'SETPCAP']);
  assert.equal(generated.services['storage-init'], undefined);
  const exports = YAML.parse(fs.readFileSync(path.join(deploymentFixture, 'bundle/compose.exports.yaml'), 'utf8'));
  assert.equal(exports.services.app.environment.MONKEY_EXPORT_KEEP_COUNT, '30');
  assert.equal(exports.services.app.environment.MONKEY_EXPORT_PATH, '/storage/exports');
  assert.equal(exports.services['storage-init'], undefined);
  assert(!fs.existsSync(path.join(deploymentFixture, 'bundle/compose.env.example')));
  const guide = fs.readFileSync(path.join(deploymentFixture, 'bundle/DEPLOYMENT.md'), 'utf8');
  assert(guide.startsWith(fs.readFileSync(path.join(root, 'docs/wiki/operators/Release-Deployment.md'), 'utf8')));
  for (const page of ['Getting-Started.md', 'Backup-Restore-and-Upgrades.md']) {
    assert(guide.includes(`https://github.com/eG-dev/MONkEY/blob/${'a'.repeat(40)}/docs/wiki/operators/${page}`));
  }
} finally {
  fs.rmSync(deploymentFixture, { recursive: true, force: true });
}
console.log(
  'PASS: release bundle pins the app and preserves bind storage and optional exports without an initializer service or environment file',
);

const exportFixture = fs.mkdtempSync(path.join(tmpdir(), 'pocket-monkey-artifact-export-'));
try {
  fs.mkdirSync(path.join(exportFixture, 'deploy'));
  fs.mkdirSync(path.join(exportFixture, '.build/about'), { recursive: true });
  fs.mkdirSync(path.join(exportFixture, 'tests/e2e'), { recursive: true });
  fs.mkdirSync(path.join(exportFixture, 'docs/wiki/operators'), { recursive: true });
  fs.copyFileSync(
    path.join(root, 'docs/wiki/operators/Release-Deployment.md'),
    path.join(exportFixture, 'docs/wiki/operators/Release-Deployment.md'),
  );
  fs.symlinkSync(
    path.join(root, 'tests/e2e/node_modules'),
    path.join(exportFixture, 'tests/e2e/node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  for (const filename of ['compose.yaml', 'compose.exports.yaml']) {
    fs.copyFileSync(path.join(root, 'deploy', filename), path.join(exportFixture, 'deploy', filename));
  }
  fs.writeFileSync(path.join(exportFixture, '.build/about/build-info.json'), '{}\n');
  const exporter = ci.jobs.candidate.steps.find((step) => step.run?.includes('docker save'));
  assert(exporter, 'Missing verified image exporter');
  const dockerStub =
    'function docker() { case "$1" in save) printf fixture-image ;; image) printf \'[{"Id":"fixture-image"}]\\n\' ;; *) return 1 ;; esac; }\n';
  const result = spawnSync(bash, ['-e', '-o', 'pipefail', '-c', dockerStub + exporter.run + '\nsha256sum --check SHA256SUMS'], {
    cwd: exportFixture,
    encoding: 'utf8',
    env: process.env,
  });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  const exported = JSON.parse(fs.readFileSync(path.join(exportFixture, '.local/rehearsal/deployment.json'), 'utf8'));
  assert(!exported.services.app.build);
  assert.equal(exported.services.app.environment.TZ, 'Europe/Berlin');
  const verified = path.join(exportFixture, 'release-candidate');
  fs.cpSync(path.join(exportFixture, '.local/rehearsal'), verified, { recursive: true });
  const guide = path.join(verified, 'DEPLOYMENT.md');
  assert.equal(fs.readFileSync(guide, 'utf8'), fs.readFileSync(path.join(root, 'docs/wiki/operators/Release-Deployment.md'), 'utf8'));
  const sumsPath = path.join(verified, 'SHA256SUMS');
  const sums = fs.readFileSync(sumsPath, 'utf8');
  const packageStep = release.jobs.attest.steps.find((step) => step.id === 'identity').run;
  const checkPackage = () =>
    spawnSync(bash, ['-e', '-o', 'pipefail', '-c', packageStep], {
      cwd: exportFixture,
      encoding: 'utf8',
      env: { ...process.env, RUNNER_TEMP: '.', GITHUB_OUTPUT: 'bundle-output', GITHUB_RUN_ATTEMPT: '2' },
    });
  assert.equal(checkPackage().status, 0, 'Attester rejected the verified deployment guidance');
  assert(fs.existsSync(path.join(exportFixture, 'release-bundle.tar')));
  const digest = /^digest=([0-9a-f]{64})$/m.exec(fs.readFileSync(path.join(exportFixture, 'bundle-output'), 'utf8'))?.[1];
  assert(digest, 'Missing attested bundle digest');
  fs.mkdirSync(path.join(exportFixture, 'release-download'));
  fs.copyFileSync(path.join(exportFixture, 'release-bundle.tar'), path.join(exportFixture, 'release-download/release-bundle.tar'));
  const provenance = release.jobs.publish.steps.find((step) => step.id === 'provenance').run;
  for (const [name, expectedDigest, version, attestation, succeeds] of [
    ['valid attestation', digest, '2.102.0', 'true', true],
    ['wrong digest', 'f'.repeat(64), '2.102.0', 'true', false],
    ['outdated GitHub CLI', digest, '2.101.0', 'true', false],
    ['failed attestation', digest, '2.102.0', 'false', false],
  ]) {
    fs.rmSync(path.join(exportFixture, 'verified'), { recursive: true, force: true });
    const checked = spawnSync(
      bash,
      [
        '-e',
        '-o',
        'pipefail',
        '-c',
        `
      function gh() {
        if test "$1" = --version; then echo "gh version $CLI_VERSION (fixture)"
        elif test "$1" = attestation && test "$2" = verify; then test "$ATTESTATION" = true
        else return 1; fi
      }
      ${provenance}
    `,
      ],
      {
        cwd: exportFixture,
        encoding: 'utf8',
        env: {
          ...process.env,
          RUNNER_TEMP: '.',
          BUNDLE_DIGEST: expectedDigest,
          CLI_VERSION: version,
          ATTESTATION: attestation,
          GH_REPO: 'fixture/repo',
          RELEASE_TAG: 'v1.0.0',
          REVISION: 'a'.repeat(40),
        },
      },
    );
    assert.ifError(checked.error);
    assert.equal(checked.status === 0, succeeds, `${name}: ${checked.stderr}`);
    assert.equal(fs.existsSync(path.join(exportFixture, 'verified')), succeeds, name);
  }
  const withoutGuide = sums
    .split('\n')
    .filter((line) => !/\s+[* ]?DEPLOYMENT\.md\s*$/.test(line))
    .join('\n');
  assert.notEqual(withoutGuide, sums, 'Missing deployment guide checksum in exported artifact');
  fs.writeFileSync(sumsPath, withoutGuide);
  assert.notEqual(checkPackage().status, 0, 'Attester accepted an unlisted deployment guide');
  fs.writeFileSync(sumsPath, sums);
  fs.appendFileSync(guide, 'Modified guide\n');
  assert.notEqual(checkPackage().status, 0, 'Attester accepted modified deployment guidance');
  fs.copyFileSync(path.join(root, 'docs/wiki/operators/Release-Deployment.md'), guide);
  fs.writeFileSync(path.join(verified, 'unexpected'), 'fixture');
  assert.notEqual(checkPackage().status, 0, 'Attester accepted an unexpected file');
  fs.unlinkSync(path.join(verified, 'unexpected'));
  fs.writeFileSync(sumsPath, sums + `${'a'.repeat(64)}  ../outside\n`);
  assert.notEqual(checkPackage().status, 0, 'Attester accepted an unsafe checksum path');
} finally {
  fs.rmSync(exportFixture, { recursive: true, force: true });
}
console.log('PASS: bundle packaging rejects unsafe inputs; extraction waits for matching digest and successful attestation');

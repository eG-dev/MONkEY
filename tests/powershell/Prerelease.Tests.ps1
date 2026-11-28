BeforeAll {
    $script:helperSource = Join-Path $PSScriptRoot '../../scripts/Invoke-Prerelease.ps1'
    $global:PrereleaseFixtureGit = (Get-Command git -CommandType Application | Select-Object -First 1).Source

    function git {
        if ($args.Count -lt 3 -or $args[0] -cne '-C' -or $args[1] -cne $global:PrereleaseFixtureRepository) {
            throw 'The test helper may only use the isolated fixture repository.'
        }
        if ($args.Count -eq 5 -and $args[2] -eq 'remote' -and $args[3] -eq 'get-url' -and $args[4] -eq 'origin') {
            $global:LASTEXITCODE = 0
            return 'https://github.com/eG-dev/MONkEY.git'
        }

        & $global:PrereleaseFixtureGit @args
    }

    function Invoke-RestMethod {
        param($Uri, $Headers)

        $revision = (& $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository rev-parse HEAD).Trim()
        if ($Uri -notlike "*head_sha=$revision*") {
            throw 'CI query did not identify the fixture commit.'
        }

        return @{ workflow_runs = @(@{
            head_sha = $revision; head_branch = 'main'; event = 'push'; run_number = 1
            status = 'completed'; conclusion = $global:PrereleaseFixtureConclusion; html_url = 'https://example.test/ci'
        }) }
    }

    function Read-Host {
        param($Prompt)

        return $global:PrereleaseFixtureAnswer
    }

    function Run-FixtureGit {
        & $global:PrereleaseFixtureGit @args | Out-Null
        if ($LASTEXITCODE -ne 0) {
            throw "Fixture git command failed: $($args -join ' ')"
        }
    }

    function Set-ReviewedFixture {
        Set-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'notices/catalog.json') -Value '{"releaseReview":"reviewed"}' -NoNewline
        Run-FixtureGit -C $global:PrereleaseFixtureRepository add notices/catalog.json
        Run-FixtureGit -C $global:PrereleaseFixtureRepository commit --quiet -m 'Review fixture'
        Run-FixtureGit -C $global:PrereleaseFixtureRepository push --quiet origin main
    }

    function Get-FixtureTag {
        & $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository tag --list 'v1.0.0-beta.1'
    }
}

Describe 'Prerelease helper' {
    BeforeEach {
        $fixture = Join-Path $TestDrive ([guid]::NewGuid().ToString('N'))
        $global:PrereleaseFixtureRepository = Join-Path $fixture 'repository'
        $remote = Join-Path $fixture 'remote.git'
        $script:helper = Join-Path $global:PrereleaseFixtureRepository 'scripts/Invoke-Prerelease.ps1'
        $global:PrereleaseFixtureAnswer = ''
        $global:PrereleaseFixtureConclusion = 'success'

        New-Item -ItemType Directory -Path $global:PrereleaseFixtureRepository, $remote -Force | Out-Null
        Run-FixtureGit init --bare --quiet $remote
        Run-FixtureGit -C $global:PrereleaseFixtureRepository init --quiet -b main
        Run-FixtureGit -C $global:PrereleaseFixtureRepository config user.name 'Release fixture'
        Run-FixtureGit -C $global:PrereleaseFixtureRepository config user.email 'release-fixture@example.invalid'
        Run-FixtureGit -C $global:PrereleaseFixtureRepository config commit.gpgsign false
        Run-FixtureGit -C $global:PrereleaseFixtureRepository config core.autocrlf false
        Run-FixtureGit -C $global:PrereleaseFixtureRepository remote add origin $remote

        $scripts = Join-Path $global:PrereleaseFixtureRepository 'scripts'
        $webScripts = Join-Path $global:PrereleaseFixtureRepository 'app/web/scripts'
        $notices = Join-Path $global:PrereleaseFixtureRepository 'notices'
        New-Item -ItemType Directory -Path $scripts, $webScripts, $notices -Force | Out-Null
        Copy-Item -LiteralPath $helperSource -Destination $helper
        Set-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'app/web/package.json') -Value '{"name":"fixture","version":"1.0.0-beta.1","private":true}' -NoNewline
        Set-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'app/web/package-lock.json') -Value '{"name":"fixture","version":"1.0.0-beta.1","lockfileVersion":3,"packages":{"":{"name":"fixture","version":"1.0.0-beta.1"}}}' -NoNewline
        Set-Content -LiteralPath (Join-Path $notices 'catalog.json') -Value '{"releaseReview":"pending"}' -NoNewline
        Set-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'THIRD-PARTY-NOTICES.txt') -Value 'fixture' -NoNewline
        Set-Content -LiteralPath (Join-Path $webScripts 'assemble-notices.mjs') -Value @'
import { readFileSync } from 'node:fs';
export function assembleNotices({ inputRoot, release }) {
  const catalog = JSON.parse(readFileSync(`${inputRoot}/notices/catalog.json`, 'utf8'));
  if (!release || catalog.releaseReview !== 'reviewed') throw new Error('Release notice review is pending.');
  return { bundle: readFileSync(`${inputRoot}/THIRD-PARTY-NOTICES.txt`) };
}
'@
        Run-FixtureGit -C $global:PrereleaseFixtureRepository add .
        Run-FixtureGit -C $global:PrereleaseFixtureRepository commit --quiet -m 'Fixture'
        Run-FixtureGit -C $global:PrereleaseFixtureRepository push --quiet -u origin main
    }

    It 'rejects invalid versions and cancelled preparation without changing branches' {
        { & $helper -Action Prepare -Version '1.2.3-beta.01' } | Should -Throw '*leading zeroes*'
        $global:PrereleaseFixtureAnswer = 'cancel'
        { & $helper -Action Prepare -Version '1.2.3-beta.1' } | Should -Throw '*Cancelled*'
        (& $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository branch --show-current).Trim() | Should -BeExactly 'main'
    }

    It 'prepares and pushes the version-only branch without a tag' {
        $global:PrereleaseFixtureAnswer = 'prepare-1.2.3-beta.1'
        & $helper -Action Prepare -Version '1.2.3-beta.1'

        $manifest = Get-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'app/web/package.json') -Raw | ConvertFrom-Json
        $lock = Get-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'app/web/package-lock.json') -Raw | ConvertFrom-Json -AsHashtable
        $manifest.version | Should -BeExactly '1.2.3-beta.1'
        $lock.version | Should -BeExactly $manifest.version
        $lock.packages[''].version | Should -BeExactly $manifest.version
        @(& $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository ls-remote --heads origin refs/heads/prepare-1.2.3-beta.1).Count | Should -Be 1
        & $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository tag --list | Should -BeNullOrEmpty
    }

    It 'refuses a dirty worktree or a main branch not matching origin' {
        Set-Content -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'untracked.txt') -Value 'fixture'
        { & $helper -Action Tag } | Should -Throw '*worktree must be clean*'
        Remove-Item -LiteralPath (Join-Path $global:PrereleaseFixtureRepository 'untracked.txt')
        Run-FixtureGit -C $global:PrereleaseFixtureRepository commit --quiet --allow-empty -m 'Ahead fixture'
        { & $helper -Action Tag } | Should -Throw '*Local main must exactly match*'
    }

    It 'refuses to tag from another branch' {
        Run-FixtureGit -C $global:PrereleaseFixtureRepository switch --quiet -c 'fixture-branch'
        { & $helper -Action Tag } | Should -Throw '*Switch to main*'
        Get-FixtureTag | Should -BeNullOrEmpty
    }

    It 'refuses mismatched lockfile versions' {
        $lockPath = Join-Path $global:PrereleaseFixtureRepository 'app/web/package-lock.json'
        $lock = Get-Content -LiteralPath $lockPath -Raw | ConvertFrom-Json -AsHashtable
        $lock.version = '1.2.3-beta.1'
        Set-Content -LiteralPath $lockPath -Value ($lock | ConvertTo-Json -Depth 30) -NoNewline
        Run-FixtureGit -C $global:PrereleaseFixtureRepository add app/web/package-lock.json
        Run-FixtureGit -C $global:PrereleaseFixtureRepository commit --quiet -m 'Mismatched fixture'
        Run-FixtureGit -C $global:PrereleaseFixtureRepository push --quiet origin main
        { & $helper -Action Tag } | Should -Throw '*Manifest and lockfile versions disagree*'
    }

    It 'does not tag while notice review is pending' {
        { & $helper -Action Tag } | Should -Throw '*Release notice validation failed*'
        Get-FixtureTag | Should -BeNullOrEmpty
    }

    It 'refuses failed CI and cancelled confirmation without creating a tag' {
        Set-ReviewedFixture
        $global:PrereleaseFixtureConclusion = 'failure'
        { & $helper -Action Tag } | Should -Throw '*No successful latest main CI run*'
        $global:PrereleaseFixtureConclusion = 'success'
        $global:PrereleaseFixtureAnswer = 'cancel'
        { & $helper -Action Tag } | Should -Throw '*Cancelled*'
        Get-FixtureTag | Should -BeNullOrEmpty
    }

    It 'pushes the confirmed tag for main and refuses to reuse it' {
        Set-ReviewedFixture
        $global:PrereleaseFixtureAnswer = 'v1.0.0-beta.1'
        & $helper -Action Tag

        $local = (& $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository rev-parse 'v1.0.0-beta.1^{}').Trim()
        $head = (& $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository rev-parse HEAD).Trim()
        $local | Should -BeExactly $head
        @(& $global:PrereleaseFixtureGit -C $global:PrereleaseFixtureRepository ls-remote --tags origin refs/tags/v1.0.0-beta.1).Count | Should -Be 1
        { & $helper -Action Tag } | Should -Throw '*already exists*'
    }
}

AfterAll {
    Remove-Variable -Name PrereleaseFixtureGit, PrereleaseFixtureRepository, PrereleaseFixtureAnswer, PrereleaseFixtureConclusion -Scope Global -ErrorAction SilentlyContinue
}

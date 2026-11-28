[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateSet('Prepare', 'Tag')]
    [string] $Action,

    [string] $Version
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Invoke-Git {
    param([Parameter(ValueFromRemainingArguments)] [string[]] $Arguments)

    $result = & git -C $root @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "git $($Arguments -join ' ') failed with exit code $LASTEXITCODE."
    }

    return $result
}

function Assert-CleanMain {
    if ((Invoke-Git status --porcelain --untracked-files=normal)) {
        throw 'The worktree must be clean.'
    }
    if ((Invoke-Git branch --show-current) -cne 'main') {
        throw 'Switch to main first.'
    }

    $remote = Invoke-Git remote get-url origin
    if ($remote -notmatch '^(https://github\.com/|git@github\.com:|ssh://git@github\.com/)eG-dev/MONkEY(?:\.git)?/?$') {
        throw 'origin must point to the eG-dev/MONkEY GitHub repository.'
    }

    $revision = Invoke-Git rev-parse HEAD
    $remoteMain = @(Invoke-Git ls-remote --heads origin refs/heads/main)
    if ($remoteMain.Count -ne 1 -or ($remoteMain[0] -split "`t")[0] -cne $revision) {
        throw 'Local main must exactly match origin/main. Fetch and update it first.'
    }

    return $revision
}

function Assert-PrereleaseVersion {
    param([string] $Value)

    if ($Value -cnotmatch '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)$') {
        throw 'Use a strict prerelease version such as 0.3.0-beta.1, without a v prefix.'
    }
    foreach ($identifier in $Matches[4].Split('.')) {
        if ($identifier -cmatch '^0[0-9]+$') {
            throw 'Numeric prerelease identifiers must not have leading zeroes.'
        }
    }
}

function Assert-TagAvailable {
    param([string] $Tag)

    if ((Invoke-Git tag --list $Tag) -or (Invoke-Git ls-remote --tags origin "refs/tags/$Tag")) {
        throw "Tag $Tag already exists locally or on origin; this helper does not move or reuse tags."
    }
}

Push-Location $root
try {
    $revision = Assert-CleanMain
    $manifest = Get-Content -LiteralPath 'app/web/package.json' -Raw | ConvertFrom-Json
    $lock = Get-Content -LiteralPath 'app/web/package-lock.json' -Raw | ConvertFrom-Json -AsHashtable
    if ($lock.version -cne $manifest.version -or $lock.packages[''].version -cne $manifest.version) {
        throw 'Manifest and lockfile versions disagree.'
    }

    if ($Action -eq 'Prepare') {
        if (-not $Version) {
            throw 'Prepare requires -Version.'
        }
        Assert-PrereleaseVersion $Version
        Assert-TagAvailable "v$Version"
        $branch = "prepare-$Version"
        if ((Invoke-Git branch --list $branch) -or (Invoke-Git ls-remote --heads origin "refs/heads/$branch")) {
            throw "Branch $branch already exists locally or on origin."
        }

        Write-Host "Create and push $branch from main ($revision) with version $Version."
        if ((Read-Host "Type $branch to continue") -cne $branch) {
            throw 'Cancelled; no changes made.'
        }

        if ((Assert-CleanMain) -cne $revision) {
            throw 'main changed during confirmation; restart the check.'
        }
        Assert-TagAvailable "v$Version"
        if ((Invoke-Git branch --list $branch) -or (Invoke-Git ls-remote --heads origin "refs/heads/$branch")) {
            throw "Branch $branch already exists locally or on origin."
        }
        Invoke-Git switch -c $branch | Out-Host
        & npm --prefix app/web version $Version --no-git-tag-version --ignore-scripts
        if ($LASTEXITCODE -ne 0) {
            throw "npm version failed with exit code $LASTEXITCODE; inspect the branch before retrying."
        }
        Invoke-Git add -- app/web/package.json app/web/package-lock.json
        Invoke-Git commit -m "Prepare $Version version" | Out-Host
        Invoke-Git push --set-upstream origin $branch | Out-Host
        Write-Host "Open and merge a PR for $branch. Tag the reviewed main commit afterwards."
    } else {
        if ($Version) {
            throw 'Tag reads the version from the manifest; do not pass -Version.'
        }
        $Version = $manifest.version
        Assert-PrereleaseVersion $Version

        $tag = "v$Version"
        Assert-TagAvailable $tag
        $uri = "https://api.github.com/repos/eG-dev/MONkEY/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=$revision&per_page=10"
        $runs = Invoke-RestMethod -Uri $uri -Headers @{ 'User-Agent' = 'POCKET-MONkEY-release-helper'; Accept = 'application/vnd.github+json' }
        $run = @($runs.workflow_runs | Where-Object { $_.head_sha -ceq $revision -and $_.head_branch -ceq 'main' -and $_.event -ceq 'push' } | Sort-Object run_number -Descending | Select-Object -First 1)
        if ($run.Count -ne 1 -or $run[0].status -cne 'completed' -or $run[0].conclusion -cne 'success') {
            throw "No successful latest main CI run found for $revision."
        }
        Write-Host "Verified main CI: $($run[0].html_url)"

        & node --input-type=module -e "import { readFileSync } from 'node:fs'; import { assembleNotices } from './app/web/scripts/assemble-notices.mjs'; const result = assembleNotices({ inputRoot: process.cwd(), release: true }); if (!readFileSync('THIRD-PARTY-NOTICES.txt').equals(result.bundle)) throw new Error('Stale assembled THIRD-PARTY-NOTICES.txt.');"
        if ($LASTEXITCODE -ne 0) {
            throw "Release notice validation failed with exit code $LASTEXITCODE; review and resolve the reported inputs before tagging."
        }

        Write-Host "Tag and push $tag at $revision. Pushing starts the release workflow."
        Write-Host 'Confirm that rights, source delivery, security, tag protection and remaining release gates have been reviewed.'
        if ((Read-Host "Type $tag to continue") -cne $tag) {
            throw 'Cancelled; no tag created.'
        }

        if ((Assert-CleanMain) -cne $revision) {
            throw 'main changed during confirmation; restart the check.'
        }
        Assert-TagAvailable $tag
        Invoke-Git -Arguments @('tag', '-a', $tag, '-m', "POCKET MONkEY $Version")
        Invoke-Git push origin "refs/tags/$tag" | Out-Host
        Write-Host "Pushed $tag. Review the draft and approve publication separately."
    }
} finally {
    Pop-Location
}

BeforeAll {
    $script:guard = Join-Path $PSScriptRoot '../../scripts/Test-MigrationLayout.ps1'
}

Describe 'Migration layout guard' {
    BeforeEach {
        $script:fixture = Join-Path $TestDrive ([guid]::NewGuid().ToString('N'))
        $scripts = Join-Path $fixture 'scripts'
        $script:migrations = Join-Path $fixture 'app/backend/PocketMonkey.Storage/Migrations'
        New-Item -ItemType Directory -Path $scripts, $migrations -Force | Out-Null
        Copy-Item -LiteralPath $guard -Destination $scripts
        $script:fixtureGuard = Join-Path $scripts 'Test-MigrationLayout.ps1'
        Set-Content -LiteralPath (Join-Path $migrations '20260101_Example.cs') -Value 'namespace PocketMonkey.Storage.Migrations; class Example {}'
        Set-Content -LiteralPath (Join-Path $migrations '20260101_Example.Designer.cs') -Value 'namespace PocketMonkey.Storage.Migrations; class ExampleDesigner {}'
        Set-Content -LiteralPath (Join-Path $migrations 'Snapshot.cs') -Value 'namespace PocketMonkey.Storage.Migrations; class Snapshot : ModelSnapshot {}'
    }

    It 'accepts matching migrations and one snapshot' {
        { & $fixtureGuard } | Should -Not -Throw
    }

    It 'rejects a missing designer' {
        Remove-Item -LiteralPath (Join-Path $migrations '20260101_Example.Designer.cs')
        { & $fixtureGuard } | Should -Throw '*missing*'
    }

    It 'rejects an incorrect namespace' {
        Set-Content -LiteralPath (Join-Path $migrations '20260101_Example.cs') -Value 'namespace Wrong; class Example {}'
        { & $fixtureGuard } | Should -Throw '*wrong EF namespace*'
    }

    It 'rejects duplicate model snapshots' {
        Set-Content -LiteralPath (Join-Path $migrations 'Other.cs') -Value 'namespace PocketMonkey.Storage.Migrations; class Other : ModelSnapshot {}'
        { & $fixtureGuard } | Should -Throw '*exactly one EF model snapshot*'
    }

    It 'rejects nested migration directories' {
        New-Item -ItemType Directory -Path (Join-Path $migrations 'Nested') | Out-Null
        { & $fixtureGuard } | Should -Throw '*directly in Migrations*'
    }
}

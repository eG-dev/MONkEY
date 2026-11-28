$ErrorActionPreference = 'Stop'

$directory = Join-Path $PSScriptRoot '../app/backend/PocketMonkey.Storage/Migrations'
$entries = @(Get-ChildItem -LiteralPath $directory -Force)
if ($entries | Where-Object { $_.PSIsContainer -or ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) }) {
    throw 'Keep generated EF artifacts directly in Migrations'
}

$files = @($entries | Where-Object { $_.Name.EndsWith('.cs', [StringComparison]::Ordinal) })
$snapshots = 0
foreach ($file in $files) {
    $source = [IO.File]::ReadAllText($file.FullName)
    if ($source -cnotmatch '\bnamespace PocketMonkey\.Storage\.Migrations\s*[;{]') {
        throw "$($file.Name): wrong EF namespace"
    }

    if ($source -cmatch '\bclass\s+\w+\s*:\s*ModelSnapshot\b') {
        $snapshots++
    } else {
        $counterpart = if ($file.Name.EndsWith('.Designer.cs', [StringComparison]::Ordinal)) {
            $file.Name.Replace('.Designer.cs', '.cs')
        } else {
            $file.Name.Substring(0, $file.Name.Length - 3) + '.Designer.cs'
        }

        if (-not ($files.Name -ccontains $counterpart)) {
            throw "$($file.Name): missing $counterpart"
        }
    }
}

if ($snapshots -ne 1) {
    throw 'Keep exactly one EF model snapshot'
}

Write-Output 'PASS: EF namespaces, matching implementation/designer pairs and one snapshot; placement is enforced by the build'

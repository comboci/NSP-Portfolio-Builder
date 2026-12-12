[CmdletBinding()]
param([Parameter(Mandatory)][string]$PublishFolder)
. "$PSScriptRoot\NSPPortfolio.Common.ps1"
$tests=0
function Check([bool]$Ok,[string]$Name){if(-not $Ok){throw ('FAIL '+$Name)};$script:tests++;Write-Output ('PASS '+$Name)}
function MustReject([scriptblock]$Action,[string]$Name){
    $rejected=$false;try{& $Action | Out-Null}catch{$rejected=$true}
    Check $rejected $Name
}
foreach($file in Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.ps1'){
    $tokens=$null;$errors=$null
    [void][Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$tokens,[ref]$errors)
    Check ($errors.Count -eq 0) ('PowerShell syntax '+$file.Name)
}
$release=Read-NspRelease $PublishFolder
Check ($release.contract -eq 2 -and $release.protocol -ceq 'http' -and $release.sqlSchema -eq 3 -and $release.browserVersion -ge 355 -and $release.browserVersion -eq ([version]$release.serverVersion).Major) 'release identity and SHA256 inventory'
Check (Test-NspBrowserRelease 352 '0.4.8') 'V352 rollback identity retained'
Check (Test-NspBrowserRelease 354 '0.4.10') 'V354 rollback identity retained'
Check (Test-NspBrowserRelease 355 '355.0.0') 'unified product identity accepted'
Check (-not (Test-NspBrowserRelease 355 '0.4.10')) 'mismatched unified identity rejected'
Check (-not (Test-NspBrowserRelease 352 '0.4.10')) 'mismatched V354 browser rejected'
Check (-not (Test-NspBrowserRelease 353 '0.4.9')) 'inconsistent V353 identity rejected'
$root=Join-Path ([IO.Path]::GetTempPath()) ('NSPPortfolioTest-'+[guid]::NewGuid().ToString('N'))
[void](New-Item -ItemType Directory -Path $root)
try{
    $one=Join-Path $root 'one';$two=Join-Path $root 'two'
    Assert-SeparatePaths @($one,$two)
    Check $true 'disjoint application/data paths'
    MustReject {Assert-SeparatePaths @($one,(Join-Path $one 'data'))} 'overlapping path rejected'
    MustReject {Get-SafeLocalPath 'relative'} 'relative target rejected'
    MustReject {Get-SafeLocalPath ([IO.Path]::GetPathRoot($root))} 'drive-root target rejected'
    $dest=Copy-NspRelease $PublishFolder $one
    Check ((Read-NspRelease $dest).commit -ceq $release.commit) 'copy new release verified'
    $native=Join-Path $dest 'nsp-build-evidence.tsv'
    if (Test-Path -LiteralPath $native) {
        $bytes=[IO.File]::ReadAllBytes($native)
        try {
            Add-Content -LiteralPath $native -Value 'test-only invalid row'
            MustReject {Assert-NspNativeBuildEvidence $dest $release.serverVersion @(Get-NspInventory $dest $script:NspManifest) $true} 'invalid native proof rejected even with freshly hashed inventory'
        } finally { [IO.File]::WriteAllBytes($native,$bytes) }
    }
    Check ((Copy-NspRelease $PublishFolder $one) -ieq $dest) 'same immutable release reused'
    $journal=Join-Path $one 'activation-test.json'
    Set-Content -LiteralPath $journal -Value '{}'
    MustReject {Assert-NspNoInterruptedActivation $one} 'interrupted activation journal blocks retry'
    Set-Content -LiteralPath ($journal+'.result') -Value '{}'
    Assert-NspNoInterruptedActivation $one
    Check $true 'completed journal recognized'
    $file=Join-Path $dest 'EditorSource/index.html'
    Add-Content -LiteralPath $file -Value 'test-only corruption'
    MustReject {Read-NspRelease $dest} 'tampered release rejected'
    MustReject {Copy-NspRelease $PublishFolder $one} 'corrupted retained release not overwritten'
}finally{Remove-Item -LiteralPath $root -Recurse -Force}
Write-Output ('PASS deployment package tests: '+$tests+' assertions')

[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$PublishFolder,
    [Parameter(Mandatory)][ValidatePattern('^[a-f0-9]{40}$')][string]$SourceCommit,
    [Parameter(Mandatory)][ValidatePattern('^[1-9][0-9]*\.0\.0$')][string]$ServerVersion
)
. "$PSScriptRoot\NSPPortfolio.Common.ps1"
$root=Get-SafeLocalPath $PublishFolder
Assert-NspPublishLayout $root
$target=Join-Path $root $script:NspManifest
if (Test-Path -LiteralPath $target) { throw 'Manifest already exists; use a clean publish directory.' }
$record=[ordered]@{
    contract=2;protocol='http';serverVersion=$ServerVersion;browserVersion=([version]$ServerVersion).Major;sqlSchema=3
    commit=$SourceCommit;releaseId=$ServerVersion+'-'+$SourceCommit.Substring(0,12)
    createdUtc=[DateTime]::UtcNow.ToString('O');files=@(Get-NspInventory $root $script:NspManifest)
}
$record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $target -Encoding UTF8
[void](Read-NspRelease $root)
Write-Output ('Verified manifest: '+$record.releaseId+' / '+$record.files.Count+' files')

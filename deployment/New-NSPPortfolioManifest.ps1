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
$inventory=@(Get-NspInventory $root $script:NspManifest)
Assert-NspNativeBuildEvidence $root $ServerVersion $inventory $true
$actualVersion=[Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $root 'NSP.Portfolio.Server.dll')).FileVersion
if ([version]$actualVersion -ne [version]($ServerVersion+'.0')) { throw 'ServerVersion and built DLL differ.' }
$record=[ordered]@{
    contract=2;protocol='http';serverVersion=$ServerVersion;browserVersion=([version]$ServerVersion).Major;sqlSchema=3
    commit=$SourceCommit;releaseId=$ServerVersion+'-'+$SourceCommit.Substring(0,12)
    createdUtc=[DateTime]::UtcNow.ToString('O');files=$inventory
}
$temporary=$target+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
try {
    $record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $temporary -Encoding UTF8
    [IO.File]::Move($temporary,$target) # never overwrite an existing manifest
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
}
[void](Read-NspRelease $root)
Write-Output ('Verified manifest: '+$record.releaseId+' / '+$record.files.Count+' files')

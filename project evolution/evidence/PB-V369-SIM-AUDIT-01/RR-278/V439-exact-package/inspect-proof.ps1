param([string]$Source,[string]$Publish,[string]$Safe,[string]$Inventory)
$ErrorActionPreference='Stop'
$tokens=$null
$errors=$null
$rootAst=[System.Management.Automation.Language.Parser]::ParseFile($Source,[ref]$tokens,[ref]$errors)
if ($errors.Count) { throw 'PowerShell parse failed' }
$fns=@($rootAst.FindAll({
 param($node)
 $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -ceq 'Assert-NspNativeBuildEvidence'
},$false))
if ($fns.Count -ne 1) { throw 'Expected only the named offline proof reader' }
. ([scriptblock]::Create($fns[0].Extent.Text))
$inv=Get-Content -LiteralPath $Inventory -Raw | ConvertFrom-Json
$cases=@()
foreach ($f in @(@{Name='actual-V439-publish'; Root=$Publish; Required=$true; Expect='Invalid native build evidence header or version.'},
                 @{Name='missing-required-neutral'; Root=$Safe; Required=$true; Expect='New package requires native build evidence.'},
                 @{Name='missing-historical-neutral'; Root=$Safe; Required=$false; Expect='PASS'})) {
 $outcome='PASS'
 try { Assert-NspNativeBuildEvidence $f.Root '439.0.0' $inv $f.Required }
 catch { $outcome=$_.Exception.Message }
 if ($outcome -cne $f.Expect) { throw "Unexpected offline verifier result: $outcome" }
 $cases+=@{case=$f.Name; outcome=$outcome}
}
[ordered]@{psVersion=$PSVersionTable.PSVersion.ToString(); exactFunction=$fns[0].Name; lines=@($fns[0].Extent.StartLineNumber,$fns[0].Extent.EndLineNumber); activeCommands=@('parse','proof file reads','inventory comparison only'); installerInvoked=$false; cases=$cases} | ConvertTo-Json -Depth 5

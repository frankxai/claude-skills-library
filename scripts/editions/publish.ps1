# Publish generated runtime editions as repositories.
# Private by default. Pass -Public only when Frank has approved publication.
param(
  [switch]$Public,
  [string[]]$Only
)
$ErrorActionPreference = "Continue"
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$dist = Join-Path $root "dist\editions"
$index = Get-Content (Join-Path $dist "index.json") -Raw | ConvertFrom-Json

foreach ($e in $index.editions) {
  $name = $e.repo.Split("/")[1]
  if ($Only -and $Only -notcontains $name) { continue }
  $src = Join-Path $dist $name
  if (-not (Test-Path $src)) { Write-Output "skip $name (not built)"; continue }

  gh api "repos/$($e.repo)" 2>$null | Out-Null
  $exists = ($LASTEXITCODE -eq 0)

  if (-not $exists) {
    $vis = if ($Public) { "--public" } else { "--private" }
    gh repo create $e.repo $vis --description "Runtime edition of frankxai/claude-skills-library. Generated; do not edit skills in place." 2>&1 | Out-Null
    Write-Output "created $($e.repo) ($vis)"
  }

  if (-not (Test-Path (Join-Path $src ".git"))) {
    git -C $src init -q 2>&1 | Out-Null
    git -C $src checkout -q -b main 2>&1 | Out-Null
  }
  git -C $src add -A 2>&1 | Out-Null
  git -C $src -c user.name="frankxai" -c user.email="132689939+frankxai@users.noreply.github.com" commit -q -m "build: edition from catalog $(Get-Date -Format yyyy-MM-dd)" 2>&1 | Out-Null
  git -C $src remote remove origin 2>&1 | Out-Null
  git -C $src remote add origin "https://github.com/$($e.repo).git"
  git -C $src push -u origin main --force 2>&1 | Select-Object -Last 1
  gh api -X PATCH "repos/$($e.repo)" -f description="Runtime edition of frankxai/claude-skills-library: skills plus the $($e.edition) contract. Generated, drift-checked." 2>&1 | Out-Null
  gh api -X PUT "repos/$($e.repo)/topics" -f names[]="agent-skills" -f names[]="skills-sh" -f names[]=$e.edition -f names[]="claude-code" 2>&1 | Out-Null
  Write-Output "published $($e.repo)"
}

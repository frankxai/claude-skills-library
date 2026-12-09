# Publish generated runtime editions as repositories.
# Private by default. Pass -Public only when Frank has approved publication.
param(
  [switch]$Public,
  [string[]]$Only,
  [switch]$Force
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$dist = Join-Path $root "dist\editions"
$index = Get-Content (Join-Path $dist "index.json") -Raw | ConvertFrom-Json

foreach ($e in $index.editions) {
  $name = $e.repo.Split("/")[1]
  if ($Only -and $Only -notcontains $name) { continue }
  $src = Join-Path $dist $name
  if (-not (Test-Path $src)) { Write-Output "skip $name (not built)"; continue }

  $exists = $false
  try { gh repo view $e.repo --json name | Out-Null; $exists = $true } catch { $exists = $false }

  if (-not $exists) {
    if ($Public) { gh repo create $e.repo --public --description "Runtime edition of frankxai/claude-skills-library. Generated, do not edit skills in place." }
    else { gh repo create $e.repo --private --description "Runtime edition of frankxai/claude-skills-library. Generated, do not edit skills in place." }
    Write-Output "created $($e.repo)"
  }

  if (-not (Test-Path (Join-Path $src ".git"))) {
    git -C $src init -q
    git -C $src checkout -q -b main
  }
  git -C $src add -A
  $stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
  git -C $src -c user.name="frankxai" -c user.email="132689939+frankxai@users.noreply.github.com" commit -q -m "build: edition from catalog (generated $stamp)" 2>$null
  if (-not $Force -and $exists) {
    Write-Output "built $name; pass -Force to push an update"
    continue
  }
  git -C $src remote remove origin 2>$null
  git -C $src remote add origin "https://github.com/$($e.repo).git"
  git -C $src push -u origin main --force
  gh api -X PATCH "repos/$($e.repo)" -f description="Runtime edition of frankxai/claude-skills-library: skills plus the $($e.edition) contract. Generated, drift-checked." | Out-Null
  Write-Output "pushed $($e.repo)"
}

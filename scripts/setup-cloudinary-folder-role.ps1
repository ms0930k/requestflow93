<#
.SYNOPSIS
  One-time setup script to verify the target Cloudinary folder and assign
  cld::role::folder::manager to the RequestFlow93 API key in .env.
  Prompts securely for root Cloudinary API credentials without storing them.
#>
param(
  [string]$FolderId
)

$ErrorActionPreference = "Stop"

$envPath = Join-Path (Get-Location) ".env"
if (-not (Test-Path $envPath)) {
  throw ".env file not found in current directory."
}

$cloudName = $null
$targetApiKey = $null
foreach ($line in Get-Content $envPath) {
  if ($line -match '^\s*CLOUDINARY_CLOUD_NAME\s*=\s*(.+?)\s*$') {
    $cloudName = $Matches[1].Trim('"', "'")
  }
  elseif ($line -match '^\s*CLOUDINARY_API_KEY\s*=\s*(.+?)\s*$') {
    $targetApiKey = $Matches[1].Trim('"', "'")
  }
}

if ([string]::IsNullOrWhiteSpace($cloudName) -or [string]::IsNullOrWhiteSpace($targetApiKey)) {
  throw "CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY must be set in .env."
}

if ([string]::IsNullOrWhiteSpace($FolderId)) {
  $FolderId = (Read-Host "Enter Cloudinary Folder ID from Media Library URL").Trim()
}
if ([string]::IsNullOrWhiteSpace($FolderId)) {
  throw "FolderId is required."
}

$rootKeySecure = Read-Host "Enter ROOT Cloudinary API Key" -AsSecureString
$rootSecretSecure = Read-Host "Enter ROOT Cloudinary API Secret" -AsSecureString

$bstrKey = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($rootKeySecure)
$bstrSecret = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($rootSecretSecure)
try {
  $rootKey = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstrKey)
  $rootSecret = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstrSecret)
  $authBytes = [System.Text.Encoding]::UTF8.GetBytes("${rootKey}:${rootSecret}")
  $headers = @{
    Authorization  = "Basic " + [Convert]::ToBase64String($authBytes)
    "Content-Type" = "application/json"
  }
}
finally {
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstrKey)
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstrSecret)
}

$inviteUrl = "https://api.cloudinary.com/v1_1/$cloudName/folder_operations/invite/$FolderId"

# 1. Verify folder exists and is accessible
$current = Invoke-RestMethod -Method Get -Uri $inviteUrl -Headers $headers
Write-Host "Verified folder '$FolderId'. Current principals: $($current.principals.Count)"

# 2. Assign cld::role::folder::manager to RequestFlow93 API key on this folder only
$body = @{
  principal = @{
    id   = $targetApiKey
    type = "apiKey"
  }
  operation = "add"
  roles     = @("cld::role::folder::manager")
} | ConvertTo-Json -Depth 4

$result = Invoke-RestMethod -Method Post -Uri $inviteUrl -Headers $headers -Body $body
Write-Host "Assigned cld::role::folder::manager on folder '$FolderId'."
$result | ConvertTo-Json -Depth 5

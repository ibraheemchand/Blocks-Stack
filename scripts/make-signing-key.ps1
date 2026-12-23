# Makes the permanent signing key for Blocks Stack (first called Block Stack), outside this project, and copies it for GitHub.
# Safe to run again: it never replaces an existing key, it only copies it again.
param([string]$Folder = (Join-Path $HOME 'BlockStack-signing'))
$ErrorActionPreference = 'Stop'
$key = Join-Path $Folder 'block-stack.jks'

if (Test-Path -LiteralPath $key) {
    Write-Host "You already have a key, so it was kept: $key"
} else {
    $keytool = @(
        "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe"
        'D:\Android\Android Studio\jbr\bin\keytool.exe'
        (Get-Command keytool -ErrorAction SilentlyContinue).Source
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
    if (-not $keytool) { Write-Host 'Android Studio was not found. Install it first, then run this again.'; exit 1 }

    New-Item -ItemType Directory -Force -Path $Folder | Out-Null
    Write-Host 'Choose a long password, with only English letters and numbers. You will not see it while typing.'
    # About 100 years. The name is public inside the APK, so it holds no personal details
    & $keytool -genkeypair -keystore $key -storetype PKCS12 -alias block-stack -keyalg RSA -keysize 4096 -validity 36500 -dname 'CN=Block Stack'
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $key)) { Write-Host 'No key was made. Please try again.'; exit 1 }
    Write-Host "Your key was saved: $key"
}

Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes($key)))
Write-Host ''
Write-Host 'The key is copied. On GitHub, paste it as the secret SIGNING_KEY.'
Write-Host 'Then add your password as the secret SIGNING_PASSWORD.'
Write-Host 'Back up the key file and the password now. They can never be replaced.'

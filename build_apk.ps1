# Promtale Web -> Android APK Derleme Betiği
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:JAVA_HOME = "c:\Users\Lenovo\Desktop\Antigravity\.tools\jdk-21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

Set-Location $root
New-Item -ItemType Directory -Path "www\assets" -Force | Out-Null
Copy-Item "index.html","styles.css","app.js","content_library.js","ambient_audio.js","video_store.js","billing_play.js","admin.html","admin.js","manifest.webmanifest" -Destination "www" -Force
Copy-Item "assets\*" -Destination "www\assets" -Force

npx.cmd cap sync android
Set-Location "$root\android"
.\gradlew.bat assembleDebug --no-daemon
Write-Host "APK Hazir: $root\android\app\build\outputs\apk\debug\app-debug.apk" -ForegroundColor Green

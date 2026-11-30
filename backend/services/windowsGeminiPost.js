const { spawn } = require("node:child_process");

// Use the Windows HTTPS stack on demo hosts where Node's TLS connection times out.
function windowsGeminiPost(url, body, key, signal) {
  const script = [
    "$ErrorActionPreference='Stop'",
    "[Console]::InputEncoding=[Text.Encoding]::UTF8",
    "[Console]::OutputEncoding=[Text.Encoding]::UTF8",
    "$body=[Console]::In.ReadToEnd()",
    "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 25 -Uri $env:CIVIC_GEMINI_ENDPOINT -Headers @{'x-goog-api-key'=$env:GEMINI_API_KEY} -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)); [Console]::Write($r.Content) } catch { exit 1 }",
  ].join("; ");
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      windowsHide: true, signal,
      env: { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
        PSModulePath: process.env.PSModulePath, USERPROFILE: process.env.USERPROFILE,
        GEMINI_API_KEY: key, CIVIC_GEMINI_ENDPOINT: url.href },
      stdio: ["pipe", "pipe", "ignore"],
    });
    let output = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => { output += chunk; });
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.on("close", code => {
      if (code !== 0) return reject(new Error("Gemini request failed"));
      try { resolve(JSON.parse(output)); } catch (error) { reject(error); }
    });
    child.stdin.end(body);
  });
}
module.exports = { windowsGeminiPost };

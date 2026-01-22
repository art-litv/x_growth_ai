import { spawn, execSync } from "child_process";

async function main() {
  // Kill any existing ngrok processes
  try {
    execSync("killall ngrok 2>/dev/null || true", { stdio: "ignore" });
  } catch {}

  // Start Next.js dev server
  const next = spawn("npm", ["run", "dev"], {
    stdio: "inherit",
    shell: true,
  });

  // Wait for Next.js to start
  await new Promise((resolve) => setTimeout(resolve, 2000));

  // Start ngrok tunnel using CLI
  const ngrokProc = spawn("ngrok", ["http", "3000", "--log=stdout"], {
    shell: true,
  });

  ngrokProc.stdout.on("data", (data) => {
    const output = data.toString();
    const match = output.match(/url=(https:\/\/[^\s]+)/);
    if (match) {
      console.log("\n" + "=".repeat(60));
      console.log("🌐 NGROK URL:", match[1]);
      console.log("📋 Callback URL:", `${match[1]}/api/auth/twitter/callback`);
      console.log("=".repeat(60) + "\n");
    }
  });

  ngrokProc.stderr.on("data", (data) => {
    console.error(data.toString());
  });

  // Handle cleanup
  process.on("SIGINT", () => {
    console.log("\nShutting down...");
    ngrokProc.kill();
    next.kill();
    process.exit(0);
  });
}

main().catch(console.error);
